'use client';

import React, { createContext, useState, useEffect, useCallback, useRef } from 'react';
import { useToast } from '@/hooks/use-toast';
import { useRouter } from 'next/navigation';
import { useAuth as useFirebaseAuth, useFirestore } from '@/firebase';
import {
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signOut,
  onAuthStateChanged,
  GoogleAuthProvider,
  EmailAuthProvider,
  RecaptchaVerifier,
  signInWithPhoneNumber,
  linkWithPhoneNumber,
  linkWithCredential,
  signInWithPopup,
  updatePassword,
  updateProfile,
  sendPasswordResetEmail,
  sendEmailVerification,
  type ConfirmationResult,
  type User as FirebaseUser,
} from 'firebase/auth';
import { doc, setDoc, getDoc } from 'firebase/firestore';
import {
  ADMIN_EMAILS,
  isAdminEmail,
  isAdminRole,
  resolveAuthoritativeRole,
  type PlatformRole,
} from '@/lib/rbac';
import {
  allocateAtomicAgentAndReferIds,
  buildCleanAgentId,
  buildCleanReferId,
  ensureAccountIds,
  reserveUniqueReferId,
} from '@/lib/id-generator';
import {
  clearStoredPendingReferralCode,
  getStoredPendingReferralCode,
  normalizeReferralCode,
  registerCandidateReferralRelationship,
} from '@/lib/referral-system';
import { saveBrowserCredentials } from '@/lib/credential-persistence';

export { ADMIN_EMAILS, isAdminEmail };

const SETTINGS_UNLOCKED_KEY = 'dukaango-settings-unlocked';

/**
 * Normalizes an Indian or international mobile number to E.164 format (e.g. +919876543210).
 * Returns null if invalid.
 */
export function normalizePhoneToE164(raw: string): string | null {
  const cleaned = String(raw || '').replace(/[\s\-()]/g, '').trim();
  if (!cleaned) return null;
  if (cleaned.startsWith('+')) {
    const digits = cleaned.slice(1).replace(/\D/g, '');
    if (digits.length >= 10 && digits.length <= 15) return `+${digits}`;
    return null;
  }
  const digitsOnly = cleaned.replace(/\D/g, '');
  if (digitsOnly.length === 10) return `+91${digitsOnly}`;
  if (digitsOnly.length === 11 && digitsOnly.startsWith('0')) return `+91${digitsOnly.slice(1)}`;
  if (digitsOnly.length === 12 && digitsOnly.startsWith('91')) return `+${digitsOnly}`;
  return null;
}

function mapPhoneAuthError(error: any): string {
  const code = error?.code as string | undefined;
  switch (code) {
    case 'auth/invalid-phone-number':
      return 'कृपया सही 10 अंकों का मोबाइल नंबर दर्ज करें (उदाहरण: 9876543210 या +919876543210)।';
    case 'auth/operation-not-allowed':
      return 'Firebase Console में Phone Authentication (OTP) सक्षम नहीं है। कृपया Firebase Console -> Authentication -> Sign-in method में Phone को Enable करें।';
    case 'auth/too-many-requests':
      return 'बहुत अधिक OTP अनुरोध भेजे गए हैं। कृपया कुछ मिनट बाद पुनः प्रयास करें।';
    case 'auth/captcha-check-failed':
    case 'auth/invalid-app-credential':
      return 'reCAPTCHA सत्यापन विफल रहा। कृपया पेज रीलोड करें या सुनिश्चित करें कि यह डोमेन Firebase Authorized Domains में जुड़ा है।';
    case 'auth/unauthorized-domain':
      return 'यह डोमेन Firebase Authentication Authorized Domains में अधिकृत नहीं है। कृपया Firebase Console में इसे जोड़ें।';
    case 'auth/invalid-verification-code':
      return 'गलत OTP कोड दर्ज किया गया है। कृपया SMS में आया 6 अंकों का सही OTP डालें।';
    case 'auth/code-expired':
      return 'यह OTP समाप्त हो गया है। कृपया नया OTP भेजें (Resend OTP)।';
    case 'auth/credential-already-in-use':
    case 'auth/account-exists-with-different-credential':
      return 'यह मोबाइल नंबर या ईमेल पहले से किसी दूसरे अकाउंट से जुड़ा है। कृपया अपने मौजूदा अकाउंट से Sign In करें।';
    case 'auth/provider-already-linked':
      return 'यह मोबाइल नंबर आपके अकाउंट से पहले ही वेरिफाई हो चुका है।';
    case 'auth/quota-exceeded':
      return 'SMS OTP कोटा अस्थायी रूप से पूरा हो गया है। कृपया थोड़ी देर बाद प्रयास करें या Google / Email से लॉगिन करें।';
    default:
      return error?.message || 'OTP सत्यापन पूरा नहीं हो सका। कृपया दोबारा प्रयास करें।';
  }
}

function deriveProviderList(firebaseUser: FirebaseUser, fallback?: string[]): string[] {
  const ids = new Set<string>(fallback || []);
  for (const p of firebaseUser.providerData || []) {
    if (p?.providerId) ids.add(p.providerId);
  }
  return Array.from(ids);
}

function derivePrimaryAuthProvider(providers: string[]): string {
  const hasGoogle = providers.includes('google.com');
  const hasPhone = providers.includes('phone');
  const hasPassword = providers.includes('password');
  if (hasGoogle && hasPhone) return 'google+phone';
  if (hasPhone && hasPassword) return 'phone+password';
  if (hasGoogle) return 'google';
  if (hasPhone) return 'phone';
  return 'password';
}

interface AuthErrorState {
  code?: string;
  message: string;
}

export interface SendOtpResult {
  ok: boolean;
  confirmationResult?: ConfirmationResult;
  formattedPhone?: string;
  code?: string;
  message?: string;
}

export interface GoogleSignupStartResult {
  ok: boolean;
  needsPhoneVerification?: boolean;
  isNewAccount?: boolean;
  isAdmin?: boolean;
  email?: string;
  displayName?: string;
  phone?: string;
  candidateId?: string;
  referralId?: string;
  error?: string;
}

export interface VerifyOtpResult {
  ok: boolean;
  alreadyRegistered?: boolean;
  isNewUser?: boolean;
  uid?: string;
  phone?: string;
  error?: string;
}

export interface CompleteMobileSignupParams {
  fullName: string;
  email: string;
  password: string;
  phone: string;
  referralCode?: string;
}

export interface CompleteMobileSignupResult {
  ok: boolean;
  candidateId?: string;
  referralId?: string;
  error?: string;
}

interface AuthContextType {
  currentUser: any | null;
  loading: boolean;
  pendingPhoneVerification: boolean;
  setPendingPhoneVerification: (val: boolean) => void;
  login: (email: string, password: string) => Promise<boolean>;
  signup: (data: any) => Promise<boolean>;
  signInWithGoogle: (options?: { requireAdmin?: boolean; referralCode?: string }) => Promise<boolean>;
  startGoogleAgentSignup: (referralCode?: string) => Promise<GoogleSignupStartResult>;
  sendPhoneOtp: (rawPhone: string, containerId: string) => Promise<SendOtpResult>;
  verifyPhoneOtpForLogin: (confirmationResult: ConfirmationResult, otp: string) => Promise<VerifyOtpResult>;
  verifyPhoneOtpForSignup: (confirmationResult: ConfirmationResult, otp: string) => Promise<VerifyOtpResult>;
  completeMobileOtpSignup: (params: CompleteMobileSignupParams) => Promise<CompleteMobileSignupResult>;
  sendLinkPhoneOtp: (rawPhone: string, containerId: string) => Promise<SendOtpResult>;
  confirmLinkPhoneOtp: (
    confirmationResult: ConfirmationResult,
    otp: string,
    extra?: { fullName?: string; referralCode?: string }
  ) => Promise<CompleteMobileSignupResult>;
  resetPassword: (email: string) => Promise<boolean>;
  sendVerificationEmail: () => Promise<boolean>;
  refreshSession: () => Promise<boolean>;
  setAdminPassword: (newPassword: string) => Promise<{ ok: boolean; message: string }>;
  logout: (redirectTo?: string | null | unknown) => Promise<void>;
  updateCurrentUser: (updatedData: Partial<any>, showToast?: boolean) => void;
  domainError: string | null;
  authError: AuthErrorState | null;
  clearAuthError: () => void;
}

export const AuthContext = createContext<AuthContextType | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const auth = useFirebaseAuth();
  const db = useFirestore();
  const [currentUser, setCurrentUser] = useState<any | null>(null);
  const [loading, setLoading] = useState(true);
  const [pendingPhoneVerification, setPendingPhoneVerification] = useState(false);
  const [domainError, setDomainError] = useState<string | null>(null);
  const [authError, setAuthError] = useState<AuthErrorState | null>(null);
  const recaptchaRef = useRef<RecaptchaVerifier | null>(null);
  const activeAuthFlowRef = useRef<boolean>(false);
  const { toast } = useToast();
  const router = useRouter();

  const clearAuthError = useCallback(() => {
    setAuthError(null);
  }, []);

  const clearRecaptcha = useCallback((containerId?: string) => {
    if (recaptchaRef.current) {
      try {
        recaptchaRef.current.clear();
      } catch {
        // Ignore clear errors if DOM already unmounted
      }
      recaptchaRef.current = null;
    }
    if (containerId && typeof document !== 'undefined') {
      const el = document.getElementById(containerId);
      if (el) el.innerHTML = '';
    }
  }, []);

  const createRecaptchaVerifier = useCallback(
    (containerId: string): RecaptchaVerifier => {
      clearRecaptcha(containerId);
      const verifier = new RecaptchaVerifier(auth, containerId, {
        size: 'invisible',
      });
      recaptchaRef.current = verifier;
      return verifier;
    },
    [auth, clearRecaptcha]
  );

  useEffect(() => {
    return () => {
      clearRecaptcha();
    };
  }, [clearRecaptcha]);

  // Real Firebase Auth listener — no guest/local bypasses
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(
      auth,
      async (firebaseUser) => {
        try {
          if (firebaseUser) {
            let hasAdminClaim = false;
            try {
              const tokenRes = await firebaseUser.getIdTokenResult();
              hasAdminClaim = Boolean(tokenRes?.claims?.admin === true);
            } catch {
              hasAdminClaim = false;
            }

            const verifiedRole: PlatformRole = resolveAuthoritativeRole({
              email: firebaseUser.email,
              emailVerified: Boolean(firebaseUser.emailVerified),
              hasAdminClaim,
            });

            const providers = deriveProviderList(firebaseUser);
            const authProvider = derivePrimaryAuthProvider(providers);

            if (db) {
              const docRef = doc(db, 'candidates', firebaseUser.uid);
              let docSnap = null as Awaited<ReturnType<typeof getDoc>> | null;
              try {
                docSnap = await getDoc(docRef);
              } catch (readErr: any) {
                // Retry once after forcing a fresh ID token (helps immediately after signup/login)
                if (readErr?.code === 'permission-denied') {
                  try {
                    await firebaseUser.getIdToken(true);
                    await new Promise((r) => setTimeout(r, 250));
                    docSnap = await getDoc(docRef);
                  } catch {
                    docSnap = null;
                  }
                }
              }

              if (docSnap && docSnap.exists()) {
                const firestoreData = docSnap.data() as Record<string, any>;
                const displayName =
                  firestoreData.name ||
                  firebaseUser.displayName ||
                  firebaseUser.email?.split('@')[0] ||
                  firebaseUser.phoneNumber ||
                  'Agent';

                const existingCandidateId =
                  typeof firestoreData.candidateId === 'string' && firestoreData.candidateId.trim().length >= 4
                    ? firestoreData.candidateId.trim()
                    : '';
                const existingReferralId =
                  typeof firestoreData.referralId === 'string' && firestoreData.referralId.trim().length >= 4
                    ? firestoreData.referralId.trim()
                    : '';
                const hasExistingIds = Boolean(existingCandidateId && existingReferralId);

                let resolvedCandidateId = existingCandidateId;
                let resolvedReferralId = existingReferralId;

                if (!hasExistingIds && !activeAuthFlowRef.current) {
                  try {
                    const ensured = await ensureAccountIds(db, {
                      uid: firebaseUser.uid,
                      displayName,
                      email: firebaseUser.email || firestoreData.email,
                      existingCandidateId: firestoreData.candidateId,
                      existingReferralId: firestoreData.referralId,
                    });
                    resolvedCandidateId = ensured.candidateId;
                    resolvedReferralId = ensured.referralId;
                  } catch {
                    resolvedCandidateId = existingCandidateId || buildCleanAgentId();
                    resolvedReferralId = existingReferralId || buildCleanReferId(displayName, firebaseUser.email);
                  }
                }

                const resolvedPhone = firebaseUser.phoneNumber || firestoreData.phone || '';
                const phoneVerified = Boolean(firebaseUser.phoneNumber) || Boolean(firestoreData.phoneVerified && resolvedPhone);
                const mergedProviders = Array.from(
                  new Set([...(Array.isArray(firestoreData.authProviders) ? firestoreData.authProviders : []), ...providers])
                );

                // Keep verified status fields synchronized in the background without blocking login
                if (
                  (firebaseUser.emailVerified && !firestoreData.emailVerified) ||
                  (firebaseUser.phoneNumber && (!firestoreData.phoneVerified || firestoreData.phone !== firebaseUser.phoneNumber))
                ) {
                  void setDoc(
                    docRef,
                    {
                      ...(firebaseUser.email ? { email: firebaseUser.email.toLowerCase() } : {}),
                      emailVerified: Boolean(firebaseUser.emailVerified),
                      ...(firebaseUser.phoneNumber
                        ? { phone: firebaseUser.phoneNumber, phoneVerified: true }
                        : {}),
                      authProvider: derivePrimaryAuthProvider(mergedProviders),
                      authProviders: mergedProviders,
                      updatedAt: new Date().toISOString(),
                    },
                    { merge: true }
                  ).catch(() => {});
                }

                setCurrentUser({
                  uid: firebaseUser.uid,
                  id: firebaseUser.uid,
                  role: verifiedRole,
                  emailVerified: Boolean(firebaseUser.emailVerified),
                  phone: resolvedPhone,
                  phoneVerified,
                  authProvider: firestoreData.authProvider || derivePrimaryAuthProvider(mergedProviders),
                  authProviders: mergedProviders,
                  ownerName: displayName,
                  businessName: firestoreData.businessName || '',
                  email: firebaseUser.email || firestoreData.email || '',
                  status: firestoreData.status || 'ACTIVE',
                  kycStatus: firestoreData.kycStatus || 'Not Started',
                  permissions: firestoreData.permissions || {
                    canRefer: true,
                    canWithdraw: true,
                    canAddVendors: true,
                  },
                  createdAt: firestoreData.createdAt || firebaseUser.metadata?.creationTime || '',
                  myVendorId: firebaseUser.uid,
                  referralId: resolvedReferralId,
                  candidateId: resolvedCandidateId,
                });

                // Run referral code index sync once per session in the background
                if (hasExistingIds) {
                  const syncKey = `jcp-ids-synced-${firebaseUser.uid}-${resolvedCandidateId}-${resolvedReferralId}`;
                  let alreadySynced = false;
                  try {
                    alreadySynced = typeof window !== 'undefined' && window.sessionStorage.getItem(syncKey) === '1';
                  } catch {
                    alreadySynced = false;
                  }
                  if (!alreadySynced) {
                    void ensureAccountIds(db, {
                      uid: firebaseUser.uid,
                      displayName,
                      email: firebaseUser.email || firestoreData.email,
                      existingCandidateId: resolvedCandidateId,
                      existingReferralId: resolvedReferralId,
                    })
                      .then(() => {
                        try {
                          if (typeof window !== 'undefined') window.sessionStorage.setItem(syncKey, '1');
                        } catch {}
                      })
                      .catch(() => {});
                  }
                }
              } else if (docSnap && !docSnap.exists() && !activeAuthFlowRef.current) {
                // Brand-new account or previously removed Firestore profile signing back in
                const displayName =
                  firebaseUser.displayName ||
                  firebaseUser.email?.split('@')[0] ||
                  firebaseUser.phoneNumber ||
                  'Agent';
                const nowIso = new Date().toISOString();
                let ensured = {
                  candidateId: buildCleanAgentId(),
                  referralId: buildCleanReferId(displayName, firebaseUser.email),
                };
                try {
                  ensured = await ensureAccountIds(db, {
                    uid: firebaseUser.uid,
                    displayName,
                    email: firebaseUser.email,
                  });
                } catch {
                  // Fallback already populated
                }
                await setDoc(
                  docRef,
                  {
                    uid: firebaseUser.uid,
                    role: verifiedRole,
                    name: displayName,
                    email: (firebaseUser.email || '').toLowerCase(),
                    emailVerified: Boolean(firebaseUser.emailVerified),
                    phone: firebaseUser.phoneNumber || '',
                    phoneVerified: Boolean(firebaseUser.phoneNumber),
                    authProvider,
                    authProviders: providers,
                    candidateId: ensured.candidateId,
                    referralId: ensured.referralId,
                    status: 'ACTIVE',
                    walletBalance: 0,
                    totalEarnings: 0,
                    trainingProgress: 0,
                    kycStatus: 'Not Started',
                    createdAt: nowIso,
                    updatedAt: nowIso,
                  },
                  { merge: true }
                ).catch(() => {});

                setCurrentUser({
                  uid: firebaseUser.uid,
                  id: firebaseUser.uid,
                  role: verifiedRole,
                  emailVerified: Boolean(firebaseUser.emailVerified),
                  phone: firebaseUser.phoneNumber || '',
                  phoneVerified: Boolean(firebaseUser.phoneNumber),
                  authProvider,
                  authProviders: providers,
                  ownerName: displayName,
                  email: firebaseUser.email || '',
                  status: 'ACTIVE',
                  kycStatus: 'Not Started',
                  permissions: { canRefer: true, canWithdraw: true, canAddVendors: true },
                  createdAt: nowIso,
                  myVendorId: firebaseUser.uid,
                  referralId: ensured.referralId,
                  candidateId: ensured.candidateId,
                });
              } else if (!activeAuthFlowRef.current) {
                // Firestore read failed transiently — keep the authenticated user signed in cleanly
                setCurrentUser((prev: any) =>
                  prev && prev.uid === firebaseUser.uid
                    ? prev
                    : {
                        uid: firebaseUser.uid,
                        id: firebaseUser.uid,
                        role: verifiedRole,
                        emailVerified: Boolean(firebaseUser.emailVerified),
                        phone: firebaseUser.phoneNumber || '',
                        phoneVerified: Boolean(firebaseUser.phoneNumber),
                        authProvider,
                        authProviders: providers,
                        ownerName:
                          firebaseUser.displayName ||
                          firebaseUser.email?.split('@')[0] ||
                          firebaseUser.phoneNumber ||
                          'Agent',
                        email: firebaseUser.email || '',
                        status: 'ACTIVE',
                        kycStatus: 'Not Started',
                        permissions: { canRefer: true, canWithdraw: true, canAddVendors: true },
                        createdAt: firebaseUser.metadata?.creationTime || '',
                        myVendorId: firebaseUser.uid,
                      }
                );
              }
            } else {
              setCurrentUser({
                uid: firebaseUser.uid,
                id: firebaseUser.uid,
                role: verifiedRole,
                emailVerified: Boolean(firebaseUser.emailVerified),
                phone: firebaseUser.phoneNumber || '',
                phoneVerified: Boolean(firebaseUser.phoneNumber),
                authProvider,
                authProviders: providers,
                ownerName: firebaseUser.displayName || firebaseUser.email?.split('@')[0] || 'Agent',
                email: firebaseUser.email || '',
                status: 'ACTIVE',
                myVendorId: firebaseUser.uid,
              });
            }
          } else {
            if (typeof window !== 'undefined') {
              sessionStorage.removeItem(SETTINGS_UNLOCKED_KEY);
            }
            setPendingPhoneVerification(false);
            setCurrentUser(null);
          }
        } catch (error) {
          console.warn('Auth state synchronization warning:', error);
        } finally {
          setLoading(false);
        }
      },
      (error) => {
        console.error('Auth state listener error:', error);
        setLoading(false);
      }
    );
    return () => unsubscribe();
  }, [auth, db]);

  const signup = useCallback(
    async (data: any): Promise<boolean> => {
      if (!db) return false;
      setAuthError(null);
      const normalizedEmail = (data.email || '').trim().toLowerCase();
      activeAuthFlowRef.current = true;
      try {
        const userCredential = await createUserWithEmailAndPassword(auth, normalizedEmail, data.password);
        const user = userCredential.user;

        const cleanName = (data.ownerName || '').trim() || normalizedEmail.split('@')[0];
        await updateProfile(user, { displayName: cleanName }).catch(() => {});

        // Ensure ID token is fresh before Firestore writes
        await user.getIdToken(true).catch(() => {});

        // Role is strictly derived from verified admin allowlist — never self-escalated
        const role: PlatformRole = resolveAuthoritativeRole({
          email: normalizedEmail,
          emailVerified: Boolean(user.emailVerified),
        });

        await sendEmailVerification(user).catch(() => {});

        let pair = {
          candidateId: buildCleanAgentId(),
          referralId: buildCleanReferId(cleanName, normalizedEmail),
        };
        try {
          const allocated = await allocateAtomicAgentAndReferIds(db, user.uid);
          pair = { candidateId: allocated.candidateId, referralId: allocated.referralId };
        } catch {
          // Safe fallback already set
        }

        const nowIso = new Date().toISOString();
        const profileData = {
          uid: user.uid,
          role,
          candidateId: pair.candidateId,
          referralId: pair.referralId,
          name: cleanName,
          businessName: (data.businessName || '').trim(),
          email: normalizedEmail,
          emailVerified: Boolean(user.emailVerified),
          phone: normalizePhoneToE164(data.phone || '') || (data.phone || '').trim(),
          phoneVerified: false,
          authProvider: 'password',
          authProviders: ['password'],
          status: 'ACTIVE',
          walletBalance: 0,
          totalEarnings: 0,
          trainingProgress: 0,
          kycStatus: 'Not Started',
          createdAt: nowIso,
          updatedAt: nowIso,
        };

        let generatedRefId = pair.referralId;
        let generatedCandId = pair.candidateId;

        try {
          const candRef = doc(db, 'candidates', user.uid);
          const existingSnap = await getDoc(candRef).catch(() => null);
          if (!existingSnap || !existingSnap.exists()) {
            await setDoc(candRef, profileData, { merge: true });
          } else {
            const ex = existingSnap.data();
            if (ex.candidateId) generatedCandId = String(ex.candidateId);
            if (ex.referralId) generatedRefId = String(ex.referralId);
            await setDoc(
              candRef,
              {
                name: cleanName,
                businessName: profileData.businessName,
                phone: profileData.phone,
                updatedAt: nowIso,
              },
              { merge: true }
            ).catch(() => {});
          }

          const reserved = await reserveUniqueReferId(db, {
            uid: user.uid,
            displayName: cleanName,
            email: normalizedEmail,
            candidateId: generatedCandId,
            preferredCode: generatedRefId,
          }).catch(() => ({ ok: true, referId: generatedRefId, candidateId: generatedCandId }));
          generatedRefId = reserved.referId || generatedRefId;
          generatedCandId = reserved.candidateId || generatedCandId;
        } catch (syncErr) {
          console.warn('Signup profile sync warning:', syncErr);
        }

        const incomingRefCode = normalizeReferralCode(data.referralCode || getStoredPendingReferralCode());
        if (incomingRefCode && incomingRefCode !== generatedRefId && incomingRefCode !== generatedCandId) {
          await registerCandidateReferralRelationship(db, {
            referredUid: user.uid,
            referredName: cleanName,
            referredEmail: normalizedEmail,
            referredPhone: profileData.phone,
            referralCode: incomingRefCode,
            registrationCompleted: true,
            profileVerified: false,
            paymentApproved: false,
          }).catch(() => {});
          clearStoredPendingReferralCode();
        }

        setCurrentUser({
          uid: user.uid,
          id: user.uid,
          role,
          emailVerified: Boolean(user.emailVerified),
          phone: profileData.phone,
          phoneVerified: false,
          authProvider: 'password',
          authProviders: ['password'],
          ownerName: cleanName,
          businessName: profileData.businessName,
          email: normalizedEmail,
          status: 'ACTIVE',
          kycStatus: 'Not Started',
          permissions: { canRefer: true, canWithdraw: true, canAddVendors: true },
          createdAt: nowIso,
          myVendorId: user.uid,
          referralId: generatedRefId,
          candidateId: generatedCandId,
        });

        await saveBrowserCredentials({
          email: normalizedEmail,
          password: data.password,
          name: cleanName,
        }).catch(() => {});

        toast({
          title: `Account Created! Agent ID: ${generatedCandId}`,
          description: `आपका स्थायी Agent ID (${generatedCandId}) और Refer ID (${generatedRefId}) लाइव हो गया है।`,
        });
        return true;
      } catch (error: any) {
        const code = error?.code as string | undefined;
        let errorMsg = 'अकाउंट बनाने में समस्या आई। कृपया दोबारा प्रयास करें।';

        if (code === 'auth/email-already-in-use') {
          errorMsg =
            'यह ईमेल पहले से रजिस्टर्ड है। कृपया Login करें या Forgot Password इस्तेमाल करें। (नए सिरे से उपयोग करने के लिए पुराने ईमेल को Firebase Console → Authentication → Users से हटाना होगा।)';
        } else if (code === 'auth/invalid-email') {
          errorMsg = 'कृपया सही ईमेल पता दर्ज करें।';
        } else if (code === 'auth/weak-password') {
          errorMsg = 'पासवर्ड कम से कम 6 अक्षरों का होना चाहिए।';
        } else if (code === 'auth/network-request-failed') {
          errorMsg = 'इंटरनेट कनेक्शन कमजोर है। कृपया दोबारा कोशिश करें।';
        } else if (code === 'auth/too-many-requests') {
          errorMsg = 'बहुत अधिक प्रयास हुए हैं। कृपया कुछ मिनट बाद पुनः प्रयास करें।';
        } else if (code === 'auth/operation-not-allowed') {
          errorMsg = 'Firebase Console में Email/Password साइन-इन बंद है। कृपया उसे Enable करें।';
        } else if (code === 'permission-denied') {
          errorMsg = 'डेटाबेस परमिशन सिंक नहीं हो पाई। कृपया पेज रीलोड करके दोबारा Sign In करें।';
        } else if (error?.message) {
          errorMsg = error.message;
        }

        setAuthError({ code, message: errorMsg });
        toast({
          title: code === 'auth/email-already-in-use' ? 'Account Already Exists' : 'Registration Failed',
          description: errorMsg,
          variant: 'destructive',
        });
        return false;
      } finally {
        activeAuthFlowRef.current = false;
      }
    },
    [auth, db, toast]
  );

  // =========================================================================
  // REAL FIREBASE PHONE AUTH (OTP SEND / VERIFY / SIGNUP / LINK)
  // =========================================================================
  const sendPhoneOtp = useCallback(
    async (rawPhone: string, containerId: string): Promise<SendOtpResult> => {
      setAuthError(null);
      const e164 = normalizePhoneToE164(rawPhone);
      if (!e164) {
        const msg = 'कृपया सही 10 अंकों का मोबाइल नंबर दर्ज करें (उदाहरण: 9876543210)।';
        setAuthError({ code: 'auth/invalid-phone-number', message: msg });
        toast({ title: 'Invalid Mobile Number', description: msg, variant: 'destructive' });
        return { ok: false, code: 'auth/invalid-phone-number', message: msg };
      }

      try {
        const verifier = createRecaptchaVerifier(containerId);
        const confirmationResult = await signInWithPhoneNumber(auth, e164, verifier);
        toast({
          title: 'OTP Sent Successfully',
          description: `${e164} पर 6 अंकों का वेरिफिकेशन OTP भेज दिया गया है।`,
        });
        return { ok: true, confirmationResult, formattedPhone: e164 };
      } catch (error: any) {
        clearRecaptcha(containerId);
        const msg = mapPhoneAuthError(error);
        setAuthError({ code: error?.code, message: msg });
        toast({ title: 'OTP Send Failed', description: msg, variant: 'destructive' });
        return { ok: false, code: error?.code, message: msg };
      }
    },
    [auth, clearRecaptcha, createRecaptchaVerifier, toast]
  );

  const verifyPhoneOtpForLogin = useCallback(
    async (confirmationResult: ConfirmationResult, otp: string): Promise<VerifyOtpResult> => {
      setAuthError(null);
      const cleanOtp = String(otp || '').replace(/\D/g, '').trim();
      if (cleanOtp.length < 6) {
        const msg = 'कृपया 6 अंकों का सही OTP दर्ज करें।';
        setAuthError({ code: 'auth/invalid-verification-code', message: msg });
        return { ok: false, error: msg };
      }

      try {
        const cred = await confirmationResult.confirm(cleanOtp);
        const user = cred.user;
        let isNewUser = false;

        if (db && user) {
          try {
            const docRef = doc(db, 'candidates', user.uid);
            const snap = await getDoc(docRef);
            if (!snap.exists()) {
              isNewUser = true;
              const displayName = user.displayName || `Agent ${String(user.phoneNumber || '').slice(-4)}`;
              let pair = {
                candidateId: buildCleanAgentId(),
                referralId: buildCleanReferId(displayName, user.email),
              };
              try {
                const allocated = await allocateAtomicAgentAndReferIds(db, user.uid);
                pair = { candidateId: allocated.candidateId, referralId: allocated.referralId };
              } catch {}
              const nowIso = new Date().toISOString();
              await setDoc(
                docRef,
                {
                  uid: user.uid,
                  role: 'agent',
                  name: displayName,
                  phone: user.phoneNumber || '',
                  phoneVerified: true,
                  email: user.email || '',
                  emailVerified: Boolean(user.emailVerified),
                  authProvider: 'phone',
                  authProviders: ['phone'],
                  candidateId: pair.candidateId,
                  referralId: pair.referralId,
                  status: 'ACTIVE',
                  walletBalance: 0,
                  totalEarnings: 0,
                  trainingProgress: 0,
                  kycStatus: 'Not Started',
                  createdAt: nowIso,
                  updatedAt: nowIso,
                },
                { merge: true }
              ).catch(() => {});
              await reserveUniqueReferId(db, {
                uid: user.uid,
                displayName,
                candidateId: pair.candidateId,
                preferredCode: pair.referralId,
              }).catch(() => {});
            } else {
              await setDoc(
                docRef,
                {
                  phone: user.phoneNumber || snap.data()?.phone || '',
                  phoneVerified: true,
                  updatedAt: new Date().toISOString(),
                },
                { merge: true }
              ).catch(() => {});
            }
          } catch (syncErr) {
            console.warn('Phone OTP profile sync warning:', syncErr);
          }
        }

        toast({
          title: 'Mobile OTP Verified!',
          description: 'आप अपने वेरिफाइड मोबाइल नंबर से सफलतापूर्वक लॉगिन हो गए हैं।',
        });
        return { ok: true, isNewUser, uid: user.uid, phone: user.phoneNumber || '' };
      } catch (error: any) {
        const msg = mapPhoneAuthError(error);
        setAuthError({ code: error?.code, message: msg });
        toast({ title: 'OTP Verification Failed', description: msg, variant: 'destructive' });
        return { ok: false, error: msg };
      }
    },
    [db, toast]
  );

  const verifyPhoneOtpForSignup = useCallback(
    async (confirmationResult: ConfirmationResult, otp: string): Promise<VerifyOtpResult> => {
      setAuthError(null);
      const cleanOtp = String(otp || '').replace(/\D/g, '').trim();
      if (cleanOtp.length < 6) {
        const msg = 'कृपया 6 अंकों का सही OTP दर्ज करें।';
        setAuthError({ code: 'auth/invalid-verification-code', message: msg });
        return { ok: false, error: msg };
      }

      try {
        setPendingPhoneVerification(true);
        const cred = await confirmationResult.confirm(cleanOtp);
        const user = cred.user;
        let alreadyRegistered = false;

        if (db && user) {
          const snap = await getDoc(doc(db, 'candidates', user.uid));
          if (snap.exists() && snap.data()?.candidateId && snap.data()?.email) {
            alreadyRegistered = true;
          }
        }

        if (alreadyRegistered) {
          setPendingPhoneVerification(false);
          toast({
            title: 'Account Already Registered',
            description: 'यह मोबाइल नंबर पहले से रजिस्टर्ड है। आपको आपके डैशबोर्ड पर ले जाया जा रहा है।',
          });
        } else {
          toast({
            title: 'Mobile Number Verified!',
            description: 'अब "Create Account" बटन दबाकर अपना स्थायी Agent ID और Refer ID जनरेट करें।',
          });
        }

        return {
          ok: true,
          alreadyRegistered,
          uid: user.uid,
          phone: user.phoneNumber || '',
        };
      } catch (error: any) {
        setPendingPhoneVerification(false);
        const msg = mapPhoneAuthError(error);
        setAuthError({ code: error?.code, message: msg });
        toast({ title: 'OTP Verification Failed', description: msg, variant: 'destructive' });
        return { ok: false, error: msg };
      }
    },
    [db, toast]
  );

  const completeMobileOtpSignup = useCallback(
    async (params: CompleteMobileSignupParams): Promise<CompleteMobileSignupResult> => {
      if (!db) return { ok: false, error: 'Database connection unavailable.' };
      const user = auth.currentUser;
      if (!user || !user.phoneNumber) {
        return { ok: false, error: 'कृपया पहले अपना मोबाइल नंबर OTP से वेरिफाई करें।' };
      }

      setAuthError(null);
      const cleanName = params.fullName.trim();
      const normalizedEmail = params.email.trim().toLowerCase();
      const verifiedPhone = user.phoneNumber;

      try {
        // Link Email + Password securely onto the phone-verified Firebase Auth user (never store password in Firestore!)
        const hasPasswordLinked = user.providerData.some((p) => p.providerId === 'password');
        if (!hasPasswordLinked && normalizedEmail && params.password) {
          try {
            const emailCred = EmailAuthProvider.credential(normalizedEmail, params.password);
            await linkWithCredential(user, emailCred);
          } catch (linkErr: any) {
            const code = linkErr?.code as string | undefined;
            if (code === 'auth/email-already-in-use' || code === 'auth/credential-already-in-use') {
              // Never auto-merge unverified accounts!
              const msg =
                'यह ईमेल पता पहले से किसी दूसरे अकाउंट से जुड़ा है। कृपया दूसरा ईमेल डालें या मौजूदा अकाउंट से लॉगिन करें।';
              setAuthError({ code, message: msg });
              toast({ title: 'Email Already Registered', description: msg, variant: 'destructive' });
              return { ok: false, error: msg };
            }
            if (code === 'auth/weak-password') {
              const msg = 'पासवर्ड कम से कम 6 अक्षरों का होना चाहिए।';
              setAuthError({ code, message: msg });
              toast({ title: 'Weak Password', description: msg, variant: 'destructive' });
              return { ok: false, error: msg };
            }
            if (code !== 'auth/provider-already-linked') {
              throw linkErr;
            }
          }
        }

        if (cleanName) {
          await updateProfile(user, { displayName: cleanName }).catch(() => {});
        }
        if (normalizedEmail && !user.emailVerified) {
          await sendEmailVerification(user).catch(() => {});
        }

        const docRef = doc(db, 'candidates', user.uid);
        const existingSnap = await getDoc(docRef);
        const existingData = existingSnap.exists() ? existingSnap.data() : null;

        const ensured = await ensureAccountIds(db, {
          uid: user.uid,
          displayName: cleanName,
          email: normalizedEmail,
          existingCandidateId: existingData?.candidateId,
          existingReferralId: existingData?.referralId,
        });

        const nowIso = new Date().toISOString();
        const role: PlatformRole = resolveAuthoritativeRole({
          email: normalizedEmail,
          emailVerified: Boolean(user.emailVerified),
        });
        const providers = Array.from(new Set([...deriveProviderList(user), 'phone', 'password']));

        await setDoc(
          docRef,
          {
            uid: user.uid,
            ...(existingData ? {} : { role }),
            name: cleanName,
            email: normalizedEmail,
            emailVerified: Boolean(user.emailVerified),
            phone: verifiedPhone,
            phoneVerified: true,
            authProvider: derivePrimaryAuthProvider(providers),
            authProviders: providers,
            ...(existingData?.candidateId ? {} : { candidateId: ensured.candidateId }),
            ...(existingData?.referralId ? {} : { referralId: ensured.referralId }),
            ...(existingData ? {} : { status: 'ACTIVE', walletBalance: 0, totalEarnings: 0, trainingProgress: 0, kycStatus: 'Not Started', createdAt: nowIso }),
            updatedAt: nowIso,
          },
          { merge: true }
        ).catch((err) => {
          console.warn('Mobile OTP profile write warning:', err);
        });

        const incomingRefCode = normalizeReferralCode(params.referralCode || getStoredPendingReferralCode());
        if (incomingRefCode && incomingRefCode !== ensured.referralId && incomingRefCode !== ensured.candidateId) {
          await registerCandidateReferralRelationship(db, {
            referredUid: user.uid,
            referredName: cleanName,
            referredEmail: normalizedEmail,
            referredPhone: verifiedPhone,
            referralCode: incomingRefCode,
            registrationCompleted: true,
            profileVerified: false,
            paymentApproved: false,
          }).catch(() => {});
          clearStoredPendingReferralCode();
        }

        setCurrentUser({
          uid: user.uid,
          id: user.uid,
          role,
          emailVerified: Boolean(user.emailVerified),
          phone: verifiedPhone,
          phoneVerified: true,
          authProvider: derivePrimaryAuthProvider(providers),
          authProviders: providers,
          ownerName: cleanName,
          email: normalizedEmail,
          status: existingData?.status || 'ACTIVE',
          kycStatus: existingData?.kycStatus || 'Not Started',
          createdAt: existingData?.createdAt || nowIso,
          myVendorId: user.uid,
          referralId: ensured.referralId,
          candidateId: ensured.candidateId,
        });
        setPendingPhoneVerification(false);

        if (normalizedEmail && params.password) {
          await saveBrowserCredentials({
            email: normalizedEmail,
            password: params.password,
            name: cleanName,
          });
        }

        toast({
          title: `Agent Account Ready! (${ensured.candidateId})`,
          description: `आपका स्थायी Agent ID (${ensured.candidateId}) और Refer ID (${ensured.referralId}) लाइव हो गया है।`,
        });

        return {
          ok: true,
          candidateId: ensured.candidateId,
          referralId: ensured.referralId,
        };
      } catch (error: any) {
        const msg = mapPhoneAuthError(error);
        setAuthError({ code: error?.code, message: msg });
        toast({ title: 'Registration Error', description: msg, variant: 'destructive' });
        return { ok: false, error: msg };
      }
    },
    [auth, db, toast]
  );

  // =========================================================================
  // DIRECT 1-CLICK GOOGLE (GMAIL) ACCOUNT CREATION & SIGN-IN
  // =========================================================================
  const startGoogleAgentSignup = useCallback(
    async (referralCode?: string): Promise<GoogleSignupStartResult> => {
      const provider = new GoogleAuthProvider();
      provider.setCustomParameters({ prompt: 'select_account' });
      setDomainError(null);
      setAuthError(null);
      setPendingPhoneVerification(false);

      try {
        const result = await signInWithPopup(auth, provider);
        const user = result.user;
        const displayName = user.displayName || user.email?.split('@')[0] || 'Agent';
        const email = (user.email || '').trim().toLowerCase();

        let existingData: any = null;
        let candidateId = '';
        let referralId = '';
        let isNewAccount = false;

        let hasAdminClaim = false;
        try {
          const tokenRes = await user.getIdTokenResult();
          hasAdminClaim = Boolean(tokenRes?.claims?.admin === true);
        } catch {
          hasAdminClaim = false;
        }

        const role: PlatformRole = resolveAuthoritativeRole({
          email,
          emailVerified: Boolean(user.emailVerified),
          hasAdminClaim,
        });

        const nowIso = new Date().toISOString();

        if (db && user) {
          const docRef = doc(db, 'candidates', user.uid);
          const docSnap = await getDoc(docRef);
          existingData = docSnap.exists() ? docSnap.data() : null;
          isNewAccount = !existingData;

          const ensured = await ensureAccountIds(db, {
            uid: user.uid,
            displayName: existingData?.name || displayName,
            email,
            existingCandidateId: existingData?.candidateId,
            existingReferralId: existingData?.referralId,
          });
          candidateId = ensured.candidateId;
          referralId = ensured.referralId;

          const providers = deriveProviderList(user, existingData?.authProviders || ['google.com']);

          await setDoc(
            docRef,
            {
              uid: user.uid,
              ...(existingData ? {} : { role }),
              name: existingData?.name || displayName,
              email,
              emailVerified: Boolean(user.emailVerified),
              phone: user.phoneNumber || existingData?.phone || '',
              phoneVerified: Boolean(user.phoneNumber) || Boolean(existingData?.phoneVerified && existingData?.phone),
              authProvider: derivePrimaryAuthProvider(providers),
              authProviders: providers,
              ...(existingData?.candidateId ? {} : { candidateId }),
              ...(existingData?.referralId ? {} : { referralId }),
              ...(existingData ? {} : { status: 'ACTIVE', walletBalance: 0, totalEarnings: 0, trainingProgress: 0, kycStatus: 'Not Started', createdAt: nowIso }),
              updatedAt: nowIso,
            },
            { merge: true }
          ).catch((err) => {
            console.warn('Google signup profile sync warning:', err);
          });

          const incomingRefCode = normalizeReferralCode(referralCode || getStoredPendingReferralCode());
          if (isNewAccount && incomingRefCode && incomingRefCode !== referralId && incomingRefCode !== candidateId) {
            await registerCandidateReferralRelationship(db, {
              referredUid: user.uid,
              referredName: existingData?.name || displayName,
              referredEmail: email,
              referredPhone: user.phoneNumber || existingData?.phone || '',
              referralCode: incomingRefCode,
              registrationCompleted: true,
              profileVerified: false,
              paymentApproved: false,
            }).catch(() => {});
            clearStoredPendingReferralCode();
          }

          setCurrentUser({
            uid: user.uid,
            id: user.uid,
            role,
            emailVerified: Boolean(user.emailVerified),
            phone: user.phoneNumber || existingData?.phone || '',
            phoneVerified: Boolean(user.phoneNumber) || Boolean(existingData?.phoneVerified && existingData?.phone),
            authProvider: derivePrimaryAuthProvider(providers),
            authProviders: providers,
            ownerName: existingData?.name || displayName,
            businessName: existingData?.businessName || '',
            email,
            status: existingData?.status || 'ACTIVE',
            kycStatus: existingData?.kycStatus || 'Not Started',
            permissions: existingData?.permissions || {
              canRefer: true,
              canWithdraw: true,
              canAddVendors: true,
            },
            createdAt: existingData?.createdAt || nowIso,
            myVendorId: user.uid,
            referralId,
            candidateId,
          });
        }

        setPendingPhoneVerification(false);
        toast({
          title: isNewAccount
            ? `Account Created! (${candidateId || 'Active'})`
            : 'Signed In with Google',
          description: isNewAccount
            ? `आपका Google अकाउंट सीधे तैयार हो गया है! Agent ID: ${candidateId} • Refer ID: ${referralId}`
            : `स्वागत है, ${existingData?.name || displayName}!`,
        });

        return {
          ok: true,
          needsPhoneVerification: false,
          isNewAccount,
          isAdmin: isAdminRole(role),
          email,
          displayName: existingData?.name || displayName,
          phone: user.phoneNumber || existingData?.phone || '',
          candidateId,
          referralId,
        };
      } catch (error: any) {
        setPendingPhoneVerification(false);
        const code = error?.code as string | undefined;
        if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
          return { ok: false };
        }
        let msg = 'Google sign-in failed. Please try again.';
        if (code === 'auth/unauthorized-domain') {
          const currentDomain = typeof window !== 'undefined' ? window.location.hostname : 'this domain';
          setDomainError(currentDomain);
          msg = 'यह डोमेन Firebase Authorized Domains में जुड़ा नहीं है। कृपया मोबाइल OTP या Email से रजिस्टर करें।';
        } else if (code === 'auth/account-exists-with-different-credential') {
          msg =
            'यह Gmail पहले से दूसरे लॉगिन तरीके से जुड़ा है। सुरक्षा के लिए पहले अपने मौजूदा अकाउंट से Sign In करें।';
        }
        setAuthError({ code, message: msg });
        toast({ title: 'Google Sign Up Failed', description: msg, variant: 'destructive' });
        return { ok: false, error: msg };
      }
    },
    [auth, db, toast]
  );

  const sendLinkPhoneOtp = useCallback(
    async (rawPhone: string, containerId: string): Promise<SendOtpResult> => {
      setAuthError(null);
      const user = auth.currentUser;
      if (!user) {
        return { ok: false, message: 'Please sign in with Google first.' };
      }
      const e164 = normalizePhoneToE164(rawPhone);
      if (!e164) {
        const msg = 'कृपया सही 10 अंकों का मोबाइल नंबर दर्ज करें।';
        setAuthError({ code: 'auth/invalid-phone-number', message: msg });
        toast({ title: 'Invalid Mobile Number', description: msg, variant: 'destructive' });
        return { ok: false, code: 'auth/invalid-phone-number', message: msg };
      }

      try {
        const verifier = createRecaptchaVerifier(containerId);
        const confirmationResult = await linkWithPhoneNumber(user, e164, verifier);
        toast({
          title: 'OTP Sent to Your Mobile',
          description: `${e164} पर 6 अंकों का वेरिफिकेशन OTP भेजा गया है।`,
        });
        return { ok: true, confirmationResult, formattedPhone: e164 };
      } catch (error: any) {
        clearRecaptcha(containerId);
        const msg = mapPhoneAuthError(error);
        setAuthError({ code: error?.code, message: msg });
        toast({ title: 'OTP Send Failed', description: msg, variant: 'destructive' });
        return { ok: false, code: error?.code, message: msg };
      }
    },
    [auth, clearRecaptcha, createRecaptchaVerifier, toast]
  );

  const confirmLinkPhoneOtp = useCallback(
    async (
      confirmationResult: ConfirmationResult,
      otp: string,
      extra?: { fullName?: string; referralCode?: string }
    ): Promise<CompleteMobileSignupResult> => {
      if (!db) return { ok: false, error: 'Database unavailable.' };
      const cleanOtp = String(otp || '').replace(/\D/g, '').trim();
      if (cleanOtp.length < 6) {
        const msg = 'कृपया 6 अंकों का सही OTP दर्ज करें।';
        setAuthError({ code: 'auth/invalid-verification-code', message: msg });
        return { ok: false, error: msg };
      }

      try {
        const cred = await confirmationResult.confirm(cleanOtp);
        const user = cred.user;
        const docRef = doc(db, 'candidates', user.uid);
        const snap = await getDoc(docRef);
        const existingData = snap.exists() ? snap.data() : null;
        const cleanName = (extra?.fullName || existingData?.name || user.displayName || 'Agent').trim();
        const email = (user.email || existingData?.email || '').toLowerCase();

        const ensured = await ensureAccountIds(db, {
          uid: user.uid,
          displayName: cleanName,
          email,
          existingCandidateId: existingData?.candidateId,
          existingReferralId: existingData?.referralId,
        });

        const providers = Array.from(new Set([...deriveProviderList(user, existingData?.authProviders), 'phone']));
        const nowIso = new Date().toISOString();

        await setDoc(
          docRef,
          {
            name: cleanName,
            phone: user.phoneNumber || '',
            phoneVerified: true,
            emailVerified: Boolean(user.emailVerified),
            authProvider: derivePrimaryAuthProvider(providers),
            authProviders: providers,
            updatedAt: nowIso,
          },
          { merge: true }
        );

        const incomingRefCode = normalizeReferralCode(extra?.referralCode || getStoredPendingReferralCode());
        if (incomingRefCode && incomingRefCode !== ensured.referralId && incomingRefCode !== ensured.candidateId) {
          await registerCandidateReferralRelationship(db, {
            referredUid: user.uid,
            referredName: cleanName,
            referredEmail: email,
            referredPhone: user.phoneNumber || '',
            referralCode: incomingRefCode,
            registrationCompleted: true,
            profileVerified: false,
            paymentApproved: false,
          }).catch(() => {});
          clearStoredPendingReferralCode();
        }

        setCurrentUser((prev: any) =>
          prev
            ? {
                ...prev,
                ownerName: cleanName,
                phone: user.phoneNumber || '',
                phoneVerified: true,
                authProvider: derivePrimaryAuthProvider(providers),
                authProviders: providers,
                candidateId: ensured.candidateId,
                referralId: ensured.referralId,
              }
            : prev
        );
        setPendingPhoneVerification(false);

        toast({
          title: `Account Activated! (${ensured.candidateId})`,
          description: `मोबाइल वेरिफाई हो गया। आपका Agent ID: ${ensured.candidateId} और Refer ID: ${ensured.referralId}`,
        });

        return { ok: true, candidateId: ensured.candidateId, referralId: ensured.referralId };
      } catch (error: any) {
        const msg = mapPhoneAuthError(error);
        setAuthError({ code: error?.code, message: msg });
        toast({ title: 'OTP Verification Failed', description: msg, variant: 'destructive' });
        return { ok: false, error: msg };
      }
    },
    [db, toast]
  );

  const login = useCallback(
    async (email: string, password: string): Promise<boolean> => {
      setAuthError(null);
      const normalizedEmail = (email || '').trim().toLowerCase();
      activeAuthFlowRef.current = true;
      try {
        const credential = await signInWithEmailAndPassword(auth, normalizedEmail, password);
        await credential.user.getIdToken(true).catch(() => {});

        // Separate Firestore sync so profile/ID sync never falsely reports "wrong password"
        if (db && credential.user) {
          try {
            const docRef = doc(db, 'candidates', credential.user.uid);
            const docSnap = await getDoc(docRef);
            if (!docSnap.exists()) {
              const role: PlatformRole = resolveAuthoritativeRole({
                email: normalizedEmail,
                emailVerified: Boolean(credential.user.emailVerified),
              });
              const displayName = credential.user.displayName || normalizedEmail.split('@')[0];
              let pair = {
                candidateId: buildCleanAgentId(),
                referralId: buildCleanReferId(displayName, normalizedEmail),
              };
              try {
                const allocated = await allocateAtomicAgentAndReferIds(db, credential.user.uid);
                pair = { candidateId: allocated.candidateId, referralId: allocated.referralId };
              } catch {}
              const nowIso = new Date().toISOString();
              await setDoc(
                docRef,
                {
                  uid: credential.user.uid,
                  role,
                  candidateId: pair.candidateId,
                  referralId: pair.referralId,
                  name: displayName,
                  email: normalizedEmail,
                  emailVerified: Boolean(credential.user.emailVerified),
                  authProvider: 'password',
                  authProviders: ['password'],
                  status: 'ACTIVE',
                  walletBalance: 0,
                  totalEarnings: 0,
                  trainingProgress: 0,
                  kycStatus: 'Not Started',
                  createdAt: nowIso,
                  updatedAt: nowIso,
                },
                { merge: true }
              ).catch(() => {});
              await reserveUniqueReferId(db, {
                uid: credential.user.uid,
                displayName,
                email: normalizedEmail,
                candidateId: pair.candidateId,
                preferredCode: pair.referralId,
              }).catch(() => {});
            }
          } catch (syncErr) {
            console.warn('Login profile sync warning:', syncErr);
          }
        }
        await saveBrowserCredentials({
          email: normalizedEmail,
          password,
          name: credential.user.displayName || normalizedEmail.split('@')[0],
        }).catch(() => {});
        toast({ title: 'Login Successful!', description: 'आपका अकाउंट लॉगिन हो गया है।' });
        return true;
      } catch (error: any) {
        const code = error?.code as string | undefined;
        let errorMsg = 'गलत ईमेल या पासवर्ड। कृपया सही जानकारी डालें या नया अकाउंट बनाएं।';
        if (code === 'auth/too-many-requests') {
          errorMsg = 'बहुत अधिक गलत प्रयास हुए हैं। कृपया थोड़ी देर बाद कोशिश करें या Forgot Password से रीसेट करें।';
        } else if (code === 'auth/invalid-email') {
          errorMsg = 'कृपया सही ईमेल पता दर्ज करें।';
        } else if (code === 'auth/user-disabled') {
          errorMsg = 'यह अकाउंट अस्थायी रूप से बंद कर दिया गया है। कृपया एडमिन से संपर्क करें।';
        } else if (code === 'auth/network-request-failed') {
          errorMsg = 'इंटरनेट कनेक्शन कमजोर है। कृपया दोबारा कोशिश करें।';
        }

        setAuthError({ code, message: errorMsg });
        toast({ title: 'Login Failed', description: errorMsg, variant: 'destructive' });
        return false;
      } finally {
        activeAuthFlowRef.current = false;
      }
    },
    [auth, db, toast]
  );

  const resetPassword = useCallback(
    async (email: string): Promise<boolean> => {
      const normalizedEmail = (email || '').trim().toLowerCase();
      if (!normalizedEmail) {
        setAuthError({ code: 'auth/missing-email', message: 'पासवर्ड रीसेट करने के लिए पहले ईमेल पता लिखें।' });
        return false;
      }
      setAuthError(null);
      try {
        await sendPasswordResetEmail(auth, normalizedEmail);
        toast({
          title: 'Reset Link Sent',
          description: `पासवर्ड रीसेट लिंक ${normalizedEmail} पर भेज दिया गया है।`,
        });
        return true;
      } catch (error: any) {
        const code = error?.code as string | undefined;
        const msg =
          code === 'auth/invalid-email'
            ? 'कृपया सही ईमेल पता दर्ज करें।'
            : 'पासवर्ड रीसेट ईमेल नहीं भेजा जा सका। कृपया ईमेल जांचें।';
        setAuthError({ code, message: msg });
        toast({ title: 'Reset Failed', description: msg, variant: 'destructive' });
        return false;
      }
    },
    [auth, toast]
  );

  const sendVerificationEmail = useCallback(async (): Promise<boolean> => {
    const user = auth.currentUser;
    if (!user) return false;
    try {
      await sendEmailVerification(user);
      toast({
        title: 'Verification Email Sent',
        description: `वेरिफिकेशन लिंक ${user.email} पर भेज दिया गया है। इनबॉक्स या स्पैम फ़ोल्डर चेक करें।`,
      });
      return true;
    } catch (error: any) {
      const msg =
        error?.code === 'auth/too-many-requests'
          ? 'कृपया थोड़ी देर प्रतीक्षा करें — वेरिफिकेशन ईमेल पहले ही भेजा जा चुका है।'
          : 'वेरिफिकेशन ईमेल नहीं भेजा जा सका। कृपया थोड़ी देर बाद कोशिश करें।';
      setAuthError({ code: error?.code, message: msg });
      toast({ title: 'Verification Failed', description: msg, variant: 'destructive' });
      return false;
    }
  }, [auth, toast]);

  const refreshSession = useCallback(async (): Promise<boolean> => {
    const user = auth.currentUser;
    if (!user) return false;
    try {
      await user.reload();
      const tokenRes = await user.getIdTokenResult(true);
      const hasAdminClaim = Boolean(tokenRes?.claims?.admin === true);
      const verifiedRole = resolveAuthoritativeRole({
        email: user.email,
        emailVerified: Boolean(user.emailVerified),
        hasAdminClaim,
      });
      setCurrentUser((prev: any) =>
        prev
          ? {
              ...prev,
              role: verifiedRole,
              emailVerified: Boolean(user.emailVerified),
              phone: user.phoneNumber || prev.phone || '',
              phoneVerified: Boolean(user.phoneNumber) || Boolean(prev.phoneVerified),
            }
          : prev
      );
      return isAdminRole(verifiedRole);
    } catch (error) {
      console.error('Failed to refresh session:', error);
      return false;
    }
  }, [auth]);

  const setAdminPassword = useCallback(
    async (newPassword: string): Promise<{ ok: boolean; message: string }> => {
      const user = auth.currentUser;
      if (!user || !user.email) {
        return { ok: false, message: 'Please sign in as Admin first.' };
      }
      if (newPassword.length < 8) {
        return { ok: false, message: 'पासवर्ड कम से कम 8 अक्षरों का होना चाहिए।' };
      }
      try {
        const hasPasswordProvider = user.providerData.some((p) => p.providerId === 'password');
        if (hasPasswordProvider) {
          await updatePassword(user, newPassword);
        } else {
          const cred = EmailAuthProvider.credential(user.email, newPassword);
          await linkWithCredential(user, cred);
        }
        toast({
          title: 'Admin Password Saved!',
          description: 'अब आप अपने Admin Email और इस नए पासवर्ड से कभी भी लॉगिन कर सकते हैं।',
        });
        return { ok: true, message: 'Admin password updated successfully.' };
      } catch (error: any) {
        const code = error?.code as string | undefined;
        let message = 'पासवर्ड सेव नहीं हो सका। कृपया दोबारा प्रयास करें।';
        if (code === 'auth/requires-recent-login') {
          message =
            'सुरक्षा के लिए कृपया एक बार Sign Out करके दोबारा Sign In करें, फिर नया पासवर्ड सेट करें।';
        } else if (code === 'auth/weak-password') {
          message = 'कृपया मजबूत पासवर्ड चुनें (कम से कम 8 अक्षर, अंक और सिंबल)।';
        } else if (code === 'auth/provider-already-linked') {
          try {
            await updatePassword(user, newPassword);
            toast({
              title: 'Admin Password Updated!',
              description: 'आपका नया एडमिन पासवर्ड सफलतापूर्वक अपडेट हो गया है।',
            });
            return { ok: true, message: 'Admin password updated successfully.' };
          } catch {
            message = 'कृपया दोबारा लॉगिन करके पासवर्ड अपडेट करें।';
          }
        }
        toast({ title: 'Password Update Failed', description: message, variant: 'destructive' });
        return { ok: false, message };
      }
    },
    [auth, toast]
  );

  const signInWithGoogle = useCallback(
    async (options?: { requireAdmin?: boolean; referralCode?: string }): Promise<boolean> => {
      const provider = new GoogleAuthProvider();
      provider.setCustomParameters({ prompt: 'select_account' });
      setDomainError(null);
      setAuthError(null);
      setPendingPhoneVerification(false);

      try {
        const result = await signInWithPopup(auth, provider);
        const user = result.user;
        const signedEmail = (user.email || '').trim().toLowerCase();

        if (options?.requireAdmin && !isAdminEmail(signedEmail)) {
          await signOut(auth).catch(() => {});
          setCurrentUser(null);
          const deniedMsg =
            'एक्सेस अस्वीकृत! केवल अधिकृत एडमिन अकाउंट ही एडमिन पैनल ओपन कर सकता है।';
          setAuthError({ code: 'auth/admin-denied', message: deniedMsg });
          toast({ title: 'Admin Access Denied', description: deniedMsg, variant: 'destructive' });
          return false;
        }

        let isNewAccount = false;
        let createdCandidateId = '';
        let createdReferralId = '';
        let resolvedName = user.displayName || signedEmail.split('@')[0] || 'Agent';

        let hasAdminClaim = false;
        try {
          const tokenRes = await user.getIdTokenResult();
          hasAdminClaim = Boolean(tokenRes?.claims?.admin === true);
        } catch {
          hasAdminClaim = false;
        }

        const role: PlatformRole = resolveAuthoritativeRole({
          email: signedEmail,
          emailVerified: Boolean(user.emailVerified),
          hasAdminClaim,
        });

        if (db && user) {
          const docRef = doc(db, 'candidates', user.uid);
          const docSnap = await getDoc(docRef);
          const existingData = docSnap.exists() ? docSnap.data() : null;
          isNewAccount = !existingData;
          resolvedName = existingData?.name || resolvedName;

          const ensured = await ensureAccountIds(db, {
            uid: user.uid,
            displayName: resolvedName,
            email: signedEmail,
            existingCandidateId: existingData?.candidateId,
            existingReferralId: existingData?.referralId,
          });
          createdCandidateId = ensured.candidateId;
          createdReferralId = ensured.referralId;

          const nowIso = new Date().toISOString();
          const providers = deriveProviderList(user, existingData?.authProviders || ['google.com']);

          await setDoc(
            docRef,
            {
              uid: user.uid,
              ...(existingData ? {} : { role }),
              name: resolvedName,
              email: signedEmail,
              emailVerified: Boolean(user.emailVerified),
              phone: user.phoneNumber || existingData?.phone || '',
              phoneVerified: Boolean(user.phoneNumber) || Boolean(existingData?.phoneVerified && existingData?.phone),
              authProvider: derivePrimaryAuthProvider(providers),
              authProviders: providers,
              ...(existingData?.candidateId ? {} : { candidateId: createdCandidateId }),
              ...(existingData?.referralId ? {} : { referralId: createdReferralId }),
              ...(existingData ? {} : { status: 'ACTIVE', kycStatus: 'Not Started', walletBalance: 0, totalEarnings: 0, trainingProgress: 0, createdAt: nowIso }),
              updatedAt: nowIso,
            },
            { merge: true }
          ).catch((err) => {
            console.warn('Google sign-in profile sync warning:', err);
          });

          const googleRefCode = normalizeReferralCode(options?.referralCode || getStoredPendingReferralCode());
          if (isNewAccount && googleRefCode && googleRefCode !== createdReferralId && googleRefCode !== createdCandidateId) {
            await registerCandidateReferralRelationship(db, {
              referredUid: user.uid,
              referredName: resolvedName,
              referredEmail: signedEmail,
              referredPhone: user.phoneNumber || '',
              referralCode: googleRefCode,
              registrationCompleted: true,
              profileVerified: false,
              paymentApproved: false,
            }).catch(() => {});
            clearStoredPendingReferralCode();
          }

          setCurrentUser({
            uid: user.uid,
            id: user.uid,
            role,
            emailVerified: Boolean(user.emailVerified),
            phone: user.phoneNumber || existingData?.phone || '',
            phoneVerified: Boolean(user.phoneNumber) || Boolean(existingData?.phoneVerified && existingData?.phone),
            authProvider: derivePrimaryAuthProvider(providers),
            authProviders: providers,
            ownerName: resolvedName,
            businessName: existingData?.businessName || '',
            email: signedEmail,
            status: existingData?.status || 'ACTIVE',
            kycStatus: existingData?.kycStatus || 'Not Started',
            permissions: existingData?.permissions || {
              canRefer: true,
              canWithdraw: true,
              canAddVendors: true,
            },
            createdAt: existingData?.createdAt || nowIso,
            myVendorId: user.uid,
            referralId: createdReferralId,
            candidateId: createdCandidateId,
          });
        }

        toast({
          title: isNewAccount
            ? `Account Created! (${createdCandidateId || 'Active'})`
            : 'Signed In with Google',
          description: isNewAccount
            ? `आपका Google अकाउंट सीधे बन गया है! Agent ID: ${createdCandidateId} • Refer ID: ${createdReferralId}`
            : `Welcome, ${resolvedName}`,
        });
        return true;
      } catch (error: any) {
        const code = error?.code as string | undefined;
        if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
          return false;
        }
        if (code === 'auth/unauthorized-domain') {
          const currentDomain = typeof window !== 'undefined' ? window.location.hostname : 'this domain';
          setDomainError(currentDomain);
          const msg =
            'इस डोमेन पर Google पॉपअप की जगह Mobile OTP या Email और Password लॉगिन इस्तेमाल करें।';
          setAuthError({ code, message: msg });
          toast({ title: 'Use Mobile OTP or Email Login', description: msg, variant: 'destructive' });
        } else if (code === 'auth/account-exists-with-different-credential') {
          const msg =
            'यह Gmail पहले से किसी अन्य साइन-इन तरीके से जुड़ा है। कृपया अपने पहले वाले लॉगिन मेथड से Sign In करें।';
          setAuthError({ code, message: msg });
          toast({ title: 'Account Already Exists', description: msg, variant: 'destructive' });
        } else {
          setAuthError({ code, message: 'Google sign-in failed. Please try Mobile OTP or Email sign-in.' });
          toast({
            title: 'Google Sign-In Failed',
            description: 'Please try Mobile OTP or Email & Password sign-in.',
            variant: 'destructive',
          });
        }
        return false;
      }
    },
    [auth, db, toast]
  );

  const logout = useCallback(
    async (redirectTo: string | null | unknown = '/login') => {
      try {
        if (typeof window !== 'undefined') {
          sessionStorage.removeItem(SETTINGS_UNLOCKED_KEY);
        }
        clearRecaptcha();
        setPendingPhoneVerification(false);
        if (auth.currentUser) {
          await signOut(auth);
        }
        setCurrentUser(null);
        setAuthError(null);
        const targetPath =
          redirectTo === null
            ? null
            : typeof redirectTo === 'string' && redirectTo.trim().length > 0
              ? redirectTo.trim()
              : '/login';
        if (targetPath) {
          router.push(targetPath);
        }
      } catch (error) {
        console.error('Logout error:', error);
        toast({ title: 'Logout Failed', variant: 'destructive' });
      }
    },
    [auth, clearRecaptcha, router, toast]
  );

  const updateCurrentUser = useCallback(
    (updatedData: Partial<any>, showToast: boolean = true) => {
      if (!currentUser?.uid) return;

      if (updatedData.password && auth.currentUser) {
        updatePassword(auth.currentUser, updatedData.password).catch((error) => {
          console.error('Error updating password:', error);
          toast({
            title: 'Password Update Failed',
            description: error.message || 'Could not update password.',
            variant: 'destructive',
          });
        });
      }

      // Never allow client-side role/permission/permanent-id tampering
      const {
        password: _ignoredPass,
        role: _ignoredRole,
        permissions: _ignoredPermissions,
        ...rest
      } = updatedData;
      const finalUser = { ...currentUser, ...rest };
      setCurrentUser(finalUser);

      if (db && auth.currentUser) {
        setDoc(doc(db, 'candidates', currentUser.uid), { ...rest }, { merge: true }).catch((error) => {
          console.error('Error updating candidate profile:', error);
          toast({ title: 'Sync Error', description: 'Could not save user data.', variant: 'destructive' });
        });
      }

      if (showToast) toast({ title: 'Profile Updated' });
    },
    [currentUser, auth, db, toast]
  );

  return (
    <AuthContext.Provider
      value={{
        currentUser,
        loading,
        pendingPhoneVerification,
        setPendingPhoneVerification,
        login,
        signup,
        signInWithGoogle,
        startGoogleAgentSignup,
        sendPhoneOtp,
        verifyPhoneOtpForLogin,
        verifyPhoneOtpForSignup,
        completeMobileOtpSignup,
        sendLinkPhoneOtp,
        confirmLinkPhoneOtp,
        resetPassword,
        sendVerificationEmail,
        refreshSession,
        setAdminPassword,
        logout,
        updateCurrentUser,
        domainError,
        authError,
        clearAuthError,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

'use client';

import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { Card, CardDescription, CardTitle } from '@/components/ui/card';
import {
  Loader2,
  Smartphone,
  ShieldCheck,
  Mail,
  KeyRound,
  User,
  AlertCircle,
  UserPlus,
  Gift,
  CheckCircle2,
  Lock,
  MessageSquareCode,
  RefreshCw,
} from 'lucide-react';
import Link from 'next/link';
import { useVendorAuth } from '@/hooks/useVendorAuth';
import { isAdminEmail, isAdminRole } from '@/lib/rbac';
import { useRouter } from 'next/navigation';
import { useState, useEffect, useCallback } from 'react';
import type { ConfirmationResult } from 'firebase/auth';
import {
  getStoredPendingReferralCode,
  normalizeReferralCode,
  storePendingReferralCode,
} from '@/lib/referral-system';
import { auth, db } from '@/lib/firebase';
import { BrandLogo } from '@/components/BrandLogo';
import { PolicyConsentCheckboxes } from '@/components/legal/PolicyConsentCheckboxes';
import { LegalPolicyRecord, recordPolicyAcceptances } from '@/lib/legal-policies';

const RECAPTCHA_CONTAINER_ID = 'signup-recaptcha-container';

const signupSchema = z
  .object({
    ownerName: z.string().min(2, 'कृपया अपना पूरा नाम लिखें।'),
    phone: z.string().regex(/^\+?[0-9\s-]{10,15}$/, 'कृपया सही 10 अंकों का मोबाइल नंबर डालें।'),
    email: z.string().email('कृपया सही ईमेल पता दर्ज करें।'),
    password: z.string().min(6, 'पासवर्ड कम से कम 6 अक्षरों का होना चाहिए।'),
    confirmPassword: z.string().min(6, 'कृपया पासवर्ड की पुष्टि करें।'),
    referralCode: z.string().max(64).optional(),
  })
  .refine((vals) => vals.password === vals.confirmPassword, {
    path: ['confirmPassword'],
    message: 'पासवर्ड और कन्फर्म पासवर्ड मेल नहीं खा रहे हैं।',
  });

type SignupFormValues = z.infer<typeof signupSchema>;

function GoogleIcon() {
  return (
    <svg className="h-5 w-5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.49 12.27c0-.79-.07-1.55-.2-2.27H12v4.3h6.45a5.52 5.52 0 0 1-2.39 3.62v3h3.87c2.26-2.08 3.56-5.15 3.56-8.65z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.96-1.07 7.95-2.91l-3.87-3c-1.07.72-2.45 1.14-4.08 1.14-3.14 0-5.8-2.12-6.75-4.97H1.25v3.1A12 12 0 0 0 12 24z"
      />
      <path
        fill="#FBBC05"
        d="M5.25 14.26A7.2 7.2 0 0 1 4.87 12c0-.79.14-1.56.38-2.26v-3.1H1.25A12 12 0 0 0 0 12c0 1.94.46 3.77 1.25 5.36l4-3.1z"
      />
      <path
        fill="#EA4335"
        d="M12 4.77c1.76 0 3.35.61 4.6 1.8l3.45-3.45C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.25 6.64l4 3.1c.95-2.85 3.61-4.97 6.75-4.97z"
      />
    </svg>
  );
}

export default function SignupPage() {
  const {
    signup,
    startGoogleAgentSignup,
    sendPhoneOtp,
    verifyPhoneOtpForSignup,
    completeMobileOtpSignup,
    pendingPhoneVerification,
    currentUser,
    loading,
    authError,
    clearAuthError,
  } = useVendorAuth();

  const router = useRouter();

  // Direct 1-Click Google (Gmail) Account Creation state
  const [googleBusy, setGoogleBusy] = useState(false);

  // Mobile OTP Registration Flow State
  const [mobileOtpConfirmation, setMobileOtpConfirmation] = useState<ConfirmationResult | null>(null);
  const [mobileOtpSentTo, setMobileOtpSentTo] = useState<string>('');
  const [mobileOtpCode, setMobileOtpCode] = useState<string>('');
  const [sendingMobileOtp, setSendingMobileOtp] = useState(false);
  const [verifyingMobileOtp, setVerifyingMobileOtp] = useState(false);
  const [mobileOtpVerified, setMobileOtpVerified] = useState(false);
  const [verifiedPhoneNumber, setVerifiedPhoneNumber] = useState<string>('');
  const [resendCooldown, setResendCooldown] = useState(0);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [policyConsent, setPolicyConsent] = useState<{
    allAccepted: boolean;
    acceptedPolicies: LegalPolicyRecord[];
  }>({ allAccepted: false, acceptedPolicies: [] });
  const [showConsentError, setShowConsentError] = useState(false);

  const handleConsentChange = useCallback(
    (state: { allAccepted: boolean; acceptedPolicies: LegalPolicyRecord[] }) => {
      setPolicyConsent(state);
      if (state.allAccepted) setShowConsentError(false);
    },
    []
  );

  const persistRegistrationConsent = async (fallbackName?: string, fallbackEmail?: string) => {
    const uid = auth.currentUser?.uid;
    if (!uid || policyConsent.acceptedPolicies.length === 0) return;
    await recordPolicyAcceptances(db, {
      userId: uid,
      userEmail: auth.currentUser?.email || fallbackEmail || '',
      userName: auth.currentUser?.displayName || fallbackName || '',
      userRole: 'agent',
      policies: policyConsent.acceptedPolicies,
      context: 'registration',
    }).catch(() => {});
  };

  const [referrerStatus, setReferrerStatus] = useState<{
    checking: boolean;
    valid: boolean;
    agentName?: string;
    error?: string;
  }>({ checking: false, valid: false });

  useEffect(() => {
    clearAuthError();
    return () => {
      clearAuthError();
    };
  }, [clearAuthError]);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const t = setInterval(() => {
      setResendCooldown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(t);
  }, [resendCooldown]);

  // Redirect authenticated users ONLY when they are NOT in the middle of completing OTP signup steps
  useEffect(() => {
    if (!loading && currentUser && !pendingPhoneVerification && !mobileOtpVerified) {
      const dest = isAdminRole(currentUser.role) ? '/admin/dashboard' : '/candidate/dashboard';
      router.replace(dest);
    }
  }, [currentUser, loading, pendingPhoneVerification, mobileOtpVerified, router]);

  const form = useForm<SignupFormValues>({
    resolver: zodResolver(signupSchema),
    defaultValues: {
      ownerName: '',
      phone: '',
      email: '',
      password: '',
      confirmPassword: '',
      referralCode: '',
    },
  });

  // Auto-capture ?ref=DG-REF-100001 / ?ref=JCP10001 from referral link or stored referral
  useEffect(() => {
    const captured = getStoredPendingReferralCode();
    if (captured) {
      form.setValue('referralCode', captured);
    }
  }, [form]);

  const watchedReferral = form.watch('referralCode') || '';
  const watchedPhone = form.watch('phone') || '';
  const enteredEmail = form.watch('email') || '';

  useEffect(() => {
    const clean = normalizeReferralCode(watchedReferral);
    if (!clean || clean.length < 4) {
      setReferrerStatus({ checking: false, valid: false });
      return;
    }

    let cancelled = false;
    const timer = setTimeout(async () => {
      setReferrerStatus({ checking: true, valid: false });
      try {
        const res = await fetch(`/api/referrals/verify?code=${encodeURIComponent(clean)}`);
        const json = await res.json().catch(() => ({}));
        if (cancelled) return;
        if (res.ok && json.valid) {
          storePendingReferralCode(clean);
          setReferrerStatus({
            checking: false,
            valid: true,
            agentName: json.agentName || 'Verified Partner',
          });
        } else {
          setReferrerStatus({
            checking: false,
            valid: false,
            error: json.error || 'Referral ID not found.',
          });
        }
      } catch {
        if (!cancelled) {
          setReferrerStatus({ checking: false, valid: false });
        }
      }
    }, 350);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [watchedReferral]);

  // =========================================================================
  // OPTION A: 1-CLICK DIRECT ACCOUNT CREATION WITH GOOGLE (GMAIL)
  // =========================================================================
  const handleContinueWithGoogle = async () => {
    clearAuthError();
    setLocalError(null);
    if (!policyConsent.allAccepted) {
      setShowConsentError(true);
      setLocalError('कृपया अकाउंट बनाने से पहले नीचे दिए गए सभी कानूनी पॉलिसी चेकबॉक्स पर टिक करें।');
      return;
    }
    setGoogleBusy(true);
    const cleanRef = normalizeReferralCode(form.getValues('referralCode'));
    const res = await startGoogleAgentSignup(cleanRef);
    setGoogleBusy(false);

    if (!res.ok) return;

    await persistRegistrationConsent();
    router.replace(res.isAdmin ? '/admin/dashboard' : '/candidate/dashboard');
  };

  // =========================================================================
  // OPTION B: REGISTER WITH MOBILE NUMBER + MANDATORY OTP
  // =========================================================================
  const handleSendMobileOtp = async () => {
    clearAuthError();
    setLocalError(null);
    const phoneValid = await form.trigger('phone');
    if (!phoneValid) return;

    setSendingMobileOtp(true);
    const res = await sendPhoneOtp(form.getValues('phone'), RECAPTCHA_CONTAINER_ID);
    setSendingMobileOtp(false);

    if (res.ok && res.confirmationResult) {
      setMobileOtpConfirmation(res.confirmationResult);
      setMobileOtpSentTo(res.formattedPhone || form.getValues('phone'));
      setMobileOtpCode('');
      setResendCooldown(45);
    }
  };

  const handleVerifyMobileOtp = async () => {
    clearAuthError();
    setLocalError(null);
    if (!mobileOtpConfirmation) {
      setLocalError('कृपया पहले "Send OTP" बटन पर क्लिक करें।');
      return;
    }
    if (mobileOtpCode.replace(/\D/g, '').length < 6) {
      setLocalError('कृपया SMS में आया 6 अंकों का OTP दर्ज करें।');
      return;
    }

    setVerifyingMobileOtp(true);
    const res = await verifyPhoneOtpForSignup(mobileOtpConfirmation, mobileOtpCode);
    setVerifyingMobileOtp(false);

    if (res.ok) {
      if (res.alreadyRegistered) {
        router.replace('/candidate/dashboard');
        return;
      }
      setMobileOtpVerified(true);
      setVerifiedPhoneNumber(res.phone || mobileOtpSentTo);
      setMobileOtpConfirmation(null);
    }
  };

  const onSubmitMobileSignup = async (data: SignupFormValues) => {
    clearAuthError();
    setLocalError(null);

    if (!policyConsent.allAccepted) {
      setShowConsentError(true);
      setLocalError('कृपया रजिस्ट्रेशन पूरा करने से पहले सभी कानूनी पॉलिसी चेकबॉक्स पर टिक करें।');
      return;
    }

    if (isAdminEmail(data.email)) {
      form.setError('email', {
        type: 'manual',
        message: 'यह ईमेल रिज़र्व्ड है। कृपया अपना सामान्य एजेंट ईमेल इस्तेमाल करें।',
      });
      return;
    }

    const cleanRef = normalizeReferralCode(data.referralCode);
    if (cleanRef && referrerStatus.error && !referrerStatus.valid) {
      form.setError('referralCode', {
        type: 'manual',
        message: referrerStatus.error,
      });
      return;
    }

    setIsSubmitting(true);
    if (mobileOtpVerified) {
      const result = await completeMobileOtpSignup({
        fullName: data.ownerName,
        email: data.email,
        password: data.password,
        phone: verifiedPhoneNumber || data.phone,
        referralCode: cleanRef,
      });
      setIsSubmitting(false);

      if (result.ok) {
        await persistRegistrationConsent(data.ownerName, data.email);
        setMobileOtpVerified(false);
        router.replace('/candidate/dashboard');
      }
      return;
    }

    const ok = await signup({
      ownerName: data.ownerName,
      phone: data.phone,
      email: data.email,
      password: data.password,
      referralCode: cleanRef,
    });
    setIsSubmitting(false);

    if (ok) {
      await persistRegistrationConsent(data.ownerName, data.email);
      router.replace('/candidate/dashboard');
    }
  };

  if (loading) {
    return (
      <div className="flex justify-center items-center h-screen bg-gradient-to-br from-sky-50 via-white to-indigo-50">
        <Loader2 className="animate-spin h-10 w-10 text-indigo-600" />
      </div>
    );
  }

  return (
    <div className="flex items-center justify-center min-h-[100dvh] bg-gradient-to-br from-sky-50 via-white to-indigo-50/70 p-4 py-8 sm:py-10">
      {/* Persistent Invisible reCAPTCHA container for Firebase Phone Auth */}
      <div id={RECAPTCHA_CONTAINER_ID} />

      <Card className="w-full max-w-5xl box-3d-global rounded-[32px] lg:rounded-[44px] overflow-hidden bg-white animate-in fade-in zoom-in-95 duration-500">
        <div className="grid lg:grid-cols-5 h-full">
          {/* LEFT BRAND & AUTO-GENERATED ID PREVIEW PANEL */}
          <div className="lg:col-span-2 bg-gradient-to-br from-sky-100 via-blue-50 to-indigo-100 border-b-2 lg:border-b-0 lg:border-r-2 border-sky-200 p-6 sm:p-8 lg:p-10 flex flex-col justify-between text-slate-900 relative overflow-hidden gap-6">
            <div className="relative z-10 space-y-5">
              <Link href="/" className="inline-block" aria-label="Dukaango Job Hub">
                <BrandLogo variant="full" imageClassName="h-11 w-auto" />
              </Link>
              <div className="space-y-2">
                <h1 className="text-3xl sm:text-4xl font-black tracking-tight leading-tight text-slate-900">
                  Create Your Agent Account
                </h1>
                <p className="text-slate-700 text-sm font-bold leading-relaxed">
                  अपना अकाउंट बनाएं — आपका यूनिक Refer ID और Agent ID अपने-आप तैयार हो जाएगा।
                </p>
              </div>

              {/* Exact Auto-Generated Refer ID Preview Card */}
              <div className="rounded-3xl bg-white/95 border-2 border-sky-200 p-5 shadow-md space-y-2.5">
                <p className="text-[11px] font-black uppercase tracking-widest text-sky-700">
                  Auto-Generated Refer ID Preview
                </p>
                <div className="flex items-baseline justify-between gap-2 flex-wrap">
                  <p className="text-2xl sm:text-3xl font-mono font-black tracking-[0.14em] text-indigo-700">
                    DG-AGT-••••
                  </p>
                  <span className="text-[11px] font-mono font-black text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 rounded-lg">
                    DG-REF-••••
                  </span>
                </div>
                <p className="text-xs font-semibold text-slate-600 leading-relaxed">
                  अकाउंट बनते ही आपका यूनिक Refer ID और Agent ID आपके प्रोफाइल और डैशबोर्ड पर लाइव हो जाएगा।
                </p>
              </div>
            </div>

            <div className="relative z-10 space-y-2.5">
              <div className="p-3.5 bg-white/90 rounded-2xl border-2 border-emerald-200 shadow-sm flex items-center gap-3 text-emerald-800">
                <ShieldCheck className="h-5 w-5 shrink-0 text-emerald-600" />
                <span className="text-xs font-black tracking-wide">
                  1-Click Direct Google (Gmail) Account Creation
                </span>
              </div>
              <div className="p-3.5 bg-white/85 rounded-2xl border border-indigo-200 flex items-center gap-3 text-indigo-900">
                <Lock className="h-4 w-4 shrink-0 text-indigo-600" />
                <span className="text-[11px] font-bold">
                  Collision-Free Permanent Agent ID &amp; Refer ID
                </span>
              </div>
            </div>
          </div>

          {/* RIGHT FORM PANEL */}
          <div className="lg:col-span-3 p-6 sm:p-8 lg:p-10 space-y-6">
              <>
                <div className="space-y-1.5">
                  <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-50 text-emerald-700 text-[11px] font-black uppercase tracking-wider">
                    <UserPlus className="h-3.5 w-3.5" /> Agent Registration
                  </div>
                  <CardTitle className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">
                    Create Your Agent Account
                  </CardTitle>
                  <CardDescription className="text-xs sm:text-sm font-bold text-slate-600">
                    अपना Google (Gmail) सेलेक्ट करके सीधे 1-क्लिक में अकाउंट बनाएं, या नीचे फॉर्म भरें
                  </CardDescription>
                </div>

                {(authError || localError) && (
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-red-200 bg-red-50 p-4 text-red-700">
                    <div className="flex items-start gap-3">
                      <AlertCircle className="h-5 w-5 shrink-0 mt-0.5 text-red-600" />
                      <p className="text-xs font-bold leading-relaxed">{localError || authError?.message}</p>
                    </div>
                    {(authError?.code === 'auth/email-already-in-use' ||
                      authError?.code === 'auth/account-exists-with-different-credential') && (
                      <Button
                        asChild
                        size="sm"
                        variant="outline"
                        className="shrink-0 border-red-300 bg-white text-red-700 hover:bg-red-100 font-black uppercase text-[10px] tracking-widest rounded-xl"
                      >
                        <Link href={enteredEmail ? `/login?email=${encodeURIComponent(enteredEmail)}` : '/login'}>
                          Sign In
                        </Link>
                      </Button>
                    )}
                  </div>
                )}

                {/* OPTION A: 1-CLICK DIRECT ACCOUNT CREATION WITH GOOGLE (GMAIL) */}
                <div className="rounded-3xl bg-gradient-to-br from-indigo-50/80 via-white to-sky-50/80 border-2 border-indigo-200 p-4 sm:p-5 space-y-3 shadow-sm">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-black uppercase tracking-wider text-indigo-700">
                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" /> Instant Gmail Account Create
                    </span>
                    {referrerStatus.valid && (
                      <span className="inline-flex items-center gap-1 text-[11px] font-black text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 rounded-lg">
                        <Gift className="h-3 w-3" /> Ref: {normalizeReferralCode(watchedReferral)}
                      </span>
                    )}
                  </div>
                  <Button
                    type="button"
                    disabled={googleBusy || isSubmitting}
                    onClick={handleContinueWithGoogle}
                    className="w-full h-14 rounded-2xl bg-white hover:bg-indigo-50 border-2 border-indigo-400 hover:border-indigo-600 text-slate-900 font-black text-sm sm:text-base shadow-md flex items-center justify-center gap-3 transition-all cursor-pointer"
                  >
                    {googleBusy ? <Loader2 className="h-5 w-5 animate-spin text-indigo-600" /> : <GoogleIcon />}
                    <span>Create Account with Google (Gmail)</span>
                  </Button>
                  <p className="text-[11px] font-bold text-slate-600 text-center">
                    बस अपना Gmail सेलेक्ट करें — आपका अकाउंट, Agent ID और Refer ID सीधे तैयार हो जाएगा!
                  </p>
                </div>

                {/* DIVIDER */}
                <div className="relative flex items-center py-1">
                  <div className="flex-grow border-t-2 border-slate-200" />
                  <span className="shrink-0 mx-3 text-[11px] font-black uppercase tracking-widest text-slate-500 bg-white px-2">
                    OR REGISTER WITH EMAIL / MOBILE
                  </span>
                  <div className="flex-grow border-t-2 border-slate-200" />
                </div>

                {/* OPTION B: REGISTER WITH MOBILE NUMBER + MANDATORY OTP */}
                <Form {...form}>
                  <form onSubmit={form.handleSubmit(onSubmitMobileSignup)} className="space-y-4">
                    <FormField
                      control={form.control}
                      name="ownerName"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel className="text-xs font-black uppercase text-slate-700 ml-1">
                            Full Name (पूरा नाम) *
                          </FormLabel>
                          <FormControl>
                            <div className="relative">
                              <User className="absolute left-4 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                              <Input
                                placeholder="आपका पूरा नाम"
                                {...field}
                                className="h-12 pl-11 rounded-2xl bg-white border-2 border-slate-200 font-bold text-slate-900"
                              />
                            </div>
                          </FormControl>
                          <FormMessage className="text-xs font-bold" />
                        </FormItem>
                      )}
                    />

                    {/* MOBILE NUMBER + SEND OTP + OTP VERIFICATION SCREEN */}
                    <FormField
                      control={form.control}
                      name="phone"
                      render={({ field }) => (
                        <FormItem>
                          <div className="flex items-center justify-between px-1">
                            <FormLabel className="text-xs font-black uppercase text-slate-700">
                              Mobile Number (मोबाइल नंबर) *
                            </FormLabel>
                            {mobileOtpVerified && (
                              <span className="inline-flex items-center gap-1 text-[11px] font-black text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 rounded-lg">
                                <CheckCircle2 className="h-3.5 w-3.5" /> OTP Verified ({verifiedPhoneNumber})
                              </span>
                            )}
                          </div>
                          <FormControl>
                            <div className="flex flex-col sm:flex-row gap-2">
                              <div className="relative flex-1">
                                <Smartphone className="absolute left-4 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                                <Input
                                  placeholder="10 digit mobile number (e.g. 9876543210)"
                                  {...field}
                                  disabled={mobileOtpVerified}
                                  className="h-12 pl-11 rounded-2xl bg-white border-2 border-slate-200 font-bold text-slate-900"
                                />
                              </div>
                              {!mobileOtpVerified && (
                                <Button
                                  type="button"
                                  onClick={handleSendMobileOtp}
                                  disabled={
                                    sendingMobileOtp ||
                                    !watchedPhone.trim() ||
                                    (Boolean(mobileOtpConfirmation) && resendCooldown > 0)
                                  }
                                  className="h-12 px-5 rounded-2xl bg-sky-600 hover:bg-sky-700 text-white font-black text-xs uppercase tracking-wider shrink-0"
                                >
                                  {sendingMobileOtp ? (
                                    <Loader2 className="h-4 w-4 animate-spin" />
                                  ) : mobileOtpConfirmation ? (
                                    resendCooldown > 0 ? (
                                      `Resend (${resendCooldown}s)`
                                    ) : (
                                      <span className="inline-flex items-center gap-1">
                                        <RefreshCw className="h-3.5 w-3.5" /> Resend OTP
                                      </span>
                                    )
                                  ) : (
                                    'Send OTP'
                                  )}
                                </Button>
                              )}
                            </div>
                          </FormControl>
                          <FormMessage className="text-xs font-bold" />
                        </FormItem>
                      )}
                    />

                    {/* INLINE OTP VERIFICATION SCREEN */}
                    {mobileOtpConfirmation && !mobileOtpVerified && (
                      <div className="rounded-2xl bg-indigo-50/80 border-2 border-indigo-200 p-4 space-y-3 animate-in fade-in duration-300">
                        <div className="flex items-center justify-between flex-wrap gap-2">
                          <p className="text-xs font-black text-indigo-900">
                            OTP Verification • Sent to {mobileOtpSentTo}
                          </p>
                          <span className="text-[11px] font-bold text-indigo-700">6-Digit SMS Code</span>
                        </div>
                        <div className="flex flex-col sm:flex-row gap-2.5">
                          <div className="relative flex-1">
                            <MessageSquareCode className="absolute left-4 top-1/2 -translate-y-1/2 h-4 w-4 text-indigo-500" />
                            <Input
                              value={mobileOtpCode}
                              onChange={(e) => setMobileOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                              inputMode="numeric"
                              maxLength={6}
                              placeholder="Enter 6-digit OTP"
                              className="h-12 pl-11 rounded-xl bg-white border-2 border-indigo-300 font-mono font-black text-base tracking-[0.3em] text-slate-900"
                            />
                          </div>
                          <Button
                            type="button"
                            onClick={handleVerifyMobileOtp}
                            disabled={verifyingMobileOtp || mobileOtpCode.length < 6}
                            className="h-12 px-6 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-black text-xs uppercase tracking-wider shrink-0"
                          >
                            {verifyingMobileOtp ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Verify OTP'}
                          </Button>
                        </div>
                      </div>
                    )}

                    <FormField
                      control={form.control}
                      name="email"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel className="text-xs font-black uppercase text-slate-700 ml-1">
                            Email Address (ईमेल) *
                          </FormLabel>
                          <FormControl>
                            <div className="relative">
                              <Mail className="absolute left-4 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                              <Input
                                type="email"
                                autoComplete="email"
                                placeholder="name@example.com"
                                {...field}
                                className="h-12 pl-11 rounded-2xl bg-white border-2 border-slate-200 font-bold text-slate-900"
                              />
                            </div>
                          </FormControl>
                          <FormMessage className="text-xs font-bold" />
                        </FormItem>
                      )}
                    />

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <FormField
                        control={form.control}
                        name="password"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel className="text-xs font-black uppercase text-slate-700 ml-1">
                              Password (पासवर्ड) *
                            </FormLabel>
                            <FormControl>
                              <div className="relative">
                                <KeyRound className="absolute left-4 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                                <Input
                                  type="password"
                                  autoComplete="new-password"
                                  placeholder="Min 6 characters"
                                  {...field}
                                  className="h-12 pl-11 rounded-2xl bg-white border-2 border-slate-200 font-bold text-slate-900"
                                />
                              </div>
                            </FormControl>
                            <FormMessage className="text-xs font-bold" />
                          </FormItem>
                        )}
                      />

                      <FormField
                        control={form.control}
                        name="confirmPassword"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel className="text-xs font-black uppercase text-slate-700 ml-1">
                              Confirm Password *
                            </FormLabel>
                            <FormControl>
                              <div className="relative">
                                <KeyRound className="absolute left-4 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                                <Input
                                  type="password"
                                  autoComplete="new-password"
                                  placeholder="Re-enter password"
                                  {...field}
                                  className="h-12 pl-11 rounded-2xl bg-white border-2 border-slate-200 font-bold text-slate-900"
                                />
                              </div>
                            </FormControl>
                            <FormMessage className="text-xs font-bold" />
                          </FormItem>
                        )}
                      />
                    </div>

                    <FormField
                      control={form.control}
                      name="referralCode"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel className="text-xs font-black uppercase text-indigo-700 ml-1">
                            Referral ID (Optional • e.g. DG-REF-100001)
                          </FormLabel>
                          <FormControl>
                            <div className="relative">
                              <Gift className="absolute left-4 top-1/2 -translate-y-1/2 h-4 w-4 text-indigo-500" />
                              <Input
                                placeholder="DG-REF-100001"
                                {...field}
                                onChange={(e) => field.onChange(normalizeReferralCode(e.target.value))}
                                className="h-12 pl-11 rounded-2xl bg-indigo-50/40 border-2 border-indigo-200 font-mono font-black uppercase text-slate-900"
                              />
                            </div>
                          </FormControl>
                          {referrerStatus.checking && (
                            <p className="text-[11px] font-bold text-sky-700">Verifying referral ID...</p>
                          )}
                          {referrerStatus.valid && (
                            <p className="text-[11px] font-black text-emerald-700 flex items-center gap-1">
                              <CheckCircle2 className="h-3.5 w-3.5" /> Referred by: {referrerStatus.agentName}
                            </p>
                          )}
                          {!referrerStatus.checking && referrerStatus.error && (
                            <p className="text-[11px] font-bold text-rose-600">{referrerStatus.error}</p>
                          )}
                          <FormMessage className="text-xs font-bold" />
                        </FormItem>
                      )}
                    />

                    {/* Mandatory Legal Policy Consent Checkboxes (Separate, Never Pre-Checked) */}
                    <PolicyConsentCheckboxes
                      context="registration"
                      onChange={handleConsentChange}
                      showError={showConsentError}
                    />

                    <Button
                      type="submit"
                      className="w-full bg-indigo-600 hover:bg-indigo-700 disabled:bg-slate-300 text-white h-14 font-black uppercase text-sm tracking-widest shadow-xl rounded-2xl transition-all"
                      disabled={isSubmitting || googleBusy || !policyConsent.allAccepted}
                    >
                      {isSubmitting ? (
                        <Loader2 className="animate-spin h-5 w-5" />
                      ) : (
                        'Create Account'
                      )}
                    </Button>
                  </form>
                </Form>

                <div className="text-center pt-3 border-t border-slate-100 space-y-2">
                  <p className="text-xs font-bold text-slate-600">
                    पहले से अकाउंट है?{' '}
                    <Link href="/login" className="text-indigo-600 font-black hover:underline">
                      Sign In (लॉगिन करें)
                    </Link>
                  </p>
                  <p className="text-xs font-bold text-slate-500">
                    <Link href="/" className="hover:text-slate-900 hover:underline">
                      ← होम पेज पर वापस जाएं
                    </Link>
                  </p>
                </div>
              </>
          </div>
        </div>
      </Card>
    </div>
  );
}

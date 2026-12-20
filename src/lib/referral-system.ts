import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  runTransaction,
  setDoc,
  where,
  type Firestore,
} from 'firebase/firestore';

export interface ReferralCommissionConfig {
  enabled: boolean;
  commissionAmount: number;
  minWithdrawalAmount: number;
  requireRegistration: boolean;
  requireProfileVerified: boolean;
  requirePaymentApproved: boolean;
  updatedAt?: string;
  updatedBy?: string;
}

export const DEFAULT_REFERRAL_CONFIG: ReferralCommissionConfig = {
  enabled: true,
  commissionAmount: 200,
  minWithdrawalAmount: 200,
  requireRegistration: true,
  requireProfileVerified: true,
  requirePaymentApproved: true,
};

export const REFERRAL_STORAGE_KEY = 'jcp-pending-ref-code';

export function normalizeReferralCode(raw?: string | null): string {
  return String(raw || '')
    .trim()
    .toUpperCase()
    .replace(/\s+/g, '')
    .replace(/[^A-Z0-9_-]/g, '')
    .slice(0, 64);
}

export function storePendingReferralCode(raw?: string | null): void {
  if (typeof window === 'undefined') return;
  const code = normalizeReferralCode(raw);
  if (code.length >= 3) {
    try {
      localStorage.setItem(REFERRAL_STORAGE_KEY, code);
      sessionStorage.setItem(REFERRAL_STORAGE_KEY, code);
    } catch {
      // Ignore storage errors
    }
  }
}

export function getStoredPendingReferralCode(): string {
  if (typeof window === 'undefined') return '';
  try {
    const urlRef = new URLSearchParams(window.location.search).get('ref') ||
      new URLSearchParams(window.location.search).get('referral') ||
      new URLSearchParams(window.location.search).get('code');
    if (urlRef) {
      const normalized = normalizeReferralCode(urlRef);
      if (normalized.length >= 3) {
        storePendingReferralCode(normalized);
        return normalized;
      }
    }
    return normalizeReferralCode(
      sessionStorage.getItem(REFERRAL_STORAGE_KEY) || localStorage.getItem(REFERRAL_STORAGE_KEY)
    );
  } catch {
    return '';
  }
}

export function clearStoredPendingReferralCode(): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.removeItem(REFERRAL_STORAGE_KEY);
    sessionStorage.removeItem(REFERRAL_STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
}

export async function getReferralCommissionConfig(
  db: Firestore
): Promise<ReferralCommissionConfig> {
  try {
    const snap = await getDoc(doc(db, 'site_settings', 'referral_commission_config'));
    if (!snap.exists()) return DEFAULT_REFERRAL_CONFIG;
    const d = snap.data();
    return {
      enabled: d.enabled !== false,
      commissionAmount:
        Number.isFinite(Number(d.commissionAmount)) && Number(d.commissionAmount) >= 0
          ? Number(d.commissionAmount)
          : 200,
      minWithdrawalAmount:
        Number.isFinite(Number(d.minWithdrawalAmount)) && Number(d.minWithdrawalAmount) >= 0
          ? Number(d.minWithdrawalAmount)
          : 200,
      requireRegistration: d.requireRegistration !== false,
      requireProfileVerified: d.requireProfileVerified !== false,
      requirePaymentApproved: d.requirePaymentApproved !== false,
      updatedAt: d.updatedAt,
      updatedBy: d.updatedBy,
    };
  } catch {
    return DEFAULT_REFERRAL_CONFIG;
  }
}

/**
 * Atomically allocates the next sequential JCP Referral ID (e.g., JCP10001, JCP10002, ...).
 * Uses `site_settings/referral_sequence` inside a Firestore transaction and verifies no collision.
 */
export async function allocateSequentialJcpReferralId(db: Firestore): Promise<string> {
  const seqRef = doc(db, 'site_settings', 'referral_sequence');

  for (let attempt = 0; attempt < 10; attempt++) {
    const allocatedNum = await runTransaction(db, async (tx) => {
      const snap = await tx.get(seqRef);
      const currentNum =
        snap.exists() && typeof snap.data()?.nextNumber === 'number' && snap.data().nextNumber >= 10001
          ? Math.floor(snap.data().nextNumber)
          : 10001;
      tx.set(
        seqRef,
        {
          nextNumber: currentNum + 1,
          updatedAt: new Date().toISOString(),
        },
        { merge: true }
      );
      return currentNum;
    });

    const candidateCode = `JCP${allocatedNum}`;
    const existingCodeSnap = await getDoc(doc(db, 'referral_codes', candidateCode));
    if (!existingCodeSnap.exists()) {
      return candidateCode;
    }
  }

  return `JCP${Math.floor(10001 + (Date.now() % 89000))}`;
}

export interface ReferralCodeLookupResult {
  valid: boolean;
  referralId?: string;
  referrerUid?: string;
  referrerName?: string;
  candidateId?: string;
  error?: string;
}

export async function lookupReferralCodeClient(
  db: Firestore,
  rawCode: string
): Promise<ReferralCodeLookupResult> {
  const code = normalizeReferralCode(rawCode);
  if (!code || code.length < 3) {
    return { valid: false, error: 'कृपया सही Referral ID दर्ज करें (जैसे JCP10001)।' };
  }

  const snap = await getDoc(doc(db, 'referral_codes', code));
  if (!snap.exists() || snap.data()?.active === false) {
    return { valid: false, error: `Referral ID "${code}" मान्य नहीं है।` };
  }

  const data = snap.data();
  if (!data?.candidateUid) {
    return { valid: false, error: 'इस Referral ID का यूज़र प्रोफाइल नहीं मिला।' };
  }

  return {
    valid: true,
    referralId: data.referralId || code,
    referrerUid: data.candidateUid,
    referrerName: data.candidateName || 'Partner',
    candidateId: data.candidateId || code,
  };
}

export function computeEligibilityStatus(
  flags: {
    registrationCompleted: boolean;
    profileVerified: boolean;
    paymentApproved: boolean;
  },
  config: ReferralCommissionConfig
): 'Pending' | 'Eligible' {
  const regOk = !config.requireRegistration || flags.registrationCompleted;
  const profOk = !config.requireProfileVerified || flags.profileVerified;
  const payOk = !config.requirePaymentApproved || flags.paymentApproved;
  return regOk && profOk && payOk ? 'Eligible' : 'Pending';
}

export interface RegisterReferralRelationshipParams {
  referredUid: string;
  referredName: string;
  referredEmail?: string;
  referredPhone?: string;
  referralCode: string;
  registrationCompleted?: boolean;
  profileVerified?: boolean;
  paymentApproved?: boolean;
}

/**
 * Registers a candidate-to-candidate referral relationship with strict duplicate & self-referral prevention.
 * Never credits wallet commission on registration alone.
 */
export async function registerCandidateReferralRelationship(
  db: Firestore,
  params: RegisterReferralRelationshipParams
): Promise<{ ok: boolean; error?: string; referralDocId?: string }> {
  const cleanCode = normalizeReferralCode(params.referralCode);
  if (!cleanCode) {
    return { ok: false, error: 'Referral code missing.' };
  }

  const config = await getReferralCommissionConfig(db);
  if (!config.enabled) {
    return { ok: false, error: 'Referral system is currently disabled by Admin.' };
  }

  const lookup = await lookupReferralCodeClient(db, cleanCode);
  if (!lookup.valid || !lookup.referrerUid) {
    return { ok: false, error: lookup.error || 'Invalid referral code.' };
  }

  // Prevent self-referral by UID
  if (lookup.referrerUid === params.referredUid) {
    return { ok: false, error: 'Self-referral is not allowed. आप अपना खुद का Referral ID इस्तेमाल नहीं कर सकते।' };
  }

  // Duplicate check: candidate_referrals/{referredUid} can only exist once
  const refDocRef = doc(db, 'candidate_referrals', params.referredUid);
  const commDocRef = doc(db, 'referral_commissions', params.referredUid);
  const existingRef = await getDoc(refDocRef);
  if (existingRef.exists()) {
    return { ok: false, error: 'Referral relationship already recorded for this account.' };
  }

  // Check referrer email/phone against referred user to block fake same-person referrals
  try {
    const referrerSnap = await getDoc(doc(db, 'candidates', lookup.referrerUid));
    if (referrerSnap.exists()) {
      const rd = referrerSnap.data();
      const refEmail = String(rd.email || '').trim().toLowerCase();
      const newEmail = String(params.referredEmail || '').trim().toLowerCase();
      const refPhone = String(rd.phone || '').replace(/\D/g, '').slice(-10);
      const newPhone = String(params.referredPhone || '').replace(/\D/g, '').slice(-10);
      if (refEmail && newEmail && refEmail === newEmail) {
        return { ok: false, error: 'Self-referral blocked: matching email detected.' };
      }
      if (refPhone && newPhone && refPhone.length >= 10 && refPhone === newPhone) {
        return { ok: false, error: 'Self-referral blocked: matching mobile number detected.' };
      }
    }
  } catch {
    // Non-owner client cannot read referrer candidate PII directly due to PII rules; UID guard & API validation handle this
  }

  const flags = {
    registrationCompleted: params.registrationCompleted ?? true,
    profileVerified: params.profileVerified ?? false,
    paymentApproved: params.paymentApproved ?? false,
  };
  const eligibilityStatus = computeEligibilityStatus(flags, config);
  const nowIso = new Date().toISOString();
  const resolvedCode = lookup.referralId || cleanCode;
  const referrerName = lookup.referrerName || 'Partner';

  await setDoc(refDocRef, {
    referredUid: params.referredUid,
    referredName: params.referredName.trim().slice(0, 160),
    referredEmail: (params.referredEmail || '').trim().toLowerCase().slice(0, 160),
    referredPhone: (params.referredPhone || '').trim().slice(0, 32),
    referrerUid: lookup.referrerUid,
    referrerCode: resolvedCode,
    referrerName: referrerName.slice(0, 160),
    registrationCompleted: flags.registrationCompleted,
    profileVerified: flags.profileVerified,
    paymentApproved: flags.paymentApproved,
    eligibilityStatus,
    commissionAmount: config.commissionAmount,
    commissionStatus: 'Pending',
    createdAt: nowIso,
    updatedAt: nowIso,
  });

  await setDoc(commDocRef, {
    id: params.referredUid,
    referredUid: params.referredUid,
    referredName: params.referredName.trim().slice(0, 160),
    referrerUid: lookup.referrerUid,
    referrerCode: resolvedCode,
    referrerName: referrerName.slice(0, 160),
    amount: config.commissionAmount,
    eligibilityStatus,
    status: eligibilityStatus === 'Eligible' ? 'Eligible' : 'Pending',
    registrationCompleted: flags.registrationCompleted,
    profileVerified: flags.profileVerified,
    paymentApproved: flags.paymentApproved,
    creditedToWallet: false,
    createdAt: nowIso,
    updatedAt: nowIso,
  });

  await setDoc(
    doc(db, 'candidates', params.referredUid),
    {
      referredByUid: lookup.referrerUid,
      referredByCode: resolvedCode,
      referredByName: referrerName.slice(0, 160),
      updatedAt: nowIso,
    },
    { merge: true }
  );

  const histId = `hist_reg_${params.referredUid}_${Date.now()}`;
  await setDoc(doc(db, 'commission_history', histId), {
    commissionId: params.referredUid,
    referredUid: params.referredUid,
    referrerUid: lookup.referrerUid,
    actorUid: params.referredUid,
    actorEmail: (params.referredEmail || '').trim().toLowerCase(),
    eventType: 'ReferralRegistered',
    amount: config.commissionAmount,
    status: eligibilityStatus,
    note: `${params.referredName} registered using Referral ID ${resolvedCode}. Eligibility: ${eligibilityStatus}.`,
    createdAt: nowIso,
  }).catch(() => {});

  return { ok: true, referralDocId: params.referredUid };
}

/**
 * Re-evaluates eligibility flags for a referred candidate whenever registration,
 * KYC verification, or training payment approval changes. Never double-credits or
 * overrides terminal Admin decisions.
 */
export async function evaluateAndSyncReferralEligibility(
  db: Firestore,
  referredUid: string,
  overrides?: Partial<{
    registrationCompleted: boolean;
    profileVerified: boolean;
    paymentApproved: boolean;
  }>,
  actor?: { uid?: string; email?: string }
): Promise<void> {
  if (!referredUid) return;
  try {
    const refDocRef = doc(db, 'candidate_referrals', referredUid);
    const commDocRef = doc(db, 'referral_commissions', referredUid);
    const [refSnap, commSnap, candSnap, config] = await Promise.all([
      getDoc(refDocRef),
      getDoc(commDocRef),
      getDoc(doc(db, 'candidates', referredUid)),
      getReferralCommissionConfig(db),
    ]);

    if (!refSnap.exists() || !commSnap.exists()) return;
    const refData = refSnap.data();
    const commData = commSnap.data();
    const candData = candSnap.exists() ? candSnap.data() : {};

    // Never touch terminal or credited records
    if (
      commData.creditedToWallet === true ||
      ['Approved', 'Paid', 'Rejected', 'Held'].includes(String(commData.status || ''))
    ) {
      return;
    }

    const registrationCompleted =
      overrides?.registrationCompleted ??
      Boolean(refData.registrationCompleted || candData.uid || candData.applicationId);

    const kycStr = String(candData.kycStatus || '').toLowerCase();
    const appStr = String(candData.applicationStatus || '').toLowerCase();
    const profileVerified =
      overrides?.profileVerified ??
      Boolean(
        refData.profileVerified ||
          kycStr === 'verified' ||
          kycStr === 'approved' ||
          appStr === 'verified' ||
          appStr === 'approved'
      );

    const paymentApproved =
      overrides?.paymentApproved ??
      Boolean(refData.paymentApproved || candData.feePaid === true || candData.trainingCompleted === true);

    const eligibilityStatus = computeEligibilityStatus(
      { registrationCompleted, profileVerified, paymentApproved },
      config
    );
    const nowIso = new Date().toISOString();
    const nextStatus = eligibilityStatus === 'Eligible' ? 'Eligible' : 'Pending';

    await setDoc(
      refDocRef,
      {
        registrationCompleted,
        profileVerified,
        paymentApproved,
        eligibilityStatus,
        commissionStatus: nextStatus,
        updatedAt: nowIso,
      },
      { merge: true }
    );

    await setDoc(
      commDocRef,
      {
        registrationCompleted,
        profileVerified,
        paymentApproved,
        eligibilityStatus,
        status: nextStatus,
        updatedAt: nowIso,
      },
      { merge: true }
    );

    if (eligibilityStatus !== refData.eligibilityStatus) {
      await setDoc(doc(db, 'commission_history', `hist_elig_${referredUid}_${Date.now()}`), {
        commissionId: referredUid,
        referredUid,
        referrerUid: refData.referrerUid,
        actorUid: actor?.uid || referredUid,
        actorEmail: actor?.email || '',
        eventType: 'EligibilityUpdated',
        amount: Number(commData.amount ?? config.commissionAmount),
        status: nextStatus,
        note: `Eligibility updated to ${eligibilityStatus} (Reg: ${registrationCompleted}, Verified: ${profileVerified}, Payment: ${paymentApproved})`,
        createdAt: nowIso,
      }).catch(() => {});
    }
  } catch (err) {
    console.warn('Referral eligibility sync skipped:', err);
  }
}

export type AdminCommissionAction = 'Approve' | 'Hold' | 'Reject' | 'MarkPaid';

/**
 * Admin-only atomic transaction to Approve (and credit referrer wallet once),
 * Hold, Reject, or Mark Paid a referral commission.
 */
export async function adminProcessReferralCommission(
  db: Firestore,
  params: {
    referredUid: string;
    action: AdminCommissionAction;
    adminUid: string;
    adminEmail: string;
    note?: string;
    overrideAmount?: number;
  }
): Promise<{ ok: boolean; error?: string }> {
  const { referredUid, action, adminUid, adminEmail, note, overrideAmount } = params;
  const commRef = doc(db, 'referral_commissions', referredUid);
  const refRelRef = doc(db, 'candidate_referrals', referredUid);
  const nowIso = new Date().toISOString();

  try {
    const result = await runTransaction(db, async (tx) => {
      const commSnap = await tx.get(commRef);
      if (!commSnap.exists()) {
        return { ok: false, error: 'Commission record not found.' };
      }
      const comm = commSnap.data();
      const relSnap = await tx.get(refRelRef);
      const referrerUid = comm.referrerUid as string;
      const candRef = doc(db, 'candidates', referrerUid);
      const candSnap = await tx.get(candRef);

      const finalAmount =
        typeof overrideAmount === 'number' && Number.isFinite(overrideAmount) && overrideAmount >= 0
          ? overrideAmount
          : Number(comm.amount || 200);

      if (action === 'Approve') {
        if (comm.creditedToWallet === true || comm.status === 'Approved' || comm.status === 'Paid') {
          return { ok: false, error: 'Commission already approved and credited to wallet.' };
        }

        tx.update(commRef, {
          status: 'Approved',
          amount: finalAmount,
          creditedToWallet: true,
          approvedAt: nowIso,
          approvedBy: adminEmail,
          adminNote: note?.trim() || 'Approved by Admin',
          updatedAt: nowIso,
        });

        if (relSnap.exists()) {
          tx.update(refRelRef, {
            commissionAmount: finalAmount,
            commissionStatus: 'Approved',
            updatedAt: nowIso,
          });
        }

        if (candSnap.exists()) {
          const cd = candSnap.data();
          tx.update(candRef, {
            walletBalance: Number(cd.walletBalance || 0) + finalAmount,
            totalEarnings: Number(cd.totalEarnings || 0) + finalAmount,
            approvedCommission: Number(cd.approvedCommission || 0) + finalAmount,
            updatedAt: nowIso,
          });
        }

        const txnRef = doc(collection(db, 'transactions'));
        tx.set(txnRef, {
          userId: referrerUid,
          userName: comm.referrerName || 'Partner',
          type: 'commission',
          title: `Referral Commission (${comm.referredName || 'Candidate'})`,
          referralId: comm.referrerCode,
          referredUid,
          amount: finalAmount,
          status: 'Approved',
          createdAt: nowIso,
        });

        const notifRef = doc(collection(db, 'notifications'));
        tx.set(notifRef, {
          userId: referrerUid,
          title: `₹${finalAmount} Referral Commission Approved!`,
          message: `Your referral ${comm.referredName || 'candidate'} (${comm.referrerCode}) passed eligibility. ₹${finalAmount} added to your withdrawable balance.`,
          unread: true,
          type: 'commission',
          createdAt: nowIso,
        });

        const histRef = doc(db, 'commission_history', `hist_app_${referredUid}_${Date.now()}`);
        tx.set(histRef, {
          commissionId: referredUid,
          referredUid,
          referrerUid,
          actorUid: adminUid,
          actorEmail: adminEmail,
          eventType: 'Approved',
          amount: finalAmount,
          status: 'Approved',
          note: note?.trim() || `Admin approved ₹${finalAmount} commission and credited wallet.`,
          createdAt: nowIso,
        });

        return { ok: true };
      }

      if (action === 'Hold') {
        if (comm.creditedToWallet === true) {
          return { ok: false, error: 'Already credited commissions cannot be put on hold.' };
        }
        tx.update(commRef, {
          status: 'Held',
          adminNote: note?.trim() || 'Put on Hold by Admin',
          updatedAt: nowIso,
        });
        if (relSnap.exists()) {
          tx.update(refRelRef, { commissionStatus: 'Held', updatedAt: nowIso });
        }
        tx.set(doc(db, 'commission_history', `hist_hold_${referredUid}_${Date.now()}`), {
          commissionId: referredUid,
          referredUid,
          referrerUid,
          actorUid: adminUid,
          actorEmail: adminEmail,
          eventType: 'Held',
          amount: finalAmount,
          status: 'Held',
          note: note?.trim() || 'Put on hold for verification review.',
          createdAt: nowIso,
        });
        return { ok: true };
      }

      if (action === 'Reject') {
        if (comm.creditedToWallet === true) {
          return { ok: false, error: 'Already credited commission cannot be rejected.' };
        }
        tx.update(commRef, {
          status: 'Rejected',
          adminNote: note?.trim() || 'Rejected by Admin',
          updatedAt: nowIso,
        });
        if (relSnap.exists()) {
          tx.update(refRelRef, { commissionStatus: 'Rejected', updatedAt: nowIso });
        }
        tx.set(doc(db, 'commission_history', `hist_rej_${referredUid}_${Date.now()}`), {
          commissionId: referredUid,
          referredUid,
          referrerUid,
          actorUid: adminUid,
          actorEmail: adminEmail,
          eventType: 'Rejected',
          amount: finalAmount,
          status: 'Rejected',
          note: note?.trim() || 'Rejected by Admin.',
          createdAt: nowIso,
        });
        return { ok: true };
      }

      if (action === 'MarkPaid') {
        tx.update(commRef, {
          status: 'Paid',
          paidAt: nowIso,
          adminNote: note?.trim() || comm.adminNote || 'Paid',
          updatedAt: nowIso,
        });
        if (relSnap.exists()) {
          tx.update(refRelRef, { commissionStatus: 'Paid', updatedAt: nowIso });
        }
        tx.set(doc(db, 'commission_history', `hist_paid_${referredUid}_${Date.now()}`), {
          commissionId: referredUid,
          referredUid,
          referrerUid,
          actorUid: adminUid,
          actorEmail: adminEmail,
          eventType: 'Paid',
          amount: finalAmount,
          status: 'Paid',
          note: note?.trim() || 'Commission marked as Paid by Admin.',
          createdAt: nowIso,
        });
        return { ok: true };
      }

      return { ok: false, error: 'Unsupported action.' };
    });

    return result;
  } catch (err: any) {
    console.error('Admin commission action error:', err);
    return { ok: false, error: err?.message || 'Transaction failed.' };
  }
}

/**
 * Submits a validated withdrawal request ensuring it respects Admin's minimum withdrawal
 * and never exceeds available balance (walletBalance minus pending payouts).
 */
export async function submitReferralWithdrawalRequest(
  db: Firestore,
  params: {
    candidateUid: string;
    candidateName: string;
    referralId?: string;
    amount: number;
    upiId?: string;
    bankName?: string;
    accountNumber?: string;
  }
): Promise<{ ok: boolean; error?: string; payoutId?: string }> {
  const amt = Math.floor(Number(params.amount));
  if (!Number.isFinite(amt) || amt <= 0) {
    return { ok: false, error: 'कृपया सही विड्रॉल अमाउंट डालें।' };
  }

  const [candSnap, payoutsSnap, refConfig, payConfigSnap] = await Promise.all([
    getDoc(doc(db, 'candidates', params.candidateUid)),
    getDocs(query(collection(db, 'payouts'), where('candidateUid', '==', params.candidateUid), limit(100))),
    getReferralCommissionConfig(db),
    getDoc(doc(db, 'site_settings', 'payment_config')),
  ]);

  if (!candSnap.exists()) {
    return { ok: false, error: 'Candidate profile not found.' };
  }

  const candData = candSnap.data();
  const walletBalance = Number(candData.walletBalance || 0);
  const existingPayouts = payoutsSnap.docs.map((d) => d.data());
  const processingTotal = existingPayouts
    .filter((p) => ['Requested', 'Pending', 'Processing'].includes(String(p.status || '')))
    .reduce((sum, p) => sum + Number(p.amount || 0), 0);

  const availableBalance = Math.max(0, walletBalance - processingTotal);
  const minWithdrawal = Number.isFinite(Number(refConfig.minWithdrawalAmount))
    ? Number(refConfig.minWithdrawalAmount)
    : Number(payConfigSnap.exists() ? payConfigSnap.data()?.minWithdrawalAmount : 200) || 200;

  if (amt < minWithdrawal) {
    return {
      ok: false,
      error: `न्यूनतम विड्रॉल अमाउंट ₹${minWithdrawal.toLocaleString('en-IN')} है।`,
    };
  }

  if (amt > availableBalance) {
    return {
      ok: false,
      error: `अपरयाप्त बैलेंस! उपलब्ध बैलेंस ₹${availableBalance.toLocaleString('en-IN')} है।`,
    };
  }

  const nowIso = new Date().toISOString();
  const payoutRef = doc(collection(db, 'payouts'));
  const cleanUpi = (params.upiId || candData.upiId || '').trim();
  const cleanAcc = (params.accountNumber || candData.accountNumber || '').trim();
  const cleanBank = (params.bankName || candData.bankName || 'Bank').trim();

  await setDoc(payoutRef, {
    candidateUid: params.candidateUid,
    candidateName: params.candidateName || candData.name || 'Partner',
    referralId: params.referralId || candData.referralId || '',
    amount: amt,
    upiId: cleanUpi,
    status: 'Pending',
    sourceType: 'referral_commission',
    requestedAt: nowIso,
    method: cleanUpi ? 'UPI Transfer' : 'Bank Transfer',
    accountDetails: cleanUpi || (cleanAcc ? `${cleanBank} • ****${cleanAcc.slice(-4)}` : 'Bank Transfer'),
  });

  await setDoc(doc(db, 'commission_history', `hist_wreq_${payoutRef.id}`), {
    commissionId: payoutRef.id,
    referrerUid: params.candidateUid,
    actorUid: params.candidateUid,
    actorEmail: candData.email || '',
    eventType: 'WithdrawalRequested',
    amount: amt,
    status: 'Pending',
    note: `Requested withdrawal of ₹${amt} via ${cleanUpi || cleanBank}.`,
    createdAt: nowIso,
  }).catch(() => {});

  return { ok: true, payoutId: payoutRef.id };
}

/**
 * Admin-only atomic withdrawal settlement (Paid or Rejected).
 * Guards against double-deduction and stores Payment Transaction ID + Proof URL.
 */
export async function adminSettleWithdrawal(
  db: Firestore,
  params: {
    payoutId: string;
    action: 'Paid' | 'Rejected';
    adminUid: string;
    adminEmail: string;
    paymentTransactionId?: string;
    paymentProofUrl?: string;
    adminNote?: string;
  }
): Promise<{ ok: boolean; error?: string }> {
  const { payoutId, action, adminUid, adminEmail, paymentTransactionId, paymentProofUrl, adminNote } = params;
  const payoutRef = doc(db, 'payouts', payoutId);
  const nowIso = new Date().toISOString();

  try {
    return await runTransaction(db, async (tx) => {
      const payoutSnap = await tx.get(payoutRef);
      if (!payoutSnap.exists()) {
        return { ok: false, error: 'Withdrawal request not found.' };
      }
      const payout = payoutSnap.data();
      const currentStatus = String(payout.status || '');
      if (!['Requested', 'Pending', 'Processing'].includes(currentStatus)) {
        return { ok: false, error: `This withdrawal is already "${currentStatus}" and cannot be processed twice.` };
      }

      const amt = Number(payout.amount || 0);
      const candidateUid = payout.candidateUid as string;
      const candRef = candidateUid ? doc(db, 'candidates', candidateUid) : null;
      const candSnap = candRef ? await tx.get(candRef) : null;

      if (action === 'Paid') {
        if (candSnap && candSnap.exists()) {
          const cd = candSnap.data();
          const currentBal = Number(cd.walletBalance || 0);
          if (currentBal < amt) {
            return {
              ok: false,
              error: `Candidate balance (₹${currentBal}) is lower than payout amount (₹${amt}).`,
            };
          }
          tx.update(candRef!, {
            walletBalance: Math.max(0, currentBal - amt),
            withdrawnAmount: Number(cd.withdrawnAmount || 0) + amt,
            updatedAt: nowIso,
          });
        }

        tx.update(payoutRef, {
          status: 'Paid',
          paymentTransactionId: (paymentTransactionId || '').trim(),
          paymentProofUrl: (paymentProofUrl || '').trim(),
          adminNote: (adminNote || '').trim(),
          processedAt: nowIso,
          processedBy: adminEmail,
        });

        if (candidateUid) {
          tx.set(doc(collection(db, 'transactions')), {
            userId: candidateUid,
            userName: payout.candidateName || 'Partner',
            type: 'payout',
            title: `Withdrawal Paid (${payout.method || 'Transfer'})`,
            amount: amt,
            gateway: payout.method || 'Bank Transfer',
            transactionId: (paymentTransactionId || payoutId).trim(),
            paymentProofUrl: (paymentProofUrl || '').trim(),
            status: 'Paid',
            referenceId: payoutId,
            createdAt: nowIso,
          });

          tx.set(doc(collection(db, 'notifications')), {
            userId: candidateUid,
            title: 'Withdrawal Completed & Paid!',
            message: `₹${amt.toLocaleString('en-IN')} has been paid (${paymentTransactionId ? `Txn: ${paymentTransactionId}` : payout.accountDetails || 'Account'}).`,
            unread: true,
            type: 'payout',
            createdAt: nowIso,
          });

          tx.set(doc(db, 'commission_history', `hist_wp_${payoutId}_${Date.now()}`), {
            commissionId: payoutId,
            referrerUid: candidateUid,
            actorUid: adminUid,
            actorEmail: adminEmail,
            eventType: 'WithdrawalPaid',
            amount: amt,
            status: 'Paid',
            note: `Paid ₹${amt}${paymentTransactionId ? ` • Txn ID: ${paymentTransactionId}` : ''}`,
            createdAt: nowIso,
          });
        }

        return { ok: true };
      }

      // Reject
      tx.update(payoutRef, {
        status: 'Rejected',
        adminNote: (adminNote || '').trim() || 'Rejected by Admin',
        processedAt: nowIso,
        processedBy: adminEmail,
      });

      if (candidateUid) {
        tx.set(doc(collection(db, 'notifications')), {
          userId: candidateUid,
          title: 'Withdrawal Request Rejected',
          message: `Your withdrawal request of ₹${amt.toLocaleString('en-IN')} was rejected.${adminNote ? ` Reason: ${adminNote}` : ''}`,
          unread: true,
          type: 'payout',
          createdAt: nowIso,
        });

        tx.set(doc(db, 'commission_history', `hist_wr_${payoutId}_${Date.now()}`), {
          commissionId: payoutId,
          referrerUid: candidateUid,
          actorUid: adminUid,
          actorEmail: adminEmail,
          eventType: 'WithdrawalRejected',
          amount: amt,
          status: 'Rejected',
          note: adminNote?.trim() || 'Withdrawal rejected by Admin.',
          createdAt: nowIso,
        });
      }

      return { ok: true };
    });
  } catch (err: any) {
    console.error('Admin withdrawal settlement error:', err);
    return { ok: false, error: err?.message || 'Withdrawal update failed.' };
  }
}

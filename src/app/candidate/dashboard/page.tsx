'use client';

import { useState, useEffect, useMemo } from 'react';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';
import {
  Store,
  Gift,
  Wallet,
  TrendingUp,
  Lock,
  Loader2,
  Diamond,
  ChevronRight,
  Activity,
  Landmark,
  CheckCircle2,
  Pencil,
  Copy,
  Globe,
  Phone,
  MapPin,
  Eye,
  RefreshCw,
  UserCheck,
  Calendar,
  Clock,
  Link2,
  ShieldCheck,
  AlertCircle,
  Check,
  BookMarked,
  Search,
  ShoppingBag,
  Wrench,
  Hash,
  QrCode,
  Share2,
  IndianRupee,
  ArrowUpRight,
  Users,
  Mail,
} from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { useVendorAuth } from '@/hooks/useVendorAuth';
import { useDoc, useFirestore, useUser, useCollection } from '@/firebase';
import { doc, collection, query, where, addDoc, increment, updateDoc, setDoc, getDoc, limit } from 'firebase/firestore';
import { cn } from '@/lib/utils';
import { useToast } from '@/hooks/use-toast';
import Link from 'next/link';
import { Label } from '@/components/ui/label';
import { reserveUniqueReferId, syncWorkerDocument } from '@/lib/id-generator';
import { resolveVendorSubscription } from '@/lib/vendor-subscription';
import { computeVendorStats, mergeAgentVendors } from '@/lib/vendor-stats';
import { DirectApplyPosterShareButton } from '@/components/DirectApplyPosterShareButton';
import {
  DEFAULT_REFERRAL_CONFIG,
  type ReferralCommissionConfig,
} from '@/lib/referral-system';
import {
  ALL_BUSINESS_CATEGORY_GROUPS,
  ALL_BUSINESS_CATEGORIES_FLAT,
  CUSTOM_CATEGORY_VALUE,
  getBusinessTypeForCategory,
  type BusinessCategoryFilter,
} from '@/lib/business-categories';
import { MyMedalsSection } from '@/components/awards/MyMedalsSection';

function isVendorVerified(status?: string): boolean {
  const s = String(status || '').toUpperCase();
  return s === 'VERIFIED' || s === 'APPROVED' || s === 'ACTIVE';
}

function parseDateMs(val: any): number {
  if (!val) return 0;
  if (typeof val === 'number') return val;
  if (typeof val?.toMillis === 'function') return val.toMillis();
  if (typeof val?.seconds === 'number') return val.seconds * 1000;
  const parsed = Date.parse(String(val));
  return Number.isFinite(parsed) ? parsed : 0;
}

export default function CandidateDashboard() {
  const { user: authUser } = useUser();
  const { sendVerificationEmail } = useVendorAuth();
  const db = useFirestore();
  const { toast } = useToast();
  const [sendingEmailVerify, setSendingEmailVerify] = useState(false);

  const profileRef = useMemo(() => (db && authUser ? doc(db, 'candidates', authUser.uid) : null), [db, authUser]);
  const { data: profile, loading: profileLoading } = useDoc<any>(profileRef);

  const workerRef = useMemo(() => (db && authUser ? doc(db, 'workers', authUser.uid) : null), [db, authUser]);
  const { data: workerDoc, loading: workerDocLoading } = useDoc<any>(workerRef);

  const referredVendorsQuery = useMemo(
    () =>
      db && authUser
        ? query(collection(db, 'workers', authUser.uid, 'referred_vendors'), limit(200))
        : null,
    [db, authUser]
  );
  const { data: rawReferredVendors, loading: referredVendorsLoading } = useCollection<any>(referredVendorsQuery);

  const referredVendors = useMemo(() => {
    return [...(rawReferredVendors || [])].sort(
      (a, b) => parseDateMs(b.joinedAt || b.timestamp) - parseDateMs(a.joinedAt || a.timestamp)
    );
  }, [rawReferredVendors]);

  const vendorsQuery = useMemo(
    () => (db && authUser ? query(collection(db, 'vendors'), where('candidateUid', '==', authUser.uid), limit(200)) : null),
    [db, authUser]
  );
  const { data: rawVendors } = useCollection<any>(vendorsQuery);

  const vendors = useMemo(() => {
    return [...(rawVendors || [])].sort((a, b) => parseDateMs(b.createdAt) - parseDateMs(a.createdAt));
  }, [rawVendors]);

  const [vendorName, setVendorName] = useState('');
  const [vendorMobile, setVendorMobile] = useState('');
  const [vendorReferId, setVendorReferId] = useState('');
  const [vendorBusinessType, setVendorBusinessType] = useState<BusinessCategoryFilter>('all');
  const [categorySearch, setCategorySearch] = useState('');
  const [vendorCategory, setVendorCategory] = useState('Kirana & General Store');
  const [customVendorCategory, setCustomVendorCategory] = useState('');

  const filteredCategoryGroups = useMemo(() => {
    const q = categorySearch.trim().toLowerCase();
    return ALL_BUSINESS_CATEGORY_GROUPS.filter((group) => {
      if (vendorBusinessType !== 'all' && group.type !== vendorBusinessType) return false;
      return true;
    })
      .map((group) => {
        if (!q) return group;
        const groupMatches = group.label.toLowerCase().includes(q);
        const matchingItems = groupMatches
          ? group.items
          : group.items.filter((item) => item.toLowerCase().includes(q));
        return { ...group, items: matchingItems };
      })
      .filter((group) => group.items.length > 0);
  }, [vendorBusinessType, categorySearch]);

  const filteredCategoryCount = useMemo(
    () => filteredCategoryGroups.reduce((sum, g) => sum + g.items.length, 0),
    [filteredCategoryGroups]
  );

  const selectedCategoryInFiltered = useMemo(() => {
    if (vendorCategory === CUSTOM_CATEGORY_VALUE) return true;
    return filteredCategoryGroups.some((g) => g.items.includes(vendorCategory));
  }, [filteredCategoryGroups, vendorCategory]);

  const [isEditingBank, setIsEditingBank] = useState(false);
  const [savingBank, setSavingBank] = useState(false);
  const [syncingExternal, setSyncingExternal] = useState(false);
  const [syncingReferId, setSyncingReferId] = useState(false);
  const [creatingReferId, setCreatingReferId] = useState(false);
  const [copiedReferId, setCopiedReferId] = useState(false);
  const [referSyncFeedback, setReferSyncFeedback] = useState<{
    status: 'Success' | 'Pending' | 'Failed';
    message: string;
  } | null>(null);
  const [selectedVendor, setSelectedVendor] = useState<any | null>(null);
  const [bankForm, setBankForm] = useState({
    bankHolder: '',
    bankName: '',
    accountNumber: '',
    ifscCode: '',
    upiId: '',
  });

  const referralConfigRef = useMemo(
    () => (db ? doc(db, 'site_settings', 'referral_commission_config') : null),
    [db]
  );
  const { data: rawReferralConfig } = useDoc<any>(referralConfigRef);

  const referralCommissionsQuery = useMemo(
    () =>
      db && authUser
        ? query(collection(db, 'referral_commissions'), where('referrerUid', '==', authUser.uid), limit(250))
        : null,
    [db, authUser]
  );
  const { data: rawReferralCommissions } = useCollection<any>(referralCommissionsQuery);

  const payoutsQuery = useMemo(
    () =>
      db && authUser
        ? query(collection(db, 'payouts'), where('candidateUid', '==', authUser.uid), limit(100))
        : null,
    [db, authUser]
  );
  const { data: rawPayouts } = useCollection<any>(payoutsQuery);

  const referralConfig: ReferralCommissionConfig = useMemo(() => {
    if (!rawReferralConfig) return DEFAULT_REFERRAL_CONFIG;
    return {
      enabled: rawReferralConfig.enabled !== false,
      commissionAmount: Number.isFinite(Number(rawReferralConfig.commissionAmount))
        ? Number(rawReferralConfig.commissionAmount)
        : 200,
      minWithdrawalAmount: Number.isFinite(Number(rawReferralConfig.minWithdrawalAmount))
        ? Number(rawReferralConfig.minWithdrawalAmount)
        : 200,
      requireRegistration: rawReferralConfig.requireRegistration !== false,
      requireProfileVerified: rawReferralConfig.requireProfileVerified !== false,
      requirePaymentApproved: rawReferralConfig.requirePaymentApproved !== false,
    };
  }, [rawReferralConfig]);

  const [origin, setOrigin] = useState('');
  const [copiedLink, setCopiedLink] = useState(false);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      setOrigin(window.location.origin);
    }
  }, []);

  const agentDisplayName = profile?.name || authUser?.displayName || authUser?.email?.split('@')[0] || 'Agent';
  const referralCode = useMemo(() => {
    if (profile?.referralId) return String(profile.referralId).trim().toUpperCase();
    if (profile?.candidateId) return String(profile.candidateId).trim().toUpperCase();
    if (authUser?.uid) return `JCP${authUser.uid.slice(0, 5).toUpperCase()}`;
    return '';
  }, [profile, authUser]);

  const personalReferralLink = useMemo(() => {
    if (!referralCode) return '';
    return origin ? `${origin}/signup?ref=${referralCode}` : `/signup?ref=${referralCode}`;
  }, [origin, referralCode]);

  const referralMetrics = useMemo(() => {
    const comms = rawReferralCommissions || [];
    const total = comms.length;
    const successful = comms.filter((c) => ['Approved', 'Paid'].includes(String(c.status || ''))).length;
    const rejected = comms.filter((c) => String(c.status || '') === 'Rejected').length;
    const pending = Math.max(0, total - successful - rejected);

    const approvedAmount = comms
      .filter((c) => ['Approved', 'Paid'].includes(String(c.status || '')))
      .reduce((sum, c) => sum + Number(c.amount || 0), 0);
    const pendingAmount = comms
      .filter((c) => ['Pending', 'Eligible', 'Held'].includes(String(c.status || '')))
      .reduce((sum, c) => sum + Number(c.amount || 0), 0);

    const processingWithdrawals = (rawPayouts || [])
      .filter((p) => ['Pending', 'Requested', 'Processing'].includes(String(p.status || '')))
      .reduce((sum, p) => sum + Number(p.amount || 0), 0);

    const walletBalance = Number(profile?.walletBalance || 0);
    const withdrawableBalance = Math.max(0, walletBalance - processingWithdrawals);
    const totalEarnings = Math.max(Number(profile?.totalEarnings || 0), approvedAmount);

    return {
      total,
      successful,
      pending,
      approvedAmount,
      pendingAmount,
      totalEarnings,
      withdrawableBalance,
    };
  }, [rawReferralCommissions, rawPayouts, profile]);

  const workerId = profile?.candidateId ? String(profile.candidateId).trim().toUpperCase() : '';
  const agentUniqueId = workerId || (authUser?.uid ? `AGT-${authUser.uid.slice(0, 8).toUpperCase()}` : 'PENDING');

  const registrationDateText = useMemo(() => {
    const ms = parseDateMs(profile?.createdAt || authUser?.metadata?.creationTime);
    if (!ms) return 'Registered';
    return new Date(ms).toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  }, [profile?.createdAt, authUser?.metadata?.creationTime]);

  const lastSyncDateText = useMemo(() => {
    const ms = parseDateMs(profile?.referIdLastSyncedAt);
    if (!ms) return 'Not synced yet';
    return new Date(ms).toLocaleString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  }, [profile?.referIdLastSyncedAt]);

  const currentSyncStatus: 'Success' | 'Pending' | 'Failed' = useMemo(() => {
    if (referSyncFeedback?.status) return referSyncFeedback.status;
    const raw = String(profile?.referIdSyncStatus || '').trim();
    if (raw === 'Success' || raw === 'Failed' || raw === 'Pending') return raw;
    return profile?.referralId ? 'Success' : 'Pending';
  }, [referSyncFeedback, profile?.referIdSyncStatus, profile?.referralId]);

  useEffect(() => {
    if (profile) {
      setBankForm({
        bankHolder: profile.bankHolder || profile.name || '',
        bankName: profile.bankName || '',
        accountNumber: profile.accountNumber || profile.bankAcc || '',
        ifscCode: profile.ifscCode || profile.bankIfsc || '',
        upiId: profile.upiId || '',
      });
    }
  }, [profile]);

  // Ensure workers/{uid} document exists & tracks active referral_id without touching counters
  useEffect(() => {
    if (!db || !authUser?.uid || !referralCode || workerDocLoading) return;
    if (workerDoc && workerDoc.referral_id === referralCode) return;
    syncWorkerDocument(db, {
      uid: authUser.uid,
      referralId: referralCode,
      candidateId: workerId || undefined,
      name: agentDisplayName,
    });
  }, [db, authUser?.uid, referralCode, workerId, agentDisplayName, workerDoc, workerDocLoading]);

  const handleCopyId = (value: string, label: string) => {
    if (!value) return;
    navigator.clipboard.writeText(value);
    setCopiedReferId(true);
    setTimeout(() => setCopiedReferId(false), 1800);
    toast({
      title: `${label} Copied!`,
      description: `${value} कॉपी हो गया है। इसे Dukaango या वेंडर प्रोफाइल पर उपयोग करें।`,
    });
  };

  const handleCopyReferralLink = () => {
    if (!personalReferralLink) return;
    navigator.clipboard.writeText(personalReferralLink);
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 1800);
    toast({
      title: 'Referral Link Copied!',
      description: `शेयर करें और हर योग्य रेफरल पर ₹${referralConfig.commissionAmount} कमाएं।`,
    });
  };

  const handleShareReferralLink = () => {
    if (!personalReferralLink) return;
    const text = `Join JobConnect Pro with my Referral ID ${referralCode}: ${personalReferralLink}`;
    if (typeof navigator !== 'undefined' && navigator.share) {
      navigator
        .share({
          title: 'Join JobConnect Pro',
          text,
          url: personalReferralLink,
        })
        .catch(() => handleCopyReferralLink());
    } else {
      handleCopyReferralLink();
    }
  };

  const handleCreateCleanReferId = async () => {
    if (!authUser || !db) return;
    setCreatingReferId(true);
    try {
      const res = await reserveUniqueReferId(db, {
        uid: authUser.uid,
        displayName: agentDisplayName,
        email: authUser.email,
        candidateId: workerId || undefined,
      });
      if (!res.ok || !res.referId) {
        toast({
          title: 'ID Creation Failed',
          description: res.error || 'Could not generate a new Refer ID.',
          variant: 'destructive',
        });
        return;
      }
      setReferSyncFeedback({
        status: 'Success',
        message: `नया यूनिक Refer ID (${res.referId}) सफलतापूर्वक क्रिएट और लाइव हो गया है।`,
      });
      toast({
        title: `New Refer ID Created: ${res.referId}`,
        description: 'आपका नया साफ और यूनिक Refer ID प्रोफाइल और एक्सटर्नल वेबसाइट के लिए तैयार है।',
      });
    } catch (err) {
      console.error('Create Refer ID error:', err);
      toast({
        title: 'ID Creation Error',
        description: 'Refer ID बनाते समय समस्या आई। कृपया पुनः प्रयास करें।',
        variant: 'destructive',
      });
    } finally {
      setCreatingReferId(false);
    }
  };

  const handleSyncReferIdFromDukaango = async (mode: 'auto' | 'manual' = 'manual') => {
    if (!authUser || !db) return;
    setSyncingReferId(true);
    const attemptedAt = new Date().toISOString();

    try {
      const token = await authUser.getIdToken();
      const res = await fetch('/api/referrals/sync-refer-id', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          agentId: workerId || undefined,
          vendorProfileId: profile?.externalVendorProfileId || undefined,
          currentReferId: referralCode || undefined,
          mode,
        }),
      });

      const json = await res.json().catch(() => ({}));

      if (!res.ok) {
        const errMessage = json?.error || 'Could not synchronize Refer ID from Dukaango.';
        setReferSyncFeedback({ status: 'Failed', message: errMessage });
        await addDoc(collection(db, 'refer_id_sync_logs'), {
          agentUid: authUser.uid,
          agentId: agentUniqueId,
          referId: referralCode || '',
          status: 'Failed',
          mode,
          sourceUrl: 'https://dukaango.com/vendor-dashboard/profile',
          message: errMessage,
          syncedAt: attemptedAt,
        }).catch(() => {});
        await setDoc(
          doc(db, 'candidates', authUser.uid),
          { referIdSyncStatus: 'Failed', referIdLastSyncedAt: attemptedAt },
          { merge: true }
        ).catch(() => {});
        if (mode === 'manual') {
          toast({ title: 'Refer ID Sync Failed', description: errMessage, variant: 'destructive' });
        }
        return;
      }

      if (json.found && json.referId) {
        const incomingReferId = String(json.referId).trim().toUpperCase();

        // Duplicate Refer ID protection: ensure another agent doesn't already own this Refer ID
        const codeDocRef = doc(db, 'referral_codes', incomingReferId);
        const existingCodeSnap = await getDoc(codeDocRef);
        if (
          existingCodeSnap.exists() &&
          existingCodeSnap.data()?.candidateUid &&
          existingCodeSnap.data()?.candidateUid !== authUser.uid
        ) {
          const dupMsg = `Refer ID ${incomingReferId} is already assigned to another agent account.`;
          setReferSyncFeedback({ status: 'Failed', message: dupMsg });
          await addDoc(collection(db, 'refer_id_sync_logs'), {
            agentUid: authUser.uid,
            agentId: agentUniqueId,
            referId: incomingReferId,
            status: 'Failed',
            mode,
            sourceUrl: json.sourceUrl || 'https://dukaango.com/vendor-dashboard/profile',
            message: dupMsg,
            syncedAt: attemptedAt,
          }).catch(() => {});
          if (mode === 'manual') {
            toast({ title: 'Duplicate Refer ID Blocked', description: dupMsg, variant: 'destructive' });
          }
          return;
        }

        await setDoc(
          codeDocRef,
          {
            code: incomingReferId,
            candidateUid: authUser.uid,
            candidateId: agentUniqueId,
            candidateName: agentDisplayName,
            sourceUrl: json.sourceUrl || 'https://dukaango.com/vendor-dashboard/profile',
            updatedAt: attemptedAt,
          },
          { merge: true }
        );

        await setDoc(
          doc(db, 'candidates', authUser.uid),
          {
            referralId: incomingReferId,
            externalVendorProfileId: json.vendorProfileId || profile?.externalVendorProfileId || '',
            referIdSource: json.sourceUrl || 'https://dukaango.com/vendor-dashboard/profile',
            referIdSyncStatus: 'Success',
            referIdLastSyncedAt: attemptedAt,
          },
          { merge: true }
        );

        await addDoc(collection(db, 'refer_id_sync_logs'), {
          agentUid: authUser.uid,
          agentId: agentUniqueId,
          referId: incomingReferId,
          status: 'Success',
          mode,
          sourceUrl: json.sourceUrl || 'https://dukaango.com/vendor-dashboard/profile',
          message: `Synced Refer ID ${incomingReferId} via ${json.syncMethod || 'Dukaango API'}.`,
          syncedAt: attemptedAt,
        }).catch(() => {});

        setReferSyncFeedback({
          status: 'Success',
          message: `Refer ID ${incomingReferId} synchronized from Dukaango.`,
        });
        if (mode === 'manual') {
          toast({
            title: 'Refer ID Synced!',
            description: `Active Refer ID ${incomingReferId} updated from Dukaango profile.`,
          });
        }
        return;
      }

      // Configured or waiting for credentials/mapping
      const pendingMsg =
        json.message || 'Refer ID sync checked. Waiting for external Dukaango profile mapping.';
      setReferSyncFeedback({ status: 'Pending', message: pendingMsg });
      if (mode === 'manual') {
        await setDoc(
          doc(db, 'candidates', authUser.uid),
          { referIdSyncStatus: 'Pending', referIdLastSyncedAt: attemptedAt },
          { merge: true }
        ).catch(() => {});
        await addDoc(collection(db, 'refer_id_sync_logs'), {
          agentUid: authUser.uid,
          agentId: agentUniqueId,
          referId: referralCode || '',
          status: 'Pending',
          mode,
          sourceUrl: json.sourceUrl || 'https://dukaango.com/vendor-dashboard/profile',
          message: pendingMsg,
          syncedAt: attemptedAt,
        }).catch(() => {});
        toast({ title: 'Refer ID Sync Status: Pending', description: pendingMsg });
      }
    } catch (err) {
      console.error('Refer ID sync error:', err);
      const errMsg = 'Network error while syncing Refer ID. Please try again.';
      setReferSyncFeedback({ status: 'Failed', message: errMsg });
      if (mode === 'manual') {
        toast({ title: 'Sync Error', description: errMsg, variant: 'destructive' });
      }
    } finally {
      setSyncingReferId(false);
    }
  };

  // Safe automatic background Refer ID sync once per session
  useEffect(() => {
    if (!authUser || !db || profileLoading) return;
    const sessionKey = `dukaango-refer-autosync-${authUser.uid}`;
    if (typeof window !== 'undefined' && sessionStorage.getItem(sessionKey)) return;
    if (typeof window !== 'undefined') {
      sessionStorage.setItem(sessionKey, '1');
    }
    handleSyncReferIdFromDukaango('auto');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authUser, db, profileLoading]);

  const handleSyncExternalVendors = async () => {
    if (!authUser || !db) return;
    setSyncingExternal(true);
    try {
      const token = await authUser.getIdToken();
      const res = await fetch('/api/referrals/pull-external', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          codes: [referralCode, workerId, authUser.uid].filter(Boolean),
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast({ title: 'Sync Check Failed', description: json.error || 'Could not check external website.', variant: 'destructive' });
        return;
      }

      if (!json.projectBConnected) {
        toast({
          title: 'Live Webhook Mode Active',
          description:
            'जब दूसरी वेबसाइट पर Webhook URL जुड़ा होगा, तो वेंडर डालते ही यहाँ ऑटोमैटिक शो हो जाएगा। (Admin > Website Referral Bridge से कनेक्ट करें)',
        });
        return;
      }

      const existingExtIds = new Set(vendors.map((v) => String(v.externalVendorId || '')));
      let importedCount = 0;

      for (const extVendor of json.vendors || []) {
        if (extVendor.externalVendorId && existingExtIds.has(String(extVendor.externalVendorId))) {
          continue;
        }
        const docId = `PULL_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
        await setDoc(doc(db, 'vendors', docId), {
          ...extVendor,
          id: docId,
          name: extVendor.shopName || extVendor.ownerName || 'External Vendor',
          candidateUid: authUser.uid,
          referredByWorkerId: workerId || referralCode,
          referredByName: agentDisplayName,
          syncedFromExternal: true,
          updatedAt: new Date().toISOString(),
        });
        importedCount += 1;
      }

      toast({
        title: importedCount > 0 ? `${importedCount} New Vendor(s) Synced!` : 'Already Up to Date',
        description:
          importedCount > 0
            ? 'दूसरी वेबसाइट से मिले वेंडर प्रोफाइल आपके डैशबोर्ड में जुड़ गए हैं।'
            : 'कोई नया एक्सटर्नल वेंडर अभी पेंडिंग नहीं है।',
      });
    } catch (err) {
      console.error('External sync error:', err);
      toast({ title: 'Sync Error', description: 'Please try again in a moment.', variant: 'destructive' });
    } finally {
      setSyncingExternal(false);
    }
  };

  const handleSaveBankDetails = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!db || !authUser) {
      toast({ title: 'Sign In Required', description: 'Please sign in to save your bank account.', variant: 'destructive' });
      return;
    }

    const holder = bankForm.bankHolder.trim();
    const bank = bankForm.bankName.trim();
    const acc = bankForm.accountNumber.trim();
    const ifsc = bankForm.ifscCode.trim().toUpperCase();
    const upi = bankForm.upiId.trim();

    if (!holder || !bank || acc.length < 6 || ifsc.length < 4) {
      toast({
        title: 'Incomplete Bank Details',
        description: 'Please enter Account Holder Name, Bank Name, Account Number, and IFSC Code.',
        variant: 'destructive',
      });
      return;
    }

    setSavingBank(true);
    try {
      await setDoc(
        doc(db, 'candidates', authUser.uid),
        {
          bankHolder: holder,
          bankName: bank,
          accountNumber: acc,
          bankAcc: acc,
          ifscCode: ifsc,
          bankIfsc: ifsc,
          upiId: upi,
          bankUpdatedAt: new Date().toISOString(),
        },
        { merge: true }
      );
      setIsEditingBank(false);
      toast({
        title: 'Bank Account Saved!',
        description: 'Your payout bank account is now linked to your dashboard.',
      });
    } catch (err) {
      console.error('Error saving bank account:', err);
      toast({
        title: 'Save Failed',
        description: 'Could not save bank account details. Please try again.',
        variant: 'destructive',
      });
    } finally {
      setSavingBank(false);
    }
  };

  const handleAddVendor = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!db || !authUser || !profile) return;
    if (!vendorName.trim() || !vendorMobile.trim()) {
      toast({ title: 'Incomplete Details', description: 'Please enter Shop Name & Mobile!' });
      return;
    }

    const finalCategory =
      vendorCategory === CUSTOM_CATEGORY_VALUE
        ? customVendorCategory.trim().slice(0, 120)
        : vendorCategory.trim().slice(0, 120);

    if (!finalCategory) {
      toast({
        title: 'Category Required',
        description: 'Please select a category or type your custom Selling / Service category.',
        variant: 'destructive',
      });
      return;
    }

    const cleanVendorReferId = vendorReferId
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9_-]/g, '')
      .slice(0, 64);

    const resolvedBusinessType =
      vendorBusinessType === 'selling'
        ? 'Selling'
        : vendorBusinessType === 'service'
          ? 'Service'
          : getBusinessTypeForCategory(finalCategory);

    try {
      const newVendor = {
        name: vendorName.trim().slice(0, 160),
        shopName: vendorName.trim().slice(0, 160),
        ownerName: vendorName.trim().slice(0, 160),
        category: finalCategory,
        businessType: resolvedBusinessType,
        mobile: vendorMobile.trim().slice(0, 32),
        vendorReferId: cleanVendorReferId,
        externalVendorId: cleanVendorReferId,
        status: 'Verified',
        commission: 250,
        candidateUid: authUser.uid,
        referredByCode: referralCode,
        referredByWorkerId: profile.candidateId || referralCode,
        referredByName: agentDisplayName,
        createdAt: new Date().toISOString(),
      };

      await addDoc(collection(db, 'vendors'), newVendor);
      await updateDoc(doc(db, 'candidates', authUser.uid), {
        walletBalance: increment(250),
        totalEarnings: increment(250),
      });

      setVendorName('');
      setVendorMobile('');
      setVendorReferId('');
      setCustomVendorCategory('');
      setCategorySearch('');
      toast({
        title: 'Vendor Added!',
        description: cleanVendorReferId
          ? `Vendor Refer ID (${cleanVendorReferId}) linked • +₹250 Commission Credited.`
          : '+₹250 Commission Credited.',
      });
    } catch (err) {
      console.error('Error adding vendor:', err);
      toast({ title: 'Save Failed', variant: 'destructive' });
    }
  };

  if (profileLoading) {
    return (
      <div className="flex flex-col items-center justify-center h-[70vh] gap-6">
        <div className="relative">
          <Loader2 className="h-16 w-16 animate-spin text-blue-600" />
          <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 h-6 w-6 flex items-center justify-center">
            <Diamond className="h-4 w-4 text-blue-400 rotate-45" />
          </div>
        </div>
        <p className="text-[12px] font-black uppercase tracking-[0.5em] text-slate-500 animate-pulse text-center">
          Loading Your Agent Dashboard...
        </p>
      </div>
    );
  }

  const mergedDashVendors = mergeAgentVendors(vendors, referredVendors);
  const dashVendorStats = computeVendorStats(mergedDashVendors);
  const verifiedCount = dashVendorStats.verifiedCount;
  const pendingCount = dashVendorStats.pendingCount;
  const externalCount = dashVendorStats.externalVendorsCount;
  const livePerformancePct =
    dashVendorStats.totalShops > 0 ? Math.round((verifiedCount / dashVendorStats.totalShops) * 100) : 0;

  const referredVerifiedFallback = referredVendors.filter(
    (v: any) => String(v.status || '').toLowerCase() === 'verified'
  ).length;
  const totalVendorsJoined =
    typeof workerDoc?.total_joined === 'number' ? workerDoc.total_joined : referredVendors.length;
  const totalVendorsVerified =
    typeof workerDoc?.total_verified === 'number' ? workerDoc.total_verified : referredVerifiedFallback;

  const stageUnlocked = profile?.kycStatus === 'Verified' || profile?.applicationStatus === 'Verified';
  const savedAccountNumber = profile?.accountNumber || profile?.bankAcc || '';
  const savedIfscCode = profile?.ifscCode || profile?.bankIfsc || '';
  const hasBankLinked = Boolean(profile?.bankName && savedAccountNumber && savedIfscCode);
  const maskedAccount =
    savedAccountNumber.length > 4
      ? `${'•'.repeat(Math.max(4, savedAccountNumber.length - 4))}${savedAccountNumber.slice(-4)}`
      : savedAccountNumber;

  const isAccountSuspended = String(profile?.status || '').toUpperCase() === 'SUSPENDED';
  const agentPhone = profile?.phone || authUser?.phoneNumber || '';
  const isPhoneVerified = Boolean(authUser?.phoneNumber) || Boolean(profile?.phoneVerified && agentPhone);
  const agentEmail = profile?.email || authUser?.email || '';
  const isEmailVerified = Boolean(authUser?.emailVerified) || Boolean(profile?.emailVerified);

  const handleResendEmailVerification = async () => {
    setSendingEmailVerify(true);
    await sendVerificationEmail();
    setSendingEmailVerify(false);
  };

  return (
    <div className="space-y-6 sm:space-y-8 animate-in slide-in-from-bottom-8 duration-700">
      {isAccountSuspended && (
        <div className="rounded-3xl bg-rose-50 border-2 border-rose-300 p-5 flex items-start gap-3 text-rose-900 shadow-sm">
          <AlertCircle className="w-6 h-6 shrink-0 text-rose-600 mt-0.5" />
          <div>
            <p className="text-sm font-black uppercase tracking-wide">Account Suspended by Admin</p>
            <p className="text-xs font-bold text-rose-800 mt-0.5">
              आपका एजेंट अकाउंट एडमिन द्वारा अस्थायी रूप से सस्पेंड किया गया है। सहायता के लिए Help Center से संपर्क करें।
            </p>
          </div>
        </div>
      )}

      {/* Personalized 3D Welcome Banner with Agent Name + Referral/Vendor ID */}
      <div className="box-3d-global bg-white px-5 sm:px-8 py-6 rounded-3xl flex flex-col lg:flex-row lg:items-center justify-between gap-5">
        <div className="flex items-center gap-4 sm:gap-5">
          <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl bg-gradient-to-br from-indigo-600 via-blue-600 to-pink-600 flex items-center justify-center text-white shadow-xl shrink-0">
            <UserCheck className="w-7 h-7 sm:w-8 sm:h-8 text-white" />
          </div>
          <div>
            <span
              className={cn(
                'inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-widest',
                isAccountSuspended
                  ? 'bg-rose-100 text-rose-800'
                  : 'bg-emerald-100 text-emerald-800'
              )}
            >
              <Activity className="w-3 h-3" /> {isAccountSuspended ? 'Account Suspended' : 'Active Agent Account'}
            </span>
            <h1 className="text-2xl sm:text-3xl lg:text-4xl font-black tracking-tight text-slate-900 mt-1.5 uppercase">
              WELCOME, {agentDisplayName}!
            </h1>
            <p className="text-xs sm:text-sm font-bold text-slate-600 mt-0.5">
              स्वागत है, <span className="text-indigo-600 font-black">{agentDisplayName}</span> — आपका पूरा लाइव एजेंट डैशबोर्ड तैयार है।
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <DirectApplyPosterShareButton
            variant="compact"
            referralCode={referralCode}
            label="Share Job + Poster"
          />
          <Link
            href="/candidate/notebook"
            className="group inline-flex items-center gap-3 px-4 py-2.5 rounded-2xl bg-gradient-to-r from-amber-500 via-orange-500 to-rose-500 hover:from-amber-600 hover:via-orange-600 hover:to-rose-600 text-white border-2 border-amber-200/80 shadow-[0_5px_0_0_#9a3412,0_12px_24px_-6px_rgba(249,115,22,0.45)] hover:-translate-y-0.5 active:translate-y-0.5 transition-all"
          >
            <span className="w-9 h-9 rounded-xl bg-white/20 border border-white/40 flex items-center justify-center shrink-0">
              <BookMarked className="w-5 h-5 text-white stroke-[2.75]" />
            </span>
            <div className="leading-tight">
              <p className="text-[9px] font-black uppercase tracking-widest text-amber-100">Special Tool</p>
              <p className="text-xs sm:text-sm font-black uppercase tracking-wide text-white">Business Diary</p>
            </div>
          </Link>

          <div className="bg-gradient-to-r from-sky-50 via-indigo-50 to-emerald-50 border-2 border-indigo-300 rounded-2xl px-4 py-2.5 flex items-center gap-3 shadow-sm">
            <div>
              <p className="text-[10px] font-black text-indigo-700 uppercase tracking-wider">My Refer ID</p>
              <p className="text-xl sm:text-2xl font-mono font-black tracking-[0.12em] text-slate-900 tabular-nums">
                {referralCode || 'CREATING...'}
              </p>
            </div>
            <Button
              type="button"
              size="icon"
              onClick={() => handleCopyId(referralCode, 'Refer ID')}
              className="h-10 w-10 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white shadow-md shrink-0"
              aria-label="Copy Refer ID"
            >
              {copiedReferId ? <Check className="h-5 w-5" /> : <Copy className="h-5 w-5" />}
            </Button>
          </div>

          <div
            className={cn(
              'px-4 py-3 rounded-2xl text-[10px] font-black border-b-4 uppercase tracking-widest shadow-md',
              stageUnlocked
                ? 'bg-emerald-100 text-emerald-800 border-emerald-600'
                : 'bg-amber-400 text-slate-950 border-amber-700'
            )}
          >
            {stageUnlocked ? 'VERIFIED AGENT' : 'VERIFICATION PENDING'}
          </div>
        </div>
      </div>

      {/* AGENT PROFILE & BIG BOLD REFER ID CARD */}
      <Card className="box-3d-blue rounded-3xl overflow-hidden">
        <CardContent className="p-5 sm:p-8 space-y-6">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-blue-200/80 pb-5">
            <div className="flex items-center gap-4 min-w-0">
              <div className="w-13 h-13 rounded-2xl bg-gradient-to-br from-sky-500 to-indigo-600 text-white flex items-center justify-center shadow-lg shrink-0 border-2 border-white">
                <Link2 className="w-6 h-6 stroke-[2.5]" />
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2.5">
                  <h2 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
                    Agent Profile &amp; Active Refer ID
                  </h2>
                  <span
                    className={cn(
                      'text-xs font-extrabold px-2.5 py-0.5 rounded-lg',
                      currentSyncStatus === 'Success'
                        ? 'bg-emerald-100 text-emerald-800'
                        : currentSyncStatus === 'Failed'
                          ? 'bg-rose-100 text-rose-800'
                          : 'bg-amber-100 text-amber-800'
                    )}
                  >
                    Sync: {currentSyncStatus}
                  </span>
                </div>
                <p className="text-xs sm:text-sm font-semibold text-slate-600 mt-0.5">
                  Linked with Dukaango Vendor Profile (dukaango.com/vendor-dashboard/profile)
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              {!profile?.referralId ? (
                <Button
                  type="button"
                  disabled={creatingReferId}
                  onClick={handleCreateCleanReferId}
                  className="h-11 px-4 rounded-xl bg-white hover:bg-emerald-50 text-emerald-800 border-2 border-emerald-300 font-black text-xs shadow-sm whitespace-nowrap"
                >
                  {creatingReferId ? (
                    <>
                      <Loader2 className="w-4 h-4 mr-1.5 animate-spin" /> Generating...
                    </>
                  ) : (
                    <>
                      <ShieldCheck className="w-4 h-4 mr-1.5" /> Generate Permanent ID
                    </>
                  )}
                </Button>
              ) : (
                <span className="inline-flex items-center gap-1.5 h-11 px-4 rounded-xl bg-emerald-50 border-2 border-emerald-200 text-emerald-800 font-black text-xs whitespace-nowrap">
                  <Lock className="w-3.5 h-3.5" /> Permanent ID Locked
                </span>
              )}
              <Button
                type="button"
                disabled={syncingReferId}
                onClick={() => handleSyncReferIdFromDukaango('manual')}
                className="h-11 px-4 rounded-xl bg-gradient-to-r from-sky-600 to-indigo-600 hover:from-sky-700 hover:to-indigo-700 text-white font-black text-xs shadow-md whitespace-nowrap"
              >
                {syncingReferId ? (
                  <>
                    <Loader2 className="w-4 h-4 mr-1.5 animate-spin" /> Syncing...
                  </>
                ) : (
                  <>
                    <RefreshCw className="w-4 h-4 mr-1.5" /> Sync Refer ID
                  </>
                )}
              </Button>
            </div>
          </div>

          {/* BIG & BOLD PERMANENT AGENT ID & REFER ID SPOTLIGHT BANNER */}
          <div className="rounded-3xl bg-gradient-to-r from-white via-sky-50 to-emerald-50 border-2 border-indigo-300 p-5 sm:p-7 shadow-md flex flex-col lg:flex-row lg:items-center justify-between gap-5">
            <div className="space-y-2 min-w-0">
              <div className="flex flex-wrap items-center gap-4">
                <div>
                  <p className="text-[11px] font-black uppercase tracking-[0.18em] text-indigo-700">
                    Permanent Refer ID (रेफर आईडी)
                  </p>
                  <p className="text-3xl sm:text-4xl font-mono font-black tracking-[0.12em] text-slate-950 break-all select-all tabular-nums leading-tight">
                    {referralCode || 'PENDING'}
                  </p>
                </div>
                <div className="pl-0 sm:pl-4 sm:border-l-2 border-indigo-200">
                  <p className="text-[11px] font-black uppercase tracking-[0.18em] text-sky-700">
                    Permanent Agent ID (एजेंट आईडी)
                  </p>
                  <p className="text-xl sm:text-2xl font-mono font-black tracking-[0.1em] text-indigo-800 break-all select-all tabular-nums leading-tight">
                    {agentUniqueId}
                  </p>
                </div>
              </div>
              <p className="text-xs sm:text-sm font-semibold text-slate-600">
                दोनों IDs स्थायी और यूनिक हैं — अपना Refer ID या Referral Link शेयर करके हर योग्य रेफरल पर कमीशन कमाएं।
              </p>
            </div>

            <div className="flex flex-wrap sm:flex-nowrap items-center gap-2.5 shrink-0">
              <Button
                type="button"
                onClick={() => handleCopyId(referralCode, 'Refer ID')}
                className="h-12 px-5 rounded-2xl bg-gradient-to-r from-indigo-600 via-blue-600 to-sky-600 hover:from-indigo-700 hover:to-sky-700 text-white font-black text-xs sm:text-sm shadow-lg whitespace-nowrap"
              >
                {copiedReferId ? (
                  <>
                    <Check className="w-4 h-4 mr-1.5" /> Copied!
                  </>
                ) : (
                  <>
                    <Copy className="w-4 h-4 mr-1.5" /> Copy Refer ID
                  </>
                )}
              </Button>
              <Button
                type="button"
                onClick={handleShareReferralLink}
                className="h-12 px-5 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white font-black text-xs sm:text-sm shadow-md whitespace-nowrap"
              >
                <Share2 className="w-4 h-4 mr-1.5" /> Share Referral Link
              </Button>
            </div>
          </div>

          {/* COMPLETE 8-FIELD AGENT PROFILE SUMMARY GRID */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
            <div className="rounded-2xl bg-white/95 border border-sky-200 p-4 flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-sky-100 text-sky-700 flex items-center justify-center shrink-0">
                <UserCheck className="w-5 h-5 stroke-[2.5]" />
              </div>
              <div className="min-w-0">
                <p className="text-[11px] font-bold text-slate-500">Agent Name</p>
                <p className="text-base font-black text-slate-900 truncate mt-0.5">{agentDisplayName}</p>
              </div>
            </div>

            <div className="rounded-2xl bg-white/95 border border-indigo-200 p-4 flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-indigo-100 text-indigo-700 flex items-center justify-center shrink-0">
                <ShieldCheck className="w-5 h-5 stroke-[2.5]" />
              </div>
              <div className="min-w-0">
                <p className="text-[11px] font-bold text-slate-500">Agent ID</p>
                <p className="text-sm font-mono font-black text-indigo-800 truncate mt-0.5 tabular-nums">
                  {agentUniqueId}
                </p>
              </div>
            </div>

            <div className="rounded-2xl bg-white/95 border border-emerald-200 p-4 flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                <Hash className="w-5 h-5 stroke-[2.5]" />
              </div>
              <div className="min-w-0">
                <p className="text-[11px] font-bold text-slate-500">Refer ID</p>
                <p className="text-sm font-mono font-black text-emerald-800 truncate mt-0.5 tabular-nums">
                  {referralCode || 'PENDING'}
                </p>
              </div>
            </div>

            <div className="rounded-2xl bg-white/95 border border-teal-200 p-4 flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-teal-100 text-teal-700 flex items-center justify-center shrink-0">
                <Phone className="w-5 h-5 stroke-[2.5]" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-1">
                  <p className="text-[11px] font-bold text-slate-500">Mobile Number</p>
                  <span
                    className={cn(
                      'text-[9px] font-black uppercase px-1.5 py-0.5 rounded',
                      isPhoneVerified ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'
                    )}
                  >
                    {isPhoneVerified ? 'Verified ✓' : 'Unverified'}
                  </span>
                </div>
                <p className="text-sm font-black text-slate-900 truncate mt-0.5 tabular-nums">
                  {agentPhone || 'Not Added'}
                </p>
              </div>
            </div>

            <div className="rounded-2xl bg-white/95 border border-blue-200 p-4 flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-blue-100 text-blue-700 flex items-center justify-center shrink-0">
                <Mail className="w-5 h-5 stroke-[2.5]" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-1">
                  <p className="text-[11px] font-bold text-slate-500">Email Address</p>
                  {isEmailVerified ? (
                    <span className="text-[9px] font-black uppercase px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800">
                      Verified ✓
                    </span>
                  ) : agentEmail ? (
                    <button
                      type="button"
                      disabled={sendingEmailVerify}
                      onClick={handleResendEmailVerification}
                      className="text-[9px] font-black uppercase px-1.5 py-0.5 rounded bg-amber-100 hover:bg-amber-200 text-amber-900 cursor-pointer"
                    >
                      {sendingEmailVerify ? 'Sending...' : 'Verify'}
                    </button>
                  ) : null}
                </div>
                <p className="text-xs font-black text-slate-900 truncate mt-0.5">
                  {agentEmail || 'Not Added'}
                </p>
              </div>
            </div>

            <div className="rounded-2xl bg-white/95 border border-orange-200 p-4 flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-orange-100 text-orange-700 flex items-center justify-center shrink-0">
                <Calendar className="w-5 h-5 stroke-[2.5]" />
              </div>
              <div className="min-w-0">
                <p className="text-[11px] font-bold text-slate-500">Registration Date</p>
                <p className="text-sm font-black text-slate-900 mt-0.5 tabular-nums">{registrationDateText}</p>
              </div>
            </div>

            <div className="rounded-2xl bg-white/95 border border-purple-200 p-4 flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-purple-100 text-purple-700 flex items-center justify-center shrink-0">
                <Activity className="w-5 h-5 stroke-[2.5]" />
              </div>
              <div className="min-w-0">
                <p className="text-[11px] font-bold text-slate-500">Account Status</p>
                <p
                  className={cn(
                    'text-sm font-black mt-0.5',
                    isAccountSuspended
                      ? 'text-rose-700'
                      : stageUnlocked
                        ? 'text-emerald-700'
                        : 'text-slate-900'
                  )}
                >
                  {isAccountSuspended
                    ? 'Suspended'
                    : stageUnlocked
                      ? 'Active & Verified'
                      : 'Active · KYC Pending'}
                </p>
              </div>
            </div>

            <div className="rounded-2xl bg-white/95 border border-emerald-300 p-4 flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                <IndianRupee className="w-5 h-5 stroke-[2.5]" />
              </div>
              <div className="min-w-0">
                <p className="text-[11px] font-bold text-slate-500">Referral Earnings</p>
                <p className="text-base font-black text-emerald-700 mt-0.5 tabular-nums">
                  ₹{referralMetrics.approvedAmount.toLocaleString('en-IN')}
                </p>
              </div>
            </div>
          </div>

          {referSyncFeedback?.message && (
            <div
              className={cn(
                'rounded-2xl px-4 py-3 text-xs font-bold flex items-start gap-2.5 border',
                referSyncFeedback.status === 'Success'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-900 dark:bg-emerald-950/50 dark:border-emerald-800 dark:text-emerald-200'
                  : referSyncFeedback.status === 'Failed'
                    ? 'bg-rose-50 border-rose-200 text-rose-900 dark:bg-rose-950/50 dark:border-rose-800 dark:text-rose-200'
                    : 'bg-sky-50 border-sky-200 text-sky-900 dark:bg-sky-950/50 dark:border-sky-800 dark:text-sky-200'
              )}
            >
              {referSyncFeedback.status === 'Success' ? (
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600" />
              ) : (
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              )}
              <span>{referSyncFeedback.message}</span>
            </div>
          )}
        </CardContent>
      </Card>

      {/* MY MEDALS & ACHIEVEMENTS */}
      <MyMedalsSection compact profileOverride={profile} vendorsOverride={vendors} />

      {/* CANDIDATE REFERRAL & ₹200 COMMISSION HUB */}
      <Card className="box-3d-emerald rounded-3xl overflow-hidden border-2 border-emerald-200/90">
        <CardContent className="p-5 sm:p-8 space-y-6">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-emerald-200/80 pb-5">
            <div className="flex items-center gap-4">
              <div className="w-13 h-13 rounded-2xl bg-gradient-to-br from-emerald-500 to-teal-600 text-white flex items-center justify-center shadow-lg shrink-0 border-2 border-white">
                <Users className="w-6 h-6 stroke-[2.5]" />
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
                    Referral &amp; ₹{referralConfig.commissionAmount} Commission Program
                  </h2>
                  <Badge className="bg-emerald-600 text-white border-none text-[10px] font-black uppercase">
                    ₹{referralConfig.commissionAmount} / Referral
                  </Badge>
                </div>
                <p className="text-xs sm:text-sm font-bold text-slate-600 mt-0.5">
                  अपना Referral Link या QR शेयर करें — जब रेफर किया गया कैंडिडेट वेरिफिकेशन और एडमिन अप्रूवल पूरा करे, ₹{referralConfig.commissionAmount} कमीशन पाएं।
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              <Button
                asChild
                variant="outline"
                className="h-11 px-4 rounded-xl bg-white hover:bg-emerald-50 text-emerald-800 border-2 border-emerald-300 font-black text-xs"
              >
                <Link href="/candidate/referral">
                  View Referral History <ChevronRight className="w-4 h-4 ml-1" />
                </Link>
              </Button>
              <Button
                asChild
                className="h-11 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-black text-xs shadow-md"
              >
                <Link href="/candidate/withdraw">
                  Request Withdrawal <ArrowUpRight className="w-4 h-4 ml-1" />
                </Link>
              </Button>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-center">
            <div className="lg:col-span-9 space-y-4">
              <div className="rounded-2xl bg-white/95 border-2 border-emerald-200 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-[11px] font-black uppercase tracking-wider text-emerald-700">
                    My Personal Referral Link
                  </p>
                  <p className="text-xs sm:text-sm font-mono font-bold text-slate-900 break-all select-all mt-1">
                    {personalReferralLink || 'Generating link...'}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2 shrink-0">
                  <Button
                    type="button"
                    size="sm"
                    onClick={handleCopyReferralLink}
                    className="h-10 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-black text-xs"
                  >
                    {copiedLink ? <Check className="w-4 h-4 mr-1.5" /> : <Copy className="w-4 h-4 mr-1.5" />}
                    {copiedLink ? 'Copied' : 'Copy Link'}
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    onClick={handleShareReferralLink}
                    className="h-10 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-black text-xs"
                  >
                    <Share2 className="w-4 h-4 mr-1.5" /> Share Link
                  </Button>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
                <div className="rounded-2xl bg-white/95 border border-emerald-200 p-3.5">
                  <p className="text-[10px] font-black uppercase text-slate-500">Total Referrals</p>
                  <p className="text-xl font-black text-slate-900 mt-0.5 tabular-nums">
                    {referralMetrics.total}
                  </p>
                </div>
                <div className="rounded-2xl bg-white/95 border border-emerald-200 p-3.5">
                  <p className="text-[10px] font-black uppercase text-slate-500">Successful</p>
                  <p className="text-xl font-black text-emerald-700 mt-0.5 tabular-nums">
                    {referralMetrics.successful}
                  </p>
                </div>
                <div className="rounded-2xl bg-white/95 border border-amber-200 p-3.5">
                  <p className="text-[10px] font-black uppercase text-slate-500">Pending</p>
                  <p className="text-xl font-black text-amber-700 mt-0.5 tabular-nums">
                    {referralMetrics.pending}
                  </p>
                </div>
                <div className="rounded-2xl bg-white/95 border border-teal-200 p-3.5">
                  <p className="text-[10px] font-black uppercase text-slate-500">Approved Comm.</p>
                  <p className="text-xl font-black text-teal-700 mt-0.5 tabular-nums">
                    ₹{referralMetrics.approvedAmount.toLocaleString('en-IN')}
                  </p>
                </div>
                <div className="rounded-2xl bg-white/95 border border-blue-200 p-3.5">
                  <p className="text-[10px] font-black uppercase text-slate-500">Total Earnings</p>
                  <p className="text-xl font-black text-blue-700 mt-0.5 tabular-nums">
                    ₹{referralMetrics.totalEarnings.toLocaleString('en-IN')}
                  </p>
                </div>
                <div className="rounded-2xl bg-white/95 border border-indigo-200 p-3.5">
                  <p className="text-[10px] font-black uppercase text-slate-500">Withdrawable</p>
                  <p className="text-xl font-black text-indigo-700 mt-0.5 tabular-nums">
                    ₹{referralMetrics.withdrawableBalance.toLocaleString('en-IN')}
                  </p>
                </div>
              </div>
            </div>

            <div className="lg:col-span-3 flex flex-col items-center justify-center rounded-2xl bg-white/95 border-2 border-emerald-200 p-4 text-center">
              <p className="text-[10px] font-black uppercase tracking-wider text-slate-600 mb-2 flex items-center gap-1">
                <QrCode className="w-3.5 h-3.5 text-emerald-600" /> Scan to Join
              </p>
              {personalReferralLink && (
                <QRCodeSVG value={personalReferralLink} size={112} includeMargin />
              )}
              <p className="text-[11px] font-mono font-black text-indigo-700 mt-1.5">
                {referralCode}
              </p>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* LIVE REFERRAL METRICS: Total Vendors Joined & Total Vendors Verified */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5 sm:gap-6">
        <Card className="box-3d-amber rounded-3xl overflow-hidden border-2 border-amber-200/90">
          <CardContent className="p-6 sm:p-8 flex items-center justify-between gap-4">
            <div className="space-y-1.5 min-w-0">
              <p className="text-xs font-black uppercase tracking-[0.18em] text-amber-800">
                Total Vendors Joined
              </p>
              <p className="text-4xl sm:text-5xl font-black text-slate-950 tracking-tight tabular-nums">
                {totalVendorsJoined.toLocaleString('en-IN')}
              </p>
              <p className="text-xs font-bold text-slate-600">
                Live count synced via Dukaango Referral Webhook
              </p>
            </div>
            <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-amber-500 to-orange-600 text-white flex items-center justify-center shadow-lg shrink-0">
              <Store className="w-8 h-8 stroke-[2.4]" />
            </div>
          </CardContent>
        </Card>

        <Card className="box-3d-emerald rounded-3xl overflow-hidden border-2 border-emerald-200/90">
          <CardContent className="p-6 sm:p-8 flex items-center justify-between gap-4">
            <div className="space-y-1.5 min-w-0">
              <p className="text-xs font-black uppercase tracking-[0.18em] text-emerald-800">
                Total Vendors Verified
              </p>
              <p className="text-4xl sm:text-5xl font-black text-slate-950 tracking-tight tabular-nums">
                {totalVendorsVerified.toLocaleString('en-IN')}
              </p>
              <p className="text-xs font-bold text-slate-600">
                {totalVendorsJoined > 0
                  ? `${Math.round((totalVendorsVerified / totalVendorsJoined) * 100)}% verification conversion rate`
                  : 'Verified vendor activations appear here live'}
              </p>
            </div>
            <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-emerald-500 to-teal-600 text-white flex items-center justify-center shadow-lg shrink-0">
              <CheckCircle2 className="w-8 h-8 stroke-[2.4]" />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* REFERRED VENDORS LIST TABLE */}
      <Card className="box-3d-global bg-white rounded-3xl overflow-hidden">
        <CardContent className="p-5 sm:p-8 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-4">
            <div className="flex items-center gap-3.5">
              <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-emerald-600 to-sky-600 text-white flex items-center justify-center shadow-lg shrink-0">
                <UserCheck className="w-6 h-6" />
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-lg sm:text-xl font-black text-slate-900 uppercase tracking-tight">
                    Referred Vendors List
                  </h2>
                  <Badge className="bg-slate-100 text-slate-800 border border-slate-200 font-black text-[10px] uppercase">
                    {referredVendors.length} Synced
                  </Badge>
                </div>
                <p className="text-xs font-bold text-slate-600 mt-0.5">
                  Real-time list of vendors enrolled with your Refer ID ({referralCode || 'PENDING'})
                </p>
              </div>
            </div>
          </div>

          {referredVendorsLoading ? (
            <div className="flex items-center justify-center py-10 gap-3 text-slate-500 font-bold text-sm">
              <Loader2 className="w-5 h-5 animate-spin text-indigo-600" />
              Loading referred vendors...
            </div>
          ) : referredVendors.length === 0 ? (
            <div className="rounded-2xl bg-slate-50 border-2 border-dashed border-slate-200 p-8 text-center space-y-2">
              <p className="text-sm font-black text-slate-800 uppercase">
                No Referred Vendors Tracked Yet
              </p>
              <p className="text-xs font-bold text-slate-600 max-w-lg mx-auto">
                Share your Refer ID (<span className="font-mono text-indigo-700">{referralCode || 'PENDING'}</span>) on Dukaango. As soon as a vendor joins or gets verified, they will appear here automatically.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto rounded-2xl border border-slate-200">
              <table className="w-full text-left border-collapse min-w-[600px]">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200">
                    <th className="py-3.5 px-4 text-[11px] font-black uppercase tracking-wider text-slate-600">
                      Vendor Name
                    </th>
                    <th className="py-3.5 px-4 text-[11px] font-black uppercase tracking-wider text-slate-600">
                      Business Name
                    </th>
                    <th className="py-3.5 px-4 text-[11px] font-black uppercase tracking-wider text-slate-600">
                      Join Date
                    </th>
                    <th className="py-3.5 px-4 text-[11px] font-black uppercase tracking-wider text-slate-600 text-right">
                      Status
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 bg-white">
                  {referredVendors.map((rv: any) => {
                    const isVerified = String(rv.status || '').toLowerCase() === 'verified';
                    const joinMs = parseDateMs(rv.joinedAt || rv.timestamp);
                    const joinDateLabel = joinMs
                      ? new Date(joinMs).toLocaleDateString('en-IN', {
                          day: '2-digit',
                          month: 'short',
                          year: 'numeric',
                        })
                      : 'Recent';
                    return (
                      <tr key={rv.id || rv.vendor_id} className="hover:bg-slate-50/80 transition-colors">
                        <td className="py-3.5 px-4">
                          <p className="text-sm font-black text-slate-900">{rv.vendor_name || 'Vendor'}</p>
                          {rv.phone && (
                            <p className="text-[11px] font-bold text-slate-500 mt-0.5 flex items-center gap-1">
                              <Phone className="w-3 h-3 text-slate-400" /> {rv.phone}
                            </p>
                          )}
                        </td>
                        <td className="py-3.5 px-4 text-sm font-bold text-slate-800">
                          {rv.business_name || '—'}
                        </td>
                        <td className="py-3.5 px-4 text-xs font-bold text-slate-600 tabular-nums whitespace-nowrap">
                          {joinDateLabel}
                        </td>
                        <td className="py-3.5 px-4 text-right">
                          <span
                            className={cn(
                              'inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-black border',
                              isVerified
                                ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
                                : 'bg-yellow-100 text-yellow-800 border-yellow-300'
                            )}
                          >
                            <span
                              className={cn(
                                'w-1.5 h-1.5 rounded-full',
                                isVerified ? 'bg-emerald-600' : 'bg-yellow-600'
                              )}
                            />
                            {isVerified ? 'Verified' : 'Joined'}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Live External Website Vendors (Always Visible with Full Profile!) */}
      <Card className="box-3d-global bg-white rounded-3xl overflow-hidden">
        <CardContent className="p-5 sm:p-8 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-100 pb-4">
            <div className="flex items-center gap-3.5">
              <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-blue-600 to-indigo-600 text-white flex items-center justify-center shadow-lg shrink-0">
                <Globe className="w-6 h-6" />
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-lg sm:text-xl font-black text-slate-900 uppercase tracking-tight">
                    Referred &amp; External Website Vendors
                  </h2>
                  <Badge className="bg-blue-100 text-blue-800 border-none font-black text-[10px] uppercase">
                    {dashVendorStats.totalShops} Total • {dashVendorStats.externalWebsitesCount} Websites
                  </Badge>
                </div>
                <p className="text-xs font-bold text-slate-600 mt-0.5">
                  दूसरी वेबसाइट पर आपका Referral/Vendor ID (<span className="font-mono text-indigo-700">{referralCode}</span>) ऐड करने वाले हर वेंडर का नाम और पूरा प्रोफाइल
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                variant="outline"
                disabled={syncingExternal}
                onClick={handleSyncExternalVendors}
                className="h-10 px-4 rounded-xl border-2 font-black uppercase text-[10px] tracking-wider"
              >
                {syncingExternal ? (
                  <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" />
                ) : (
                  <RefreshCw className="w-3.5 h-3.5 mr-1.5" />
                )}
                Sync External
              </Button>
              <Button
                asChild
                className="h-10 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-black uppercase text-[10px] tracking-wider"
              >
                <Link href="/candidate/referral">All Referrals</Link>
              </Button>
            </div>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="rounded-2xl bg-indigo-50/80 border-2 border-indigo-200 p-3.5">
              <p className="text-[10px] font-black uppercase tracking-wider text-indigo-700">Total Vendor Shops</p>
              <p className="text-2xl font-black text-slate-900 mt-0.5 tabular-nums">{dashVendorStats.totalShops}</p>
              <p className="text-[10px] font-bold text-indigo-600">कुल वेंडर शॉप बना</p>
            </div>
            <div className="rounded-2xl bg-amber-50/80 border-2 border-amber-200 p-3.5">
              <p className="text-[10px] font-black uppercase tracking-wider text-amber-700">Pending Vendors</p>
              <p className="text-2xl font-black text-slate-900 mt-0.5 tabular-nums">{dashVendorStats.pendingCount}</p>
              <p className="text-[10px] font-bold text-amber-700">पेंडिंग वेंडर</p>
            </div>
            <div className="rounded-2xl bg-blue-50/80 border-2 border-blue-200 p-3.5">
              <p className="text-[10px] font-black uppercase tracking-wider text-blue-700">External Websites</p>
              <p className="text-2xl font-black text-slate-900 mt-0.5 tabular-nums">{dashVendorStats.externalWebsitesCount}</p>
              <p className="text-[10px] font-bold text-blue-700">{dashVendorStats.externalVendorsCount} Synced Vendors</p>
            </div>
            <div className="rounded-2xl bg-emerald-50/80 border-2 border-emerald-200 p-3.5">
              <p className="text-[10px] font-black uppercase tracking-wider text-emerald-700">Verified Vendors</p>
              <p className="text-2xl font-black text-slate-900 mt-0.5 tabular-nums">{dashVendorStats.verifiedCount}</p>
              <p className="text-[10px] font-bold text-emerald-700">वेरीफाई वेंडर</p>
            </div>
          </div>

          {mergedDashVendors.length === 0 ? (
            <div className="rounded-2xl bg-slate-50 border-2 border-dashed border-slate-200 p-6 text-center space-y-2">
              <p className="text-sm font-black text-slate-800 uppercase">
                अभी कोई वेंडर लिंक नहीं हुआ है
              </p>
              <p className="text-xs font-bold text-slate-600 max-w-xl mx-auto">
                अपना ID (<span className="font-mono text-indigo-700">{referralCode}</span>
                {workerId && workerId !== referralCode ? ` या ${workerId}` : ''}) दूसरी वेबसाइट पर ऐड करें और सुनिश्चित करें कि एडमिन ने <strong>Website Referral Bridge</strong> से दूसरी वेबसाइट को कनेक्ट कर दिया है।
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {mergedDashVendors.slice(0, 6).map((v: any) => {
                const verified = isVendorVerified(v.status);
                const shop = v.shopName || v.name || 'Vendor';
                const owner = v.ownerName && v.ownerName !== shop ? v.ownerName : '';
                const subInfo = resolveVendorSubscription(v);
                const address =
                  v.fullFormattedAddress ||
                  [v.address, v.city, v.state, v.pincode].filter(Boolean).join(', ') ||
                  'Not Provided';
                return (
                  <div
                    key={v.id}
                    className="p-4 rounded-2xl bg-slate-50 border-2 border-slate-200 flex flex-col justify-between gap-3 hover:border-indigo-400 transition-colors"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-start gap-3 min-w-0">
                        <div className="h-11 w-11 rounded-xl bg-indigo-600 text-white flex items-center justify-center font-black text-sm shrink-0 shadow">
                          <Store className="h-5 w-5" />
                        </div>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <p className="text-sm font-black text-slate-900 uppercase truncate">{shop}</p>
                            {v.syncedFromExternal && (
                              <Badge className="bg-blue-100 text-blue-700 border-none text-[9px] font-black uppercase">
                                External
                              </Badge>
                            )}
                            <Badge
                              className={cn(
                                'border-none text-[9px] font-black uppercase',
                                subInfo.hasSubscription
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : 'bg-orange-100 text-orange-800'
                              )}
                            >
                              {subInfo.label}
                            </Badge>
                          </div>
                          {owner && <p className="text-xs font-bold text-slate-700">Owner: {owner}</p>}
                          <p className="text-[11px] font-bold text-slate-600 flex items-center gap-1 mt-1">
                            <Phone className="h-3 w-3 text-emerald-600" /> {v.mobile || 'N/A'}
                          </p>
                          <p className="text-[11px] font-bold text-slate-600 flex items-start gap-1 mt-0.5">
                            <MapPin className="h-3 w-3 text-indigo-500 mt-0.5 shrink-0" />
                            <span className="line-clamp-1">{address}</span>
                          </p>
                        </div>
                      </div>
                      <Badge
                        className={cn(
                          'rounded-full px-2.5 py-0.5 font-black text-[9px] uppercase border-none shrink-0',
                          verified ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-700'
                        )}
                      >
                        {v.status || 'Pending'}
                      </Badge>
                    </div>
                    <div className="flex items-center justify-between pt-2 border-t border-slate-200">
                      <span className="text-xs font-black text-emerald-600">
                        + ₹{Number(v.commission || 0).toLocaleString('en-IN')}
                      </span>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => setSelectedVendor(v)}
                        className="h-8 rounded-lg border-2 font-black text-[10px] uppercase"
                      >
                        <Eye className="h-3.5 w-3.5 mr-1" /> Full Profile
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Bank Account Setup / Management Card */}
      <Card className="box-3d-global bg-white rounded-3xl overflow-hidden">
        <CardContent className="p-5 sm:p-8 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <div
                className={cn(
                  'w-12 h-12 sm:w-14 sm:h-14 rounded-2xl flex items-center justify-center shrink-0 shadow-sm',
                  hasBankLinked ? 'bg-emerald-50 text-emerald-600' : 'bg-indigo-50 text-indigo-600'
                )}
              >
                <Landmark className="w-6 h-6 sm:w-7 sm:h-7" />
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-lg sm:text-xl font-black text-slate-900 uppercase tracking-tight">
                    Bank Account Details
                  </h2>
                  <Badge
                    className={cn(
                      'border-none text-[10px] font-black uppercase tracking-widest',
                      hasBankLinked ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-800'
                    )}
                  >
                    {hasBankLinked ? 'Linked' : 'Not Added'}
                  </Badge>
                </div>
                <p className="text-xs sm:text-sm text-slate-600 font-bold mt-0.5">
                  {hasBankLinked
                    ? 'Your commission & salary payouts will be sent to this bank account.'
                    : 'Payouts receive karne ke liye apna bank account yahan add karein.'}
                </p>
              </div>
            </div>

            {!isEditingBank && (
              <Button
                type="button"
                onClick={() => setIsEditingBank(true)}
                variant={hasBankLinked ? 'outline' : 'default'}
                className={cn(
                  'h-11 px-5 rounded-xl font-black uppercase text-xs tracking-wider shrink-0',
                  !hasBankLinked && 'bg-indigo-600 hover:bg-indigo-700 text-white shadow-md'
                )}
              >
                {hasBankLinked ? (
                  <>
                    <Pencil className="w-4 h-4 mr-2" /> Edit Bank Details
                  </>
                ) : (
                  <>
                    <Landmark className="w-4 h-4 mr-2" /> Add Bank Account
                  </>
                )}
              </Button>
            )}
          </div>

          {hasBankLinked && !isEditingBank && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 pt-2 border-t border-slate-100">
              <div className="bg-slate-50 rounded-2xl p-4">
                <p className="text-[10px] font-black uppercase tracking-widest text-slate-500">Account Holder</p>
                <p className="text-sm font-black text-slate-900 mt-1 truncate">{profile?.bankHolder || profile?.name || '—'}</p>
              </div>
              <div className="bg-slate-50 rounded-2xl p-4">
                <p className="text-[10px] font-black uppercase tracking-widest text-slate-500">Bank Name</p>
                <p className="text-sm font-black text-slate-900 mt-1 truncate">{profile?.bankName}</p>
              </div>
              <div className="bg-slate-50 rounded-2xl p-4">
                <p className="text-[10px] font-black uppercase tracking-widest text-slate-500">Account Number</p>
                <p className="text-sm font-mono font-black text-slate-900 mt-1">{maskedAccount}</p>
              </div>
              <div className="bg-slate-50 rounded-2xl p-4">
                <p className="text-[10px] font-black uppercase tracking-widest text-slate-500">IFSC / UPI</p>
                <p className="text-sm font-mono font-black text-slate-900 mt-1 truncate">
                  {savedIfscCode}
                  {profile?.upiId ? ` • ${profile.upiId}` : ''}
                </p>
              </div>
            </div>
          )}

          {isEditingBank && (
            <form onSubmit={handleSaveBankDetails} className="pt-4 border-t border-slate-100 space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                <div className="space-y-2">
                  <Label className="text-[10px] font-black uppercase tracking-widest text-slate-600 ml-1">
                    Account Holder Name *
                  </Label>
                  <input
                    type="text"
                    value={bankForm.bankHolder}
                    onChange={(e) => setBankForm((prev) => ({ ...prev, bankHolder: e.target.value }))}
                    placeholder="Account holder full name"
                    className="w-full h-12 bg-slate-50 border-2 border-slate-200 font-bold rounded-xl px-4 text-sm text-slate-900 focus:ring-2 focus:ring-indigo-500 outline-none"
                    required
                  />
                </div>
                <div className="space-y-2">
                  <Label className="text-[10px] font-black uppercase tracking-widest text-slate-600 ml-1">
                    Bank Name *
                  </Label>
                  <input
                    type="text"
                    value={bankForm.bankName}
                    onChange={(e) => setBankForm((prev) => ({ ...prev, bankName: e.target.value }))}
                    placeholder="e.g. State Bank of India"
                    className="w-full h-12 bg-slate-50 border-2 border-slate-200 font-bold rounded-xl px-4 text-sm text-slate-900 focus:ring-2 focus:ring-indigo-500 outline-none"
                    required
                  />
                </div>
                <div className="space-y-2">
                  <Label className="text-[10px] font-black uppercase tracking-widest text-slate-600 ml-1">
                    Account Number *
                  </Label>
                  <input
                    type="text"
                    value={bankForm.accountNumber}
                    onChange={(e) => setBankForm((prev) => ({ ...prev, accountNumber: e.target.value }))}
                    placeholder="Enter bank account number"
                    className="w-full h-12 bg-slate-50 border-2 border-slate-200 font-mono font-bold rounded-xl px-4 text-sm text-slate-900 focus:ring-2 focus:ring-indigo-500 outline-none"
                    required
                  />
                </div>
                <div className="space-y-2">
                  <Label className="text-[10px] font-black uppercase tracking-widest text-slate-600 ml-1">
                    IFSC Code *
                  </Label>
                  <input
                    type="text"
                    value={bankForm.ifscCode}
                    onChange={(e) => setBankForm((prev) => ({ ...prev, ifscCode: e.target.value.toUpperCase() }))}
                    placeholder="e.g. SBIN0001234"
                    className="w-full h-12 bg-slate-50 border-2 border-slate-200 font-mono font-bold uppercase rounded-xl px-4 text-sm text-slate-900 focus:ring-2 focus:ring-indigo-500 outline-none"
                    required
                  />
                </div>
                <div className="space-y-2 sm:col-span-2">
                  <Label className="text-[10px] font-black uppercase tracking-widest text-slate-600 ml-1">
                    UPI ID (Optional)
                  </Label>
                  <input
                    type="text"
                    value={bankForm.upiId}
                    onChange={(e) => setBankForm((prev) => ({ ...prev, upiId: e.target.value }))}
                    placeholder="e.g. yourname@upi"
                    className="w-full h-12 bg-slate-50 border-2 border-slate-200 font-bold rounded-xl px-4 text-sm text-slate-900 focus:ring-2 focus:ring-indigo-500 outline-none"
                  />
                </div>
              </div>

              <div className="flex flex-col-reverse sm:flex-row justify-end gap-3">
                <Button
                  type="button"
                  variant="outline"
                  disabled={savingBank}
                  onClick={() => setIsEditingBank(false)}
                  className="h-11 px-6 rounded-xl font-black uppercase text-xs tracking-wider"
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  disabled={savingBank}
                  className="h-11 px-6 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-black uppercase text-xs tracking-wider shadow-md"
                >
                  {savingBank ? (
                    <>
                      <Loader2 className="w-4 h-4 mr-2 animate-spin" /> Saving...
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="w-4 h-4 mr-2" /> Save Bank Account
                    </>
                  )}
                </Button>
              </div>
            </form>
          )}
        </CardContent>
      </Card>

      {!stageUnlocked ? (
        <Card className="box-3d-global bg-white rounded-3xl p-10 lg:p-16 border-2 border-dashed border-amber-300 text-center space-y-6 relative overflow-hidden">
          <div className="w-20 h-20 rounded-3xl bg-amber-100 text-amber-600 flex items-center justify-center mx-auto shadow-lg border-b-4 border-amber-400">
            <Lock className="w-9 h-9" />
          </div>
          <div className="space-y-3">
            <h2 className="text-3xl font-black text-slate-900 tracking-tight uppercase">
              COMPLETE TRAINING &amp; VERIFICATION
            </h2>
            <p className="text-sm sm:text-base text-slate-600 max-w-xl mx-auto font-bold leading-relaxed">
              Complete your job application, training modules &amp; verification to unlock direct vendor onboarding and instant commission payouts.
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            <Button
              asChild
              className="h-14 px-8 rounded-2xl bg-blue-600 hover:bg-blue-700 text-white font-black uppercase tracking-widest text-xs shadow-xl border-b-4 border-blue-900"
            >
              <Link href="/candidate/training">
                Open Training Center <ChevronRight className="ml-2 h-5 w-5" />
              </Link>
            </Button>
            <Button
              asChild
              variant="outline"
              className="h-14 px-8 rounded-2xl border-2 font-black uppercase tracking-widest text-xs"
            >
              <Link href="/apply">Apply For Job</Link>
            </Button>
          </div>
        </Card>
      ) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            <KPICard
              label="Available Wallet"
              value={`₹ ${Number(profile?.walletBalance || 0).toLocaleString('en-IN')}`}
              icon={Wallet}
              color="box-3d-blue"
              iconBg="bg-blue-600 text-white"
              badge="Live Balance"
              href="/candidate/wallet"
            />
            <KPICard
              label="My Commission"
              value={`₹ ${Number(profile?.totalEarnings || 0).toLocaleString('en-IN')}`}
              icon={Gift}
              color="box-3d-rose"
              iconBg="bg-pink-600 text-white"
              badge="Total Earned"
              href="/candidate/wallet"
            />
            <KPICard
              label="My Vendors"
              value={vendors.length}
              icon={Store}
              color="box-3d-emerald"
              iconBg="bg-emerald-600 text-white"
              badge={`${verifiedCount} Verified • ${pendingCount} Pending`}
              href="/candidate/vendors"
            />
            <KPICard
              label="Verification Rate"
              value={`${livePerformancePct}%`}
              icon={TrendingUp}
              color="box-3d-amber"
              iconBg="bg-amber-500 text-white"
              badge={`${externalCount} External Syncs`}
              href="/candidate/performance"
            />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            <form
              onSubmit={handleAddVendor}
              className="lg:col-span-5 box-3d-global bg-white p-6 sm:p-8 rounded-3xl space-y-5"
            >
              <div className="flex items-center justify-between gap-2">
                <Badge className="bg-sky-100 text-sky-800 border-none px-3 py-1 font-black uppercase text-[10px] tracking-widest">
                  DIRECT VENDOR ONBOARD
                </Badge>
                <span className="text-xs font-black text-emerald-600">+₹250 Commission</span>
              </div>
              <h3 className="text-2xl font-black text-slate-900 uppercase tracking-tight">Register New Vendor</h3>

              <div className="space-y-4">
                <div className="space-y-1.5">
                  <Label className="text-[10px] font-black uppercase text-slate-700 ml-1">
                    Shop / Business Name *
                  </Label>
                  <input
                    value={vendorName}
                    onChange={(e) => setVendorName(e.target.value)}
                    placeholder="Enter shop or business name"
                    className="w-full h-12 bg-slate-50 border-2 border-slate-200 font-bold rounded-2xl px-4 text-sm text-slate-900 outline-none focus:border-indigo-500"
                    required
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div className="space-y-1.5">
                    <Label className="text-[10px] font-black uppercase text-slate-700 ml-1">
                      Owner Mobile *
                    </Label>
                    <input
                      value={vendorMobile}
                      onChange={(e) => setVendorMobile(e.target.value)}
                      placeholder="+91 XXXXX XXXXX"
                      className="w-full h-12 bg-slate-50 border-2 border-slate-200 font-bold rounded-2xl px-4 text-sm text-slate-900 outline-none focus:border-indigo-500"
                      required
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-[10px] font-black uppercase text-indigo-700 ml-1 flex items-center gap-1">
                      <Hash className="w-3 h-3" /> Vendor Refer ID (वेंडर रेफर आईडी)
                    </Label>
                    <input
                      value={vendorReferId}
                      onChange={(e) =>
                        setVendorReferId(e.target.value.toUpperCase().replace(/[^A-Z0-9_-]/g, ''))
                      }
                      maxLength={64}
                      placeholder="e.g. VND-84920"
                      className="w-full h-12 bg-indigo-50/70 border-2 border-indigo-200 font-mono font-black uppercase tracking-wider rounded-2xl px-4 text-sm text-indigo-950 placeholder:text-indigo-400 placeholder:font-sans placeholder:normal-case placeholder:tracking-normal outline-none focus:border-indigo-600"
                    />
                  </div>
                </div>

                <div className="space-y-2.5 rounded-2xl bg-slate-50/90 border-2 border-slate-200 p-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <Label className="text-[10px] font-black uppercase text-slate-700 ml-0.5">
                      All Categories (Selling &amp; Services) *
                    </Label>
                    <span className="text-[10px] font-black uppercase text-indigo-700 bg-indigo-100 px-2 py-0.5 rounded-lg">
                      {filteredCategoryCount} Categories
                    </span>
                  </div>

                  {/* Selling / Service Filter Tabs */}
                  <div className="grid grid-cols-3 gap-1.5">
                    <button
                      type="button"
                      onClick={() => setVendorBusinessType('all')}
                      className={cn(
                        'h-9 rounded-xl text-[11px] font-black uppercase tracking-wide border-2 transition-all flex items-center justify-center gap-1',
                        vendorBusinessType === 'all'
                          ? 'bg-indigo-600 text-white border-indigo-700 shadow-sm'
                          : 'bg-white text-slate-700 border-slate-200 hover:border-indigo-300'
                      )}
                    >
                      All ({ALL_BUSINESS_CATEGORIES_FLAT.length}+)
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setVendorBusinessType('selling');
                        if (
                          vendorCategory !== CUSTOM_CATEGORY_VALUE &&
                          getBusinessTypeForCategory(vendorCategory) !== 'Selling'
                        ) {
                          const firstSelling = ALL_BUSINESS_CATEGORY_GROUPS.find((g) => g.type === 'selling')?.items[0];
                          if (firstSelling) setVendorCategory(firstSelling);
                        }
                      }}
                      className={cn(
                        'h-9 rounded-xl text-[11px] font-black uppercase tracking-wide border-2 transition-all flex items-center justify-center gap-1',
                        vendorBusinessType === 'selling'
                          ? 'bg-emerald-600 text-white border-emerald-700 shadow-sm'
                          : 'bg-white text-slate-700 border-slate-200 hover:border-emerald-300'
                      )}
                    >
                      <ShoppingBag className="w-3.5 h-3.5 shrink-0" /> Selling
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setVendorBusinessType('service');
                        if (
                          vendorCategory !== CUSTOM_CATEGORY_VALUE &&
                          getBusinessTypeForCategory(vendorCategory) !== 'Service'
                        ) {
                          const firstService = ALL_BUSINESS_CATEGORY_GROUPS.find((g) => g.type === 'service')?.items[0];
                          if (firstService) setVendorCategory(firstService);
                        }
                      }}
                      className={cn(
                        'h-9 rounded-xl text-[11px] font-black uppercase tracking-wide border-2 transition-all flex items-center justify-center gap-1',
                        vendorBusinessType === 'service'
                          ? 'bg-amber-500 text-slate-950 border-amber-600 shadow-sm'
                          : 'bg-white text-slate-700 border-slate-200 hover:border-amber-300'
                      )}
                    >
                      <Wrench className="w-3.5 h-3.5 shrink-0" /> Services
                    </button>
                  </div>

                  {/* Instant Category Search */}
                  <div className="relative">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={categorySearch}
                      onChange={(e) => setCategorySearch(e.target.value)}
                      placeholder="Search any category (Kirana, Salon, Plumber, Doctor, Clothing...)"
                      className="w-full h-10 pl-9 pr-3 rounded-xl bg-white border-2 border-slate-200 text-xs font-bold text-slate-900 placeholder:text-slate-400 outline-none focus:border-indigo-500"
                    />
                  </div>

                  {/* Complete Categorized Select */}
                  <select
                    value={vendorCategory}
                    onChange={(e) => setVendorCategory(e.target.value)}
                    className="w-full h-12 px-3.5 rounded-xl bg-white border-2 border-slate-300 text-sm font-bold text-slate-900 outline-none focus:border-indigo-500"
                  >
                    {!selectedCategoryInFiltered && vendorCategory && (
                      <option value={vendorCategory}>{vendorCategory}</option>
                    )}
                    {filteredCategoryGroups.map((group) => (
                      <optgroup key={group.id} label={group.label}>
                        {group.items.map((item) => (
                          <option key={item} value={item}>
                            {item}
                          </option>
                        ))}
                      </optgroup>
                    ))}
                    <optgroup label="Other / Custom (Any World Business)">
                      <option value={CUSTOM_CATEGORY_VALUE}>
                        + Other / Custom Category (Type Your Own)
                      </option>
                    </optgroup>
                  </select>

                  {vendorCategory === CUSTOM_CATEGORY_VALUE && (
                    <input
                      type="text"
                      value={customVendorCategory}
                      onChange={(e) => setCustomVendorCategory(e.target.value)}
                      placeholder="Enter any custom Selling or Service category *"
                      maxLength={120}
                      className="w-full h-11 px-3.5 rounded-xl bg-white border-2 border-indigo-400 text-sm font-bold text-slate-900 outline-none focus:border-indigo-600"
                      required
                    />
                  )}
                </div>
              </div>

              <Button
                type="submit"
                className="w-full h-14 rounded-2xl bg-indigo-600 hover:bg-indigo-700 text-white font-black uppercase tracking-widest text-xs shadow-lg border-b-4 border-indigo-900"
              >
                + Add Vendor Now
              </Button>
            </form>

            <Card className="lg:col-span-7 box-3d-global bg-white p-8 rounded-3xl flex flex-col h-full">
              <div className="flex justify-between items-center pb-5 border-b border-slate-100">
                <div>
                  <h3 className="font-black text-xl text-slate-900 uppercase tracking-tight">Recent Vendor Network</h3>
                  <p className="text-[11px] text-slate-500 font-bold uppercase tracking-wider mt-0.5">
                    Live Onboarded &amp; External Synced Vendors
                  </p>
                </div>
                <Badge className="bg-emerald-100 text-emerald-700 border-none px-3 py-1 font-black text-xs">
                  {vendors.length} Live
                </Badge>
              </div>

              <div className="divide-y divide-slate-100 mt-3 max-h-[420px] overflow-y-auto pr-1">
                {vendors.length === 0 ? (
                  <p className="text-center py-12 text-xs font-black uppercase text-slate-400">
                    No vendors added yet.
                  </p>
                ) : (
                  vendors.map((v: any) => (
                    <div key={v.id} className="py-4 flex items-center justify-between gap-4">
                      <div className="min-w-0 flex items-center gap-3.5">
                        <div className="h-11 w-11 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
                          <Store className="h-5 w-5" />
                        </div>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <p className="font-black text-sm text-slate-900 truncate uppercase">
                              {v.shopName || v.name}
                            </p>
                            {(v.vendorReferId || v.externalVendorId) && (
                              <span className="px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-700 border border-indigo-200 font-mono font-black text-[10px] uppercase">
                                ID: {v.vendorReferId || v.externalVendorId}
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] font-bold text-slate-500 truncate mt-0.5">
                            {v.businessType ? `[${v.businessType}] ` : ''}
                            {v.category || 'Vendor'} • {v.mobile || 'N/A'}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="text-sm font-black text-emerald-600">+₹{Number(v.commission || 0)}</span>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => setSelectedVendor(v)}
                          className="h-8 rounded-lg border-2 font-black text-[10px] uppercase"
                        >
                          Profile
                        </Button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </Card>
          </div>
        </>
      )}

      {/* Full Vendor Profile Modal */}
      <Dialog open={Boolean(selectedVendor)} onOpenChange={(open) => !open && setSelectedVendor(null)}>
        <DialogContent className="max-w-2xl rounded-3xl p-6 sm:p-8 max-h-[90dvh] overflow-y-auto">
          {selectedVendor && (
            <div className="space-y-5">
              <DialogHeader>
                <div className="flex flex-wrap items-center gap-2 mb-1">
                  <Badge className="bg-indigo-100 text-indigo-700 border-none font-black text-[10px] uppercase">
                    Ref ID: {selectedVendor.referredByCode || referralCode}
                  </Badge>
                  {selectedVendor.syncedFromExternal && (
                    <Badge className="bg-blue-100 text-blue-700 border-none font-black text-[10px] uppercase">
                      External Website Profile
                    </Badge>
                  )}
                </div>
                <DialogTitle className="text-2xl font-black text-slate-900 uppercase">
                  {selectedVendor.shopName || selectedVendor.name || 'Vendor Profile'}
                </DialogTitle>
                <DialogDescription className="font-bold text-slate-600">
                  Complete vendor details linked to your Referral / Vendor ID
                </DialogDescription>
              </DialogHeader>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                {[
                  ['Vendor / Owner Name', selectedVendor.ownerName || selectedVendor.name],
                  ['Shop / Business Name', selectedVendor.shopName || selectedVendor.name],
                  ['Mobile Number', selectedVendor.mobile],
                  ['Email Address', selectedVendor.email],
                  ['Category', selectedVendor.category],
                  ['Business Type', selectedVendor.businessType || 'Selling & Service'],
                  ['Source Website', selectedVendor.sourceWebsite || 'Direct Portal'],
                  ['Vendor Refer ID', selectedVendor.vendorReferId || selectedVendor.externalVendorId],
                  ['Subscription Status', resolveVendorSubscription(selectedVendor).label],
                  ['Subscription Plan', resolveVendorSubscription(selectedVendor).planName],
                  [
                    'Subscription Amount',
                    resolveVendorSubscription(selectedVendor).amount > 0
                      ? `₹ ${resolveVendorSubscription(selectedVendor).amount.toLocaleString('en-IN')}`
                      : '₹ 0 (Free)',
                  ],
                  ['GST Number', selectedVendor.gstNumber],
                  ['PAN Number', selectedVendor.panNumber],
                  ['City', selectedVendor.city],
                  ['District', selectedVendor.district],
                  ['State', selectedVendor.state],
                  ['Pincode', selectedVendor.pincode],
                  ['GPS / Location', selectedVendor.gps],
                  ['Status', selectedVendor.status || 'Pending'],
                  ['Commission', `₹ ${Number(selectedVendor.commission || 0).toLocaleString('en-IN')}`],
                  [
                    'Synced Date',
                    selectedVendor.createdAt
                      ? new Date(parseDateMs(selectedVendor.createdAt)).toLocaleString('en-IN')
                      : 'Recent',
                  ],
                ].map(([label, value]) => (
                  <div key={String(label)} className="p-3 rounded-2xl bg-slate-50 border border-slate-200">
                    <p className="text-[10px] font-black uppercase text-slate-500">{label}</p>
                    <p className="text-sm font-black text-slate-900 mt-0.5 break-words">{value || 'Not Provided'}</p>
                  </div>
                ))}
              </div>

              <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200">
                <p className="text-[10px] font-black uppercase text-slate-500">Full Address</p>
                <p className="text-sm font-black text-slate-900 mt-0.5">
                  {selectedVendor.fullFormattedAddress ||
                    [
                      selectedVendor.address,
                      selectedVendor.landmark,
                      selectedVendor.city,
                      selectedVendor.district,
                      selectedVendor.state,
                      selectedVendor.pincode,
                    ]
                      .filter(Boolean)
                      .join(', ') ||
                    'Not Provided'}
                </p>
              </div>

              {selectedVendor.notes && (
                <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200">
                  <p className="text-[10px] font-black uppercase text-slate-500">Notes</p>
                  <p className="text-sm font-black text-slate-900 mt-0.5">{selectedVendor.notes}</p>
                </div>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

function KPICard({ label, value, icon: Icon, color, iconBg, badge, href }: any) {
  return (
    <Link href={href} className={cn('p-6 rounded-3xl cursor-pointer group block', color)}>
      <div className="flex items-center justify-between mb-4">
        <p className="text-[10px] font-black text-slate-700 uppercase tracking-widest">{label}</p>
        <div className={cn('p-3 rounded-2xl shadow-md transition-transform group-hover:scale-110', iconBg)}>
          <Icon className="w-5 h-5" />
        </div>
      </div>
      <p className="text-3xl font-black text-slate-900 tracking-tight">{value}</p>
      <Badge className="inline-block mt-4 text-[10px] font-black px-3 py-1 rounded-full bg-white/80 text-slate-800 border border-slate-200">
        {badge}
      </Badge>
    </Link>
  );
}

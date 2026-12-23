'use client';

import { useState, useEffect, useMemo } from 'react';
import Link from 'next/link';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';
import {
  Users,
  Share2,
  Copy,
  Gift,
  TrendingUp,
  CheckCircle2,
  Mail,
  MessageCircle,
  Clock,
  Zap,
  Loader2,
  X,
  Eye,
  Store,
  MapPin,
  Phone,
  Globe,
  Search,
  Inbox,
  RefreshCw,
  Check,
  Wand2,
  QrCode,
  Link2,
  Wallet,
  IndianRupee,
  ArrowUpRight,
  ShieldCheck,
  Award,
} from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { useToast } from '@/hooks/use-toast';
import { useUser, useDoc, useFirestore, useCollection } from '@/firebase';
import { doc, setDoc, collection, query, where, limit } from 'firebase/firestore';
import { cn } from '@/lib/utils';
import { normalizeCustomReferId, reserveUniqueReferId } from '@/lib/id-generator';
import {
  DEFAULT_REFERRAL_CONFIG,
  submitReferralWithdrawalRequest,
  type ReferralCommissionConfig,
} from '@/lib/referral-system';
import { resolveVendorSubscription } from '@/lib/vendor-subscription';
import { computeVendorStats, isVendorVerifiedStatus, mergeAgentVendors } from '@/lib/vendor-stats';

function parseDateMs(val: any): number {
  if (!val) return 0;
  if (typeof val === 'number') return val;
  if (typeof val?.toMillis === 'function') return val.toMillis();
  if (typeof val?.seconds === 'number') return val.seconds * 1000;
  const parsed = Date.parse(String(val));
  return Number.isFinite(parsed) ? parsed : 0;
}

function formatDate(val: any): string {
  const ms = parseDateMs(val);
  if (!ms) return 'Recent';
  return new Date(ms).toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function isVendorVerified(status?: string): boolean {
  const s = String(status || '').toUpperCase();
  return s === 'VERIFIED' || s === 'APPROVED' || s === 'ACTIVE';
}

export default function ReferralPage() {
  const { user } = useUser();
  const db = useFirestore();
  const { toast } = useToast();

  const profileRef = useMemo(
    () => (db && user ? doc(db, 'candidates', user.uid) : null),
    [db, user]
  );
  const referralConfigRef = useMemo(
    () => (db ? doc(db, 'site_settings', 'referral_commission_config') : null),
    [db]
  );
  const candReferralsQuery = useMemo(
    () =>
      db && user
        ? query(collection(db, 'candidate_referrals'), where('referrerUid', '==', user.uid), limit(250))
        : null,
    [db, user]
  );
  const candCommissionsQuery = useMemo(
    () =>
      db && user
        ? query(collection(db, 'referral_commissions'), where('referrerUid', '==', user.uid), limit(250))
        : null,
    [db, user]
  );
  const payoutsQuery = useMemo(
    () =>
      db && user
        ? query(collection(db, 'payouts'), where('candidateUid', '==', user.uid), limit(100))
        : null,
    [db, user]
  );
  const vendorsQuery = useMemo(
    () =>
      db && user
        ? query(collection(db, 'vendors'), where('candidateUid', '==', user.uid), limit(200))
        : null,
    [db, user]
  );

  const referredVendorsTrackQuery = useMemo(
    () =>
      db && user
        ? query(collection(db, 'workers', user.uid, 'referred_vendors'), limit(200))
        : null,
    [db, user]
  );

  const { data: profile, loading } = useDoc<any>(profileRef);
  const { data: rawReferralConfig } = useDoc<any>(referralConfigRef);
  const { data: rawCandReferrals, loading: candReferralsLoading } = useCollection<any>(candReferralsQuery);
  const { data: rawCandCommissions } = useCollection<any>(candCommissionsQuery);
  const { data: rawPayouts } = useCollection<any>(payoutsQuery);
  const { data: rawVendors, loading: vendorsLoading } = useCollection<any>(vendorsQuery);
  const { data: rawReferredTrackRows } = useCollection<any>(referredVendorsTrackQuery);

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

  const [activeTab, setActiveTab] = useState<'candidates' | 'vendors'>('candidates');
  const [origin, setOrigin] = useState('');
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedVendor, setSelectedVendor] = useState<any | null>(null);
  const [customCodeInput, setCustomCodeInput] = useState('');
  const [savingId, setSavingId] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [idError, setIdError] = useState<string | null>(null);

  // Quick Withdrawal Dialog
  const [withdrawOpen, setWithdrawOpen] = useState(false);
  const [withdrawAmount, setWithdrawAmount] = useState('');
  const [withdrawUpi, setWithdrawUpi] = useState('');
  const [submittingWithdraw, setSubmittingWithdraw] = useState(false);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      setOrigin(window.location.origin);
    }
  }, []);

  useEffect(() => {
    if (profile?.upiId) {
      setWithdrawUpi(profile.upiId);
    }
  }, [profile?.upiId]);

  const primaryReferralId = useMemo(() => {
    if (profile?.referralId) return String(profile.referralId).trim().toUpperCase();
    if (profile?.candidateId) return String(profile.candidateId).trim().toUpperCase();
    if (user?.uid) return `JCP${user.uid.slice(0, 5).toUpperCase()}`;
    return '';
  }, [profile, user]);

  const personalReferralLink = useMemo(() => {
    if (!primaryReferralId) return '';
    return origin ? `${origin}/signup?ref=${primaryReferralId}` : `/signup?ref=${primaryReferralId}`;
  }, [origin, primaryReferralId]);

  const secondaryCandidateId = useMemo(() => {
    if (!profile?.candidateId) return '';
    const code = String(profile.candidateId).trim().toUpperCase();
    return code !== primaryReferralId ? code : '';
  }, [profile, primaryReferralId]);

  // Ensure the user's Referral ID is always registered in referral_codes
  useEffect(() => {
    if (!db || !user || !primaryReferralId) return;
    const displayName = profile?.name || user.displayName || user.email?.split('@')[0] || 'Partner';
    const codes = Array.from(new Set([primaryReferralId, secondaryCandidateId].filter(Boolean)));
    const nowIso = new Date().toISOString();

    if (profile && !profile.referralId) {
      setDoc(doc(db, 'candidates', user.uid), { referralId: primaryReferralId }, { merge: true }).catch(() => {});
    }

    codes.forEach((code) => {
      setDoc(
        doc(db, 'referral_codes', code),
        {
          code,
          candidateUid: user.uid,
          candidateName: displayName,
          candidateId: profile?.candidateId || primaryReferralId,
          referralId: primaryReferralId,
          active: true,
          updatedAt: nowIso,
        },
        { merge: true }
      ).catch(() => {});
    });
  }, [db, user, profile, primaryReferralId, secondaryCandidateId]);

  const commissionByReferredUid = useMemo(() => {
    const map = new Map<string, any>();
    (rawCandCommissions || []).forEach((c) => {
      const key = c.referredUid || c.id;
      if (key) map.set(key, c);
    });
    return map;
  }, [rawCandCommissions]);

  const candidateReferralRows = useMemo(() => {
    const mergedMap = new Map<string, any>();

    (rawCandReferrals || []).forEach((r) => {
      const uid = r.referredUid || r.id;
      const comm = commissionByReferredUid.get(uid);
      mergedMap.set(uid, {
        ...r,
        id: uid,
        commissionStatus: comm?.status || r.commissionStatus || r.eligibilityStatus || 'Pending',
        commissionAmount: comm?.amount ?? referralConfig.commissionAmount,
        adminNote: comm?.adminNote || '',
        creditedToWallet: comm?.creditedToWallet === true,
      });
    });

    (rawCandCommissions || []).forEach((c) => {
      const uid = c.referredUid || c.id;
      if (!mergedMap.has(uid)) {
        mergedMap.set(uid, {
          id: uid,
          referredUid: uid,
          referredName: c.referredName || 'Candidate',
          referralCodeUsed: c.referralIdUsed || primaryReferralId,
          registrationCompleted: c.registrationCompleted ?? true,
          profileVerified: c.profileVerified ?? false,
          paymentApproved: c.paymentApproved ?? false,
          eligibilityStatus: c.eligibilityStatus || 'Pending',
          commissionStatus: c.status || 'Pending',
          commissionAmount: c.amount ?? referralConfig.commissionAmount,
          adminNote: c.adminNote || '',
          creditedToWallet: c.creditedToWallet === true,
          createdAt: c.createdAt,
        });
      }
    });

    const list = Array.from(mergedMap.values()).sort(
      (a, b) => parseDateMs(b.createdAt) - parseDateMs(a.createdAt)
    );

    const term = searchTerm.trim().toLowerCase();
    if (!term) return list;
    return list.filter((r) =>
      [r.referredName, r.referredEmail, r.referralCodeUsed, r.commissionStatus, r.eligibilityStatus]
        .filter(Boolean)
        .some((f) => String(f).toLowerCase().includes(term))
    );
  }, [rawCandReferrals, rawCandCommissions, commissionByReferredUid, referralConfig.commissionAmount, primaryReferralId, searchTerm]);

  const candidateStats = useMemo(() => {
    const commissions = rawCandCommissions || [];
    const totalReferrals = Math.max((rawCandReferrals || []).length, commissions.length);
    const successfulReferrals = commissions.filter((c) =>
      ['Approved', 'Paid'].includes(String(c.status || ''))
    ).length;
    const rejectedCount = commissions.filter((c) => String(c.status || '') === 'Rejected').length;
    const pendingReferrals = Math.max(0, totalReferrals - successfulReferrals - rejectedCount);

    const approvedCommissions = commissions
      .filter((c) => ['Approved', 'Paid'].includes(String(c.status || '')))
      .reduce((sum, c) => sum + Number(c.amount || 0), 0);

    const pendingCommissions = commissions
      .filter((c) => ['Pending', 'Eligible', 'Held'].includes(String(c.status || '')))
      .reduce((sum, c) => sum + Number(c.amount || 0), 0);

    const processingWithdrawals = (rawPayouts || [])
      .filter((p) => ['Pending', 'Requested', 'Processing'].includes(String(p.status || '')))
      .reduce((sum, p) => sum + Number(p.amount || 0), 0);

    const walletBalance = Number(profile?.walletBalance || 0);
    const withdrawableBalance = Math.max(0, walletBalance - processingWithdrawals);
    const totalEarnings = Math.max(
      Number(profile?.totalEarnings || 0),
      approvedCommissions
    );

    return {
      totalReferrals,
      successfulReferrals,
      pendingReferrals,
      approvedCommissions,
      pendingCommissions,
      totalEarnings,
      withdrawableBalance,
      processingWithdrawals,
    };
  }, [rawCandReferrals, rawCandCommissions, rawPayouts, profile]);

  const mergedVendors = useMemo(
    () => mergeAgentVendors(rawVendors || [], rawReferredTrackRows || []),
    [rawVendors, rawReferredTrackRows]
  );

  const referredVendors = useMemo(() => {
    const sorted = [...mergedVendors].sort(
      (a, b) => parseDateMs(b.createdAt || b.updatedAt) - parseDateMs(a.createdAt || a.updatedAt)
    );
    const term = searchTerm.trim().toLowerCase();
    if (!term) return sorted;
    return sorted.filter((v) =>
      [
        v.shopName,
        v.name,
        v.ownerName,
        v.mobile,
        v.email,
        v.city,
        v.address,
        v.category,
        v.referredByCode,
        v.sourceWebsite,
        v.externalVendorId,
      ]
        .filter(Boolean)
        .some((field) => String(field).toLowerCase().includes(term))
    );
  }, [mergedVendors, searchTerm]);

  const vendorStats = useMemo(() => {
    const base = computeVendorStats(mergedVendors);
    const totalCommission = mergedVendors.reduce(
      (sum, v) => sum + (isVendorVerifiedStatus(v.status) ? Number(v.commission || 0) : 0),
      0
    );
    return {
      total: base.totalShops,
      pending: base.pendingCount,
      verified: base.verifiedCount,
      externalSynced: base.externalVendorsCount,
      externalWebsitesCount: base.externalWebsitesCount,
      totalCommission,
    };
  }, [mergedVendors]);

  const copyCode = (codeToCopy: string) => {
    if (!codeToCopy) return;
    navigator.clipboard.writeText(codeToCopy);
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 1800);
    toast({
      title: 'Referral ID Copied!',
      description: `${codeToCopy} कॉपी हो गया है।`,
    });
  };

  const copyReferralLink = () => {
    if (!personalReferralLink) return;
    navigator.clipboard.writeText(personalReferralLink);
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 1800);
    toast({
      title: 'Referral Link Copied!',
      description: 'अपना पर्सनल रेफरल लिंक शेयर करें और प्रति सफल रेफरल ₹' + referralConfig.commissionAmount + ' कमाएं।',
    });
  };

  const handleShare = () => {
    const text = `Join JobConnect Pro using my Referral ID ${primaryReferralId}! Register here: ${personalReferralLink}`;
    if (typeof navigator !== 'undefined' && navigator.share) {
      navigator
        .share({
          title: 'Join with my Referral ID',
          text,
          url: personalReferralLink,
        })
        .catch(() => copyReferralLink());
    } else {
      copyReferralLink();
    }
  };

  const handleShareWhatsApp = () => {
    const text = encodeURIComponent(
      `नमस्ते! JobConnect Pro से जुड़ें और अपना करियर शुरू करें।\n\nमेरा Referral ID: ${primaryReferralId}\nजॉइनिंग लिंक: ${personalReferralLink}`
    );
    window.open(`https://wa.me/?text=${text}`, '_blank', 'noopener,noreferrer');
  };

  const handleCreateReferId = async (useCustom: boolean) => {
    if (!db || !user) return;
    setIdError(null);
    setSavingId(true);
    try {
      const displayName = profile?.name || user.displayName || user.email?.split('@')[0] || 'Agent';
      const result = await reserveUniqueReferId(db, {
        uid: user.uid,
        displayName,
        email: user.email,
        candidateId: profile?.candidateId,
        preferredCode: useCustom ? customCodeInput : undefined,
      });
      if (!result.ok || !result.referId) {
        setIdError(result.error || 'Could not create Refer ID.');
        toast({
          title: 'Refer ID Not Available',
          description: result.error || 'कृपया दूसरा Refer ID चुनें।',
          variant: 'destructive',
        });
        return;
      }
      setCustomCodeInput('');
      toast({
        title: `Refer ID Ready: ${result.referId}`,
        description: 'आपका नया यूनिक Refer ID सफलतापूर्वक क्रिएट और सेव हो गया है।',
      });
    } catch (err) {
      console.error('Refer ID creation error:', err);
      setIdError('Network error while creating Refer ID. Please try again.');
    } finally {
      setSavingId(false);
    }
  };

  const handleQuickWithdraw = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!db || !user || !profile) return;
    setSubmittingWithdraw(true);
    try {
      const res = await submitReferralWithdrawalRequest(db, {
        candidateUid: user.uid,
        candidateName: profile.name || user.displayName || 'Partner',
        referralId: primaryReferralId,
        amount: Number(withdrawAmount),
        upiId: withdrawUpi,
        bankName: profile.bankName,
        accountNumber: profile.accountNumber,
      });
      if (!res.ok) {
        toast({
          title: 'Withdrawal Blocked',
          description: res.error || 'Could not submit withdrawal request.',
          variant: 'destructive',
        });
        return;
      }
      setWithdrawAmount('');
      setWithdrawOpen(false);
      toast({
        title: 'Withdrawal Request Submitted!',
        description: 'आपकी विड्रॉल रिक्वेस्ट एडमिन अप्रूवल के लिए भेज दी गई है।',
      });
    } catch (err) {
      console.error('Quick withdraw error:', err);
      toast({ title: 'Error submitting request', variant: 'destructive' });
    } finally {
      setSubmittingWithdraw(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-96">
        <Loader2 className="animate-spin text-blue-600 h-8 w-8" />
      </div>
    );
  }

  return (
    <div className="space-y-8 pb-20 max-w-7xl mx-auto animate-in fade-in duration-700">
      {/* HEADER */}
      <header className="flex flex-col md:flex-row md:items-end justify-between gap-6">
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <Badge className="bg-emerald-600 text-white border-none px-4 py-1 rounded-full font-black text-[10px] uppercase tracking-widest shadow-lg">
              ₹{referralConfig.commissionAmount} Per Successful Referral
            </Badge>
            {!referralConfig.enabled && (
              <Badge className="bg-rose-600 text-white border-none px-3 py-1 rounded-full font-black text-[10px] uppercase">
                Referral System Paused by Admin
              </Badge>
            )}
          </div>
          <h2 className="text-3xl sm:text-4xl lg:text-5xl font-black text-slate-900 tracking-tight uppercase leading-none">
            REFERRAL &amp; EARNINGS HUB
          </h2>
          <p className="text-slate-600 font-bold text-sm max-w-2xl">
            अपना यूनिक Referral ID ({primaryReferralId}) या लिंक शेयर करें — हर योग्य कैंडिडेट और वेरिफाइड वेंडर की कमाई सीधे आपके वॉलेट में जुड़ती है।
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <Button
            onClick={() => {
              setWithdrawAmount(String(candidateStats.withdrawableBalance || referralConfig.minWithdrawalAmount));
              setWithdrawOpen(true);
            }}
            className="h-12 px-6 bg-emerald-600 hover:bg-emerald-700 text-white rounded-2xl font-black uppercase text-xs tracking-wider shadow-lg"
          >
            <Wallet className="mr-2 h-4 w-4" /> Request Withdrawal
          </Button>
          <Button
            onClick={handleShare}
            className="h-12 px-6 bg-blue-600 hover:bg-blue-700 text-white rounded-2xl font-black uppercase text-xs tracking-wider shadow-lg"
          >
            <Share2 className="mr-2 h-4 w-4" /> Share Referral Link
          </Button>
        </div>
      </header>

      {/* CANDIDATE REFERRAL & EARNINGS KPI STRIP */}
      <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-7 gap-3.5">
        <MetricBox
          label="Total Referrals"
          val={candidateStats.totalReferrals}
          icon={Users}
          color="bg-indigo-100 text-indigo-700"
        />
        <MetricBox
          label="Successful"
          val={candidateStats.successfulReferrals}
          icon={CheckCircle2}
          color="bg-emerald-100 text-emerald-700"
        />
        <MetricBox
          label="Pending"
          val={candidateStats.pendingReferrals}
          icon={Clock}
          color="bg-amber-100 text-amber-700"
        />
        <MetricBox
          label="Approved ₹"
          val={`₹${candidateStats.approvedCommissions.toLocaleString('en-IN')}`}
          icon={Award}
          color="bg-teal-100 text-teal-700"
        />
        <MetricBox
          label="Pending ₹"
          val={`₹${candidateStats.pendingCommissions.toLocaleString('en-IN')}`}
          icon={Gift}
          color="bg-orange-100 text-orange-700"
        />
        <MetricBox
          label="Total Earnings"
          val={`₹${candidateStats.totalEarnings.toLocaleString('en-IN')}`}
          icon={TrendingUp}
          color="bg-blue-100 text-blue-700"
        />
        <MetricBox
          label="Withdrawable"
          val={`₹${candidateStats.withdrawableBalance.toLocaleString('en-IN')}`}
          icon={Wallet}
          color="bg-emerald-100 text-emerald-800"
        />
      </div>

      {/* MAIN GRID: LEFT REFERRAL KIT + RIGHT LIVE TABLES */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* Left: Official Referral ID, Link, QR Code & Custom Generator */}
        <div className="lg:col-span-4 space-y-6">
          <Card className="box-3d-blue rounded-[36px] overflow-hidden relative">
            <div className="p-6 sm:p-7 text-center space-y-5 relative z-10">
              <div className="flex items-center justify-between bg-white/90 rounded-2xl px-4 py-2.5 border border-indigo-200">
                <span className="text-[11px] font-black uppercase tracking-wider text-indigo-700">
                  Commission Per Referral
                </span>
                <span className="text-lg font-black text-emerald-700">
                  ₹{referralConfig.commissionAmount.toLocaleString('en-IN')}
                </span>
              </div>

              {/* MY REFERRAL ID */}
              <div className="p-5 bg-white rounded-3xl border-2 border-indigo-300 shadow-md space-y-3">
                <p className="text-[11px] font-black uppercase tracking-[0.2em] text-indigo-700">
                  My Referral ID
                </p>
                <p className="font-mono font-black text-3xl sm:text-4xl text-slate-950 tracking-[0.14em] break-all select-all tabular-nums leading-tight">
                  {primaryReferralId}
                </p>
                <div className="grid grid-cols-2 gap-2.5">
                  <Button
                    type="button"
                    onClick={() => copyCode(primaryReferralId)}
                    className="h-11 rounded-xl bg-gradient-to-r from-indigo-600 to-blue-600 hover:from-indigo-700 hover:to-blue-700 text-white font-black text-xs shadow-md"
                  >
                    {copiedCode ? (
                      <>
                        <Check className="h-4 w-4 mr-1.5" /> Copied ID
                      </>
                    ) : (
                      <>
                        <Copy className="h-4 w-4 mr-1.5" /> Copy ID
                      </>
                    )}
                  </Button>
                  <Button
                    type="button"
                    onClick={handleShare}
                    className="h-11 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-black text-xs shadow-md"
                  >
                    <Share2 className="h-4 w-4 mr-1.5" /> Share Link
                  </Button>
                </div>
              </div>

              {/* PERSONAL REFERRAL LINK */}
              <div className="p-4 bg-white rounded-2xl border border-sky-200 text-left space-y-2.5">
                <div className="flex items-center justify-between">
                  <p className="text-[11px] font-black uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
                    <Link2 className="h-3.5 w-3.5 text-blue-600" /> My Personal Referral Link
                  </p>
                  <button
                    type="button"
                    onClick={copyReferralLink}
                    className="text-[11px] font-black text-blue-700 hover:underline cursor-pointer"
                  >
                    {copiedLink ? 'Copied!' : 'Copy Link'}
                  </button>
                </div>
                <p className="text-xs font-mono font-bold text-slate-800 bg-slate-50 border border-slate-200 rounded-xl p-2.5 break-all select-all">
                  {personalReferralLink}
                </p>
              </div>

              {/* SCANNABLE QR CODE */}
              <div className="p-5 bg-white rounded-3xl border border-indigo-200 shadow-sm flex flex-col items-center gap-3">
                <div className="flex items-center gap-1.5 text-xs font-black uppercase tracking-wider text-slate-800">
                  <QrCode className="h-4 w-4 text-indigo-600" /> Referral QR Code
                </div>
                {personalReferralLink && (
                  <div className="p-3 bg-white rounded-2xl border-2 border-slate-100 shadow-inner">
                    <QRCodeSVG value={personalReferralLink} size={140} includeMargin />
                  </div>
                )}
                <p className="text-[11px] font-bold text-slate-500">
                  कोई भी नया कैंडिडेट यह QR स्कैन करके सीधे आपके रेफरल लिंक से जॉइन कर सकता है।
                </p>
              </div>

              {/* Quick Share Buttons */}
              <div className="grid grid-cols-3 gap-3 pt-1">
                <SocialBtn
                  icon={MessageCircle}
                  label="WhatsApp"
                  color="bg-emerald-600"
                  onClick={handleShareWhatsApp}
                />
                <SocialBtn
                  icon={Copy}
                  label="Copy Link"
                  color="bg-sky-600"
                  onClick={copyReferralLink}
                />
                <SocialBtn
                  icon={Share2}
                  label="Share"
                  color="bg-indigo-600"
                  onClick={handleShare}
                />
              </div>

              {/* Optional Custom ID Generator */}
              <div className="p-4 bg-white/90 rounded-2xl border border-sky-200 text-left space-y-3">
                <p className="text-xs font-black text-slate-800 flex items-center gap-1.5">
                  <Wand2 className="h-4 w-4 text-indigo-600" /> Generate New / Custom ID
                </p>
                <div className="flex gap-2">
                  <Input
                    value={customCodeInput}
                    onChange={(e) => {
                      setIdError(null);
                      setCustomCodeInput(normalizeCustomReferId(e.target.value));
                    }}
                    placeholder="e.g. JCP10099"
                    className="h-10 bg-slate-50 border-2 border-slate-200 rounded-xl font-mono font-black text-xs uppercase tracking-wider"
                  />
                  <Button
                    type="button"
                    disabled={savingId || !customCodeInput.trim()}
                    onClick={() => handleCreateReferId(true)}
                    className="h-10 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-black text-xs shrink-0"
                  >
                    {savingId ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Save'}
                  </Button>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  disabled={savingId}
                  onClick={() => handleCreateReferId(false)}
                  className="w-full h-9 rounded-xl border-2 border-sky-200 bg-sky-50 hover:bg-sky-100 text-sky-800 font-black text-xs"
                >
                  {savingId ? (
                    <Loader2 className="h-4 w-4 mr-1.5 animate-spin" />
                  ) : (
                    <RefreshCw className="h-3.5 w-3.5 mr-1.5" />
                  )}
                  Generate Sequential JCP ID
                </Button>
                {idError && (
                  <p className="text-xs font-bold text-rose-700 bg-rose-50 border border-rose-200 rounded-xl px-3 py-2">
                    {idError}
                  </p>
                )}
              </div>

              {secondaryCandidateId && (
                <div className="flex items-center justify-between gap-2 px-4 py-3 bg-white/90 rounded-2xl border border-indigo-200 text-left">
                  <div className="min-w-0">
                    <p className="text-[11px] font-bold text-slate-500">Agent ID (Also Works)</p>
                    <p className="text-sm font-mono font-black text-indigo-800 uppercase tabular-nums truncate">
                      {secondaryCandidateId}
                    </p>
                  </div>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => copyCode(secondaryCandidateId)}
                    className="rounded-xl border-2 font-black text-xs shrink-0"
                  >
                    <Copy className="h-3.5 w-3.5 mr-1" /> Copy
                  </Button>
                </div>
              )}
            </div>
          </Card>

          {/* Eligibility Info Card */}
          <Card className="border border-emerald-200 bg-emerald-50/70 rounded-3xl p-5 space-y-2.5">
            <div className="flex items-center gap-2 text-emerald-900 font-black text-xs uppercase tracking-wider">
              <ShieldCheck className="h-4 w-4 text-emerald-600" /> ₹{referralConfig.commissionAmount} Commission Eligibility Rules
            </div>
            <ul className="text-xs font-bold text-slate-700 space-y-1.5">
              <li>1. Candidate Registration: {referralConfig.requireRegistration ? 'Required' : 'Optional'}</li>
              <li>2. KYC &amp; Profile Verification: {referralConfig.requireProfileVerified ? 'Required' : 'Optional'}</li>
              <li>3. Registration / Training Payment Approved: {referralConfig.requirePaymentApproved ? 'Required' : 'Optional'}</li>
            </ul>
            <p className="text-[11px] font-bold text-emerald-800 pt-1">
              Min Withdrawal Limit: ₹{referralConfig.minWithdrawalAmount.toLocaleString('en-IN')}
            </p>
          </Card>
        </div>

        {/* Right: Tabbed Candidate Referral History & Vendor Referrals */}
        <div className="lg:col-span-8">
          <Card className="border-none shadow-sm rounded-[40px] overflow-hidden bg-white h-full">
            <CardHeader className="p-6 sm:p-8 border-b border-slate-100 bg-slate-50/50 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    variant={activeTab === 'candidates' ? 'default' : 'outline'}
                    onClick={() => setActiveTab('candidates')}
                    className="rounded-2xl font-black text-xs h-11 px-4"
                  >
                    <Users className="h-4 w-4 mr-2" />
                    Candidate Referrals ({candidateStats.totalReferrals})
                  </Button>
                  <Button
                    type="button"
                    variant={activeTab === 'vendors' ? 'default' : 'outline'}
                    onClick={() => setActiveTab('vendors')}
                    className="rounded-2xl font-black text-xs h-11 px-4"
                  >
                    <Store className="h-4 w-4 mr-2" />
                    Vendor Referrals ({vendorStats.total})
                  </Button>
                </div>

                <Link href="/candidate/withdraw">
                  <Button variant="outline" className="h-10 rounded-xl border-2 font-black text-xs">
                    Withdrawal Page <ArrowUpRight className="ml-1.5 h-3.5 w-3.5" />
                  </Button>
                </Link>
              </div>

              <div className="relative">
                <Search className="absolute left-4 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                <Input
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder={
                    activeTab === 'candidates'
                      ? 'Search referred candidate by name, email, or status...'
                      : 'Search by vendor name, shop name, mobile, city, or website...'
                  }
                  className="pl-11 h-12 bg-white border-2 border-slate-200 rounded-2xl font-bold"
                />
              </div>
            </CardHeader>

            <CardContent className="p-0">
              {activeTab === 'candidates' ? (
                candReferralsLoading ? (
                  <div className="py-20 flex justify-center">
                    <Loader2 className="h-8 w-8 animate-spin text-blue-600" />
                  </div>
                ) : candidateReferralRows.length === 0 ? (
                  <div className="py-20 px-6 text-center space-y-3">
                    <Inbox className="h-12 w-12 text-slate-300 mx-auto" />
                    <p className="text-base font-black text-slate-800 uppercase">
                      अभी कोई कैंडिडेट रेफरल नहीं आया है
                    </p>
                    <p className="text-xs font-bold text-slate-500 max-w-md mx-auto">
                      अपना Referral Link या ID (<span className="text-indigo-700">{primaryReferralId}</span>) दोस्तों के साथ शेयर करें। जैसे ही कोई आपके लिंक से रजिस्टर करेगा, यहां पूरी प्रगति और ₹{referralConfig.commissionAmount} कमीशन स्टेटस दिखेगा।
                    </p>
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <Table>
                      <TableHeader className="bg-slate-50/70">
                        <TableRow className="border-slate-100 hover:bg-transparent">
                          <TableHead className="px-6 py-4 font-black uppercase text-[10px] tracking-widest text-slate-500">
                            Referred Candidate
                          </TableHead>
                          <TableHead className="font-black uppercase text-[10px] tracking-widest text-slate-500">
                            Eligibility Progress
                          </TableHead>
                          <TableHead className="font-black uppercase text-[10px] tracking-widest text-slate-500 text-center">
                            Commission
                          </TableHead>
                          <TableHead className="text-right pr-6 font-black uppercase text-[10px] tracking-widest text-slate-500">
                            Status
                          </TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {candidateReferralRows.map((row) => {
                          const status = String(row.commissionStatus || 'Pending');
                          const isSuccess = status === 'Approved' || status === 'Paid';
                          const isRejected = status === 'Rejected';
                          const isHeld = status === 'Held';
                          return (
                            <TableRow key={row.id} className="hover:bg-slate-50/70 border-slate-100">
                              <TableCell className="px-6 py-4">
                                <p className="text-sm font-black text-slate-900">
                                  {row.referredName || 'Candidate'}
                                </p>
                                <p className="text-[11px] font-bold text-slate-500">
                                  Code: {row.referralCodeUsed || primaryReferralId} · {formatDate(row.createdAt)}
                                </p>
                              </TableCell>
                              <TableCell className="py-4">
                                <div className="flex flex-wrap gap-1.5">
                                  <StepChip label="Registered" done={Boolean(row.registrationCompleted)} />
                                  <StepChip label="Verified" done={Boolean(row.profileVerified)} />
                                  <StepChip label="Payment" done={Boolean(row.paymentApproved)} />
                                </div>
                                {row.adminNote && (
                                  <p className="text-[11px] font-bold text-slate-500 mt-1">
                                    Note: {row.adminNote}
                                  </p>
                                )}
                              </TableCell>
                              <TableCell className="text-center py-4 font-black text-emerald-700 text-base">
                                ₹{Number(row.commissionAmount || referralConfig.commissionAmount).toLocaleString('en-IN')}
                              </TableCell>
                              <TableCell className="text-right pr-6 py-4">
                                <Badge
                                  className={cn(
                                    'rounded-full px-3 py-1 font-black text-[10px] uppercase border-none',
                                    isSuccess
                                      ? 'bg-emerald-100 text-emerald-800'
                                      : isRejected
                                        ? 'bg-rose-100 text-rose-800'
                                        : isHeld
                                          ? 'bg-orange-100 text-orange-800'
                                          : 'bg-amber-100 text-amber-800'
                                  )}
                                >
                                  {status}
                                </Badge>
                              </TableCell>
                            </TableRow>
                          );
                        })}
                      </TableBody>
                    </Table>
                  </div>
                )
              ) : vendorsLoading ? (
                <div className="py-20 flex justify-center">
                  <Loader2 className="h-8 w-8 animate-spin text-blue-600" />
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 px-6 pt-5">
                    <div className="rounded-2xl bg-indigo-50/80 border border-indigo-200 p-3.5">
                      <p className="text-[10px] font-black uppercase tracking-wider text-indigo-700">Total Vendor Shops</p>
                      <p className="text-2xl font-black text-slate-900 mt-0.5 tabular-nums">{vendorStats.total}</p>
                      <p className="text-[10px] font-bold text-indigo-600">कुल वेंडर शॉप बना</p>
                    </div>
                    <div className="rounded-2xl bg-amber-50/80 border border-amber-200 p-3.5">
                      <p className="text-[10px] font-black uppercase tracking-wider text-amber-700">Pending Vendors</p>
                      <p className="text-2xl font-black text-slate-900 mt-0.5 tabular-nums">{vendorStats.pending}</p>
                      <p className="text-[10px] font-bold text-amber-700">पेंडिंग वेंडर</p>
                    </div>
                    <div className="rounded-2xl bg-blue-50/80 border border-blue-200 p-3.5">
                      <p className="text-[10px] font-black uppercase tracking-wider text-blue-700">External Websites</p>
                      <p className="text-2xl font-black text-slate-900 mt-0.5 tabular-nums">{vendorStats.externalWebsitesCount}</p>
                      <p className="text-[10px] font-bold text-blue-700">{vendorStats.externalSynced} Synced Vendors</p>
                    </div>
                    <div className="rounded-2xl bg-emerald-50/80 border border-emerald-200 p-3.5">
                      <p className="text-[10px] font-black uppercase tracking-wider text-emerald-700">Verified Vendors</p>
                      <p className="text-2xl font-black text-slate-900 mt-0.5 tabular-nums">{vendorStats.verified}</p>
                      <p className="text-[10px] font-bold text-emerald-700">वेरीफाई वेंडर</p>
                    </div>
                  </div>
                  {referredVendors.length === 0 ? (
                    <div className="py-16 px-6 text-center space-y-3">
                      <Inbox className="h-12 w-12 text-slate-300 mx-auto" />
                      <p className="text-base font-black text-slate-800 uppercase">अभी कोई वेंडर रेफरल नहीं आया है</p>
                      <p className="text-xs font-bold text-slate-500 max-w-md mx-auto">
                        अपना Referral ID (<span className="text-indigo-700">{primaryReferralId}</span>) दूसरी वेबसाइट पर डालते ही वेंडर का नाम, मोबाइल, पता और पूरा डिटेल यहां अपने आप शो हो जाएगा।
                      </p>
                    </div>
                  ) : (
                    <div className="overflow-x-auto">
                      <Table>
                    <TableHeader className="bg-slate-50/70">
                      <TableRow className="border-slate-100 hover:bg-transparent">
                        <TableHead className="px-6 py-4 font-black uppercase text-[10px] tracking-widest text-slate-500">
                          Vendor &amp; Shop Details
                        </TableHead>
                        <TableHead className="font-black uppercase text-[10px] tracking-widest text-slate-500">
                          Contact &amp; Location
                        </TableHead>
                        <TableHead className="font-black uppercase text-[10px] tracking-widest text-slate-500 text-center">
                          Status
                        </TableHead>
                        <TableHead className="text-right pr-6 font-black uppercase text-[10px] tracking-widest text-slate-500">
                          Action
                        </TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {referredVendors.map((v) => {
                        const verified = isVendorVerified(v.status);
                        const rejected = String(v.status || '').toUpperCase() === 'REJECTED';
                        const shop = v.shopName || v.name || 'Vendor';
                        const owner = v.ownerName && v.ownerName !== shop ? v.ownerName : '';
                        const subInfo = resolveVendorSubscription(v);
                        const locationText =
                          v.fullFormattedAddress ||
                          [v.address, v.city, v.state, v.pincode].filter(Boolean).join(', ') ||
                          'Not Provided';

                        return (
                          <TableRow key={v.id} className="hover:bg-slate-50/70 border-slate-100">
                            <TableCell className="px-6 py-5">
                              <div className="flex items-start gap-3.5">
                                <div className="h-11 w-11 rounded-2xl bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
                                  <Store className="h-5 w-5" />
                                </div>
                                <div className="space-y-1 min-w-0">
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    <p className="text-sm font-black text-slate-900 uppercase">{shop}</p>
                                    {v.syncedFromExternal && (
                                      <Badge className="bg-blue-100 text-blue-700 border-none text-[9px] font-black uppercase">
                                        <Globe className="h-2.5 w-2.5 mr-1" /> External Website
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
                                  {owner && (
                                    <p className="text-xs font-bold text-slate-700">Owner: {owner}</p>
                                  )}
                                  <p className="text-[10px] font-bold text-slate-500 uppercase">
                                    Ref Used: <span className="text-indigo-700">{v.referredByCode || primaryReferralId}</span>
                                    {v.category ? ` • ${v.category}` : ''}
                                  </p>
                                  <p className="text-[10px] font-bold text-slate-400">
                                    {formatDate(v.createdAt)}
                                  </p>
                                </div>
                              </div>
                            </TableCell>
                            <TableCell className="py-5">
                              <div className="space-y-1">
                                <p className="text-xs font-black text-slate-800 flex items-center gap-1.5">
                                  <Phone className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                                  {v.mobile || 'N/A'}
                                </p>
                                <p className="text-xs font-bold text-slate-600 flex items-start gap-1.5 max-w-[240px]">
                                  <MapPin className="h-3.5 w-3.5 text-indigo-500 shrink-0 mt-0.5" />
                                  <span className="line-clamp-2">{locationText}</span>
                                </p>
                              </div>
                            </TableCell>
                            <TableCell className="text-center py-5">
                              <Badge
                                className={cn(
                                  'rounded-full px-3 py-1 font-black text-[9px] uppercase tracking-widest border-none',
                                  verified
                                    ? 'bg-emerald-100 text-emerald-700'
                                    : rejected
                                      ? 'bg-rose-100 text-rose-700'
                                      : 'bg-amber-100 text-amber-700'
                                )}
                              >
                                <span className="flex items-center gap-1">
                                  {verified ? (
                                    <CheckCircle2 className="h-3 w-3" />
                                  ) : rejected ? (
                                    <X className="h-3 w-3" />
                                  ) : (
                                    <Clock className="h-3 w-3" />
                                  )}
                                  {v.status || 'Pending'}
                                </span>
                              </Badge>
                              <p className="text-xs font-black text-emerald-600 mt-1.5">
                                + ₹{Number(v.commission || 0).toLocaleString('en-IN')}
                              </p>
                            </TableCell>
                            <TableCell className="text-right pr-6 py-5">
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => setSelectedVendor(v)}
                                className="rounded-xl border-2 font-black text-[10px] uppercase hover:bg-indigo-600 hover:text-white hover:border-indigo-600"
                              >
                                <Eye className="h-3.5 w-3.5 mr-1" /> Full Details
                              </Button>
                            </TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                    </div>
                  )}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Quick Withdrawal Modal */}
      <Dialog open={withdrawOpen} onOpenChange={setWithdrawOpen}>
        <DialogContent className="max-w-md rounded-3xl p-6 sm:p-8">
          <DialogHeader>
            <DialogTitle className="text-xl font-black text-slate-900 uppercase">
              Request Commission Withdrawal
            </DialogTitle>
            <DialogDescription className="font-bold text-slate-600">
              Available Balance: ₹{candidateStats.withdrawableBalance.toLocaleString('en-IN')} · Minimum: ₹
              {referralConfig.minWithdrawalAmount.toLocaleString('en-IN')}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleQuickWithdraw} className="space-y-4 mt-2">
            <div className="space-y-1.5">
              <Label className="text-xs font-black uppercase text-slate-700">Withdrawal Amount (₹) *</Label>
              <div className="relative">
                <IndianRupee className="h-4 w-4 text-emerald-600 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <Input
                  type="number"
                  min={referralConfig.minWithdrawalAmount}
                  max={candidateStats.withdrawableBalance}
                  value={withdrawAmount}
                  onChange={(e) => setWithdrawAmount(e.target.value)}
                  className="h-12 pl-10 rounded-xl font-black text-base"
                  required
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs font-black uppercase text-slate-700">UPI ID (Optional if Bank Linked)</Label>
              <Input
                value={withdrawUpi}
                onChange={(e) => setWithdrawUpi(e.target.value)}
                placeholder="name@upi"
                className="h-11 rounded-xl font-bold"
              />
            </div>
            <Button
              type="submit"
              disabled={submittingWithdraw || candidateStats.withdrawableBalance < referralConfig.minWithdrawalAmount}
              className="w-full h-12 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white font-black uppercase text-xs tracking-wider"
            >
              {submittingWithdraw ? (
                <Loader2 className="h-5 w-5 animate-spin" />
              ) : candidateStats.withdrawableBalance < referralConfig.minWithdrawalAmount ? (
                `Minimum ₹${referralConfig.minWithdrawalAmount} Balance Required`
              ) : (
                'Submit Withdrawal Request'
              )}
            </Button>
          </form>
        </DialogContent>
      </Dialog>

      {/* Full Vendor Details Modal */}
      <Dialog open={Boolean(selectedVendor)} onOpenChange={(open) => !open && setSelectedVendor(null)}>
        <DialogContent className="max-w-2xl rounded-3xl p-6 sm:p-8 max-h-[90dvh] overflow-y-auto">
          {selectedVendor && (
            <div className="space-y-6">
              <DialogHeader>
                <div className="flex flex-wrap items-center gap-2 mb-1">
                  <Badge className="bg-indigo-100 text-indigo-700 border-none font-black text-[10px] uppercase">
                    Ref ID: {selectedVendor.referredByCode || primaryReferralId}
                  </Badge>
                  {selectedVendor.syncedFromExternal && (
                    <Badge className="bg-blue-100 text-blue-700 border-none font-black text-[10px] uppercase">
                      Synced From External Website
                    </Badge>
                  )}
                </div>
                <DialogTitle className="text-2xl font-black text-slate-900 uppercase">
                  {selectedVendor.shopName || selectedVendor.name || 'Vendor Details'}
                </DialogTitle>
                <DialogDescription className="font-bold text-slate-600">
                  Complete vendor details received against your Referral ID
                </DialogDescription>
              </DialogHeader>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <DetailTile label="Vendor / Owner Name" value={selectedVendor.ownerName || selectedVendor.name} />
                <DetailTile label="Shop / Business Name" value={selectedVendor.shopName || selectedVendor.name} />
                <DetailTile label="Mobile Number" value={selectedVendor.mobile} />
                <DetailTile label="Email Address" value={selectedVendor.email} />
                <DetailTile label="Business Category" value={selectedVendor.category} />
                <DetailTile label="Subscription Status" value={resolveVendorSubscription(selectedVendor).label} />
                <DetailTile label="Subscription Plan" value={resolveVendorSubscription(selectedVendor).planName} />
                <DetailTile
                  label="Subscription Amount"
                  value={
                    resolveVendorSubscription(selectedVendor).amount > 0
                      ? `₹ ${resolveVendorSubscription(selectedVendor).amount.toLocaleString('en-IN')}`
                      : '₹ 0 (Free)'
                  }
                />
                <DetailTile label="City" value={selectedVendor.city} />
                <DetailTile label="District" value={selectedVendor.district} />
                <DetailTile label="State" value={selectedVendor.state} />
                <DetailTile label="Pincode" value={selectedVendor.pincode} />
                <DetailTile label="External Vendor ID" value={selectedVendor.externalVendorId} />
                <DetailTile label="Source Website" value={selectedVendor.sourceWebsite} />
                <DetailTile label="Status" value={selectedVendor.status || 'Pending'} />
                <DetailTile
                  label="Commission"
                  value={`₹ ${Number(selectedVendor.commission || 0).toLocaleString('en-IN')}`}
                />
                <DetailTile label="Synced Date & Time" value={formatDate(selectedVendor.createdAt)} />
                <DetailTile label="GPS / Location" value={selectedVendor.gps} />
              </div>

              <DetailTile
                label="Full Address"
                value={
                  selectedVendor.fullFormattedAddress ||
                  [
                    selectedVendor.address,
                    selectedVendor.city,
                    selectedVendor.district,
                    selectedVendor.state,
                    selectedVendor.pincode,
                  ]
                    .filter(Boolean)
                    .join(', ')
                }
              />

              {selectedVendor.notes && <DetailTile label="Additional Notes" value={selectedVendor.notes} />}
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

function StepChip({ label, done }: { label: string; done: boolean }) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[10px] font-black',
        done ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-500'
      )}
    >
      {done ? <Check className="h-3 w-3" /> : <Clock className="h-3 w-3" />}
      {label}
    </span>
  );
}

function DetailTile({ label, value }: { label: string; value?: string | number | null }) {
  return (
    <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200">
      <p className="text-[10px] font-black uppercase tracking-wider text-slate-500">{label}</p>
      <p className="text-sm font-black text-slate-900 mt-1 break-words">{value || 'Not Provided'}</p>
    </div>
  );
}

function SocialBtn({ icon: Icon, label, color, onClick }: any) {
  return (
    <button type="button" onClick={onClick} className="flex flex-col items-center gap-2 group cursor-pointer">
      <div
        className={cn(
          'h-11 w-11 rounded-2xl flex items-center justify-center text-white shadow-md transition-transform group-hover:scale-105',
          color
        )}
      >
        <Icon className="h-4 w-4" />
      </div>
      <span className="text-[10px] font-black uppercase tracking-wider text-slate-600">{label}</span>
    </button>
  );
}

function MetricBox({ label, val, icon: Icon, color }: any) {
  return (
    <Card className="border border-slate-200/80 shadow-sm rounded-3xl bg-white p-4">
      <div className="flex items-center gap-2.5">
        <div className={cn('p-2.5 rounded-2xl shrink-0', color)}>
          <Icon className="h-4 w-4" />
        </div>
        <div className="min-w-0">
          <p className="text-[10px] font-black text-slate-500 uppercase tracking-wider truncate">{label}</p>
          <p className="text-lg font-black text-slate-900 mt-0.5 truncate">{val}</p>
        </div>
      </div>
    </Card>
  );
}

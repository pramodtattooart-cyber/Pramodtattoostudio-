'use client';

import { useState, useEffect, useMemo } from 'react';
import {
  collection,
  doc,
  setDoc,
  query,
  limit,
  orderBy,
} from 'firebase/firestore';
import { useFirestore, useUser, useStorage, useDoc, useCollection } from '@/firebase';
import { uploadMediaFile } from '@/lib/upload-media';
import {
  DEFAULT_REFERRAL_CONFIG,
  adminProcessReferralCommission,
  adminSettleWithdrawal,
  evaluateAndSyncReferralEligibility,
  type AdminCommissionAction,
} from '@/lib/referral-system';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';
import {
  Gift,
  IndianRupee,
  Users,
  CheckCircle2,
  Clock,
  XCircle,
  PauseCircle,
  Eye,
  Save,
  Loader2,
  Search,
  ShieldCheck,
  Wallet,
  History,
  Upload,
  ExternalLink,
  RefreshCw,
  Award,
  Download,
} from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { format } from 'date-fns';
import { cn } from '@/lib/utils';

function formatDt(val: any): string {
  if (!val) return 'N/A';
  const ms = typeof val === 'number' ? val : Date.parse(String(val));
  if (!Number.isFinite(ms)) return 'N/A';
  return format(new Date(ms), 'dd MMM yyyy • hh:mm a');
}

export default function AdminReferralCommissionPage() {
  const db = useFirestore();
  const storage = useStorage();
  const { user } = useUser();
  const { toast } = useToast();

  // Live config listener
  const configRef = useMemo(
    () => (db ? doc(db, 'site_settings', 'referral_commission_config') : null),
    [db]
  );
  const { data: liveConfig } = useDoc<any>(configRef);

  // Live collections
  const commissionsQuery = useMemo(
    () => (db && user ? query(collection(db, 'referral_commissions'), limit(300)) : null),
    [db, user]
  );
  const referralsQuery = useMemo(
    () => (db && user ? query(collection(db, 'candidate_referrals'), limit(300)) : null),
    [db, user]
  );
  const candidatesQuery = useMemo(
    () => (db && user ? query(collection(db, 'candidates'), limit(300)) : null),
    [db, user]
  );
  const payoutsQuery = useMemo(
    () => (db && user ? query(collection(db, 'payouts'), limit(300)) : null),
    [db, user]
  );
  const historyQuery = useMemo(
    () => (db && user ? query(collection(db, 'commission_history'), orderBy('createdAt', 'desc'), limit(200)) : null),
    [db, user]
  );

  const { data: rawCommissions, loading: commLoading } = useCollection<any>(commissionsQuery);
  const { data: rawReferrals } = useCollection<any>(referralsQuery);
  const { data: rawCandidates } = useCollection<any>(candidatesQuery);
  const { data: rawPayouts } = useCollection<any>(payoutsQuery);
  const { data: rawHistory } = useCollection<any>(historyQuery);

  // Settings Form State
  const [enabled, setEnabled] = useState(DEFAULT_REFERRAL_CONFIG.enabled);
  const [commissionAmount, setCommissionAmount] = useState(String(DEFAULT_REFERRAL_CONFIG.commissionAmount));
  const [minWithdrawalAmount, setMinWithdrawalAmount] = useState(
    String(DEFAULT_REFERRAL_CONFIG.minWithdrawalAmount)
  );
  const [requireRegistration, setRequireRegistration] = useState(true);
  const [requireProfileVerified, setRequireProfileVerified] = useState(true);
  const [requirePaymentApproved, setRequirePaymentApproved] = useState(true);
  const [savingSettings, setSavingSettings] = useState(false);

  // Table Filters & Action States
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [processingId, setProcessingId] = useState<string | null>(null);
  const [detailModalComm, setDetailModalComm] = useState<any | null>(null);
  const [adminNoteInput, setAdminNoteInput] = useState('');
  const [overrideAmtInput, setOverrideAmtInput] = useState('');

  // Withdrawal Settlement Modal State
  const [settleModalPayout, setSettleModalPayout] = useState<any | null>(null);
  const [txnIdInput, setTxnIdInput] = useState('');
  const [proofUrlInput, setProofUrlInput] = useState('');
  const [withdrawNoteInput, setWithdrawNoteInput] = useState('');
  const [uploadingProof, setUploadingProof] = useState(false);
  const [settlingPayout, setSettlingPayout] = useState(false);

  useEffect(() => {
    if (!liveConfig) return;
    setEnabled(liveConfig.enabled !== false);
    if (liveConfig.commissionAmount !== undefined) {
      setCommissionAmount(String(liveConfig.commissionAmount));
    }
    if (liveConfig.minWithdrawalAmount !== undefined) {
      setMinWithdrawalAmount(String(liveConfig.minWithdrawalAmount));
    }
    setRequireRegistration(liveConfig.requireRegistration !== false);
    setRequireProfileVerified(liveConfig.requireProfileVerified !== false);
    setRequirePaymentApproved(liveConfig.requirePaymentApproved !== false);
  }, [liveConfig]);

  const handleSaveSettings = async () => {
    if (!db) return;
    const commAmt = Math.max(0, Number(commissionAmount) || 0);
    const minWith = Math.max(0, Number(minWithdrawalAmount) || 0);
    setSavingSettings(true);
    try {
      await setDoc(
        doc(db, 'site_settings', 'referral_commission_config'),
        {
          enabled,
          commissionAmount: commAmt,
          minWithdrawalAmount: minWith,
          requireRegistration,
          requireProfileVerified,
          requirePaymentApproved,
          updatedAt: new Date().toISOString(),
          updatedBy: user?.email || 'Admin',
        },
        { merge: true }
      );
      toast({
        title: 'Referral Settings Saved Live!',
        description: `System: ${enabled ? 'ON' : 'OFF'} • Commission: ₹${commAmt} • Min Withdrawal: ₹${minWith}`,
      });
    } catch (err) {
      console.error('Save referral config error:', err);
      toast({ title: 'Save Failed', variant: 'destructive' });
    } finally {
      setSavingSettings(false);
    }
  };

  const commissions = useMemo(() => {
    const list = [...(rawCommissions || [])].sort(
      (a, b) => Date.parse(String(b.createdAt || '')) - Date.parse(String(a.createdAt || ''))
    );
    const term = searchTerm.trim().toLowerCase();
    return list.filter((c) => {
      if (statusFilter !== 'ALL' && String(c.status || '').toUpperCase() !== statusFilter) {
        return false;
      }
      if (!term) return true;
      return [c.referrerName, c.referrerCode, c.referredName, c.status, c.eligibilityStatus]
        .filter(Boolean)
        .some((f) => String(f).toLowerCase().includes(term));
    });
  }, [rawCommissions, searchTerm, statusFilter]);

  const stats = useMemo(() => {
    const commList = rawCommissions || [];
    const relList = rawReferrals || [];
    const totalReferrals = Math.max(commList.length, relList.length);
    const eligibleCount = commList.filter((c) => c.eligibilityStatus === 'Eligible').length;
    const approvedList = commList.filter((c) => c.status === 'Approved' || c.status === 'Paid');
    const pendingList = commList.filter((c) => ['Pending', 'Eligible', 'Held'].includes(String(c.status || '')));

    const totalCommissionPaid = approvedList.reduce((sum, c) => sum + Number(c.amount || 0), 0);
    const pendingCommissionAmt = pendingList.reduce((sum, c) => sum + Number(c.amount || 0), 0);
    const pendingWithdrawalsCount = (rawPayouts || []).filter((p) =>
      ['Requested', 'Pending', 'Processing'].includes(String(p.status || ''))
    ).length;

    return {
      totalReferrals,
      eligibleCount,
      approvedCount: approvedList.length,
      pendingCount: pendingList.length,
      totalCommissionPaid,
      pendingCommissionAmt,
      pendingWithdrawalsCount,
    };
  }, [rawCommissions, rawReferrals, rawPayouts]);

  const candidatePerformance = useMemo(() => {
    const byReferrer = new Map<
      string,
      { total: number; successful: number; pending: number; earned: number; pendingAmt: number }
    >();
    (rawCommissions || []).forEach((c) => {
      const uid = c.referrerUid;
      if (!uid) return;
      const cur = byReferrer.get(uid) || { total: 0, successful: 0, pending: 0, earned: 0, pendingAmt: 0 };
      cur.total += 1;
      if (c.status === 'Approved' || c.status === 'Paid') {
        cur.successful += 1;
        cur.earned += Number(c.amount || 0);
      } else if (c.status !== 'Rejected') {
        cur.pending += 1;
        cur.pendingAmt += Number(c.amount || 0);
      }
      byReferrer.set(uid, cur);
    });

    const term = searchTerm.trim().toLowerCase();
    return (rawCandidates || [])
      .map((cand) => {
        const uid = cand.uid || cand.id;
        const pStats = byReferrer.get(uid) || {
          total: 0,
          successful: 0,
          pending: 0,
          earned: 0,
          pendingAmt: 0,
        };
        return { ...cand, uid, pStats };
      })
      .filter((c) => {
        if (!term) return true;
        return [c.name, c.referralId, c.candidateId, c.email, c.phone]
          .filter(Boolean)
          .some((f) => String(f).toLowerCase().includes(term));
      })
      .sort((a, b) => b.pStats.total - a.pStats.total || b.pStats.earned - a.pStats.earned);
  }, [rawCandidates, rawCommissions, searchTerm]);

  const sortedPayouts = useMemo(() => {
    return [...(rawPayouts || [])].sort(
      (a, b) => Date.parse(String(b.requestedAt || '')) - Date.parse(String(a.requestedAt || ''))
    );
  }, [rawPayouts]);

  const handleCommissionAction = async (
    comm: any,
    action: AdminCommissionAction,
    customNote?: string,
    customAmount?: number
  ) => {
    if (!db || !user) return;
    setProcessingId(comm.referredUid || comm.id);
    const res = await adminProcessReferralCommission(db, {
      referredUid: comm.referredUid || comm.id,
      action,
      adminUid: user.uid,
      adminEmail: user.email || 'Admin',
      note: customNote,
      overrideAmount: customAmount,
    });
    setProcessingId(null);

    if (res.ok) {
      toast({
        title: `Commission ${action === 'MarkPaid' ? 'Marked Paid' : `${action}d`}!`,
        description:
          action === 'Approve'
            ? `₹${customAmount ?? comm.amount} credited to ${comm.referrerName || 'Referrer'}'s wallet.`
            : `Updated status for ${comm.referredName || 'referral'}.`,
      });
      if (detailModalComm && (detailModalComm.referredUid || detailModalComm.id) === (comm.referredUid || comm.id)) {
        setDetailModalComm(null);
      }
    } else {
      toast({ title: 'Action Blocked', description: res.error || 'Could not update.', variant: 'destructive' });
    }
  };

  const handleReEvaluateEligibility = async (comm: any) => {
    if (!db) return;
    setProcessingId(comm.referredUid || comm.id);
    await evaluateAndSyncReferralEligibility(db, comm.referredUid || comm.id, undefined, {
      uid: user?.uid,
      email: user?.email || '',
    });
    setProcessingId(null);
    toast({ title: 'Eligibility Synced', description: 'Checked candidate verification and payment flags.' });
  };

  const handleUploadProof = async (file: File) => {
    setUploadingProof(true);
    try {
      const url = await uploadMediaFile(storage, `payout-proofs/${Date.now()}_${file.name}`, file);
      setProofUrlInput(url);
      toast({ title: 'Payment Proof Uploaded!' });
    } catch {
      toast({ title: 'Proof Upload Failed', variant: 'destructive' });
    } finally {
      setUploadingProof(false);
    }
  };

  const handleConfirmWithdrawalSettle = async (action: 'Paid' | 'Rejected') => {
    if (!db || !user || !settleModalPayout) return;
    if (action === 'Paid' && !txnIdInput.trim()) {
      toast({
        title: 'Transaction ID Required',
        description: 'कृपया बैंक/UPI Payment Transaction ID दर्ज करें।',
        variant: 'destructive',
      });
      return;
    }

    setSettlingPayout(true);
    const res = await adminSettleWithdrawal(db, {
      payoutId: settleModalPayout.id,
      action,
      adminUid: user.uid,
      adminEmail: user.email || 'Admin',
      paymentTransactionId: txnIdInput,
      paymentProofUrl: proofUrlInput,
      adminNote: withdrawNoteInput,
    });
    setSettlingPayout(false);

    if (res.ok) {
      toast({
        title: action === 'Paid' ? 'Withdrawal Marked Completed!' : 'Withdrawal Rejected',
        description:
          action === 'Paid'
            ? `₹${Number(settleModalPayout.amount || 0).toLocaleString()} settled cleanly.`
            : 'Withdrawal request rejected.',
      });
      setSettleModalPayout(null);
      setTxnIdInput('');
      setProofUrlInput('');
      setWithdrawNoteInput('');
    } else {
      toast({ title: 'Settlement Failed', description: res.error, variant: 'destructive' });
    }
  };

  const handleExportCsv = () => {
    const rows = [
      ['Referrer Name', 'Referral ID', 'Referred Candidate', 'Reg Date', 'Eligibility', 'Amount', 'Status'],
      ...commissions.map((c) => [
        `"${String(c.referrerName || '').replace(/"/g, '""')}"`,
        c.referrerCode || '',
        `"${String(c.referredName || '').replace(/"/g, '""')}"`,
        c.createdAt ? formatDt(c.createdAt) : '',
        c.eligibilityStatus || 'Pending',
        Number(c.amount || 0),
        c.status || 'Pending',
      ]),
    ];
    const csv = rows.map((r) => r.join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `referral-commissions-${format(new Date(), 'yyyy-MM-dd')}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-8 pb-20 max-w-7xl mx-auto animate-in fade-in duration-500">
      {/* Header */}
      <div className="box-3d-sky rounded-[36px] p-6 sm:p-10 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        <div className="space-y-2">
          <Badge className="bg-indigo-600 text-white border-none px-4 py-1 rounded-full font-black text-[10px] uppercase tracking-widest">
            Admin Referral &amp; ₹200 Commission Engine
          </Badge>
          <h1 className="text-3xl sm:text-5xl font-black text-slate-950 uppercase tracking-tight leading-none">
            Referral &amp; Commission Management
          </h1>
          <p className="text-slate-700 font-bold text-sm sm:text-base max-w-2xl">
            यहाँ से Referral System ऑन/ऑफ करें, प्रति रेफरल कमीशन राशि (डिफ़ॉल्ट ₹200) और नियम सेट करें, तथा कमीशन अप्रूवल और विड्रॉल मैनेज करें।
          </p>
        </div>
        <Button
          onClick={handleExportCsv}
          variant="outline"
          className="h-12 px-6 rounded-2xl border-2 border-sky-300 bg-white hover:bg-sky-50 text-sky-950 font-black uppercase text-xs shrink-0"
        >
          <Download className="h-4 w-4 mr-2" /> Export Commission CSV
        </Button>
      </div>

      {/* KPI Metrics */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
        <Card className="box-3d-blue rounded-3xl p-6 bg-white">
          <p className="text-[11px] font-black uppercase text-blue-700">Total Candidate Referrals</p>
          <p className="text-3xl font-black text-slate-950 mt-1">{stats.totalReferrals}</p>
          <p className="text-xs font-bold text-slate-500 mt-1">{stats.eligibleCount} eligible for commission</p>
        </Card>
        <Card className="box-3d-emerald rounded-3xl p-6 bg-white">
          <p className="text-[11px] font-black uppercase text-emerald-700">Total Commission Paid</p>
          <p className="text-3xl font-black text-emerald-950 mt-1">
            ₹ {stats.totalCommissionPaid.toLocaleString('en-IN')}
          </p>
          <p className="text-xs font-bold text-slate-500 mt-1">{stats.approvedCount} approved referrals</p>
        </Card>
        <Card className="box-3d-orange rounded-3xl p-6 bg-white">
          <p className="text-[11px] font-black uppercase text-amber-800">Pending Commission</p>
          <p className="text-3xl font-black text-amber-950 mt-1">
            ₹ {stats.pendingCommissionAmt.toLocaleString('en-IN')}
          </p>
          <p className="text-xs font-bold text-slate-500 mt-1">{stats.pendingCount} awaiting approval / rules</p>
        </Card>
        <Card className="box-3d-lavender rounded-3xl p-6 bg-white">
          <p className="text-[11px] font-black uppercase text-indigo-700">Active Reward / Referral</p>
          <p className="text-3xl font-black text-indigo-950 mt-1">
            ₹ {Number(commissionAmount || 200).toLocaleString('en-IN')}
          </p>
          <p className="text-xs font-bold text-slate-500 mt-1">
            Status: {enabled ? 'ACTIVE' : 'DISABLED'} • {stats.pendingWithdrawalsCount} payouts waiting
          </p>
        </Card>
      </div>

      {/* Admin Referral Settings Card */}
      <Card className="box-3d-global rounded-[32px] bg-white overflow-hidden">
        <CardHeader className="bg-gradient-to-r from-indigo-50 via-sky-50 to-emerald-50 p-6 sm:p-8 border-b-2 border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <CardTitle className="text-xl sm:text-2xl font-black text-slate-950 uppercase flex items-center gap-2">
              <Gift className="h-6 w-6 text-indigo-600" /> Admin Referral Settings &amp; Eligibility Rules
            </CardTitle>
            <CardDescription className="text-xs sm:text-sm font-bold text-slate-600 mt-1">
              कमीशन राशि (₹200, ₹100, ₹300, ₹500 या कोई भी कस्टम अमाउंट), मिनिमम विड्रॉल और पात्रता नियम कंट्रोल करें
            </CardDescription>
          </div>
          <div className="flex items-center gap-3 bg-white px-4 py-2.5 rounded-2xl border-2 border-indigo-200 shadow-sm shrink-0">
            <span className="text-xs font-black uppercase text-slate-800">
              Referral System: {enabled ? 'ENABLED' : 'DISABLED'}
            </span>
            <Switch checked={enabled} onCheckedChange={setEnabled} />
          </div>
        </CardHeader>
        <CardContent className="p-6 sm:p-8 space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="space-y-3 p-5 rounded-2xl bg-emerald-50/70 border-2 border-emerald-200">
              <Label className="text-xs font-black uppercase text-emerald-900 flex items-center gap-1.5">
                <IndianRupee className="h-4 w-4" /> Commission Per Successful Referral (₹)
              </Label>
              <Input
                type="number"
                min={0}
                value={commissionAmount}
                onChange={(e) => setCommissionAmount(e.target.value)}
                className="h-12 bg-white border-2 border-emerald-300 rounded-xl font-black text-xl text-emerald-900"
              />
              <div className="flex flex-wrap gap-2">
                {[100, 200, 300, 500].map((preset) => (
                  <Button
                    key={preset}
                    type="button"
                    size="sm"
                    variant={Number(commissionAmount) === preset ? 'default' : 'outline'}
                    onClick={() => setCommissionAmount(String(preset))}
                    className="rounded-xl font-black text-xs"
                  >
                    ₹{preset} {preset === 200 ? '(Default)' : ''}
                  </Button>
                ))}
              </div>
            </div>

            <div className="space-y-3 p-5 rounded-2xl bg-sky-50/70 border-2 border-sky-200">
              <Label className="text-xs font-black uppercase text-sky-900 flex items-center gap-1.5">
                <Wallet className="h-4 w-4" /> Minimum Withdrawal Amount (₹)
              </Label>
              <Input
                type="number"
                min={0}
                value={minWithdrawalAmount}
                onChange={(e) => setMinWithdrawalAmount(e.target.value)}
                className="h-12 bg-white border-2 border-sky-300 rounded-xl font-black text-xl text-sky-900"
              />
              <p className="text-xs font-bold text-slate-600">
                यूज़र्स कम से कम इतने रुपये होने पर ही विड्रॉल रिक्वेस्ट भेज पाएंगे।
              </p>
            </div>
          </div>

          <div className="space-y-3">
            <p className="text-xs font-black uppercase tracking-wider text-slate-700">
              Commission Eligibility Conditions (जब ये शर्तें पूरी हों तभी कमीशन Eligible होगा)
            </p>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="flex items-center justify-between p-4 rounded-2xl bg-slate-50 border-2 border-slate-200">
                <div className="pr-3">
                  <p className="text-xs font-black text-slate-900 uppercase">1. Registration Completed</p>
                  <p className="text-[11px] font-bold text-slate-500">Candidate signed up &amp; submitted profile</p>
                </div>
                <Switch checked={requireRegistration} onCheckedChange={setRequireRegistration} />
              </div>
              <div className="flex items-center justify-between p-4 rounded-2xl bg-slate-50 border-2 border-slate-200">
                <div className="pr-3">
                  <p className="text-xs font-black text-slate-900 uppercase">2. Profile Verified (KYC)</p>
                  <p className="text-[11px] font-bold text-slate-500">Admin verified KYC / application</p>
                </div>
                <Switch checked={requireProfileVerified} onCheckedChange={setRequireProfileVerified} />
              </div>
              <div className="flex items-center justify-between p-4 rounded-2xl bg-slate-50 border-2 border-slate-200">
                <div className="pr-3">
                  <p className="text-xs font-black text-slate-900 uppercase">3. Payment Approved</p>
                  <p className="text-[11px] font-bold text-slate-500">Training / registration fee paid</p>
                </div>
                <Switch checked={requirePaymentApproved} onCheckedChange={setRequirePaymentApproved} />
              </div>
            </div>
          </div>

          <div className="flex justify-end">
            <Button
              onClick={handleSaveSettings}
              disabled={savingSettings}
              className="btn-3d-primary h-12 px-8 rounded-2xl text-white font-black uppercase text-xs tracking-wider"
            >
              {savingSettings ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <Save className="h-4 w-4 mr-2" />}
              Save Referral &amp; Commission Settings
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Main Tabs: Commissions, Candidate Performance, Withdrawals, History */}
      <Tabs defaultValue="commissions" className="space-y-6">
        <TabsList className="bg-white border-2 border-sky-200 p-1.5 rounded-2xl h-auto grid grid-cols-2 lg:grid-cols-4 gap-2">
          <TabsTrigger
            value="commissions"
            className="rounded-xl py-3 font-black uppercase text-xs data-[state=active]:bg-indigo-600 data-[state=active]:text-white"
          >
            <ShieldCheck className="h-4 w-4 mr-2" /> Commission Approvals ({rawCommissions?.length || 0})
          </TabsTrigger>
          <TabsTrigger
            value="candidates"
            className="rounded-xl py-3 font-black uppercase text-xs data-[state=active]:bg-sky-600 data-[state=active]:text-white"
          >
            <Users className="h-4 w-4 mr-2" /> Candidate Performance ({candidatePerformance.length})
          </TabsTrigger>
          <TabsTrigger
            value="withdrawals"
            className="rounded-xl py-3 font-black uppercase text-xs data-[state=active]:bg-emerald-600 data-[state=active]:text-white"
          >
            <Wallet className="h-4 w-4 mr-2" /> Withdrawals ({sortedPayouts.length})
          </TabsTrigger>
          <TabsTrigger
            value="history"
            className="rounded-xl py-3 font-black uppercase text-xs data-[state=active]:bg-slate-900 data-[state=active]:text-white"
          >
            <History className="h-4 w-4 mr-2" /> Audit History ({rawHistory?.length || 0})
          </TabsTrigger>
        </TabsList>

        {/* Search bar shared across Commissions & Candidates */}
        <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between">
          <div className="relative flex-1 max-w-lg">
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <Input
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search by referrer name, JCP Referral ID, or candidate name..."
              className="h-12 pl-11 bg-white border-2 border-slate-200 rounded-2xl font-bold"
            />
          </div>
          <div className="flex flex-wrap gap-2">
            {['ALL', 'ELIGIBLE', 'PENDING', 'APPROVED', 'HELD', 'REJECTED', 'PAID'].map((st) => (
              <Button
                key={st}
                type="button"
                size="sm"
                variant={statusFilter === st ? 'default' : 'outline'}
                onClick={() => setStatusFilter(st)}
                className="rounded-xl font-black text-[10px] uppercase"
              >
                {st}
              </Button>
            ))}
          </div>
        </div>

        {/* TAB 1: COMMISSION APPROVAL TABLE */}
        <TabsContent value="commissions">
          <Card className="box-3d-global rounded-[32px] bg-white overflow-hidden">
            <CardHeader className="p-6 sm:p-8 bg-slate-50/70 border-b border-slate-100">
              <CardTitle className="text-xl font-black text-slate-950 uppercase">
                Referral Commission Approval Queue
              </CardTitle>
              <CardDescription className="text-xs font-bold text-slate-600">
                अप्रूव करते ही Referring Candidate के वॉलेट में कमीशन तुरंत (एक बार) जुड़ जाएगा
              </CardDescription>
            </CardHeader>
            <CardContent className="p-0 overflow-x-auto">
              {commLoading ? (
                <div className="p-16 text-center">
                  <Loader2 className="h-10 w-10 animate-spin text-indigo-600 mx-auto" />
                </div>
              ) : commissions.length === 0 ? (
                <div className="p-16 text-center space-y-2">
                  <Gift className="h-12 w-12 text-slate-300 mx-auto" />
                  <p className="font-black text-slate-700 uppercase text-sm">कोई रेफरल कमीशन रिकॉर्ड नहीं मिला</p>
                </div>
              ) : (
                <Table>
                  <TableHeader className="bg-slate-50">
                    <TableRow>
                      <TableHead className="font-black uppercase text-[10px] px-6 py-4">Referring Candidate</TableHead>
                      <TableHead className="font-black uppercase text-[10px]">Referral ID</TableHead>
                      <TableHead className="font-black uppercase text-[10px]">Referred Candidate</TableHead>
                      <TableHead className="font-black uppercase text-[10px]">Registration Date</TableHead>
                      <TableHead className="font-black uppercase text-[10px]">Eligibility</TableHead>
                      <TableHead className="font-black uppercase text-[10px]">Amount</TableHead>
                      <TableHead className="font-black uppercase text-[10px]">Payment Status</TableHead>
                      <TableHead className="text-right pr-6 font-black uppercase text-[10px]">Admin Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {commissions.map((c) => {
                      const docId = c.referredUid || c.id;
                      const isBusy = processingId === docId;
                      const isTerminalCredited = Boolean(c.creditedToWallet);
                      return (
                        <TableRow key={docId} className="hover:bg-slate-50/70">
                          <TableCell className="px-6 py-4 font-black text-slate-900 text-sm">
                            {c.referrerName || 'Partner'}
                          </TableCell>
                          <TableCell>
                            <Badge className="bg-indigo-100 text-indigo-800 border-none font-mono font-black text-xs">
                              {c.referrerCode}
                            </Badge>
                          </TableCell>
                          <TableCell className="font-bold text-slate-800 text-sm">
                            {c.referredName || 'Candidate'}
                          </TableCell>
                          <TableCell className="text-xs font-bold text-slate-500 whitespace-nowrap">
                            {formatDt(c.createdAt)}
                          </TableCell>
                          <TableCell>
                            <div className="space-y-1">
                              <Badge
                                className={cn(
                                  'border-none font-black text-[10px] uppercase',
                                  c.eligibilityStatus === 'Eligible'
                                    ? 'bg-emerald-100 text-emerald-800'
                                    : 'bg-amber-100 text-amber-800'
                                )}
                              >
                                {c.eligibilityStatus || 'Pending'}
                              </Badge>
                              <div className="flex gap-1 text-[9px] font-black uppercase text-slate-500">
                                <span className={c.registrationCompleted ? 'text-emerald-700' : ''}>Reg✓</span>
                                <span>•</span>
                                <span className={c.profileVerified ? 'text-emerald-700' : ''}>
                                  KYC{c.profileVerified ? '✓' : '…'}
                                </span>
                                <span>•</span>
                                <span className={c.paymentApproved ? 'text-emerald-700' : ''}>
                                  Pay{c.paymentApproved ? '✓' : '…'}
                                </span>
                              </div>
                            </div>
                          </TableCell>
                          <TableCell className="font-black text-base text-emerald-700 whitespace-nowrap">
                            ₹ {Number(c.amount || 0).toLocaleString('en-IN')}
                          </TableCell>
                          <TableCell>
                            <StatusBadge status={c.status} />
                          </TableCell>
                          <TableCell className="text-right pr-6 whitespace-nowrap">
                            <div className="inline-flex items-center gap-1.5">
                              {!isTerminalCredited && c.status !== 'Approved' && c.status !== 'Paid' && (
                                <Button
                                  size="sm"
                                  disabled={isBusy}
                                  onClick={() => handleCommissionAction(c, 'Approve')}
                                  className="h-8 px-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-black text-[10px] uppercase"
                                >
                                  <CheckCircle2 className="h-3.5 w-3.5 mr-1" /> Approve
                                </Button>
                              )}
                              {!isTerminalCredited && c.status !== 'Held' && (
                                <Button
                                  size="sm"
                                  variant="outline"
                                  disabled={isBusy}
                                  onClick={() => handleCommissionAction(c, 'Hold')}
                                  className="h-8 px-2.5 rounded-lg border-amber-300 text-amber-800 hover:bg-amber-50 font-black text-[10px] uppercase"
                                >
                                  <PauseCircle className="h-3.5 w-3.5 mr-1" /> Hold
                                </Button>
                              )}
                              {!isTerminalCredited && c.status !== 'Rejected' && (
                                <Button
                                  size="sm"
                                  variant="outline"
                                  disabled={isBusy}
                                  onClick={() => handleCommissionAction(c, 'Reject')}
                                  className="h-8 px-2.5 rounded-lg border-rose-300 text-rose-700 hover:bg-rose-50 font-black text-[10px] uppercase"
                                >
                                  <XCircle className="h-3.5 w-3.5 mr-1" /> Reject
                                </Button>
                              )}
                              <Button
                                size="sm"
                                variant="ghost"
                                onClick={() => {
                                  setDetailModalComm(c);
                                  setAdminNoteInput(c.adminNote || '');
                                  setOverrideAmtInput(String(c.amount ?? 200));
                                }}
                                className="h-8 px-2 rounded-lg text-indigo-700 hover:bg-indigo-50 font-black text-[10px] uppercase"
                              >
                                <Eye className="h-3.5 w-3.5 mr-1" /> Details
                              </Button>
                            </div>
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* TAB 2: CANDIDATE-WISE PERFORMANCE */}
        <TabsContent value="candidates">
          <Card className="box-3d-sky rounded-[32px] bg-white overflow-hidden">
            <CardHeader className="p-6 sm:p-8 bg-sky-50/70 border-b border-sky-100">
              <CardTitle className="text-xl font-black text-slate-950 uppercase">
                Candidate-Wise Referral Performance
              </CardTitle>
              <CardDescription className="text-xs font-bold text-slate-600">
                हर कैंडिडेट का यूनिक JCP Referral ID, कुल रेफरल, सफल रेफरल और कुल कमीशन
              </CardDescription>
            </CardHeader>
            <CardContent className="p-0 overflow-x-auto">
              <Table>
                <TableHeader className="bg-slate-50">
                  <TableRow>
                    <TableHead className="font-black uppercase text-[10px] px-6 py-4">Candidate</TableHead>
                    <TableHead className="font-black uppercase text-[10px]">Unique Referral ID</TableHead>
                    <TableHead className="font-black uppercase text-[10px] text-center">Total Referrals</TableHead>
                    <TableHead className="font-black uppercase text-[10px] text-center">Successful</TableHead>
                    <TableHead className="font-black uppercase text-[10px] text-center">Pending</TableHead>
                    <TableHead className="font-black uppercase text-[10px] text-right pr-6">Commission Earned</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {candidatePerformance.map((cand) => (
                    <TableRow key={cand.uid}>
                      <TableCell className="px-6 py-4">
                        <p className="font-black text-sm text-slate-950">{cand.name || 'Candidate'}</p>
                        <p className="text-xs font-bold text-slate-500">{cand.email || cand.phone || ''}</p>
                      </TableCell>
                      <TableCell>
                        <Badge className="bg-indigo-100 text-indigo-800 border-none font-mono font-black text-xs">
                          {cand.referralId || cand.candidateId || 'N/A'}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-center font-black text-slate-900">{cand.pStats.total}</TableCell>
                      <TableCell className="text-center font-black text-emerald-700">{cand.pStats.successful}</TableCell>
                      <TableCell className="text-center font-black text-amber-700">{cand.pStats.pending}</TableCell>
                      <TableCell className="text-right pr-6 font-black text-emerald-800 whitespace-nowrap">
                        ₹ {cand.pStats.earned.toLocaleString('en-IN')}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        {/* TAB 3: WITHDRAWAL REQUESTS MANAGEMENT */}
        <TabsContent value="withdrawals">
          <Card className="box-3d-emerald rounded-[32px] bg-white overflow-hidden">
            <CardHeader className="p-6 sm:p-8 bg-emerald-50/70 border-b border-emerald-100">
              <CardTitle className="text-xl font-black text-slate-950 uppercase">
                User Withdrawal Requests &amp; Settlement
              </CardTitle>
              <CardDescription className="text-xs font-bold text-slate-600">
                Transaction ID डालें, Payment Proof अपलोड करें और Completed मार्क करें (डबल डिडक्शन पूरी तरह ब्लॉक है)
              </CardDescription>
            </CardHeader>
            <CardContent className="p-0 overflow-x-auto">
              {sortedPayouts.length === 0 ? (
                <div className="p-16 text-center text-sm font-black text-slate-500 uppercase">
                  No withdrawal requests found.
                </div>
              ) : (
                <Table>
                  <TableHeader className="bg-slate-50">
                    <TableRow>
                      <TableHead className="font-black uppercase text-[10px] px-6 py-4">Candidate &amp; Payout Account</TableHead>
                      <TableHead className="font-black uppercase text-[10px]">Amount</TableHead>
                      <TableHead className="font-black uppercase text-[10px]">Status</TableHead>
                      <TableHead className="font-black uppercase text-[10px]">Transaction ID &amp; Proof</TableHead>
                      <TableHead className="text-right pr-6 font-black uppercase text-[10px]">Action</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {sortedPayouts.map((p) => {
                      const isPending = ['Requested', 'Pending', 'Processing'].includes(String(p.status || ''));
                      return (
                        <TableRow key={p.id}>
                          <TableCell className="px-6 py-4">
                            <p className="font-black text-sm text-slate-950">{p.candidateName || 'Partner'}</p>
                            <p className="text-xs font-bold text-slate-600">{p.accountDetails || p.upiId || 'Bank'}</p>
                            <p className="text-[10px] font-bold text-slate-400">{formatDt(p.requestedAt)}</p>
                          </TableCell>
                          <TableCell className="font-black text-lg text-slate-950 whitespace-nowrap">
                            ₹ {Number(p.amount || 0).toLocaleString('en-IN')}
                          </TableCell>
                          <TableCell>
                            <StatusBadge status={p.status} />
                          </TableCell>
                          <TableCell className="text-xs font-bold text-slate-700">
                            {p.paymentTransactionId ? (
                              <span className="font-mono text-indigo-800">Txn: {p.paymentTransactionId}</span>
                            ) : (
                              <span className="text-slate-400">Pending</span>
                            )}
                            {p.paymentProofUrl && (
                              <a
                                href={p.paymentProofUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="ml-2 inline-flex items-center text-sky-700 hover:underline font-black"
                              >
                                Proof <ExternalLink className="h-3 w-3 ml-1" />
                              </a>
                            )}
                          </TableCell>
                          <TableCell className="text-right pr-6 whitespace-nowrap">
                            {isPending ? (
                              <Button
                                size="sm"
                                onClick={() => {
                                  setSettleModalPayout(p);
                                  setTxnIdInput('');
                                  setProofUrlInput('');
                                  setWithdrawNoteInput('');
                                }}
                                className="h-9 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-black text-xs uppercase"
                              >
                                Process / Pay
                              </Button>
                            ) : (
                              <span className="text-[11px] font-black uppercase text-slate-400">
                                {p.processedBy ? `By ${p.processedBy.split('@')[0]}` : 'Closed'}
                              </span>
                            )}
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* TAB 4: AUDIT HISTORY */}
        <TabsContent value="history">
          <Card className="box-3d-global rounded-[32px] bg-white overflow-hidden">
            <CardHeader className="p-6 sm:p-8 bg-slate-50/70 border-b border-slate-100">
              <CardTitle className="text-xl font-black text-slate-950 uppercase">
                Commission &amp; Approval Transaction History
              </CardTitle>
            </CardHeader>
            <CardContent className="p-0 overflow-x-auto">
              <Table>
                <TableHeader className="bg-slate-50">
                  <TableRow>
                    <TableHead className="font-black uppercase text-[10px] px-6 py-4">Date &amp; Time</TableHead>
                    <TableHead className="font-black uppercase text-[10px]">Event</TableHead>
                    <TableHead className="font-black uppercase text-[10px]">Details</TableHead>
                    <TableHead className="font-black uppercase text-[10px]">Amount</TableHead>
                    <TableHead className="text-right pr-6 font-black uppercase text-[10px]">Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {(rawHistory || []).map((h) => (
                    <TableRow key={h.id}>
                      <TableCell className="px-6 py-4 text-xs font-bold text-slate-500 whitespace-nowrap">
                        {formatDt(h.createdAt)}
                      </TableCell>
                      <TableCell className="font-black text-xs uppercase text-indigo-800">{h.eventType}</TableCell>
                      <TableCell className="text-xs font-bold text-slate-700 max-w-md">{h.note}</TableCell>
                      <TableCell className="font-black text-sm text-slate-950 whitespace-nowrap">
                        ₹ {Number(h.amount || 0).toLocaleString('en-IN')}
                      </TableCell>
                      <TableCell className="text-right pr-6">
                        <StatusBadge status={h.status} />
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* Commission Details & Action Modal */}
      <Dialog open={Boolean(detailModalComm)} onOpenChange={(o) => !o && setDetailModalComm(null)}>
        <DialogContent className="max-w-xl rounded-3xl p-6 sm:p-8">
          {detailModalComm && (
            <div className="space-y-5">
              <DialogHeader>
                <DialogTitle className="text-xl font-black uppercase text-slate-950">
                  Referral Commission Inspection
                </DialogTitle>
                <DialogDescription className="text-xs font-bold text-slate-600">
                  {detailModalComm.referrerName} ({detailModalComm.referrerCode}) → {detailModalComm.referredName}
                </DialogDescription>
              </DialogHeader>

              <div className="grid grid-cols-3 gap-3">
                <div className="p-3 rounded-2xl bg-slate-50 border border-slate-200 text-center">
                  <p className="text-[10px] font-black uppercase text-slate-500">Registration</p>
                  <p className="text-xs font-black text-emerald-700 mt-1">
                    {detailModalComm.registrationCompleted ? 'Completed' : 'Pending'}
                  </p>
                </div>
                <div className="p-3 rounded-2xl bg-slate-50 border border-slate-200 text-center">
                  <p className="text-[10px] font-black uppercase text-slate-500">Profile KYC</p>
                  <p className="text-xs font-black text-indigo-700 mt-1">
                    {detailModalComm.profileVerified ? 'Verified' : 'Pending'}
                  </p>
                </div>
                <div className="p-3 rounded-2xl bg-slate-50 border border-slate-200 text-center">
                  <p className="text-[10px] font-black uppercase text-slate-500">Payment</p>
                  <p className="text-xs font-black text-sky-700 mt-1">
                    {detailModalComm.paymentApproved ? 'Approved' : 'Pending'}
                  </p>
                </div>
              </div>

              <div className="space-y-3">
                <div className="space-y-1.5">
                  <Label className="text-xs font-black uppercase text-slate-700">Commission Amount (₹)</Label>
                  <Input
                    type="number"
                    min={0}
                    disabled={Boolean(detailModalComm.creditedToWallet)}
                    value={overrideAmtInput}
                    onChange={(e) => setOverrideAmtInput(e.target.value)}
                    className="h-11 rounded-xl border-2 font-black"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs font-black uppercase text-slate-700">Admin Note / Reason</Label>
                  <Input
                    value={adminNoteInput}
                    onChange={(e) => setAdminNoteInput(e.target.value)}
                    placeholder="Optional approval or hold remarks..."
                    className="h-11 rounded-xl border-2 font-bold"
                  />
                </div>
              </div>

              <div className="flex flex-wrap gap-2 justify-end pt-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => handleReEvaluateEligibility(detailModalComm)}
                  className="rounded-xl font-black text-xs uppercase"
                >
                  <RefreshCw className="h-3.5 w-3.5 mr-1.5" /> Re-Check Eligibility
                </Button>
                {!detailModalComm.creditedToWallet && (
                  <>
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => handleCommissionAction(detailModalComm, 'Hold', adminNoteInput)}
                      className="rounded-xl border-amber-300 text-amber-800 font-black text-xs uppercase"
                    >
                      Hold
                    </Button>
                    <Button
                      type="button"
                      variant="destructive"
                      onClick={() => handleCommissionAction(detailModalComm, 'Reject', adminNoteInput)}
                      className="rounded-xl font-black text-xs uppercase"
                    >
                      Reject
                    </Button>
                    <Button
                      type="button"
                      onClick={() =>
                        handleCommissionAction(
                          detailModalComm,
                          'Approve',
                          adminNoteInput,
                          Number(overrideAmtInput || detailModalComm.amount || 200)
                        )
                      }
                      className="rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-black text-xs uppercase"
                    >
                      <Award className="h-4 w-4 mr-1.5" /> Approve &amp; Credit Wallet
                    </Button>
                  </>
                )}
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Withdrawal Settlement Modal */}
      <Dialog open={Boolean(settleModalPayout)} onOpenChange={(o) => !o && setSettleModalPayout(null)}>
        <DialogContent className="max-w-lg rounded-3xl p-6 sm:p-8">
          {settleModalPayout && (
            <div className="space-y-5">
              <DialogHeader>
                <DialogTitle className="text-xl font-black uppercase text-slate-950">
                  Settle Withdrawal Request
                </DialogTitle>
                <DialogDescription className="text-xs font-bold text-slate-600">
                  {settleModalPayout.candidateName} • ₹{Number(settleModalPayout.amount || 0).toLocaleString('en-IN')} •{' '}
                  {settleModalPayout.accountDetails || settleModalPayout.upiId}
                </DialogDescription>
              </DialogHeader>

              <div className="space-y-3">
                <div className="space-y-1.5">
                  <Label className="text-xs font-black uppercase text-slate-700">
                    Payment Transaction ID / UTR *
                  </Label>
                  <Input
                    value={txnIdInput}
                    onChange={(e) => setTxnIdInput(e.target.value)}
                    placeholder="e.g. UTR5129048192"
                    className="h-11 rounded-xl border-2 font-mono font-black"
                  />
                </div>

                <div className="space-y-1.5">
                  <Label className="text-xs font-black uppercase text-slate-700">
                    Upload Payment Proof Screenshot (Optional)
                  </Label>
                  <div className="flex items-center gap-3 p-3 rounded-2xl bg-slate-50 border border-slate-200">
                    <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-black uppercase cursor-pointer">
                      {uploadingProof ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Upload className="h-3.5 w-3.5" />}
                      <span>{uploadingProof ? 'Uploading...' : 'Upload Proof'}</span>
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          if (f) handleUploadProof(f);
                        }}
                      />
                    </label>
                    {proofUrlInput && (
                      <span className="text-xs font-black text-emerald-700 truncate">Proof Attached ✓</span>
                    )}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label className="text-xs font-black uppercase text-slate-700">Remarks / Note</Label>
                  <Input
                    value={withdrawNoteInput}
                    onChange={(e) => setWithdrawNoteInput(e.target.value)}
                    placeholder="Optional settlement note or rejection reason..."
                    className="h-11 rounded-xl border-2 font-bold"
                  />
                </div>
              </div>

              <div className="flex flex-wrap gap-2 justify-end pt-2">
                <Button
                  type="button"
                  variant="destructive"
                  disabled={settlingPayout}
                  onClick={() => handleConfirmWithdrawalSettle('Rejected')}
                  className="rounded-xl font-black text-xs uppercase"
                >
                  Reject
                </Button>
                <Button
                  type="button"
                  disabled={settlingPayout}
                  onClick={() => handleConfirmWithdrawalSettle('Paid')}
                  className="rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-black text-xs uppercase"
                >
                  {settlingPayout ? (
                    <Loader2 className="h-4 w-4 animate-spin mr-1.5" />
                  ) : (
                    <CheckCircle2 className="h-4 w-4 mr-1.5" />
                  )}
                  Mark Payment Completed (Paid)
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

function StatusBadge({ status }: { status?: string }) {
  const s = String(status || 'Pending');
  const isGreen = ['Approved', 'Paid', 'Completed', 'Verified'].includes(s);
  const isRed = ['Rejected', 'Failed'].includes(s);
  const isBlue = s === 'Eligible';
  return (
    <Badge
      className={cn(
        'rounded-full px-3 py-1 font-black text-[10px] uppercase border-none',
        isGreen
          ? 'bg-emerald-100 text-emerald-800'
          : isRed
          ? 'bg-rose-100 text-rose-800'
          : isBlue
          ? 'bg-sky-100 text-sky-800'
          : 'bg-amber-100 text-amber-800'
      )}
    >
      {s}
    </Badge>
  );
}

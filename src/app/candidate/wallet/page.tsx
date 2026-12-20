'use client';

import { useState, useEffect, useMemo } from 'react';
import { useFirestore, useUser, useDoc, useCollection } from '@/firebase';
import { collection, doc, query, where, limit } from 'firebase/firestore';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Table, TableBody, TableCell, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import {
  IndianRupee,
  ArrowUpRight,
  ArrowDownLeft,
  Wallet,
  Download,
  AlertCircle,
  CheckCircle2,
  Clock,
  Loader2,
  TrendingUp,
  ChevronRight,
  Calendar,
  CalendarDays,
  CalendarRange,
  Lock,
  Landmark,
  ExternalLink,
} from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { format } from 'date-fns';
import { cn } from '@/lib/utils';
import { submitReferralWithdrawalRequest } from '@/lib/referral-system';

const DEFAULT_FIRST_WITHDRAWAL_MIN = 200;
const DEFAULT_REGULAR_WITHDRAWAL_MIN = 200;

function getTimestampMs(val: any): number {
  if (!val) return 0;
  if (typeof val?.toMillis === 'function') return val.toMillis();
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  const parsed = new Date(val).getTime();
  return Number.isNaN(parsed) ? 0 : parsed;
}

interface LedgerItem {
  id: string;
  label: string;
  sublabel?: string;
  timestampMs: number;
  amount: number;
  status: string;
  isDebit: boolean;
  proofUrl?: string;
}

export default function CandidateWalletPage() {
  const { user } = useUser();
  const db = useFirestore();
  const { toast } = useToast();

  const profileRef = useMemo(() => (db && user ? doc(db, 'candidates', user.uid) : null), [db, user]);
  const { data: profile, loading: profileLoading } = useDoc<any>(profileRef);

  const payoutsQuery = useMemo(
    () => (db && user ? query(collection(db, 'payouts'), where('candidateUid', '==', user.uid), limit(200)) : null),
    [db, user]
  );
  const { data: rawPayouts, loading: payoutsLoading } = useCollection<any>(payoutsQuery);

  const vendorsQuery = useMemo(
    () => (db && user ? query(collection(db, 'vendors'), where('candidateUid', '==', user.uid), limit(200)) : null),
    [db, user]
  );
  const { data: rawVendors } = useCollection<any>(vendorsQuery);

  const activationsQuery = useMemo(
    () => (db && user ? query(collection(db, 'activations'), where('candidateUid', '==', user.uid), limit(200)) : null),
    [db, user]
  );
  const { data: rawActivations } = useCollection<any>(activationsQuery);

  const transactionsQuery = useMemo(
    () => (db && user ? query(collection(db, 'transactions'), where('userId', '==', user.uid), limit(200)) : null),
    [db, user]
  );
  const { data: rawTransactions } = useCollection<any>(transactionsQuery);

  const referralCommissionsQuery = useMemo(
    () =>
      db && user
        ? query(collection(db, 'referral_commissions'), where('referrerUid', '==', user.uid), limit(200))
        : null,
    [db, user]
  );
  const { data: rawReferralCommissions } = useCollection<any>(referralCommissionsQuery);

  // Live Admin Payment & Referral Rules
  const paymentConfigRef = useMemo(() => (db ? doc(db, 'site_settings', 'payment_config') : null), [db]);
  const { data: paymentConfig } = useDoc<any>(paymentConfigRef);

  const referralConfigRef = useMemo(
    () => (db ? doc(db, 'site_settings', 'referral_commission_config') : null),
    [db]
  );
  const { data: referralConfig } = useDoc<any>(referralConfigRef);

  const firstWithdrawMin = useMemo(() => {
    const refMin = Number(referralConfig?.minWithdrawalAmount);
    if (Number.isFinite(refMin) && refMin >= 0) return refMin;
    const val = Number(paymentConfig?.minWithdrawalAmount);
    if (Number.isFinite(val) && val > 0) return val;
    return DEFAULT_FIRST_WITHDRAWAL_MIN;
  }, [referralConfig, paymentConfig]);

  const regularWithdrawMin = useMemo(() => {
    const refMin = Number(referralConfig?.minWithdrawalAmount);
    if (Number.isFinite(refMin) && refMin >= 0) return refMin;
    const val = Number(paymentConfig?.minWithdrawalAmount);
    return Number.isFinite(val) && val > 0 ? val : DEFAULT_REGULAR_WITHDRAWAL_MIN;
  }, [referralConfig, paymentConfig]);

  const [withdrawAmount, setWithdrawAmount] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isClient, setIsClient] = useState(false);

  useEffect(() => {
    setIsClient(true);
  }, []);

  const payouts = useMemo(() => {
    if (!rawPayouts) return [];
    return [...rawPayouts].sort((a, b) => getTimestampMs(b.requestedAt) - getTimestampMs(a.requestedAt));
  }, [rawPayouts]);

  // Compute Withdrawn, Processing, Available Balance & First Withdrawal Eligibility
  const {
    walletBalanceRaw,
    withdrawnTotal,
    processingTotal,
    availableBalance,
    isFirstWithdrawal,
    minWithdrawalAmount,
    shortfallForFirst,
    firstGoalProgress,
  } = useMemo(() => {
    const rawBal = Number(profile?.walletBalance || 0);
    const paidPayouts = payouts.filter((p) => ['Paid', 'Completed', 'Approved'].includes(p.status));
    const pendingPayouts = payouts.filter((p) => ['Requested', 'Processing', 'Pending'].includes(p.status));

    const withdrawn = paidPayouts.reduce((sum, p) => sum + Number(p.amount || 0), 0);
    const processing = pendingPayouts.reduce((sum, p) => sum + Number(p.amount || 0), 0);
    const available = Math.max(0, rawBal - processing);
    const firstWithdraw = paidPayouts.length === 0;
    const minAmt = firstWithdraw ? firstWithdrawMin : regularWithdrawMin;
    const shortfall = Math.max(0, minAmt - available);
    const progress = firstWithdrawMin > 0 ? Math.min(100, Math.round((available / firstWithdrawMin) * 100)) : 100;

    return {
      walletBalanceRaw: rawBal,
      withdrawnTotal: withdrawn,
      processingTotal: processing,
      availableBalance: available,
      isFirstWithdrawal: firstWithdraw,
      minWithdrawalAmount: minAmt,
      shortfallForFirst: shortfall,
      firstGoalProgress: progress,
    };
  }, [profile, payouts, firstWithdrawMin, regularWithdrawMin]);

  // Compute Per Day, Weekly, Monthly Income & Full Ledger from live Firestore records
  const { dailyIncome, weeklyIncome, monthlyIncome, totalIncome, ledger } = useMemo(() => {
    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const startOfWeek = startOfToday - 6 * 24 * 60 * 60 * 1000;
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1).getTime();

    const incomeEntries: LedgerItem[] = [];

    (rawVendors || []).forEach((v: any) => {
      const amt = Number(v.commission ?? v.rewardAmount ?? 250);
      if (amt > 0) {
        const ts = getTimestampMs(v.createdAt || v.submittedAt || v.timestamp) || Date.now();
        incomeEntries.push({
          id: `vendor_${v.id}`,
          label: `Vendor Commission • ${v.shopName || v.name || 'Merchant'}`,
          sublabel: v.status || 'Synced',
          timestampMs: ts,
          amount: amt,
          status: 'Credited',
          isDebit: false,
        });
      }
    });

    (rawActivations || []).forEach((a: any) => {
      const amt = Number(a.commission ?? a.reward ?? a.amount ?? 0);
      if (amt > 0 && a.status !== 'Rejected') {
        const ts = getTimestampMs(a.createdAt || a.updatedAt || a.timestamp) || Date.now();
        incomeEntries.push({
          id: `act_${a.id}`,
          label: `Task Activation • ${a.campaignTitle || a.title || 'Commission'}`,
          sublabel: a.status || 'Active',
          timestampMs: ts,
          amount: amt,
          status: 'Credited',
          isDebit: false,
        });
      }
    });

    (rawReferralCommissions || []).forEach((c: any) => {
      const amt = Number(c.amount || 0);
      const isSuccess = ['Approved', 'Paid'].includes(String(c.status || ''));
      if (isSuccess && amt > 0) {
        const ts = getTimestampMs(c.approvedAt || c.updatedAt || c.createdAt) || Date.now();
        incomeEntries.push({
          id: `refcomm_${c.id}`,
          label: `Referral Commission • ${c.referredName || 'Candidate'}`,
          sublabel: c.referralIdUsed || c.status || 'Approved',
          timestampMs: ts,
          amount: amt,
          status: 'Credited',
          isDebit: false,
        });
      }
    });

    (rawTransactions || []).forEach((t: any) => {
      const isCredit = ['credit', 'commission', 'bonus', 'earning', 'income'].includes(
        String(t.type || '').toLowerCase()
      );
      const amt = Number(t.amount || 0);
      if (isCredit && amt > 0) {
        const ts = getTimestampMs(t.createdAt || t.timestamp) || Date.now();
        incomeEntries.push({
          id: `txn_${t.id}`,
          label: t.description || t.title || 'Wallet Credit',
          sublabel: t.type || 'Credit',
          timestampMs: ts,
          amount: amt,
          status: t.status || 'Credited',
          isDebit: false,
        });
      }
    });

    const loggedIncomeSum = incomeEntries.reduce((sum, item) => sum + item.amount, 0);
    const profileTotalEarnings = Math.max(
      Number(profile?.totalEarnings || 0),
      walletBalanceRaw + withdrawnTotal
    );

    if (profileTotalEarnings > loggedIncomeSum) {
      const bonusDelta = profileTotalEarnings - loggedIncomeSum;
      const bonusTs = getTimestampMs(profile?.verifiedAt || profile?.updatedAt || profile?.createdAt) || Date.now();
      incomeEntries.push({
        id: 'profile_base_earnings',
        label: 'Verified Partner & Bonus Income',
        sublabel: 'Account Earnings',
        timestampMs: bonusTs,
        amount: bonusDelta,
        status: 'Credited',
        isDebit: false,
      });
    }

    let daySum = 0;
    let weekSum = 0;
    let monthSum = 0;
    let allSum = 0;

    incomeEntries.forEach((entry) => {
      allSum += entry.amount;
      if (entry.timestampMs >= startOfToday) daySum += entry.amount;
      if (entry.timestampMs >= startOfWeek) weekSum += entry.amount;
      if (entry.timestampMs >= startOfMonth) monthSum += entry.amount;
    });

    const payoutEntries: LedgerItem[] = payouts.map((p: any) => ({
      id: `payout_${p.id}`,
      label:
        p.status === 'Paid'
          ? `Withdrawal Paid (${p.paymentTransactionId ? `Txn: ${p.paymentTransactionId}` : String(p.id).slice(0, 6).toUpperCase()})`
          : `Withdrawal Request (${p.method || 'Bank Transfer'})`,
      sublabel: p.accountDetails || 'Bank / UPI Payout',
      timestampMs: getTimestampMs(p.requestedAt || p.processedAt) || Date.now(),
      amount: Number(p.amount || 0),
      status: p.status || 'Requested',
      isDebit: true,
      proofUrl: p.paymentProofUrl || '',
    }));

    const combined = [...payoutEntries, ...incomeEntries].sort((a, b) => b.timestampMs - a.timestampMs);

    return {
      dailyIncome: daySum,
      weeklyIncome: weekSum,
      monthlyIncome: monthSum,
      totalIncome: allSum,
      ledger: combined,
    };
  }, [rawVendors, rawActivations, rawReferralCommissions, rawTransactions, profile, walletBalanceRaw, withdrawnTotal, payouts]);

  const handleRequestWithdrawal = async () => {
    if (!user || !db || !profile) return;

    const requestedAmt = withdrawAmount.trim() ? Number(withdrawAmount) : availableBalance;

    if (!Number.isFinite(requestedAmt) || requestedAmt <= 0) {
      toast({
        title: 'अमाउंट दर्ज करें',
        description: 'कृपया सही विड्रॉल अमाउंट डालें।',
        variant: 'destructive',
      });
      return;
    }

    if (isFirstWithdrawal && availableBalance < firstWithdrawMin) {
      toast({
        title: `पहला विड्रॉल लॉक है (Min ₹${firstWithdrawMin.toLocaleString()})`,
        description: `पहला पेमेंट ₹${firstWithdrawMin.toLocaleString()} से कम होने पर विड्रॉल नहीं होगा। अभी ₹${shortfallForFirst.toLocaleString()} और चाहिए।`,
        variant: 'destructive',
      });
      return;
    }

    if (isFirstWithdrawal && requestedAmt < firstWithdrawMin) {
      toast({
        title: `पहला विड्रॉल कम से कम ₹${firstWithdrawMin.toLocaleString()} होना चाहिए`,
        description: `फर्स्ट पेमेंट ₹${firstWithdrawMin.toLocaleString()} से कम होने पर विड्रॉल नहीं किया जा सकता।`,
        variant: 'destructive',
      });
      return;
    }

    if (!isFirstWithdrawal && requestedAmt < regularWithdrawMin) {
      toast({
        title: 'कम अमाउंट',
        description: `कम से कम विड्रॉल अमाउंट ₹${regularWithdrawMin.toLocaleString()} है।`,
        variant: 'destructive',
      });
      return;
    }

    if (requestedAmt > availableBalance) {
      toast({
        title: 'पर्याप्त बैलेंस नहीं है',
        description: `आपका उपलब्ध बैलेंस ₹${availableBalance.toLocaleString()} है (प्रोसेसिंग अमाउंट घटाकर)।`,
        variant: 'destructive',
      });
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await submitReferralWithdrawalRequest(db, {
        candidateUid: user.uid,
        candidateName: profile.name || user.displayName || 'Candidate',
        referralId: profile.referralId || profile.candidateId || '',
        amount: requestedAmt,
        upiId: profile.upiId,
        bankName: profile.bankName,
        accountNumber: profile.accountNumber,
      });
      if (!res.ok) {
        toast({
          title: 'Withdrawal Blocked',
          description: res.error || 'विड्रॉल रिक्वेस्ट नहीं भेजी जा सकी।',
          variant: 'destructive',
        });
        return;
      }
      setWithdrawAmount('');
      toast({
        title: 'विड्रॉल रिक्वेस्ट भेज दी गई!',
        description: `₹${requestedAmt.toLocaleString('en-IN')} प्रोसेसिंग में है। जल्द ही आपके बैंक अकाउंट में ट्रांसफर हो जाएगा।`,
      });
    } catch (err) {
      console.error('Wallet withdrawal request error:', err);
      toast({
        title: 'Error',
        description: 'विड्रॉल रिक्वेस्ट नहीं भेजी जा सकी। कृपया दोबारा कोशिश करें।',
        variant: 'destructive',
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDownloadStatement = () => {
    if (ledger.length === 0) {
      toast({ title: 'No Records', description: 'अभी कोई ट्रांजैक्शन उपलब्ध नहीं है।' });
      return;
    }
    const rows = [
      ['Date', 'Description', 'Type', 'Amount (INR)', 'Status'],
      ...ledger.map((item) => [
        format(new Date(item.timestampMs), 'dd MMM yyyy hh:mm a'),
        `"${item.label.replace(/"/g, '""')}"`,
        item.isDebit ? 'Withdrawal' : 'Income',
        `${item.isDebit ? '-' : '+'}${item.amount}`,
        item.status,
      ]),
    ];
    const csv = rows.map((r) => r.join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `wallet-statement-${format(new Date(), 'yyyy-MM-dd')}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  if (!isClient || profileLoading) {
    return (
      <div className="flex items-center justify-center h-screen">
        <Loader2 className="animate-spin h-12 w-12 text-blue-600" />
      </div>
    );
  }

  return (
    <div className="space-y-6 sm:space-y-8 pb-12 max-w-7xl mx-auto px-2 sm:px-4 lg:px-0 animate-in fade-in duration-500">
      <header className="space-y-1.5">
        <h2 className="text-3xl sm:text-4xl lg:text-5xl font-black text-slate-900 tracking-tight uppercase leading-none">
          My Digital Wallet
        </h2>
        <p className="text-slate-600 font-bold text-xs sm:text-sm lg:text-base">
          रोज़ाना, साप्ताहिक और मासिक कमाई देखें • विड्रॉल, प्रोसेसिंग और उपलब्ध बैलेंस ट्रैक करें
        </p>
      </header>

      {/* INCOME BREAKDOWN: PER DAY / WEEKLY / MONTHLY */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 sm:gap-6">
        <Card className="border border-slate-200 shadow-sm rounded-3xl p-5 sm:p-6 bg-white">
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[11px] font-black uppercase tracking-wider text-slate-500">
                Per Day Income • आज की कमाई
              </p>
              <p className="text-3xl sm:text-4xl font-black text-emerald-700 mt-1.5 tracking-tight">
                ₹ {dailyIncome.toLocaleString()}
              </p>
              <p className="text-xs font-bold text-slate-500 mt-1">Today ({format(new Date(), 'dd MMM')})</p>
            </div>
            <div className="bg-emerald-100 p-3.5 rounded-2xl text-emerald-700 shrink-0">
              <Calendar className="h-6 w-6" />
            </div>
          </div>
        </Card>

        <Card className="border border-slate-200 shadow-sm rounded-3xl p-5 sm:p-6 bg-white">
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[11px] font-black uppercase tracking-wider text-slate-500">
                Weekly Income • इस सप्ताह
              </p>
              <p className="text-3xl sm:text-4xl font-black text-blue-700 mt-1.5 tracking-tight">
                ₹ {weeklyIncome.toLocaleString()}
              </p>
              <p className="text-xs font-bold text-slate-500 mt-1">Last 7 Days Earning</p>
            </div>
            <div className="bg-blue-100 p-3.5 rounded-2xl text-blue-700 shrink-0">
              <CalendarDays className="h-6 w-6" />
            </div>
          </div>
        </Card>

        <Card className="border border-slate-200 shadow-sm rounded-3xl p-5 sm:p-6 bg-white">
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[11px] font-black uppercase tracking-wider text-slate-500">
                Monthly Income • इस महीने
              </p>
              <p className="text-3xl sm:text-4xl font-black text-indigo-700 mt-1.5 tracking-tight">
                ₹ {monthlyIncome.toLocaleString()}
              </p>
              <p className="text-xs font-bold text-slate-500 mt-1">{format(new Date(), 'MMMM yyyy')} Total</p>
            </div>
            <div className="bg-indigo-100 p-3.5 rounded-2xl text-indigo-700 shrink-0">
              <CalendarRange className="h-6 w-6" />
            </div>
          </div>
        </Card>
      </div>

      {/* MAIN WALLET BALANCE + WITHDRAWN / PROCESSING + WITHDRAW ACTION */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8">
        <div className="lg:col-span-5">
          <Card className="box-3d-sky rounded-[32px] sm:rounded-[40px] text-slate-900 overflow-hidden relative h-full">
            <div className="relative z-10 p-6 sm:p-8 lg:p-10 flex flex-col h-full gap-6">
              <div className="flex justify-between items-start">
                <div className="bg-gradient-to-br from-sky-500 to-blue-600 p-3.5 rounded-2xl shadow-lg border-2 border-white">
                  <Wallet className="h-7 w-7 text-white" />
                </div>
                <Badge className="bg-emerald-500 text-white border-none rounded-full px-4 py-1.5 font-black text-[10px] uppercase tracking-widest shadow-sm">
                  Live Wallet
                </Badge>
              </div>

              <div className="space-y-1.5">
                <p className="text-[11px] font-black uppercase tracking-[0.22em] text-sky-800">
                  Available Balance • उपलब्ध बैलेंस
                </p>
                <h3 className="text-4xl sm:text-5xl lg:text-6xl font-black tracking-tight text-slate-950">
                  ₹ {availableBalance.toLocaleString()}
                </h3>
                <p className="text-xs font-bold text-slate-700">
                  कुल कमाई (Total Income): <span className="text-emerald-700 font-black">₹ {totalIncome.toLocaleString()}</span>
                </p>
              </div>

              {/* Withdrawn / Processing / Balance Summary Grid */}
              <div className="grid grid-cols-3 gap-3 bg-white/90 border-2 border-sky-200 rounded-2xl p-4 shadow-sm">
                <div className="space-y-1">
                  <p className="text-[10px] font-black uppercase text-slate-600 tracking-wider">Withdrawn</p>
                  <p className="text-base sm:text-lg font-black text-emerald-700">
                    ₹ {withdrawnTotal.toLocaleString()}
                  </p>
                  <p className="text-[10px] font-bold text-slate-500">विड्रॉ हुआ</p>
                </div>
                <div className="space-y-1 border-x border-sky-200 px-2">
                  <p className="text-[10px] font-black uppercase text-slate-600 tracking-wider">Processing</p>
                  <p className="text-base sm:text-lg font-black text-amber-700">
                    ₹ {processingTotal.toLocaleString()}
                  </p>
                  <p className="text-[10px] font-bold text-slate-400">प्रोसेसिंग में</p>
                </div>
                <div className="space-y-1 pl-1">
                  <p className="text-[10px] font-black uppercase text-slate-600 tracking-wider">Balance</p>
                  <p className="text-base sm:text-lg font-black text-sky-700">
                    ₹ {availableBalance.toLocaleString()}
                  </p>
                  <p className="text-[10px] font-bold text-slate-500">बाकी बैलेंस</p>
                </div>
              </div>

              {/* Live First Payment Minimum Rule Status */}
              {isFirstWithdrawal && firstWithdrawMin > 0 && (
                <div
                  className={cn(
                    'rounded-2xl p-4 border-2 space-y-2.5',
                    availableBalance < firstWithdrawMin
                      ? 'bg-amber-50 border-amber-300'
                      : 'bg-emerald-50 border-emerald-300'
                  )}
                >
                  <div className="flex items-start gap-2.5">
                    {availableBalance < firstWithdrawMin ? (
                      <Lock className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
                    ) : (
                      <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
                    )}
                    <div className="text-xs font-bold leading-snug">
                      {availableBalance < firstWithdrawMin ? (
                        <>
                          <p className="text-amber-900 font-black">
                            पहला विड्रॉल ₹{firstWithdrawMin.toLocaleString()} से कम होने पर नहीं होगा
                          </p>
                          <p className="text-slate-700 mt-1">
                            फर्स्ट पेमेंट अनलॉक करने के लिए अभी{' '}
                            <span className="text-slate-950 font-black">₹ {shortfallForFirst.toLocaleString()}</span> और
                            कमाने होंगे।
                          </p>
                        </>
                      ) : (
                        <p className="text-emerald-900 font-black">
                          बधाई हो! आपका पहला ₹{firstWithdrawMin.toLocaleString()}+ विड्रॉल अनलॉक हो गया है।
                        </p>
                      )}
                    </div>
                  </div>
                  <div className="space-y-1">
                    <div className="flex justify-between text-[10px] font-black uppercase text-slate-700">
                      <span>First Payout Goal</span>
                      <span>
                        {firstGoalProgress}% • ₹{availableBalance.toLocaleString()} / ₹{firstWithdrawMin.toLocaleString()}
                      </span>
                    </div>
                    <div className="h-2.5 w-full bg-white rounded-full overflow-hidden border border-sky-200">
                      <div
                        className={cn(
                          'h-full rounded-full transition-all duration-700',
                          availableBalance >= firstWithdrawMin ? 'bg-emerald-500' : 'bg-amber-500'
                        )}
                        style={{ width: `${firstGoalProgress}%` }}
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* Withdrawal Amount Input & Button */}
              <div className="mt-auto space-y-3 pt-2">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <Label className="text-[11px] font-black uppercase tracking-wider text-slate-800">
                      Withdrawal Amount (Min ₹{minWithdrawalAmount.toLocaleString()})
                    </Label>
                    {availableBalance >= minWithdrawalAmount && (
                      <button
                        type="button"
                        onClick={() => setWithdrawAmount(String(availableBalance))}
                        className="text-[11px] font-black text-sky-700 hover:text-sky-900 uppercase cursor-pointer"
                      >
                        Max ₹{availableBalance.toLocaleString()}
                      </button>
                    )}
                  </div>
                  <Input
                    type="number"
                    min={minWithdrawalAmount}
                    max={availableBalance}
                    value={withdrawAmount}
                    onChange={(e) => setWithdrawAmount(e.target.value)}
                    placeholder={`₹ ${minWithdrawalAmount.toLocaleString()} या अधिक लिखें`}
                    disabled={availableBalance < minWithdrawalAmount}
                    className="h-12 rounded-2xl border-2 border-sky-300 bg-white text-base font-black text-slate-950"
                  />
                </div>

                <Button
                  onClick={handleRequestWithdrawal}
                  disabled={isSubmitting || availableBalance < minWithdrawalAmount}
                  className={cn(
                    'w-full h-14 sm:h-16 font-black uppercase tracking-widest rounded-2xl text-sm sm:text-base transition-all active:scale-95',
                    availableBalance < minWithdrawalAmount
                      ? 'bg-slate-200 text-slate-500 cursor-not-allowed'
                      : 'btn-3d-primary text-white'
                  )}
                >
                  {isSubmitting ? (
                    <Loader2 className="animate-spin h-6 w-6" />
                  ) : availableBalance < minWithdrawalAmount ? (
                    <span className="flex items-center gap-2">
                      <Lock className="h-4 w-4" />
                      {isFirstWithdrawal
                        ? `Min ₹${firstWithdrawMin.toLocaleString()} Required (1st Payout)`
                        : `Min ₹${regularWithdrawMin.toLocaleString()} Required`}
                    </span>
                  ) : (
                    <span className="flex items-center gap-2">
                      Withdraw Now <ChevronRight className="h-5 w-5" />
                    </span>
                  )}
                </Button>

                {profile?.accountNumber && (
                  <div className="flex items-center justify-center gap-2 text-[11px] font-bold text-slate-700">
                    <Landmark className="h-3.5 w-3.5 text-emerald-600" />
                    <span>
                      Linked Bank: {profile.bankName || 'Bank'} • ****{String(profile.accountNumber).slice(-4)}
                    </span>
                  </div>
                )}
              </div>
            </div>

            <div className="absolute top-1/2 right-0 -translate-y-1/2 opacity-5 select-none pointer-events-none">
              <IndianRupee className="h-80 w-80 rotate-12" />
            </div>
          </Card>
        </div>

        {/* RIGHT SECTION: PAYOUT STATUS SUMMARY & TRANSACTION LEDGER */}
        <div className="lg:col-span-7 space-y-6">
          {/* Status Breakdown Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <Card className="border border-emerald-200 bg-emerald-50/70 rounded-3xl p-5 shadow-sm">
              <div className="flex items-center gap-3">
                <div className="h-11 w-11 rounded-2xl bg-emerald-600 text-white flex items-center justify-center shrink-0">
                  <CheckCircle2 className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <p className="text-[10px] font-black uppercase tracking-wider text-emerald-800">
                    Total Withdrawn
                  </p>
                  <p className="text-2xl font-black text-emerald-950">₹ {withdrawnTotal.toLocaleString()}</p>
                  <p className="text-[11px] font-bold text-emerald-700">कुल विड्रॉ हुआ</p>
                </div>
              </div>
            </Card>

            <Card className="border border-amber-200 bg-amber-50/70 rounded-3xl p-5 shadow-sm">
              <div className="flex items-center gap-3">
                <div className="h-11 w-11 rounded-2xl bg-amber-500 text-white flex items-center justify-center shrink-0">
                  <Clock className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <p className="text-[10px] font-black uppercase tracking-wider text-amber-800">
                    Processing
                  </p>
                  <p className="text-2xl font-black text-amber-950">₹ {processingTotal.toLocaleString()}</p>
                  <p className="text-[11px] font-bold text-amber-700">प्रोसेसिंग में है</p>
                </div>
              </div>
            </Card>

            <Card className="border border-blue-200 bg-blue-50/70 rounded-3xl p-5 shadow-sm">
              <div className="flex items-center gap-3">
                <div className="h-11 w-11 rounded-2xl bg-blue-600 text-white flex items-center justify-center shrink-0">
                  <TrendingUp className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <p className="text-[10px] font-black uppercase tracking-wider text-blue-800">
                    Available Balance
                  </p>
                  <p className="text-2xl font-black text-blue-950">₹ {availableBalance.toLocaleString()}</p>
                  <p className="text-[11px] font-bold text-blue-700">उपलब्ध बैलेंस</p>
                </div>
              </div>
            </Card>
          </div>

          {/* Transaction & Payout Ledger */}
          <Card className="border border-slate-200 shadow-sm rounded-[32px] overflow-hidden bg-white">
            <CardHeader className="bg-slate-50/70 border-b border-slate-100 p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <CardTitle className="text-xl sm:text-2xl font-black text-slate-900 uppercase tracking-tight">
                  Income & Withdrawal History
                </CardTitle>
                <CardDescription className="text-xs font-bold text-slate-500 mt-1">
                  कमाई और विड्रॉल का पूरा रिकॉर्ड एक जगह
                </CardDescription>
              </div>
              <Button
                variant="outline"
                size="sm"
                onClick={handleDownloadStatement}
                className="h-11 px-5 rounded-xl border-2 font-black text-[11px] uppercase tracking-wider bg-white hover:bg-slate-900 hover:text-white transition-all shrink-0"
              >
                <Download className="mr-2 h-4 w-4 text-blue-600" /> Download CSV
              </Button>
            </CardHeader>
            <CardContent className="p-0">
              {payoutsLoading ? (
                <div className="p-16 text-center space-y-4">
                  <Loader2 className="animate-spin h-10 w-10 text-blue-600 mx-auto" />
                  <p className="text-slate-400 font-black uppercase text-xs tracking-widest">
                    Loading Wallet Ledger...
                  </p>
                </div>
              ) : ledger.length === 0 ? (
                <div className="p-16 text-center space-y-4">
                  <div className="bg-slate-100 h-16 w-16 rounded-2xl flex items-center justify-center mx-auto text-slate-400">
                    <AlertCircle className="h-8 w-8" />
                  </div>
                  <div className="space-y-1">
                    <p className="text-slate-700 font-black uppercase text-sm">कोई ट्रांजैक्शन नहीं मिला</p>
                    <p className="text-slate-500 text-xs font-bold">
                      जैसे ही आपकी कमाई या विड्रॉल होगा, यहां लाइव दिखेगा।
                    </p>
                  </div>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <Table>
                    <TableBody>
                      {ledger.map((item) => (
                        <TransactionRow
                          key={item.id}
                          label={item.label}
                          sublabel={item.sublabel}
                          date={format(new Date(item.timestampMs), 'dd MMM yyyy • hh:mm a')}
                          amount={item.amount}
                          status={item.status}
                          isDebit={item.isDebit}
                          proofUrl={item.proofUrl}
                        />
                      ))}
                    </TableBody>
                  </Table>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}

function TransactionRow({ label, sublabel, date, amount, status, isDebit = false, proofUrl }: any) {
  const isCompleted = ['Paid', 'Completed', 'Approved', 'Credited', 'Success'].includes(status);
  const isProcessing = ['Requested', 'Processing', 'Pending'].includes(status);

  return (
    <TableRow className="hover:bg-slate-50/70 border-slate-100 transition-colors">
      <TableCell className="px-4 sm:px-6 py-4">
        <div className="flex items-center gap-3.5">
          <div
            className={cn(
              'h-11 w-11 rounded-2xl flex items-center justify-center shrink-0',
              isDebit ? 'bg-slate-100 text-slate-700' : 'bg-emerald-100 text-emerald-700'
            )}
          >
            {isDebit ? <ArrowUpRight className="h-5 w-5" /> : <ArrowDownLeft className="h-5 w-5" />}
          </div>
          <div className="min-w-0">
            <p className="text-sm font-black text-slate-900 truncate max-w-[200px] sm:max-w-xs">{label}</p>
            <p className="text-[11px] font-bold text-slate-500 mt-0.5">
              {date}
              {sublabel ? ` • ${sublabel}` : ''}
            </p>
            {proofUrl && (
              <a
                href={proofUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-[11px] font-black text-indigo-700 hover:underline mt-0.5"
              >
                Payment Proof <ExternalLink className="h-3 w-3" />
              </a>
            )}
          </div>
        </div>
      </TableCell>
      <TableCell className="text-right px-3 sm:px-4 whitespace-nowrap">
        <p className={cn('text-base sm:text-lg font-black', isDebit ? 'text-slate-900' : 'text-emerald-700')}>
          {isDebit ? '-' : '+'} ₹ {Number(amount || 0).toLocaleString()}
        </p>
      </TableCell>
      <TableCell className="text-right pr-4 sm:pr-6 whitespace-nowrap">
        <Badge
          className={cn(
            'rounded-full px-3 py-1 font-black text-[10px] uppercase tracking-wider border-none',
            isCompleted
              ? 'bg-emerald-100 text-emerald-800'
              : isProcessing
              ? 'bg-amber-100 text-amber-800'
              : 'bg-rose-100 text-rose-800'
          )}
        >
          <span className="flex items-center gap-1.5">
            {isCompleted ? <CheckCircle2 className="h-3 w-3" /> : <Clock className="h-3 w-3" />}
            {status}
          </span>
        </Badge>
      </TableCell>
    </TableRow>
  );
}

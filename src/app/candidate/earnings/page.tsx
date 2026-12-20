'use client';

import { useMemo } from 'react';
import Link from 'next/link';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Table, TableBody, TableCell, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import {
  CreditCard,
  IndianRupee,
  ArrowUpRight,
  ArrowDownLeft,
  Wallet,
  Download,
  Loader2,
  Inbox,
  ExternalLink,
} from 'lucide-react';
import { Progress } from '@/components/ui/progress';
import { useUser, useFirestore, useDoc, useCollection } from '@/firebase';
import { doc, collection, query, where, limit } from 'firebase/firestore';

function parseDateMs(value: any): number {
  if (!value) return 0;
  if (typeof value === 'number') return value;
  if (typeof value === 'string') {
    const ms = Date.parse(value);
    return Number.isFinite(ms) ? ms : 0;
  }
  if (typeof value?.toMillis === 'function') return value.toMillis();
  if (typeof value?.seconds === 'number') return value.seconds * 1000;
  return 0;
}

function formatDateLabel(ms: number): string {
  if (!ms) return 'Recent';
  return new Date(ms).toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

interface UnifiedTxn {
  id: string;
  label: string;
  dateMs: number;
  amount: number;
  status: string;
  isDebit: boolean;
  proofUrl?: string;
}

export default function EarningsPage() {
  const { user } = useUser();
  const db = useFirestore();

  const profileRef = useMemo(
    () => (db && user ? doc(db, 'candidates', user.uid) : null),
    [db, user]
  );
  const payoutsQuery = useMemo(
    () => (db && user ? query(collection(db, 'payouts'), where('candidateUid', '==', user.uid), limit(200)) : null),
    [db, user]
  );
  const vendorsQuery = useMemo(
    () => (db && user ? query(collection(db, 'vendors'), where('candidateUid', '==', user.uid), limit(200)) : null),
    [db, user]
  );
  const activationsQuery = useMemo(
    () => (db && user ? query(collection(db, 'activations'), where('candidateUid', '==', user.uid), limit(200)) : null),
    [db, user]
  );
  const transactionsQuery = useMemo(
    () => (db && user ? query(collection(db, 'transactions'), where('userId', '==', user.uid), limit(200)) : null),
    [db, user]
  );
  const referralCommissionsQuery = useMemo(
    () => (db && user ? query(collection(db, 'referral_commissions'), where('referrerUid', '==', user.uid), limit(200)) : null),
    [db, user]
  );

  const { data: profile, loading: profileLoading } = useDoc<any>(profileRef);
  const { data: payouts } = useCollection<any>(payoutsQuery);
  const { data: vendors } = useCollection<any>(vendorsQuery);
  const { data: activations } = useCollection<any>(activationsQuery);
  const { data: transactions } = useCollection<any>(transactionsQuery);
  const { data: referralCommissions } = useCollection<any>(referralCommissionsQuery);

  const summary = useMemo(() => {
    const now = new Date();
    const startOfMonthMs = new Date(now.getFullYear(), now.getMonth(), 1).getTime();

    const unified: UnifiedTxn[] = [];
    let monthlyIncome = 0;

    (vendors || []).forEach((v: any) => {
      const commission = Number(v.commission || v.rewardAmount || 0);
      if (commission <= 0) return;
      const ms = parseDateMs(v.approvedAt || v.updatedAt || v.createdAt);
      const status = v.status || 'Pending';
      if (status === 'Approved' || status === 'Verified' || status === 'Active') {
        if (ms >= startOfMonthMs) monthlyIncome += commission;
      }
      unified.push({
        id: `vendor-${v.id}`,
        label: `Vendor Onboarding — ${v.shopName || v.businessName || v.ownerName || 'Merchant'}`,
        dateMs: ms,
        amount: commission,
        status: status === 'Approved' || status === 'Verified' || status === 'Active' ? 'Success' : status,
        isDebit: false,
      });
    });

    (activations || []).forEach((a: any) => {
      const amt = Number(a.commission || a.amount || a.reward || 0);
      if (amt <= 0) return;
      const ms = parseDateMs(a.createdAt || a.timestamp);
      const status = a.status || 'Success';
      if (status === 'Success' || status === 'Approved' || status === 'Verified') {
        if (ms >= startOfMonthMs) monthlyIncome += amt;
      }
      unified.push({
        id: `act-${a.id}`,
        label: a.title || a.label || 'Activation Commission',
        dateMs: ms,
        amount: amt,
        status,
        isDebit: false,
      });
    });

    (referralCommissions || []).forEach((c: any) => {
      const amt = Number(c.amount || 0);
      if (amt <= 0) return;
      const ms = parseDateMs(c.approvedAt || c.updatedAt || c.createdAt);
      const status = c.status || 'Pending';
      if (status === 'Approved' || status === 'Paid') {
        if (ms >= startOfMonthMs) monthlyIncome += amt;
      }
      unified.push({
        id: `refcomm-${c.id}`,
        label: `Referral Commission — ${c.referredName || 'Candidate'} (${c.referralIdUsed || ''})`,
        dateMs: ms,
        amount: amt,
        status: status === 'Approved' || status === 'Paid' ? 'Success' : status,
        isDebit: false,
      });
    });

    (transactions || []).forEach((t: any) => {
      const amt = Number(t.amount || 0);
      if (amt <= 0) return;
      const ms = parseDateMs(t.createdAt || t.timestamp);
      const isCredit = t.type === 'Credit' || t.type === 'Commission' || t.type === 'Bonus';
      const status = t.status || 'Success';
      if (isCredit && status === 'Success' && ms >= startOfMonthMs) {
        monthlyIncome += amt;
      }
      unified.push({
        id: `txn-${t.id}`,
        label: t.description || t.title || t.type || 'Account Transaction',
        dateMs: ms,
        amount: amt,
        status,
        isDebit: !isCredit,
      });
    });

    let totalWithdrawn = 0;
    let processingAmount = 0;

    (payouts || []).forEach((p: any) => {
      const amt = Number(p.amount || 0);
      const ms = parseDateMs(p.requestedAt || p.createdAt || p.timestamp);
      const status = p.status || 'Pending';
      if (status === 'Paid' || status === 'Approved' || status === 'Completed') {
        totalWithdrawn += amt;
      } else if (status === 'Pending' || status === 'Processing' || status === 'Requested') {
        processingAmount += amt;
      }
      unified.push({
        id: `payout-${p.id}`,
        label: `Withdrawal (${p.method || 'Bank Transfer'})${p.paymentTransactionId ? ` · Txn: ${p.paymentTransactionId}` : ''}`,
        dateMs: ms,
        amount: amt,
        status: status === 'Paid' || status === 'Approved' || status === 'Completed' ? 'Success' : status,
        isDebit: true,
        proofUrl: p.paymentProofUrl || '',
      });
    });

    unified.sort((a, b) => b.dateMs - a.dateMs);

    const availableBalance = Number(profile?.walletBalance ?? 0);
    const activeVendorsCount = (vendors || []).filter(
      (v: any) => v.status === 'Approved' || v.status === 'Verified' || v.status === 'Active'
    ).length;
    const totalVendorsCount = (vendors || []).length;
    const monthlyGoal = 20000;
    const goalProgress = Math.min(100, Math.round((monthlyIncome / monthlyGoal) * 100));

    return {
      availableBalance,
      totalWithdrawn,
      processingAmount,
      monthlyIncome,
      activeVendorsCount,
      totalVendorsCount,
      goalProgress,
      unified,
    };
  }, [profile, payouts, vendors, activations, referralCommissions, transactions]);

  const handleDownloadStatement = () => {
    const header = ['Date', 'Description', 'Type', 'Amount (INR)', 'Status'];
    const rows = summary.unified.map((t) => [
      formatDateLabel(t.dateMs),
      `"${t.label.replace(/"/g, '""')}"`,
      t.isDebit ? 'Debit' : 'Credit',
      t.isDebit ? `-${t.amount}` : `+${t.amount}`,
      t.status,
    ]);
    const csv = [header.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `earnings-statement-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  if (profileLoading) {
    return (
      <div className="flex items-center justify-center h-96">
        <Loader2 className="animate-spin h-10 w-10 text-blue-600" />
      </div>
    );
  }

  return (
    <div className="space-y-8 pb-12">
      <header>
        <h2 className="text-3xl font-black text-slate-900 tracking-tight uppercase">Earnings & Wallet</h2>
        <p className="text-slate-600 font-bold text-sm">
          Live account income, verified commissions, and payout history from your Firestore ledger.
        </p>
      </header>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        <Card className="lg:col-span-1 border-none shadow-2xl rounded-[40px] bg-gradient-to-br from-[#0f172a] to-[#1e293b] text-white overflow-hidden relative">
          <div className="relative z-10 p-10">
            <div className="flex justify-between items-start mb-10">
              <div className="bg-white/10 p-3 rounded-2xl backdrop-blur-md">
                <Wallet className="h-6 w-6 text-blue-400" />
              </div>
              <Badge className="bg-emerald-500 text-white border-none rounded-full px-3 py-1 font-black text-[9px] uppercase tracking-widest">
                Live
              </Badge>
            </div>
            <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-slate-300">Available Balance</p>
            <h3 className="text-5xl font-black mt-2 tracking-tighter">
              ₹ {summary.availableBalance.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </h3>

            <div className="grid grid-cols-2 gap-4 mt-12">
              <div>
                <p className="text-[9px] font-black uppercase text-slate-400 tracking-widest">Withdrawn</p>
                <p className="text-lg font-black text-slate-200 mt-1">
                  ₹ {summary.totalWithdrawn.toLocaleString('en-IN')}
                </p>
              </div>
              <div>
                <p className="text-[9px] font-black uppercase text-slate-400 tracking-widest">Processing</p>
                <p className="text-lg font-black text-amber-400 mt-1">
                  ₹ {summary.processingAmount.toLocaleString('en-IN')}
                </p>
              </div>
            </div>

            <Link href="/candidate/withdraw" className="block mt-10">
              <Button className="w-full h-14 bg-blue-600 hover:bg-blue-700 font-black uppercase tracking-widest rounded-2xl shadow-xl shadow-blue-600/20">
                Request Withdrawal <ArrowUpRight className="ml-2 h-5 w-5" />
              </Button>
            </Link>
          </div>
          <div className="absolute -right-20 -bottom-20 h-64 w-64 bg-blue-600/20 rounded-full blur-3xl" />
          <div className="absolute top-0 right-0 p-10 opacity-5">
            <IndianRupee className="h-40 w-40" />
          </div>
        </Card>

        <div className="lg:col-span-2 space-y-6">
          <div className="grid md:grid-cols-2 gap-6">
            <Card className="border-none shadow-sm rounded-[32px] p-8">
              <div className="flex items-center gap-4">
                <div className="bg-emerald-100 p-3 rounded-2xl text-emerald-600">
                  <ArrowDownLeft className="h-5 w-5" />
                </div>
                <div>
                  <p className="text-[10px] font-black uppercase text-slate-500 tracking-widest">This Month Income</p>
                  <p className="text-2xl font-black text-slate-900 mt-0.5">
                    ₹ {summary.monthlyIncome.toLocaleString('en-IN')}
                  </p>
                </div>
              </div>
              <div className="mt-6 space-y-2">
                <div className="flex justify-between text-[10px] font-black text-slate-600 uppercase">
                  <span>First Payout Goal (₹20,000)</span>
                  <span>{summary.goalProgress}%</span>
                </div>
                <Progress value={summary.goalProgress} className="h-1.5 bg-slate-100" />
              </div>
            </Card>

            <Card className="border-none shadow-sm rounded-[32px] p-8">
              <div className="flex items-center gap-4">
                <div className="bg-blue-100 p-3 rounded-2xl text-blue-600">
                  <CreditCard className="h-5 w-5" />
                </div>
                <div>
                  <p className="text-[10px] font-black uppercase text-slate-500 tracking-widest">Verified Vendors</p>
                  <p className="text-2xl font-black text-slate-900 mt-0.5">{summary.activeVendorsCount}</p>
                </div>
              </div>
              <div className="mt-6 flex gap-2">
                <Badge className="bg-blue-50 text-blue-700 border-none rounded-lg text-[10px] font-black uppercase">
                  {summary.totalVendorsCount} Total Submitted
                </Badge>
              </div>
            </Card>
          </div>

          <Card className="border-none shadow-sm rounded-[32px] overflow-hidden">
            <CardHeader className="bg-white border-b border-slate-50 p-8 flex flex-row items-center justify-between">
              <div>
                <CardTitle className="text-lg font-black text-slate-900 uppercase">Recent Transactions</CardTitle>
                <CardDescription className="text-xs font-bold text-slate-500">
                  Live history of your payouts and verified commissions
                </CardDescription>
              </div>
              <Button
                variant="outline"
                size="sm"
                onClick={handleDownloadStatement}
                disabled={summary.unified.length === 0}
                className="rounded-xl border-2 h-10 px-4 font-black text-[10px] uppercase"
              >
                <Download className="mr-2 h-4 w-4" /> Statement
              </Button>
            </CardHeader>
            <CardContent className="p-0">
              {summary.unified.length === 0 ? (
                <div className="py-16 text-center space-y-3">
                  <Inbox className="h-10 w-10 text-slate-300 mx-auto" />
                  <p className="text-sm font-black text-slate-700 uppercase">No Transactions Yet</p>
                  <p className="text-xs font-bold text-slate-500">
                    Your real vendor commissions and withdrawal requests will appear here automatically.
                  </p>
                </div>
              ) : (
                <Table>
                  <TableBody>
                    {summary.unified.slice(0, 20).map((txn) => (
                      <TransactionRow
                        key={txn.id}
                        label={txn.label}
                        date={formatDateLabel(txn.dateMs)}
                        amount={`${txn.isDebit ? '-' : '+'} ₹ ${txn.amount.toLocaleString('en-IN')}`}
                        status={txn.status}
                        isDebit={txn.isDebit}
                        proofUrl={txn.proofUrl}
                      />
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}

function TransactionRow({ label, date, amount, status, isDebit = false, proofUrl }: any) {
  return (
    <TableRow className="hover:bg-slate-50/50 border-slate-100">
      <TableCell className="px-8 py-5">
        <div className="flex items-center gap-4">
          <div
            className={`h-10 w-10 rounded-xl flex items-center justify-center ${
              isDebit ? 'bg-slate-100 text-slate-700' : 'bg-emerald-50 text-emerald-600'
            }`}
          >
            {isDebit ? <ArrowUpRight className="h-5 w-5" /> : <ArrowDownLeft className="h-5 w-5" />}
          </div>
          <div>
            <p className="text-sm font-black text-slate-900">{label}</p>
            <p className="text-[10px] font-bold text-slate-500 uppercase mt-0.5">{date}</p>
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
      <TableCell className="text-right">
        <p className={`text-sm font-black ${isDebit ? 'text-slate-900' : 'text-emerald-600'}`}>{amount}</p>
      </TableCell>
      <TableCell className="text-right pr-8">
        <Badge
          variant="outline"
          className={`rounded-full px-3 py-1 font-black text-[9px] uppercase tracking-widest border-none ${
            status === 'Success'
              ? 'bg-emerald-100 text-emerald-700'
              : status === 'Rejected'
              ? 'bg-rose-100 text-rose-700'
              : 'bg-amber-100 text-amber-700'
          }`}
        >
          {status}
        </Badge>
      </TableCell>
    </TableRow>
  );
}

'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useFirestore, useCollection, useUser } from '@/firebase';
import { collection, query, limit } from 'firebase/firestore';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import {
  Users,
  Activity,
  ArrowUpRight,
  IndianRupee,
  CreditCard,
  Store,
  UserCheck,
  KeyRound,
  Mail,
  Loader2,
  Link2,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { useVendorAuth } from '@/hooks/useVendorAuth';
import { cn } from '@/lib/utils';
import { DirectApplyPosterShareButton } from '@/components/DirectApplyPosterShareButton';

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

export default function AdminDashboardPage() {
  const { user } = useUser();
  const db = useFirestore();
  const { resetPassword } = useVendorAuth();

  const [resetEmail, setResetEmail] = useState('');
  const [sendingReset, setSendingReset] = useState(false);

  const candidatesQuery = useMemo(
    () => (db && user ? query(collection(db, 'candidates'), limit(200)) : null),
    [db, user]
  );
  const vendorsQuery = useMemo(
    () => (db && user ? query(collection(db, 'vendors'), limit(200)) : null),
    [db, user]
  );
  const txnsQuery = useMemo(
    () => (db && user ? query(collection(db, 'transactions'), limit(200)) : null),
    [db, user]
  );
  const payoutsQuery = useMemo(
    () => (db && user ? query(collection(db, 'payouts'), limit(200)) : null),
    [db, user]
  );

  const { data: candidates, loading: candLoading } = useCollection<any>(candidatesQuery);
  const { data: vendors } = useCollection<any>(vendorsQuery);
  const { data: txns } = useCollection<any>(txnsQuery);
  const { data: payouts } = useCollection<any>(payoutsQuery);

  const sortedCandidates = useMemo(() => {
    return [...(candidates || [])].sort(
      (a, b) =>
        parseDateMs(b.submittedAt || b.createdAt || b.updatedAt) -
        parseDateMs(a.submittedAt || a.createdAt || a.updatedAt)
    );
  }, [candidates]);

  const stats = useMemo(() => {
    const verifiedAgents = sortedCandidates.filter(
      (c: any) => c.kycStatus === 'Verified' || c.applicationStatus === 'Verified'
    ).length;
    const revenue =
      txns
        ?.filter((t: any) => t.status === 'Success')
        .reduce((acc: number, t: any) => acc + Number(t.amount || 0), 0) || 0;
    const paidPayouts =
      payouts
        ?.filter((p: any) => p.status === 'Paid' || p.status === 'Approved')
        .reduce((acc: number, p: any) => acc + Number(p.amount || 0), 0) || 0;

    return {
      agents: sortedCandidates.length,
      verifiedAgents,
      vendors: vendors?.length || 0,
      revenue,
      payouts: paidPayouts,
    };
  }, [sortedCandidates, vendors, txns, payouts]);

  const handleAdminSendReset = async (e: React.FormEvent) => {
    e.preventDefault();
    const target = (resetEmail || user?.email || '').trim().toLowerCase();
    if (!target) return;
    setSendingReset(true);
    await resetPassword(target);
    setSendingReset(false);
  };

  return (
    <div className="space-y-8 pb-24 max-w-7xl mx-auto animate-in fade-in duration-700">
      <div className="bg-gradient-to-br from-indigo-700 via-blue-700 to-purple-800 rounded-[40px] p-8 lg:p-12 text-white relative overflow-hidden shadow-2xl border-b-8 border-indigo-950">
        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-3">
            <Badge className="bg-white/15 text-amber-300 border-white/25 px-4 py-1.5 rounded-full font-black text-[10px] uppercase tracking-[0.3em]">
              Executive Admin Control Hub
            </Badge>
            <h1 className="text-4xl lg:text-6xl font-black tracking-tighter uppercase leading-[0.9]">
              Operations <span className="text-pink-300">Analytics.</span>
            </h1>
            <p className="text-sky-100/90 font-bold text-sm sm:text-base max-w-xl">
              Live production metrics synced directly with verified Firestore records.
            </p>
          </div>

          <div className="flex flex-wrap gap-3">
            <DirectApplyPosterShareButton
              variant="hero"
              label="Share Job + Poster (Apply Form)"
            />
            <Button
              asChild
              className="h-13 px-6 rounded-2xl bg-white text-indigo-900 hover:bg-slate-100 font-black uppercase text-xs tracking-wider shadow-xl border-b-4 border-indigo-200"
            >
              <Link href="/candidate/dashboard">
                <UserCheck className="mr-2 h-4 w-4" /> Open Agent Dashboard
              </Link>
            </Button>
            <Button
              asChild
              className="h-13 px-6 rounded-2xl bg-emerald-500 hover:bg-emerald-600 text-white font-black uppercase text-xs tracking-wider shadow-xl border-b-4 border-emerald-800"
            >
              <Link href="/admin/multi-project">
                <Link2 className="mr-2 h-4 w-4" /> Website Referral Bridge
              </Link>
            </Button>
          </div>
        </div>
        <Activity className="absolute -right-10 -bottom-10 h-72 w-72 opacity-10 text-white rotate-12" />
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        <KPIBox
          title="Registered Agents"
          val={stats.agents}
          badge={`${stats.verifiedAgents} Verified`}
          icon={Users}
          color="box-3d-blue"
          iconBg="bg-blue-600 text-white"
        />
        <KPIBox
          title="Total Vendors"
          val={stats.vendors}
          badge="Live Records"
          icon={Store}
          color="box-3d-rose"
          iconBg="bg-pink-600 text-white"
        />
        <KPIBox
          title="Collected Fees"
          val={`₹ ${stats.revenue.toLocaleString('en-IN')}`}
          badge="Verified"
          icon={IndianRupee}
          color="box-3d-emerald"
          iconBg="bg-emerald-600 text-white"
        />
        <KPIBox
          title="Payout Volume"
          val={`₹ ${stats.payouts.toLocaleString('en-IN')}`}
          badge="Paid Out"
          icon={CreditCard}
          color="box-3d-amber"
          iconBg="bg-amber-500 text-white"
        />
      </div>

      {/* Admin Security & Password Reset Quick Tool */}
      <Card className="box-3d-global bg-white rounded-3xl overflow-hidden">
        <CardContent className="p-6 sm:p-8 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="flex items-start gap-4">
            <div className="h-12 w-12 rounded-2xl bg-indigo-600 text-white flex items-center justify-center shrink-0 shadow-md">
              <KeyRound className="h-6 w-6" />
            </div>
            <div>
              <h3 className="text-lg font-black text-slate-900 uppercase">
                Password Reset &amp; Account Controls
              </h3>
              <p className="text-xs font-bold text-slate-600 mt-0.5">
                एडमिन या किसी भी एजेंट के ईमेल पर तुरंत पासवर्ड रीसेट लिंक भेजें।
              </p>
            </div>
          </div>

          <form onSubmit={handleAdminSendReset} className="flex flex-col sm:flex-row gap-2.5 w-full lg:w-auto">
            <div className="relative flex-1 sm:w-72">
              <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
              <Input
                type="email"
                value={resetEmail}
                onChange={(e) => setResetEmail(e.target.value)}
                placeholder={user?.email || 'Enter admin or agent email'}
                className="h-11 pl-10 rounded-xl border-2 border-slate-200 font-bold text-sm"
              />
            </div>
            <Button
              type="submit"
              disabled={sendingReset}
              className="h-11 px-5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-black uppercase text-xs shrink-0"
            >
              {sendingReset ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Send Reset Link'}
            </Button>
          </form>
        </CardContent>
      </Card>

      <Card className="box-3d-global rounded-[36px] overflow-hidden bg-white">
        <CardHeader className="p-8 border-b border-slate-100 flex flex-col md:flex-row md:items-center justify-between gap-4 bg-slate-50/50">
          <div>
            <CardTitle className="text-2xl font-black text-slate-900 uppercase tracking-tight">
              Active Agent Directory
            </CardTitle>
            <CardDescription className="text-xs font-bold text-slate-500 uppercase tracking-widest mt-1">
              Real-time registered agents &amp; their Referral IDs in Firestore
            </CardDescription>
          </div>
          <Button asChild variant="outline" className="rounded-xl border-2 font-black uppercase text-xs h-10">
            <Link href="/admin/referrals">View All Referred Vendors</Link>
          </Button>
        </CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead className="bg-slate-50/80">
                <tr className="border-b border-slate-100">
                  <th className="px-8 py-5 text-[10px] font-black uppercase tracking-widest text-slate-500">
                    Agent &amp; Referral ID
                  </th>
                  <th className="text-[10px] font-black uppercase tracking-widest text-slate-500">Region</th>
                  <th className="text-[10px] font-black uppercase tracking-widest text-slate-500 text-center">
                    Status
                  </th>
                  <th className="text-[10px] font-black uppercase tracking-widest text-slate-500 text-right">
                    Income
                  </th>
                  <th className="text-right pr-8 text-[10px] font-black uppercase tracking-widest text-slate-500">
                    Review
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {candLoading ? (
                  <tr>
                    <td colSpan={5} className="text-center py-16 text-slate-400 font-black uppercase animate-pulse">
                      Syncing Directory...
                    </td>
                  </tr>
                ) : sortedCandidates.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="text-center py-16 text-slate-500 font-black uppercase">
                      No registered agents found yet.
                    </td>
                  </tr>
                ) : (
                  sortedCandidates.map((cand: any) => (
                    <AgentRow
                      key={cand.id || cand.uid}
                      name={cand.name || 'Agent'}
                      id={cand.referralId || cand.candidateId || cand.email || cand.id}
                      city={cand.city || cand.hometown || 'Not Provided'}
                      status={cand.kycStatus || cand.applicationStatus || 'Pending'}
                      income={Number(cand.totalEarnings || cand.walletBalance || 0)}
                    />
                  ))
                )}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

function KPIBox({ title, val, badge, icon: Icon, color, iconBg }: any) {
  return (
    <div className={cn('rounded-3xl p-6', color)}>
      <div className="flex items-center justify-between mb-5">
        <div className={cn('p-3.5 rounded-2xl shadow-md', iconBg)}>
          <Icon className="h-5 w-5" />
        </div>
        <Badge className="bg-white/85 text-slate-900 border border-slate-200 font-black text-[10px] uppercase">
          {badge}
        </Badge>
      </div>
      <div>
        <p className="text-[10px] font-black text-slate-700 uppercase tracking-widest mb-1">{title}</p>
        <p className="text-3xl font-black text-slate-900 tracking-tighter">{val}</p>
      </div>
    </div>
  );
}

function AgentRow({ name, id, city, status, income }: any) {
  return (
    <tr className="hover:bg-slate-50/50 transition-colors border-slate-100 group">
      <td className="px-8 py-5">
        <div className="flex items-center gap-4">
          <div className="h-10 w-10 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center font-black text-xs uppercase shadow-sm group-hover:bg-indigo-600 group-hover:text-white transition-all">
            {name?.[0] || 'A'}
          </div>
          <div>
            <p className="text-sm font-black text-slate-900 uppercase tracking-tight">{name}</p>
            <p className="text-[11px] font-bold text-indigo-600 uppercase tracking-wider mt-0.5">{id}</p>
          </div>
        </div>
      </td>
      <td className="text-xs font-bold text-slate-600 uppercase tracking-wider">{city}</td>
      <td className="text-center">
        <Badge
          className={cn(
            'rounded-full px-3 py-1 font-black text-[9px] uppercase tracking-widest border-none shadow-sm',
            status === 'Verified' || status === 'Approved'
              ? 'bg-emerald-100 text-emerald-700'
              : status === 'Rejected'
              ? 'bg-rose-100 text-rose-700'
              : 'bg-amber-100 text-amber-700'
          )}
        >
          {status}
        </Badge>
      </td>
      <td className="text-right font-black text-emerald-600 text-base pr-4">₹ {income.toLocaleString('en-IN')}</td>
      <td className="text-right pr-8">
        <Link href="/admin/job-applications">
          <Button
            variant="ghost"
            size="icon"
            className="h-10 w-10 rounded-xl bg-slate-100 text-slate-600 hover:bg-indigo-600 hover:text-white shadow-sm transition-all"
          >
            <ArrowUpRight className="h-5 w-5" />
          </Button>
        </Link>
      </td>
    </tr>
  );
}

'use client';

import { useMemo } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import {
  Zap,
  Award,
  Users,
  CheckCircle2,
  BarChart3,
  Loader2,
} from 'lucide-react';
import { useUser, useFirestore, useDoc, useCollection } from '@/firebase';
import { doc, collection, query, where, limit } from 'firebase/firestore';
import { ResponsiveContainer, AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip } from 'recharts';
import { cn } from '@/lib/utils';
import { MyMedalsSection } from '@/components/awards/MyMedalsSection';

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

export default function PerformancePage() {
  const { user } = useUser();
  const db = useFirestore();

  const profileRef = useMemo(
    () => (db && user ? doc(db, 'candidates', user.uid) : null),
    [db, user]
  );
  const vendorsQuery = useMemo(
    () => (db && user ? query(collection(db, 'vendors'), where('candidateUid', '==', user.uid), limit(200)) : null),
    [db, user]
  );

  const { data: profile, loading } = useDoc<any>(profileRef);
  const { data: vendors } = useCollection<any>(vendorsQuery);

  const analytics = useMemo(() => {
    const list = vendors || [];
    const now = new Date();
    const days: { key: string; name: string; vendors: number; earnings: number }[] = [];

    for (let offset = 6; offset >= 0; offset--) {
      const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - offset);
      const key = d.toISOString().slice(0, 10);
      const name = d.toLocaleDateString('en-IN', { weekday: 'short' });
      days.push({ key, name, vendors: 0, earnings: 0 });
    }

    const dayIndex = new Map(days.map((d, idx) => [d.key, idx]));
    let last7Count = 0;
    let verifiedCount = 0;

    list.forEach((v: any) => {
      const status = v.status || 'Pending';
      const isVerified = status === 'Approved' || status === 'Verified' || status === 'Active';
      if (isVerified) verifiedCount += 1;

      const ms = parseDateMs(v.createdAt || v.submittedAt || v.updatedAt);
      if (ms > 0) {
        const key = new Date(ms).toISOString().slice(0, 10);
        const idx = dayIndex.get(key);
        if (idx !== undefined) {
          days[idx].vendors += 1;
          days[idx].earnings += Number(v.commission || v.rewardAmount || 0);
          last7Count += 1;
        }
      }
    });

    const totalVendors = list.length;
    const velocity = (last7Count / 7).toFixed(1);
    const successRate = totalVendors > 0 ? ((verifiedCount / totalVendors) * 100).toFixed(1) : '0.0';

    let networkScore = 0;
    if (profile?.kycStatus === 'Verified' || profile?.applicationStatus === 'Verified') networkScore += 30;
    if (profile?.trainingCompleted) networkScore += 20;
    if (totalVendors > 0) {
      networkScore += Math.min(30, Math.round((verifiedCount / totalVendors) * 30));
      networkScore += Math.min(20, totalVendors * 2);
    }

    return {
      chartData: days,
      totalVendors,
      verifiedCount,
      velocity,
      successRate,
      networkScore: Math.min(100, networkScore),
    };
  }, [vendors, profile]);

  if (loading) {
    return (
      <div className="flex items-center justify-center h-96">
        <Loader2 className="animate-spin h-10 w-10 text-blue-600" />
      </div>
    );
  }

  return (
    <div className="space-y-10 pb-20 max-w-7xl mx-auto">
      <header className="flex flex-col md:flex-row md:items-end justify-between gap-6">
        <div className="space-y-2">
          <Badge className="bg-emerald-100 text-emerald-700 border-none px-4 py-1 rounded-full font-black text-[10px] uppercase tracking-widest">
            Live Efficiency Audit
          </Badge>
          <h1 className="text-4xl font-black text-slate-900 tracking-tight uppercase leading-none">
            MY PERFORMANCE <br /> ANALYTICS
          </h1>
          <p className="text-slate-600 font-bold text-sm">
            Real-time breakdown of your verified vendor network and 7-day activity.
          </p>
        </div>
        <div className="flex items-center gap-4 bg-white p-5 rounded-3xl border shadow-sm">
          <div className="text-right">
            <p className="text-[10px] font-black text-slate-500 uppercase tracking-widest">Network Score</p>
            <p className="text-2xl font-black text-emerald-600">{analytics.networkScore}/100</p>
          </div>
          <div className="h-12 w-12 bg-emerald-50 rounded-2xl flex items-center justify-center text-emerald-600">
            <Award className="h-6 w-6" />
          </div>
        </div>
      </header>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
        <StatsCard
          label="Onboarding Velocity"
          val={`${analytics.velocity}/Day`}
          sub="Last 7 Days"
          icon={Zap}
          color="text-blue-600 bg-blue-50"
        />
        <StatsCard
          label="Verification Rate"
          val={`${analytics.successRate}%`}
          sub={`${analytics.verifiedCount} Verified`}
          icon={CheckCircle2}
          color="text-emerald-600 bg-emerald-50"
        />
        <StatsCard
          label="Network Reach"
          val={analytics.totalVendors}
          sub="Total Vendors"
          icon={Users}
          color="text-amber-600 bg-amber-50"
        />
      </div>

      <Card className="border-none shadow-sm rounded-[40px] overflow-hidden bg-white p-10">
        <CardHeader className="p-0 pb-10">
          <div className="flex justify-between items-center">
            <div>
              <CardTitle className="text-2xl font-black text-slate-900 uppercase">7-Day Earnings Trajectory</CardTitle>
              <CardDescription className="text-xs font-bold uppercase tracking-widest text-slate-500 mt-1">
                Live commission earned per day from your onboarded vendors
              </CardDescription>
            </div>
            <div className="bg-slate-900 text-white p-3 rounded-2xl shadow-xl">
              <BarChart3 className="h-6 w-6" />
            </div>
          </div>
        </CardHeader>
        <CardContent className="p-0 h-80">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={analytics.chartData}>
              <defs>
                <linearGradient id="colorEarn" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#3B82F6" stopOpacity={0.18} />
                  <stop offset="95%" stopColor="#3B82F6" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
              <XAxis
                dataKey="name"
                axisLine={false}
                tickLine={false}
                tick={{ fontSize: 11, fontWeight: 700, fill: '#64748b' }}
                dy={10}
              />
              <YAxis
                axisLine={false}
                tickLine={false}
                tick={{ fontSize: 11, fontWeight: 700, fill: '#64748b' }}
              />
              <Tooltip
                contentStyle={{
                  borderRadius: '20px',
                  border: 'none',
                  boxShadow: '0 20px 25px -5px rgba(0,0,0,0.1)',
                }}
              />
              <Area
                type="monotone"
                dataKey="earnings"
                stroke="#3B82F6"
                strokeWidth={4}
                fillOpacity={1}
                fill="url(#colorEarn)"
              />
            </AreaChart>
          </ResponsiveContainer>
        </CardContent>
      </Card>

      <MyMedalsSection profileOverride={profile} vendorsOverride={vendors || []} />
    </div>
  );
}

function StatsCard({ label, val, sub, icon: Icon, color }: any) {
  return (
    <Card className="border-none shadow-sm bg-white rounded-[32px] p-8 group hover:shadow-xl transition-all duration-500">
      <div className="flex items-center justify-between mb-6">
        <div className={cn('p-4 rounded-2xl shadow-lg transition-transform group-hover:rotate-12', color)}>
          <Icon className="h-6 w-6" />
        </div>
        <Badge className="bg-slate-50 text-slate-600 border-none font-black text-[9px] uppercase tracking-tighter">
          {sub}
        </Badge>
      </div>
      <div>
        <p className="text-[10px] font-black text-slate-500 uppercase tracking-widest mb-1">{label}</p>
        <p className="text-4xl font-black text-slate-900 tracking-tighter leading-none">{val}</p>
      </div>
    </Card>
  );
}

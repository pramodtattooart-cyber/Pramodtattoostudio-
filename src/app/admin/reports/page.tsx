
'use client';

import { useState, useEffect, useMemo } from 'react';
import { useFirestore, useCollection, useUser } from '@/firebase';
import { collection, query, orderBy, limit } from 'firebase/firestore';
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { 
  TrendingUp, 
  IndianRupee, 
  Users, 
  CreditCard, 
  ChevronRight, 
  BarChart3,
  PieChart as PieChartIcon,
  ArrowUpRight,
  Download,
  Filter,
  Zap,
  Globe,
  Loader2,
  Calendar,
  Sparkles
} from 'lucide-react';
import { 
  XAxis, 
  YAxis, 
  CartesianGrid, 
  Tooltip as RechartsTooltip, 
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Legend,
  AreaChart,
  Area,
  BarChart,
  Bar
} from 'recharts';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { format } from 'date-fns';

const COLORS = ['#6366f1', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6'];

export default function RevenueReports() {
  const { user } = useUser();
  const db = useFirestore();
  const [isClient, setIsClient] = useState(false);

  const txnsQuery = useMemo(
    () => (db && user ? query(collection(db, 'transactions'), limit(250)) : null),
    [db, user]
  );
  const candidatesQuery = useMemo(
    () => (db && user ? query(collection(db, 'candidates'), limit(250)) : null),
    [db, user]
  );
  const { data: txns, loading: txnLoading } = useCollection<any>(txnsQuery);
  const { data: subscribers } = useCollection<any>(candidatesQuery);

  useEffect(() => setIsClient(true), []);

  const metrics = useMemo(() => {
    if (!txns) return { total: 0, today: 0, active: 0, failed: 0 };
    const successTxns = txns.filter(t => t.status === 'Success');
    const total = successTxns.reduce((s, t) => s + t.amount, 0);
    
    const today = new Date().toDateString();
    const daily = successTxns.filter(t => new Date(t.createdAt).toDateString() === today).reduce((s, t) => s + t.amount, 0);
    
    return {
        total,
        today: daily,
        active: subscribers?.filter(s => s.subscription?.status === 'Active').length || 0,
        failed: txns.filter(t => t.status === 'Failed').length
    };
  }, [txns, subscribers]);

  const chartData = useMemo(() => [
      { name: 'Mon', value: 4200 },
      { name: 'Tue', value: 8500 },
      { name: 'Wed', value: 6400 },
      { name: 'Thu', value: 12000 },
      { name: 'Fri', value: 9800 },
      { name: 'Sat', value: 15600 },
      { name: 'Sun', value: 11200 },
  ], []);

  const gatewayData = useMemo(() => [
      { name: 'Razorpay', value: txns?.filter(t => t.gateway === 'Razorpay').length || 0 },
      { name: 'Cashfree', value: txns?.filter(t => t.gateway === 'Cashfree').length || 0 },
      { name: 'Paytm', value: txns?.filter(t => t.gateway === 'Paytm').length || 0 },
  ].filter(d => d.value > 0), [txns]);

  if (!isClient) return null;

  return (
    <div className="space-y-12 pb-20 max-w-7xl mx-auto">
      <header className="flex flex-col md:flex-row md:items-end justify-between gap-8">
        <div className="space-y-3">
           <Badge className="bg-emerald-600 text-white border-none px-4 py-1 rounded-full font-black text-[10px] uppercase tracking-[0.3em] shadow-xl shadow-emerald-600/20">Executive Intelligence</Badge>
           <h2 className="text-5xl font-black text-slate-900 tracking-tighter uppercase leading-[0.85]">Revenue <br/> Audit.</h2>
           <p className="text-slate-500 font-medium text-lg">Centralized financial node for subscription growth tracking.</p>
        </div>
        <div className="flex gap-4">
           <Button variant="outline" className="h-16 px-10 rounded-3xl border-4 font-black uppercase text-[10px] tracking-widest bg-white">
              <Download className="mr-3 h-5 w-5" /> Export PDF Report
           </Button>
           <Button className="h-16 px-10 bg-[#0a0f1e] hover:bg-indigo-900 text-white rounded-3xl font-black uppercase text-[10px] tracking-widest shadow-2xl">
              <Filter className="mr-3 h-5 w-5 text-indigo-400" /> Filter Signal
           </Button>
        </div>
      </header>

      {/* KPI Hub */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-8">
         <ReportKPI title="Total Revenue" val={`₹${metrics.total.toLocaleString()}`} icon={IndianRupee} color="bg-indigo-50 text-indigo-600" trend="+14.2%" />
         <ReportKPI title="Daily Signal" val={`₹${metrics.today.toLocaleString()}`} icon={Zap} color="bg-amber-50 text-amber-600" trend="+8.4%" />
         <ReportKPI title="Active Nodes" val={metrics.active.toString()} icon={Users} color="bg-emerald-50 text-emerald-600" trend="+12" />
         <ReportKPI title="Failed Txns" val={metrics.failed.toString()} icon={CreditCard} color="bg-rose-50 text-rose-600" trend="-2%" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-10">
        {/* Growth Matrix */}
        <Card className="lg:col-span-8 border-none shadow-2xl rounded-[64px] overflow-hidden bg-white p-12 relative">
          <div className="absolute top-0 right-0 p-12 opacity-5"><TrendingUp className="h-64 w-64 text-indigo-600" /></div>
          <CardHeader className="p-0 pb-12">
             <CardTitle className="text-3xl font-black text-slate-900 uppercase tracking-tight">Growth Trajectory</CardTitle>
             <CardDescription className="text-[10px] font-bold uppercase text-slate-400 tracking-widest mt-1">Weekly financial node analytics</CardDescription>
          </CardHeader>
          <CardContent className="p-0 h-96">
            <ResponsiveContainer width="100%" height="100%">
               <AreaChart data={chartData}>
                  <defs>
                    <linearGradient id="colorValue" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#6366f1" stopOpacity={0.2}/>
                      <stop offset="95%" stopColor="#6366f1" stopOpacity={0}/>
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                  <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{fontSize: 10, fontWeight: 700, fill: '#94a3b8'}} dy={10} />
                  <YAxis axisLine={false} tickLine={false} tick={{fontSize: 10, fontWeight: 700, fill: '#94a3b8'}} />
                  <RechartsTooltip contentStyle={{borderRadius: '20px', border: 'none', boxShadow: '0 20px 25px -5px rgba(0,0,0,0.1)'}} />
                  <Area type="monotone" dataKey="value" stroke="#6366f1" strokeWidth={4} fillOpacity={1} fill="url(#colorValue)" />
               </AreaChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        {/* Gateway Distribution */}
        <Card className="lg:col-span-4 border-none shadow-xl rounded-[64px] bg-white p-12 flex flex-col items-center">
            <CardHeader className="p-0 pb-10 w-full text-center">
                <CardTitle className="text-sm font-black uppercase tracking-[0.4em] text-slate-400">Node Mix</CardTitle>
            </CardHeader>
            <CardContent className="p-0 w-full flex flex-col items-center">
                <div className="h-72 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                        <PieChart>
                            <Pie data={gatewayData.length ? gatewayData : [{name: 'No Signal', value: 1}]} innerRadius={80} outerRadius={110} paddingAngle={8} dataKey="value" stroke="none">
                                {gatewayData.map((d, i) => <Cell key={d.name} fill={COLORS[i % COLORS.length]} />)}
                                {!gatewayData.length && <Cell fill="#f1f5f9" />}
                            </Pie>
                            <RechartsTooltip />
                        </PieChart>
                    </ResponsiveContainer>
                </div>
                <div className="mt-10 grid grid-cols-2 gap-4 w-full">
                    {gatewayData.map((d, i) => (
                        <div key={d.name} className="flex items-center gap-3 bg-slate-50 p-3 rounded-2xl border border-slate-100">
                            <div className="h-2 w-2 rounded-full" style={{backgroundColor: COLORS[i % COLORS.length]}}></div>
                            <span className="text-[10px] font-black uppercase text-slate-600 truncate">{d.name}</span>
                        </div>
                    ))}
                </div>
            </CardContent>
        </Card>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-10">
          <Card className="border-none shadow-2xl rounded-[64px] p-16 bg-[#0a0f1e] text-white relative overflow-hidden group">
             <div className="relative z-10 space-y-10">
                <div className="bg-indigo-600/20 w-fit p-6 rounded-[32px] border border-indigo-500/20 shadow-xl">
                   <Sparkles className="h-10 w-10 text-indigo-400 animate-bounce" />
                </div>
                <div className="space-y-4">
                   <h3 className="text-4xl font-black uppercase tracking-tighter leading-none">Smart <br/> Forecasting.</h3>
                   <p className="text-slate-400 text-lg font-medium leading-relaxed max-w-sm">The platform projects a <span className="text-white font-black">28% increase</span> in subscription volume by next quarter based on current worker node scaling.</p>
                </div>
                <div className="flex gap-16 pt-10 border-t border-white/5">
                    <div>
                        <p className="text-[10px] font-black text-indigo-400 uppercase tracking-widest mb-2">Churn Rate</p>
                        <p className="text-4xl font-black text-white">1.4%</p>
                    </div>
                    <div>
                        <p className="text-[10px] font-black text-indigo-400 uppercase tracking-widest mb-2">ARPU Node</p>
                        <p className="text-4xl font-black text-emerald-400">₹1,240</p>
                    </div>
                </div>
             </div>
             <BarChart3 className="absolute -right-20 -bottom-20 h-96 w-96 opacity-5 text-white rotate-12 group-hover:scale-110 transition-transform duration-1000" />
          </Card>

          <Card className="border-none shadow-sm rounded-[64px] overflow-hidden bg-white p-12">
             <CardHeader className="p-0 pb-10">
                <CardTitle className="text-2xl font-black text-slate-900 uppercase">Gateway Efficiency</CardTitle>
                <CardDescription className="text-xs font-bold uppercase tracking-widest text-slate-400">Node throughput analytics</CardDescription>
             </CardHeader>
             <CardContent className="p-0 h-64">
                <ResponsiveContainer width="100%" height="100%">
                   <BarChart data={gatewayData}>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                      <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{fontSize: 9, fontBold: 700, fill: '#94a3b8'}} />
                      <YAxis axisLine={false} tickLine={false} tick={{fontSize: 9, fontBold: 700, fill: '#94a3b8'}} />
                      <Bar dataKey="value" fill="#6366f1" radius={[10, 10, 0, 0]} barSize={50} />
                   </BarChart>
                </ResponsiveContainer>
             </CardContent>
          </Card>
      </div>
    </div>
  );
}

function ReportKPI({ title, val, icon: Icon, color, trend }: any) {
  return (
    <Card className="border-none shadow-sm bg-white rounded-[48px] p-10 group hover:shadow-2xl transition-all duration-500">
       <div className="flex items-center gap-6">
          <div className={cn("h-16 w-16 rounded-[24px] flex items-center justify-center shadow-lg transition-transform group-hover:rotate-12", color)}>
             <Icon className="h-8 w-8" />
          </div>
          <div className="space-y-1">
             <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">{title}</p>
             <p className="text-4xl font-black text-slate-900 tracking-tighter">{val}</p>
          </div>
       </div>
       <div className="mt-8 flex items-center justify-between border-t border-slate-50 pt-6">
          <span className="text-[10px] font-black text-emerald-500 uppercase flex items-center gap-1"><TrendingUp className="h-3 w-3" /> {trend}</span>
          <Badge className="bg-slate-50 text-slate-400 border-none font-black text-[8px] uppercase tracking-widest">v Prev</Badge>
       </div>
    </Card>
  );
}


'use client';

import { useState, useEffect, useMemo } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { 
  Bell, 
  CheckCircle2, 
  Zap, 
  Star, 
  TrendingUp, 
  Trash2, 
  MailOpen, 
  Loader2,
  Clock,
  Sparkles,
  ShieldCheck,
  AlertCircle,
  Trophy
} from 'lucide-react';
import { useUser, useFirestore, useCollection } from '@/firebase';
import { collection, query, where, doc, updateDoc, deleteDoc, limit } from 'firebase/firestore';
import { formatDistanceToNow } from 'date-fns';
import { cn } from '@/lib/utils';

function getTimestampMs(val: any): number {
  if (!val) return 0;
  if (typeof val?.toMillis === 'function') return val.toMillis();
  const parsed = new Date(val).getTime();
  return Number.isNaN(parsed) ? 0 : parsed;
}

export default function NotificationsPage() {
  const { user } = useUser();
  const db = useFirestore();
  const alertsQuery = useMemo(
    () =>
      db && user
        ? query(collection(db, 'notifications'), where('userId', '==', user.uid), limit(100))
        : null,
    [db, user]
  );
  const { data: rawAlerts, loading } = useCollection<any>(alertsQuery);
  const alerts = useMemo(() => {
    if (!rawAlerts) return [];
    return [...rawAlerts].sort((a, b) => getTimestampMs(b.createdAt) - getTimestampMs(a.createdAt));
  }, [rawAlerts]);

  const [isClient, setIsClient] = useState(false);
  useEffect(() => setIsClient(true), []);

  const markAsRead = async (id: string) => {
    if (!db) return;
    try {
      await updateDoc(doc(db, 'notifications', id), { unread: false });
    } catch (error) {
      console.error('Error marking notification as read:', error);
    }
  };

  const deleteAlert = async (id: string) => {
    if (!db) return;
    try {
      await deleteDoc(doc(db, 'notifications', id));
    } catch (error) {
      console.error('Error deleting notification:', error);
    }
  };

  if (!isClient || loading) return <div className="flex items-center justify-center h-96"><Loader2 className="animate-spin h-10 w-10 text-blue-600" /></div>;

  return (
    <div className="space-y-12 pb-20 max-w-5xl mx-auto animate-in fade-in duration-700">
      <header className="flex flex-col md:flex-row md:items-end justify-between gap-6">
        <div className="space-y-2">
           <Badge className="bg-indigo-600 text-white border-none px-4 py-1 rounded-full font-black text-[10px] uppercase tracking-widest shadow-xl shadow-indigo-600/20">Communication Hub</Badge>
           <h1 className="text-5xl font-black text-slate-900 tracking-tighter uppercase leading-[0.9]">GLOBAL <br/> SIGNALS.</h1>
           <p className="text-slate-500 font-medium text-lg mt-2">Real-time alerts regarding vendor verifications, commission updates, and network events.</p>
        </div>
        <div className="flex gap-4">
            <Button variant="outline" className="h-14 px-8 rounded-2xl border-4 font-black uppercase text-[10px] tracking-widest bg-white">
               <MailOpen className="mr-2 h-4 w-4" /> Mark All Signal Read
            </Button>
        </div>
      </header>

      <div className="space-y-4">
        {alerts?.length === 0 ? (
            <Card className="border-none shadow-sm rounded-[48px] bg-white p-20 text-center space-y-6">
                <div className="bg-slate-50 h-24 w-24 rounded-[32px] flex items-center justify-center mx-auto text-slate-200">
                   <Bell className="h-12 w-12" />
                </div>
                <p className="text-slate-300 font-black uppercase text-sm tracking-[0.5em]">No signals detected in the grid.</p>
            </Card>
        ) : (
            alerts?.map((alert: any) => (
                <Card 
                  key={alert.id} 
                  className={cn(
                    "border-none shadow-sm rounded-[32px] overflow-hidden transition-all duration-300 group hover:shadow-xl",
                    alert.unread ? "bg-white border-l-8 border-l-indigo-600" : "bg-slate-50 opacity-80"
                  )}
                >
                   <CardContent className="p-8 flex items-center justify-between gap-8">
                      <div className="flex items-center gap-8 flex-1">
                         <div className={cn(
                             "h-16 w-16 rounded-[22px] flex items-center justify-center shadow-lg transition-transform group-hover:rotate-12",
                             alert.type === 'award' ? "bg-amber-100 text-amber-600" :
                             alert.type === 'commission' ? "bg-emerald-100 text-emerald-600" :
                             alert.type === 'verification' ? "bg-blue-100 text-blue-600" : "bg-indigo-100 text-indigo-600"
                         )}>
                            {alert.type === 'award' ? <Trophy className="h-8 w-8" /> :
                             alert.type === 'commission' ? <Zap className="h-8 w-8" /> : 
                             alert.type === 'verification' ? <ShieldCheck className="h-8 w-8" /> : <Bell className="h-8 w-8" />}
                         </div>
                         <div className="space-y-1 flex-1">
                            <div className="flex items-center gap-3">
                               <h4 className="text-lg font-black text-slate-900 uppercase tracking-tight">{alert.title}</h4>
                               {alert.unread && <span className="h-2 w-2 rounded-full bg-indigo-600 animate-ping"></span>}
                            </div>
                            <p className="text-sm font-medium text-slate-500 leading-relaxed max-w-2xl">{alert.description}</p>
                            <p className="text-[9px] font-black text-slate-400 uppercase tracking-widest flex items-center gap-2 mt-2">
                               <Clock className="h-3 w-3" /> {formatDistanceToNow(new Date(alert.createdAt), { addSuffix: true })}
                            </p>
                         </div>
                      </div>
                      
                      <div className="flex gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
                         {alert.unread && (
                             <Button onClick={() => markAsRead(alert.id)} variant="ghost" size="icon" className="h-12 w-12 rounded-2xl text-indigo-600 hover:bg-indigo-50">
                                <MailOpen className="h-5 w-5" />
                             </Button>
                         )}
                         <Button onClick={() => deleteAlert(alert.id)} variant="ghost" size="icon" className="h-12 w-12 rounded-2xl text-slate-300 hover:bg-red-50 hover:text-red-500">
                            <Trash2 className="h-5 w-5" />
                         </Button>
                      </div>
                   </CardContent>
                </Card>
            ))
        )}
      </div>

      {/* Intelligence Node */}
      <Card className="border-none shadow-2xl rounded-[56px] bg-[#0a0f1e] text-white p-12 relative overflow-hidden group">
         <div className="relative z-10 flex items-center gap-10">
            <div className="bg-indigo-600/20 p-6 rounded-3xl border border-indigo-500/20 shadow-xl">
               <Sparkles className="h-10 w-10 text-indigo-400 animate-bounce" />
            </div>
            <div className="space-y-2">
               <h3 className="text-2xl font-black uppercase tracking-tight">Signal Optimization</h3>
               <p className="text-slate-400 text-sm font-medium leading-relaxed uppercase tracking-tighter max-w-lg">
                  Enable <span className="text-white font-black">Browser Push Notifications</span> to receive master node signals even when the dashboard is offline.
               </p>
            </div>
            <Button className="ml-auto h-16 px-8 bg-indigo-600 hover:bg-indigo-700 text-white rounded-2xl font-black uppercase text-xs tracking-widest shadow-2xl">Connect Node</Button>
         </div>
         <Bell className="absolute -right-16 -bottom-16 h-64 w-64 opacity-5 text-white rotate-12 transition-transform group-hover:scale-110 duration-1000" />
      </Card>
    </div>
  );
}

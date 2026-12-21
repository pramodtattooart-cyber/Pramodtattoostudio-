
'use client';

import { useState, useMemo } from 'react';
import { useFirestore, useCollection, useUser, useDoc } from '@/firebase';
import { collection, addDoc, doc, updateDoc, query, where, limit } from 'firebase/firestore';
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { 
  Zap, 
  ExternalLink, 
  IndianRupee, 
  ChevronRight, 
  CheckCircle2, 
  Clock, 
  AlertCircle,
  Diamond,
  Target,
  Users,
  Loader2
} from 'lucide-react';
import type { Campaign, CandidateProfile, Activation } from '@/lib/types';
import { useToast } from '@/hooks/use-toast';

export default function CandidateTasksPage() {
  const { user } = useUser();
  const db = useFirestore();
  const { toast } = useToast();
  
  const campaignsQuery = useMemo(
    () => (db && user ? query(collection(db, 'campaigns'), limit(100)) : null),
    [db, user]
  );
  const profileRef = useMemo(
    () => (db && user ? doc(db, 'candidates', user.uid) : null),
    [db, user]
  );
  const activationsQuery = useMemo(
    () =>
      db && user
        ? query(collection(db, 'activations'), where('candidateUid', '==', user.uid), limit(150))
        : null,
    [db, user]
  );
  const { data: campaigns, loading: campaignsLoading } = useCollection<Campaign>(campaignsQuery);
  const { data: profile } = useDoc<CandidateProfile>(profileRef);
  const { data: myActivations } = useCollection<Activation>(activationsQuery);

  const [activeTask, setActiveTask] = useState<Campaign | null>(null);

  const handleStartTask = (campaign: Campaign) => {
    if (!profile || !db || !user) return;

    try {
      // Automatic Link Generation: Append Candidate ID to URL
      const trackingUrl = new URL(campaign.websiteUrl);
      trackingUrl.searchParams.append('candidateId', profile.candidateId);

      // Log activation start locally (Pending)
      const activationData = {
        campaignId: campaign.id,
        campaignTitle: campaign.title,
        candidateUid: user.uid,
        candidateId: profile.candidateId,
        vendorName: 'Pending Registration',
        vendorPhone: '-',
        status: 'Pending',
        payoutAmount: campaign.payoutAmount,
        submittedAt: new Date().toISOString()
      };

      addDoc(collection(db, 'activations'), activationData)
        .then(() => {
          window.open(trackingUrl.toString(), '_blank');
          toast({ title: "Activation Started!", description: "Register the vendor on the external site now." });
        })
        .catch((err) => {
          console.error('Error starting activation task:', err);
          toast({ title: "Activation Failed", description: "Could not log task start.", variant: "destructive" });
        });
    } catch (err) {
      console.error('Invalid campaign URL or task error:', err);
      toast({ title: "Task Error", description: "Could not open campaign link.", variant: "destructive" });
    }
  };

  return (
    <div className="space-y-10 pb-20">
      <header className="flex flex-col md:flex-row md:items-end justify-between gap-6">
        <div className="space-y-2">
           <Badge className="bg-emerald-500 text-white border-none px-4 py-1 rounded-full font-black text-[10px] uppercase tracking-widest shadow-lg">Earning Hub</Badge>
           <h1 className="text-4xl font-black text-slate-900 tracking-tight uppercase leading-none">Activation <br/> Tasks</h1>
           <p className="text-slate-500 font-medium text-sm">Register vendors on these websites to earn instant commissions.</p>
        </div>
        <div className="bg-white p-6 rounded-[32px] shadow-sm border border-slate-100 flex items-center gap-6">
            <div className="text-right">
                <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Active Jobs</p>
                <p className="text-2xl font-black text-blue-600">{campaigns?.length || 0}</p>
            </div>
            <div className="bg-blue-50 p-3 rounded-2xl text-blue-600"><Target className="h-6 w-6" /></div>
        </div>
      </header>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
        {campaignsLoading ? (
            [1,2,3].map(i => <div key={i} className="h-80 w-full bg-slate-100 rounded-[48px] animate-pulse"></div>)
        ) : campaigns?.length === 0 ? (
            <div className="col-span-full py-20 text-center space-y-4">
                <div className="bg-slate-50 h-20 w-20 rounded-[32px] flex items-center justify-center mx-auto text-slate-200">
                    <Zap className="h-10 w-10" />
                </div>
                <p className="text-slate-400 font-black uppercase text-xs tracking-widest">No earning tasks available today.</p>
            </div>
        ) : campaigns?.map((c) => {
            const isStarted = myActivations?.some(a => a.campaignId === c.id);
            return (
                <Card key={c.id} className="border-none shadow-sm rounded-[48px] overflow-hidden bg-white hover:shadow-2xl transition-all duration-500 group">
                    <div className="p-10 space-y-8">
                        <div className="flex justify-between items-start">
                            <div className="h-16 w-16 bg-blue-50 rounded-[24px] flex items-center justify-center text-blue-600 shadow-sm transition-transform group-hover:scale-110">
                                <Zap className="h-8 w-8" />
                            </div>
                            <div className="text-right">
                                <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Commission</p>
                                <p className="text-2xl font-black text-emerald-600 flex items-center justify-end gap-1">
                                    <IndianRupee className="h-4 w-4" /> {c.payoutAmount}
                                </p>
                            </div>
                        </div>

                        <div className="space-y-2">
                            <h3 className="text-2xl font-black text-slate-900 uppercase tracking-tighter leading-none line-clamp-2">{c.title}</h3>
                            <Badge className="bg-blue-50 text-blue-600 border-none uppercase text-[8px] font-black px-2">{c.category}</Badge>
                        </div>

                        <p className="text-xs font-medium text-slate-500 line-clamp-3 leading-relaxed">
                            {c.description || "Register shopkeepers on this portal to earn commission. Follow all onboarding steps carefully."}
                        </p>

                        <Button 
                            onClick={() => handleStartTask(c)}
                            className="w-full h-16 bg-slate-900 hover:bg-blue-600 text-white font-black uppercase tracking-widest rounded-[24px] shadow-xl group/btn"
                        >
                            {isStarted ? "Redo Activation" : "Start Task Now"} <ExternalLink className="ml-3 h-5 w-5 transition-transform group-hover/btn:translate-x-1" />
                        </Button>
                    </div>
                </Card>
            );
        })}
      </div>

      {/* Verified Activations History */}
      <section className="space-y-6 pt-10">
         <div className="flex items-center gap-3">
            <CheckCircle2 className="h-6 w-6 text-emerald-500" />
            <h3 className="text-2xl font-black text-slate-900 uppercase tracking-tight">Recent Activity Feed</h3>
         </div>
         <Card className="border-none shadow-sm rounded-[40px] overflow-hidden bg-white">
            <CardContent className="p-0">
               <div className="overflow-x-auto">
                  <table className="w-full text-left">
                     <thead className="bg-slate-50/50">
                        <tr>
                           <th className="px-10 py-6 text-[10px] font-black uppercase tracking-widest text-slate-400">Campaign</th>
                           <th className="text-[10px] font-black uppercase tracking-widest text-slate-400">Vendor Node</th>
                           <th className="text-[10px] font-black uppercase tracking-widest text-slate-400 text-center">Status</th>
                           <th className="text-right pr-10 text-[10px] font-black uppercase tracking-widest text-slate-400">Net Earning</th>
                        </tr>
                     </thead>
                     <tbody className="divide-y divide-slate-100">
                        {myActivations?.length === 0 ? (
                           <tr><td colSpan={4} className="py-20 text-center text-slate-300 font-bold uppercase text-xs">No activations recorded yet.</td></tr>
                        ) : myActivations?.sort((a,b) => new Date(b.submittedAt).getTime() - new Date(a.submittedAt).getTime()).map((a) => (
                           <tr key={a.id} className="hover:bg-slate-50/50">
                              <td className="px-10 py-6 font-black text-slate-900 text-sm uppercase">{a.campaignTitle || "Task"}</td>
                              <td className="text-xs font-bold text-slate-500 uppercase">{a.vendorName}</td>
                              <td className="text-center">
                                 <Badge className={
                                    a.status === 'Verified' ? "rounded-full px-4 py-1 font-black text-[8px] uppercase tracking-widest border-none bg-emerald-100 text-emerald-700" : "rounded-full px-4 py-1 font-black text-[8px] uppercase tracking-widest border-none bg-amber-100 text-amber-700"
                                 }>
                                    {a.status}
                                 </Badge>
                              </td>
                              <td className="text-right pr-10 font-black text-emerald-600">₹ {a.payoutAmount}</td>
                           </tr>
                        ))}
                     </tbody>
                  </table>
               </div>
            </CardContent>
         </Card>
      </section>
    </div>
  );
}

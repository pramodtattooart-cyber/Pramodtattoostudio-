
'use client';

import { useState } from 'react';
import { useFirestore, useUser, useCollection } from '@/firebase';
import { collection, doc, setDoc, deleteDoc, addDoc } from 'firebase/firestore';
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { 
  Plus, 
  Crown, 
  Clock, 
  IndianRupee, 
  CheckCircle2, 
  X, 
  Save, 
  Trash2,
  ListChecks,
  Sparkles,
  Zap,
  Loader2,
  ChevronRight
} from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Textarea } from '@/components/ui/textarea';

export default function SubscriptionPlanManager() {
  const { user } = useUser();
  const db = useFirestore();
  const { toast } = useToast();
  const { data: plans, loading } = useCollection<any>(db && user ? collection(db, 'subscription_plans') : null);

  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formData, setFormData] = useState({
    name: '',
    price: 0,
    durationDays: 30,
    benefits: '',
    description: '',
    status: 'Active'
  });

  const handleCreatePlan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!db) return;
    setSaving(true);

    const planData = {
        ...formData,
        benefits: formData.benefits.split(',').map(b => b.trim()).filter(b => b),
        createdAt: new Date().toISOString()
    };

    addDoc(collection(db, 'subscription_plans'), planData)
      .then(() => {
          toast({ title: "Plan Deployed!", description: "New subscription node is live for workers." });
          setIsDialogOpen(false);
          setFormData({ name: '', price: 0, durationDays: 30, benefits: '', description: '', status: 'Active' });
      })
      .catch((err) => {
          console.error('Error creating subscription plan:', err);
          toast({ title: "Deployment Failed", description: "Could not create subscription plan.", variant: "destructive" });
      })
      .finally(() => setSaving(false));
  };

  const handleDelete = (id: string) => {
      if (!db) return;
      deleteDoc(doc(db, 'subscription_plans', id))
        .then(() => {
          toast({ title: "Node Terminated", variant: "destructive" });
        })
        .catch((err) => {
          console.error('Error deleting subscription plan:', err);
          toast({ title: "Delete Failed", variant: "destructive" });
        });
  };

  return (
    <div className="space-y-10 pb-20 max-w-7xl mx-auto">
      <header className="flex flex-col md:flex-row md:items-end justify-between gap-8">
        <div className="space-y-3">
           <Badge className="bg-purple-600 text-white border-none px-4 py-1 rounded-full font-black text-[10px] uppercase tracking-[0.3em] shadow-xl shadow-purple-600/20">Business Architect</Badge>
           <h2 className="text-5xl font-black text-slate-900 tracking-tighter uppercase leading-[0.85]">Subscription <br/> Catalog.</h2>
           <p className="text-slate-500 font-medium text-lg">Define training access tiers and recurring revenue parameters.</p>
        </div>
        <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
            <DialogTrigger asChild>
                <Button className="h-16 px-10 bg-indigo-600 hover:bg-indigo-700 text-white rounded-3xl font-black uppercase text-[11px] tracking-widest shadow-2xl shadow-indigo-600/30">
                    <Plus className="mr-3 h-5 w-5" /> Initialize New Plan
                </Button>
            </DialogTrigger>
            <DialogContent className="max-w-2xl rounded-[48px] p-12 border-none shadow-3xl bg-white">
                <DialogHeader className="mb-8">
                    <div className="bg-indigo-600 h-1 w-20 rounded-full mb-4"></div>
                    <DialogTitle className="text-3xl font-black uppercase tracking-tight">Create Tier</DialogTitle>
                </DialogHeader>
                <form onSubmit={handleCreatePlan} className="space-y-8">
                    <div className="space-y-4">
                        <Label className="text-[10px] font-black uppercase tracking-widest text-slate-400 ml-2">Plan Nomenclature</Label>
                        <Input required value={formData.name} onChange={e => setFormData({...formData, name: e.target.value})} placeholder="e.g. Master Training Pro" className="h-16 bg-slate-50 border-none font-bold rounded-2xl px-6" />
                    </div>
                    <div className="grid grid-cols-2 gap-8">
                        <div className="space-y-4">
                            <Label className="text-[10px] font-black uppercase tracking-widest text-slate-400 ml-2">Unit Price (₹)</Label>
                            <Input type="number" required value={formData.price} onChange={e => setFormData({...formData, price: Number(e.target.value)})} className="h-16 bg-slate-50 border-none font-black text-xl rounded-2xl px-6 text-emerald-600" />
                        </div>
                        <div className="space-y-4">
                            <Label className="text-[10px] font-black uppercase tracking-widest text-slate-400 ml-2">Validity (Days)</Label>
                            <Input type="number" required value={formData.durationDays} onChange={e => setFormData({...formData, durationDays: Number(e.target.value)})} className="h-16 bg-slate-50 border-none font-black text-xl rounded-2xl px-6 text-indigo-600" />
                        </div>
                    </div>
                    <div className="space-y-4">
                        <Label className="text-[10px] font-black uppercase tracking-widest text-slate-400 ml-2">Plan Payload (Benefits)</Label>
                        <Textarea required value={formData.benefits} onChange={e => setFormData({...formData, benefits: e.target.value})} placeholder="Feature 1, Feature 2, Feature 3..." className="min-h-[100px] bg-slate-50 border-none rounded-3xl p-6 font-medium shadow-inner" />
                        <p className="text-[9px] font-bold text-slate-400 uppercase tracking-widest px-2 italic">Comma separated list</p>
                    </div>
                    <Button disabled={saving} className="w-full h-18 bg-indigo-600 text-white font-black uppercase tracking-[0.2em] rounded-3xl shadow-xl active:scale-95 transition-all">
                        {saving ? <Loader2 className="animate-spin h-6 w-6" /> : "Deploy Sub-Node"}
                    </Button>
                </form>
            </DialogContent>
        </Dialog>
      </header>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-10">
          {loading ? (
              [1,2,3].map(i => <div key={i} className="h-96 bg-slate-200 rounded-[56px] animate-pulse"></div>)
          ) : plans?.length === 0 ? (
              <div className="col-span-full py-40 text-center space-y-4">
                  <div className="bg-slate-100 h-24 w-24 rounded-[40px] flex items-center justify-center mx-auto text-slate-300"><Crown className="h-12 w-12" /></div>
                  <p className="text-slate-400 font-black uppercase text-xs tracking-[0.4em]">No active tiers configured.</p>
              </div>
          ) : plans?.map((plan) => (
              <Card key={plan.id} className="border-none shadow-sm bg-white rounded-[56px] overflow-hidden group hover:shadow-2xl transition-all duration-700 relative">
                  <div className="absolute top-0 right-0 p-8 opacity-5 group-hover:opacity-10 transition-opacity"><Crown className="h-32 w-32 rotate-12" /></div>
                  <CardHeader className="p-12 pb-8 border-b border-slate-50 bg-slate-50/30">
                      <div className="flex justify-between items-start mb-6">
                         <div className="h-14 w-14 bg-indigo-600 rounded-[22px] flex items-center justify-center text-white shadow-xl rotate-12 group-hover:rotate-0 transition-transform">
                            <Crown className="h-7 w-7" />
                         </div>
                         <Badge className="bg-emerald-500 text-white border-none uppercase text-[8px] font-black px-3 py-1 tracking-widest">{plan.status}</Badge>
                      </div>
                      <CardTitle className="text-3xl font-black text-slate-900 uppercase tracking-tighter leading-none">{plan.name}</CardTitle>
                      <div className="flex items-baseline gap-2 mt-4">
                         <span className="text-4xl font-black text-slate-900">₹{plan.price}</span>
                         <span className="text-xs font-black text-slate-400 uppercase tracking-widest">/ {plan.durationDays} Days</span>
                      </div>
                  </CardHeader>
                  <CardContent className="p-12 space-y-6">
                      <div className="space-y-4">
                          {plan.benefits?.map((b: string, i: number) => (
                              <div key={i} className="flex items-center gap-4 group/item">
                                  <div className="h-6 w-6 rounded-lg bg-emerald-50 text-emerald-500 flex items-center justify-center transition-all group-hover/item:scale-110">
                                      <CheckCircle2 className="h-3.5 w-3.5" />
                                  </div>
                                  <span className="text-xs font-bold text-slate-600 uppercase tracking-tight">{b}</span>
                              </div>
                          ))}
                      </div>
                  </CardContent>
                  <CardFooter className="p-12 pt-0 flex gap-4">
                      <Button variant="ghost" size="icon" onClick={() => handleDelete(plan.id)} className="h-14 w-14 rounded-2xl text-slate-300 hover:bg-red-50 hover:text-red-500 border-2 border-transparent transition-all">
                          <Trash2 className="h-6 w-6" />
                      </Button>
                      <Button className="flex-1 h-14 bg-slate-900 hover:bg-indigo-600 text-white font-black uppercase text-[10px] tracking-widest rounded-2xl transition-all shadow-xl active:scale-95">
                          View Subscriptions <ChevronRight className="ml-2 h-4 w-4" />
                      </Button>
                  </CardFooter>
              </Card>
          ))}
      </div>
    </div>
  );
}

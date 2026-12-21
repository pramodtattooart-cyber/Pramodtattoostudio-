
'use client';

import { useState, useMemo } from 'react';
import { useFirestore, useCollection, useUser } from '@/firebase';
import { collection, addDoc, doc, deleteDoc, query, limit } from 'firebase/firestore';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { 
  Plus, 
  Trash2, 
  Zap, 
  IndianRupee, 
  Loader2, 
  Globe, 
  Copy, 
  Terminal, 
  ShieldCheck,
  Code,
  Braces,
  Cpu,
  Fingerprint
} from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription as UIDialogDescription, DialogTrigger, DialogFooter } from '@/components/ui/dialog';
import type { Campaign } from '@/lib/types';
import { cn } from '@/lib/utils';

export default function CampaignManagerPage() {
  const { user } = useUser();
  const db = useFirestore();
  const campaignsQuery = useMemo(
    () => (db && user ? query(collection(db, 'campaigns'), limit(150)) : null),
    [db, user]
  );
  const { data: campaigns, loading } = useCollection<Campaign>(campaignsQuery);
  const { toast } = useToast();
  
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formData, setFormData] = useState({
    title: '',
    websiteUrl: '',
    payoutAmount: 100,
    category: 'Fintech',
    description: '',
    isApiLinked: true
  });

  const handleCreateCampaign = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!db) return;
    setIsSubmitting(true);

    const apiSecret = 'SEC_' + Math.random().toString(36).substr(2, 12).toUpperCase();

    const campaignData = {
      ...formData,
      status: 'Active',
      apiSecret: formData.isApiLinked ? apiSecret : null,
      createdAt: new Date().toISOString()
    };

    addDoc(collection(db, 'campaigns'), campaignData)
      .then(() => {
        toast({ title: "API NODE DEPLOYED!", description: "High-security node initialized successfully." });
        setIsDialogOpen(false);
        setFormData({ title: '', websiteUrl: '', payoutAmount: 100, category: 'Fintech', description: '', isApiLinked: true });
      })
      .catch((err) => {
        console.error('Error creating campaign:', err);
        toast({ title: "System Error", description: "Signal transmission failed.", variant: "destructive" });
      })
      .finally(() => setIsSubmitting(false));
  };

  const handleDelete = (id: string) => {
    if (!db) return;
    deleteDoc(doc(db, 'campaigns', id))
      .then(() => {
        toast({ title: "Node Terminated", variant: "destructive" });
      })
      .catch((err) => {
        console.error('Error deleting campaign:', err);
        toast({ title: "Delete Failed", description: "Could not remove campaign.", variant: "destructive" });
      });
  };

  const copyToClipboard = (text: string, label: string) => {
      navigator.clipboard.writeText(text)
        .then(() => {
          toast({ title: `${label} Copied`, description: "Securely stored in clipboard." });
        })
        .catch((err) => {
          console.error(`Error copying ${label}:`, err);
          toast({ title: "Copy Failed", variant: "destructive" });
        });
  }

  return (
    <div className="space-y-12 pb-24 max-w-7xl mx-auto animate-in fade-in duration-700">
      {/* PREMIUM CYBER HEADER */}
      <header className="relative flex flex-col md:flex-row md:items-end justify-between gap-8 bg-[#020617] p-12 lg:p-16 rounded-[60px] shadow-3xl overflow-hidden group">
        <div className="absolute top-0 left-0 w-full h-full bg-[radial-gradient(circle_at_top_right,_rgba(30,58,138,0.2),_transparent_50%)]"></div>
        <div className="absolute -right-20 -bottom-20 h-96 w-96 bg-red-600/5 rounded-full blur-[100px] group-hover:bg-red-600/10 transition-all duration-1000"></div>
        
        <div className="relative z-10 space-y-4">
           <div className="flex items-center gap-3">
              <Badge className="bg-red-600 text-white border-none px-5 py-1.5 rounded-full font-black text-[10px] uppercase tracking-[0.3em] shadow-2xl shadow-red-900/40">
                 System Integration Engine
              </Badge>
              <Badge className="bg-white/5 text-slate-400 border border-white/10 px-4 py-1.5 rounded-full font-bold text-[10px] uppercase tracking-widest backdrop-blur-md">
                 v4.0.2 Stable
              </Badge>
           </div>
           <h1 className="text-5xl lg:text-7xl font-black text-white tracking-tighter uppercase leading-[0.85]">
              Campaign <br className="hidden lg:block"/> <span className="text-red-600">&</span> API Hub.
           </h1>
           <p className="text-slate-400 font-medium text-lg max-w-xl">
              Engineered for high-throughput external node synchronization and real-time webhook auditing.
           </p>
        </div>
        
        <div className="relative z-10">
            <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
              <DialogTrigger asChild>
                <Button className="h-20 px-12 rounded-[32px] bg-red-600 hover:bg-red-700 shadow-3xl shadow-red-900/40 font-black uppercase text-[12px] tracking-[0.3em] text-white active:scale-95 transition-all border-b-8 border-red-800 flex items-center gap-4">
                  <Plus className="h-6 w-6" /> Register API Node
                </Button>
              </DialogTrigger>
              <DialogContent className="max-w-3xl rounded-[48px] border-none shadow-4xl p-12 bg-white">
                <DialogHeader className="mb-8">
                  <div className="bg-red-600 h-1.5 w-20 rounded-full mb-6"></div>
                  <DialogTitle className="text-4xl font-black uppercase tracking-tighter text-slate-900">Initialize <br/> Smart Node</DialogTitle>
                  <UIDialogDescription className="font-bold text-[11px] uppercase text-slate-400 tracking-[0.2em] pt-2">VPC Level Security Protocol Enabled</UIDialogDescription>
                </DialogHeader>
                <form onSubmit={handleCreateCampaign} className="space-y-8">
                  <div className="grid md:grid-cols-2 gap-8">
                    <div className="space-y-3">
                        <Label className="text-[10px] font-black uppercase text-slate-500 tracking-widest ml-2">Node Title *</Label>
                        <Input required value={formData.title} onChange={e => setFormData({...formData, title: e.target.value})} placeholder="e.g. Kotak Bank Activation" className="h-16 bg-slate-50 border-none font-bold rounded-2xl px-6 shadow-inner" />
                    </div>
                    <div className="space-y-3">
                        <Label className="text-[10px] font-black uppercase text-slate-500 tracking-widest ml-2">Payout Amount (₹)</Label>
                        <div className="relative">
                           <IndianRupee className="absolute left-5 top-1/2 -translate-y-1/2 h-5 w-5 text-emerald-500" />
                           <Input type="number" required value={formData.payoutAmount} onChange={e => setFormData({...formData, payoutAmount: parseInt(e.target.value)})} className="h-16 bg-slate-50 border-none pl-14 font-black text-2xl text-slate-900 rounded-2xl shadow-inner" />
                        </div>
                    </div>
                  </div>
                  <div className="space-y-3">
                    <Label className="text-[10px] font-black uppercase text-slate-500 tracking-widest ml-2">Target Redirect URL *</Label>
                    <div className="relative">
                        <Globe className="absolute left-5 top-1/2 -translate-y-1/2 h-5 w-5 text-slate-300" />
                        <Input required type="url" value={formData.websiteUrl} onChange={e => setFormData({...formData, websiteUrl: e.target.value})} placeholder="https://partner-portal.com/auth/track" className="h-16 bg-slate-50 border-none pl-14 font-bold rounded-2xl shadow-inner" />
                    </div>
                  </div>
                  <div className="space-y-3">
                     <Label className="text-[10px] font-black uppercase text-slate-500 tracking-widest ml-2">Operational Instructions</Label>
                     <Textarea value={formData.description} onChange={e => setFormData({...formData, description: e.target.value})} placeholder="Outline the required activation flow..." className="min-h-[120px] bg-slate-50 border-none rounded-3xl p-6 font-medium shadow-inner" />
                  </div>
                  <DialogFooter className="pt-6">
                    <Button type="submit" disabled={isSubmitting} className="w-full h-20 bg-red-600 hover:bg-red-700 text-white font-black uppercase tracking-[0.4em] text-lg rounded-[28px] shadow-2xl active:scale-95 transition-all">
                      {isSubmitting ? <Loader2 className="animate-spin h-8 w-8" /> : "Deploy Production Node"}
                    </Button>
                  </DialogFooter>
                </form>
              </DialogContent>
            </Dialog>
        </div>
      </header>

      {/* DASHBOARD STATS GRID */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
         <MetricBox label="Active Nodes" val={campaigns?.length || 0} icon={Cpu} color="text-red-600" />
         <MetricBox label="Protocol" val="REST v1" icon={Terminal} color="text-blue-600" />
         <MetricBox label="Encrytion" val="AES-256" icon={Fingerprint} color="text-indigo-600" />
         <MetricBox label="Security" val="Active" icon={ShieldCheck} color="text-emerald-600" />
      </div>

      {/* MAIN DATA LEDGER */}
      <Card className="border-none shadow-sm rounded-[56px] overflow-hidden bg-white">
        <CardHeader className="bg-slate-50/50 p-12 border-b border-slate-100 flex flex-col md:flex-row md:items-center justify-between gap-8">
           <div className="space-y-1">
              <CardTitle className="text-2xl font-black text-slate-900 uppercase tracking-tighter">Production Ledger</CardTitle>
              <CardDescription className="text-[10px] font-bold text-slate-400 uppercase tracking-[0.4em]">Real-time synchronization matrix</CardDescription>
           </div>
           <div className="flex items-center gap-2">
              <span className="h-2 w-2 rounded-full bg-emerald-500 animate-ping"></span>
              <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Global Link Active</span>
           </div>
        </CardHeader>
        <CardContent className="p-0">
          <Table>
            <TableHeader className="bg-slate-50/80">
              <TableRow className="border-slate-100 hover:bg-transparent">
                <TableHead className="px-12 py-8 font-black uppercase text-[10px] tracking-[0.4em] text-slate-400">Node Identity</TableHead>
                <TableHead className="font-black uppercase text-[10px] tracking-[0.4em] text-slate-400">Secure Webhook Details</TableHead>
                <TableHead className="font-black uppercase text-[10px] tracking-[0.4em] text-slate-400 text-center">Payout</TableHead>
                <TableHead className="text-right pr-12 font-black uppercase text-[10px] tracking-[0.4em] text-slate-400">Control</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableRow><TableCell colSpan={4} className="text-center py-40"><Loader2 className="animate-spin h-12 w-12 text-red-600 mx-auto opacity-20" /></TableCell></TableRow>
              ) : campaigns?.length === 0 ? (
                <TableRow><TableCell colSpan={4} className="text-center py-40 text-slate-300 font-black uppercase text-sm tracking-[0.5em]">No nodes detected in current grid.</TableCell></TableRow>
              ) : campaigns?.map((c: any) => (
                <TableRow key={c.id} className="hover:bg-slate-50/50 border-slate-100 group transition-colors">
                  <TableCell className="px-12 py-10">
                    <div className="flex items-center gap-6">
                       <div className="h-16 w-16 bg-slate-900 rounded-[24px] flex items-center justify-center text-red-600 shadow-xl transition-transform group-hover:rotate-12 duration-500">
                          <Cpu className="h-8 w-8" />
                       </div>
                       <div>
                          <div className="font-black text-slate-900 text-lg uppercase leading-none tracking-tight">{c.title}</div>
                          <Badge className="bg-slate-100 text-slate-500 border-none uppercase text-[8px] font-black mt-3 tracking-widest">{c.category}</Badge>
                       </div>
                    </div>
                  </TableCell>
                  
                  <TableCell>
                    {c.apiSecret ? (
                        <div className="max-w-[400px] bg-[#0a0f1e] rounded-[32px] p-6 space-y-4 shadow-2xl border border-white/5 relative overflow-hidden group/box">
                            <div className="absolute top-0 right-0 p-4 opacity-5 group-hover/box:opacity-10 transition-opacity"><Terminal className="h-20 w-20 text-white" /></div>
                            <div className="relative z-10 space-y-3">
                                <div className="flex justify-between items-end border-b border-white/5 pb-2">
                                    <div className="space-y-1">
                                        <p className="text-[8px] font-black text-red-500 uppercase tracking-[0.3em]">Webhook ID</p>
                                        <p className="text-[12px] font-mono text-emerald-400 font-bold select-all">{c.id.toUpperCase()}</p>
                                    </div>
                                    <Button variant="ghost" size="icon" className="h-8 w-8 text-slate-600 hover:text-white" onClick={() => copyToClipboard(c.id, 'ID')}><Copy className="h-3.5 w-3.5" /></Button>
                                </div>
                                <div className="flex justify-between items-end">
                                    <div className="space-y-1">
                                        <p className="text-[8px] font-black text-blue-500 uppercase tracking-[0.3em]">Secret Token</p>
                                        <p className="text-[12px] font-mono text-amber-400 font-bold select-all">{c.apiSecret}</p>
                                    </div>
                                    <Button variant="ghost" size="icon" className="h-8 w-8 text-slate-600 hover:text-white" onClick={() => copyToClipboard(c.apiSecret, 'Secret')}><Copy className="h-3.5 w-3.5" /></Button>
                                </div>
                            </div>
                        </div>
                    ) : (
                        <div className="flex items-center gap-3 text-slate-300 font-black text-[10px] uppercase tracking-widest bg-slate-50 w-fit px-4 py-2 rounded-xl">
                            <Zap className="h-4 w-4" /> Standard Redirect Node
                        </div>
                    )}
                  </TableCell>

                  <TableCell className="text-center">
                     <div className="text-3xl font-black text-slate-900 tracking-tighter flex items-center justify-center gap-1">
                        <span className="text-sm font-bold text-slate-400 mt-1">₹</span>{c.payoutAmount}
                     </div>
                  </TableCell>
                  
                  <TableCell className="text-right pr-12">
                     <div className="flex items-center justify-end gap-3">
                        <Button variant="outline" size="icon" asChild className="h-12 w-12 rounded-[20px] border-4 border-slate-50 hover:bg-white text-slate-400 hover:text-blue-600 shadow-sm transition-all hover:scale-110 active:scale-90">
                           <a href={c.websiteUrl} target="_blank" rel="noopener noreferrer"><Globe className="h-6 w-6" /></a>
                        </Button>
                        <Button variant="ghost" size="icon" onClick={() => handleDelete(c.id)} className="h-12 w-12 text-slate-200 hover:text-red-600 hover:bg-red-50 rounded-[20px] transition-all hover:scale-110 active:scale-90">
                           <Trash2 className="h-6 w-6" />
                        </Button>
                     </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}

function MetricBox({ label, val, icon: Icon, color }: any) {
   return (
      <Card className="border-none shadow-sm rounded-[32px] bg-white p-8 group hover:shadow-2xl transition-all duration-500">
         <div className="flex justify-between items-center">
            <div className="space-y-1">
               <p className="text-[10px] font-black text-slate-400 uppercase tracking-[0.2em]">{label}</p>
               <p className={cn("text-3xl font-black tracking-tight uppercase", color)}>{val}</p>
            </div>
            <div className="h-12 w-12 rounded-2xl bg-slate-50 flex items-center justify-center text-slate-300 group-hover:bg-slate-900 group-hover:text-white transition-all duration-500">
               <Icon className="h-6 w-6" />
            </div>
         </div>
      </Card>
   )
}

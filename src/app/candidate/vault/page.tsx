
'use client';

import { useState, useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { 
  Lock, 
  ShieldCheck, 
  ShieldAlert, 
  FileText, 
  Eye, 
  Download, 
  Loader2, 
  CheckCircle2, 
  XCircle,
  Clock,
  Zap,
  Fingerprint,
  Diamond,
  Smartphone
} from 'lucide-react';
import { useUser, useFirestore, useDoc } from '@/firebase';
import { doc } from 'firebase/firestore';
import { cn } from '@/lib/utils';
import Image from 'next/image';

export default function AuditVaultPage() {
  const { user } = useUser();
  const db = useFirestore();
  const { data: profile, loading } = useDoc<any>(db && user ? doc(db, 'candidates', user.uid) : null);

  const [isClient, setIsClient] = useState(false);
  useEffect(() => setIsClient(true), []);

  if (!isClient || loading) return <div className="flex items-center justify-center h-96"><Loader2 className="animate-spin h-10 w-10 text-blue-600" /></div>;

  return (
    <div className="space-y-12 pb-20 max-w-7xl mx-auto animate-in fade-in duration-700">
      <header className="flex flex-col md:flex-row md:items-end justify-between gap-8">
        <div className="space-y-2">
           <Badge className="bg-red-600 text-white border-none px-4 py-1 rounded-full font-black text-[10px] uppercase tracking-widest shadow-xl">Secure Storage Node</Badge>
           <h1 className="text-5xl font-black text-slate-900 tracking-tighter uppercase leading-[0.9]">COMPLIANCE <br/> VAULT.</h1>
           <p className="text-slate-500 font-medium text-lg mt-2">Manage your sequestered identification nodes and verification artifacts.</p>
        </div>
        <Card className="p-8 rounded-[48px] border-none shadow-sm bg-white flex items-center gap-8 group hover:scale-105 transition-transform duration-500">
             <div className="text-right">
                <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Global Status</p>
                <p className={cn(
                    "text-2xl font-black uppercase",
                    profile?.kycStatus === 'Verified' ? "text-emerald-600" : "text-amber-600"
                )}>{profile?.kycStatus || 'In Process'}</p>
             </div>
             <div className={cn(
                "h-16 w-16 rounded-[24px] flex items-center justify-center shadow-lg transition-transform group-hover:rotate-12",
                profile?.kycStatus === 'Verified' ? "bg-emerald-100 text-emerald-700" : "bg-amber-100 text-amber-700"
             )}>
                <Fingerprint className="h-8 w-8" />
             </div>
        </Card>
      </header>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
         {/* VAULT STATS */}
         <div className="lg:col-span-4 space-y-8">
            <Card className="border-none shadow-2xl rounded-[56px] bg-[#0a0f1e] text-white p-12 relative overflow-hidden group">
               <div className="relative z-10 space-y-8">
                  <div className="bg-indigo-600/20 w-fit p-5 rounded-3xl border border-indigo-500/20 shadow-xl">
                      <Lock className="h-10 w-10 text-indigo-400 animate-pulse" />
                  </div>
                  <h3 className="text-3xl font-black uppercase tracking-tight leading-none">Encrypted <br/> Ledger.</h3>
                  <p className="text-slate-400 text-sm font-medium leading-relaxed uppercase tracking-tighter">
                     Artifacts are stored using AES-256 GCM node encryption. Access is restricted to master administrative signals only.
                  </p>
               </div>
               <Diamond className="absolute -right-16 -bottom-16 h-72 w-72 opacity-5 text-white rotate-12 transition-transform group-hover:scale-110 duration-1000" />
            </Card>

            <div className="p-10 bg-slate-50 border-4 border-white rounded-[56px] shadow-inner space-y-8">
               <div className="flex items-center gap-4">
                  <ShieldCheck className="h-6 w-6 text-emerald-600" />
                  <p className="text-[10px] font-black uppercase text-slate-900 tracking-widest">Audit Nodes</p>
               </div>
               <div className="space-y-4">
                  <AuditLine label="IDENTIFIERS" val="3 Nodes" done={!!profile?.aadharFrontUrl} />
                  <AuditLine label="FINANCE NODE" val="Bank verified" done={!!profile?.accountNumber} />
                  <AuditLine label="SELFIE SIGNAL" val="Verified" done={!!profile?.selfieUrl} />
               </div>
            </div>
         </div>

         {/* ARTIFACT LIST */}
         <div className="lg:col-span-8 space-y-10">
            <Card className="border-none shadow-sm rounded-[64px] bg-white overflow-hidden">
               <CardHeader className="p-12 border-b border-slate-50 bg-slate-50/50 flex flex-row items-center justify-between">
                  <CardTitle className="text-2xl font-black text-slate-900 uppercase">Sequestered Artifacts</CardTitle>
                  <Button variant="outline" className="h-12 px-6 rounded-2xl border-4 font-black text-[10px] uppercase tracking-widest bg-white">
                     <Download className="mr-2 h-4 w-4" /> Download Archive
                  </Button>
               </CardHeader>
               <CardContent className="p-0">
                  <div className="divide-y divide-slate-100">
                     <ArtifactRow label="Aadhar Master Node" type="Primary ID" url={profile?.aadharFrontUrl} status={profile?.kycStatus} />
                     <ArtifactRow label="PAN Registry Artifact" type="Tax ID" url={profile?.panUrl} status={profile?.kycStatus} />
                     <ArtifactRow label="Selfie Identity Node" type="Biometric" url={profile?.selfieUrl} status={profile?.kycStatus} />
                     <ArtifactRow label="Bank Passbook Node" type="Financial" url={profile?.certificateUrl} status="Optional" />
                  </div>
               </CardContent>
            </Card>

            <div className="p-10 bg-indigo-50 border-4 border-white rounded-[48px] shadow-sm flex items-start gap-8">
               <ShieldAlert className="h-12 w-12 text-indigo-600 shrink-0" />
               <div className="space-y-2">
                  <h4 className="text-xl font-black uppercase tracking-tight">VPC Protection Active</h4>
                  <p className="text-sm font-medium text-slate-500 leading-relaxed uppercase tracking-tighter opacity-80">
                     Your documents are never publicly indexed. Access nodes generate a signed URL token valid for only 60 seconds per audit.
                  </p>
               </div>
            </div>
         </div>
      </div>
    </div>
  );
}

function ArtifactRow({ label, type, url, status }: any) {
    return (
        <div className="p-10 flex items-center justify-between hover:bg-slate-50/50 transition-all duration-300 group">
            <div className="flex items-center gap-8">
                <div className="h-16 w-16 rounded-[24px] bg-white border-4 border-slate-50 flex items-center justify-center text-slate-200 shadow-sm transition-transform group-hover:rotate-12 group-hover:text-indigo-600">
                    <FileText className="h-8 w-8" />
                </div>
                <div>
                   <div className="flex items-center gap-3">
                      <p className="text-lg font-black text-slate-900 uppercase tracking-tight">{label}</p>
                      <Badge className={cn(
                          "rounded-full px-3 py-1 font-black text-[8px] uppercase tracking-widest border-none shadow-sm",
                          status === 'Verified' ? "bg-emerald-100 text-emerald-700" : "bg-amber-100 text-amber-700"
                      )}>{status}</Badge>
                   </div>
                   <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mt-1">{type}</p>
                </div>
            </div>
            <div className="flex gap-3">
               <Button disabled={!url} variant="outline" className="h-14 w-14 p-0 rounded-2xl border-4 bg-white hover:bg-indigo-50 text-slate-300 hover:text-indigo-600 transition-all">
                  <Eye className="h-6 w-6" />
               </Button>
            </div>
        </div>
    )
}

function AuditLine({ label, val, done }: any) {
    return (
        <div className="flex justify-between items-center group">
            <div className="flex items-center gap-3">
                <div className={cn("h-2 w-2 rounded-full", done ? "bg-emerald-500 shadow-emerald-500/50 shadow-[0_0_8px]" : "bg-slate-300")} />
                <span className="text-[10px] font-black text-slate-500 uppercase tracking-widest">{label}</span>
            </div>
            <span className="text-[11px] font-bold text-slate-900 uppercase">{val}</span>
        </div>
    )
}

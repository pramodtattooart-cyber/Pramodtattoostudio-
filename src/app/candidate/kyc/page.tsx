
'use client';

import { useState, useEffect, useRef } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { 
  ShieldCheck, 
  Upload, 
  Landmark, 
  CheckCircle2, 
  Camera,
  FileText,
  Loader2,
  Clock,
  ChevronRight,
  Zap,
  Lock,
  ArrowUpRight
} from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import Image from 'next/image';
import { useUser, useFirestore, useStorage, useDoc } from '@/firebase';
import { doc, setDoc } from 'firebase/firestore';
import { uploadMediaFile } from '@/lib/upload-media';
import { cn } from '@/lib/utils';

export default function KycVerificationPage() {
  const { user } = useUser();
  const db = useFirestore();
  const storage = useStorage();
  const { toast } = useToast();
  
  const { data: profile, loading: profileLoading } = useDoc<any>(db && user ? doc(db, 'candidates', user.uid) : null);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isUploading, setIsUploading] = useState<string | null>(null);

  const [formData, setFormData] = useState({
    aadharNumber: '',
    panNumber: '',
    bankName: '',
    accountNumber: '',
    ifscCode: '',
  });

  useEffect(() => {
    if (profile) {
      setFormData({
        aadharNumber: profile.aadharNumber || '',
        panNumber: profile.panNumber || '',
        bankName: profile.bankName || '',
        accountNumber: profile.accountNumber || '',
        ifscCode: profile.ifscCode || '',
      });
    }
  }, [profile]);

  const handleFileUpload = async (file: File, fieldName: string) => {
    if (!user || !db) return;

    setIsUploading(fieldName);
    try {
      const downloadUrl = await uploadMediaFile(
        storage,
        `kyc/${user.uid}/${fieldName}.jpg`,
        file,
        { maxDimension: 600, quality: 0.65 }
      );
      await setDoc(doc(db, 'candidates', user.uid), { 
        [fieldName]: downloadUrl,
        updatedAt: new Date().toISOString()
      }, { merge: true });
      
      toast({ title: "Document Uploaded!", description: "KYC document saved to your verification profile." });
    } catch (error) {
      console.error('KYC document upload error:', error);
      toast({
        title: "Upload Error",
        description: error instanceof Error ? error.message : "Could not upload document.",
        variant: "destructive",
      });
    } finally {
      setIsUploading(null);
    }
  };

  const handleFinalSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !db) return;
    
    if (!profile?.aadharFrontUrl || !profile?.panUrl || !profile?.selfieUrl) {
        toast({ title: "Review Blocked", description: "Mandatory identity nodes missing.", variant: "destructive" });
        return;
    }

    setIsSubmitting(true);
    const updateData = {
      ...formData,
      kycStatus: 'Pending',
      kycSubmittedAt: new Date().toISOString()
    };

    try {
      await setDoc(doc(db, 'candidates', user.uid), updateData, { merge: true });
      toast({ title: "KYC In Audit!", description: "Compliance node is reviewing your identity." });
    } catch (error) {
      console.error('KYC submission error:', error);
      toast({ title: "Submission Failed", variant: "destructive" });
    } finally {
      setIsSubmitting(false);
    }
  };

  if (profileLoading) return <div className="flex flex-col items-center justify-center h-96 gap-4"><Loader2 className="animate-spin h-12 w-12 text-blue-600" /><p className="text-[10px] font-black uppercase tracking-widest text-slate-400">Loading Secure Vault...</p></div>;

  return (
    <div className="space-y-12 max-w-7xl mx-auto pb-12 animate-in fade-in duration-700">
      <header className="flex flex-col md:flex-row md:items-center justify-between gap-8 bg-white p-10 rounded-[48px] shadow-sm border border-slate-100">
        <div className="space-y-2">
           <Badge className="bg-indigo-600 text-white border-none px-4 py-1 rounded-full font-black text-[10px] uppercase tracking-widest shadow-xl shadow-indigo-600/20">Security Protocol 3.0</Badge>
           <h2 className="text-5xl font-black text-slate-900 tracking-tighter uppercase leading-[0.9]">KYC <br/> Verification.</h2>
           <p className="text-slate-500 font-medium text-lg mt-2">Submit encrypted documents to unlock financial nodes.</p>
        </div>
        <Card className="p-8 rounded-[32px] border-4 border-slate-50 bg-white flex items-center gap-6 group hover:scale-105 transition-transform">
             <div className="text-right">
                <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Vault Status</p>
                <p className={cn(
                    "text-xl font-black uppercase tracking-tight",
                    profile?.kycStatus === 'Verified' ? "text-emerald-600" :
                    profile?.kycStatus === 'Pending' ? "text-amber-600" : "text-slate-400"
                )}>{profile?.kycStatus || 'Not Started'}</p>
             </div>
             <div className={cn(
                "h-14 w-14 rounded-2xl flex items-center justify-center shadow-lg transition-transform group-hover:rotate-12",
                profile?.kycStatus === 'Verified' ? "bg-emerald-100 text-emerald-600" : "bg-slate-50 text-slate-300"
             )}>
                <ShieldCheck className="h-7 w-7" />
             </div>
        </Card>
      </header>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-10">
        <div className="lg:col-span-4 space-y-8">
           <Card className="box-3d-emerald rounded-[40px] text-slate-900 p-10 relative overflow-hidden group">
              <div className="relative z-10 space-y-6">
                  <div className="bg-gradient-to-br from-emerald-500 to-teal-600 w-fit p-4 rounded-3xl border-2 border-white shadow-lg">
                      <Lock className="h-9 w-9 text-white animate-pulse" />
                  </div>
                  <h3 className="text-3xl font-black uppercase tracking-tight leading-none text-emerald-950">Encrypted <br/> Cloud Vault</h3>
                  <p className="text-slate-700 text-sm font-bold leading-relaxed uppercase tracking-tighter">
                     All KYC documents are privately protected in Google Cloud Storage with strict Owner &amp; Admin-only security rules.
                  </p>
              </div>
              <ShieldCheck className="absolute -right-12 -bottom-12 h-64 w-64 text-emerald-500/15 rotate-12 transition-transform group-hover:scale-110 duration-1000" />
           </Card>

           <div className="p-10 bg-indigo-50 border-4 border-white rounded-[56px] shadow-inner space-y-6">
               <div className="flex items-center gap-3">
                   <Zap className="h-5 w-5 text-indigo-600" />
                   <p className="text-[10px] font-black uppercase text-indigo-900 tracking-[0.2em]">Verification Speed</p>
               </div>
               <p className="text-sm font-bold text-slate-700 leading-relaxed uppercase tracking-tighter">
                  Verified partners get <span className="text-indigo-600">Priority Task Allocation</span> and instant wallet withdrawals.
               </p>
           </div>
        </div>

        <div className="lg:col-span-8 space-y-10">
           <form onSubmit={handleFinalSubmit} className="space-y-10">
              <Card className="border-none shadow-sm rounded-[64px] bg-white overflow-hidden">
                 <CardHeader className="bg-slate-50/50 p-12 border-b border-slate-100">
                    <CardTitle className="text-2xl font-black text-slate-900 uppercase tracking-tight">Identity Matrix</CardTitle>
                 </CardHeader>
                 <CardContent className="p-12 space-y-12">
                    <div className="grid md:grid-cols-2 gap-10">
                       <div className="space-y-3">
                          <Label className="text-[10px] font-black uppercase tracking-widest text-slate-400 ml-2">Aadhar Identifier</Label>
                          <Input value={formData.aadharNumber} onChange={e => setFormData({...formData, aadharNumber: e.target.value})} placeholder="XXXX XXXX XXXX" className="h-16 bg-slate-50 border-none font-black text-xl rounded-3xl px-8 shadow-inner tracking-widest" />
                       </div>
                       <div className="space-y-3">
                          <Label className="text-[10px] font-black uppercase tracking-widest text-slate-400 ml-2">PAN Registry Node</Label>
                          <Input value={formData.panNumber} onChange={e => setFormData({...formData, panNumber: e.target.value.toUpperCase()})} placeholder="ABCDE1234F" className="h-16 bg-slate-50 border-none font-black text-xl rounded-3xl px-8 shadow-inner uppercase tracking-widest" />
                       </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-8">
                       <Uploader label="Aadhar Front" url={profile?.aadharFrontUrl} uploading={isUploading === 'aadharFrontUrl'} onUpload={file => handleFileUpload(file, 'aadharFrontUrl')} />
                       <Uploader label="Aadhar Back" url={profile?.aadharBackUrl} uploading={isUploading === 'aadharBackUrl'} onUpload={file => handleFileUpload(file, 'aadharBackUrl')} />
                       <Uploader label="PAN Card" url={profile?.panUrl} uploading={isUploading === 'panUrl'} onUpload={file => handleFileUpload(file, 'panUrl')} />
                    </div>
                 </CardContent>
              </Card>

              <Card className="border-none shadow-sm rounded-[64px] bg-white overflow-hidden">
                 <CardHeader className="bg-slate-50/50 p-12 border-b border-slate-100 flex flex-row items-center gap-6">
                    <div className="bg-white p-4 rounded-2xl shadow-sm text-emerald-600"><Landmark className="h-6 w-6" /></div>
                    <CardTitle className="text-2xl font-black text-slate-900 uppercase tracking-tight">Payout Node (Bank)</CardTitle>
                 </CardHeader>
                 <CardContent className="p-12 space-y-8">
                    <div className="grid md:grid-cols-2 gap-10">
                        <div className="space-y-3">
                           <Label className="text-[10px] font-black uppercase tracking-widest text-slate-400 ml-2">Bank Nomenclature</Label>
                           <Input value={formData.bankName} onChange={e => setFormData({...formData, bankName: e.target.value})} placeholder="e.g. HDFC Bank, SBI" className="h-16 bg-slate-50 border-none font-bold rounded-3xl px-8" />
                        </div>
                        <div className="space-y-3">
                           <Label className="text-[10px] font-black uppercase tracking-widest text-slate-400 ml-2">IFSC Routing Code</Label>
                           <Input value={formData.ifscCode} onChange={e => setFormData({...formData, ifscCode: e.target.value.toUpperCase()})} placeholder="HDFC0001234" className="h-16 bg-slate-50 border-none font-black rounded-3xl px-8 uppercase" />
                        </div>
                    </div>
                    <div className="space-y-3">
                       <Label className="text-[10px] font-black uppercase tracking-widest text-slate-400 ml-2">Primary Account Node</Label>
                       <Input value={formData.accountNumber} onChange={e => setFormData({...formData, accountNumber: e.target.value})} placeholder="Account Number" className="h-16 bg-slate-50 border-none font-black text-xl rounded-3xl px-8 shadow-inner tracking-widest" />
                    </div>
                 </CardContent>
              </Card>

              <Button 
                disabled={isSubmitting || profile?.kycStatus === 'Pending' || profile?.kycStatus === 'Verified'} 
                className={cn(
                    "w-full h-24 font-black uppercase tracking-[0.4em] text-2xl rounded-[40px] shadow-3xl transition-all active:scale-95",
                    profile?.kycStatus === 'Verified' ? "bg-emerald-100 text-emerald-600" : "bg-indigo-600 hover:bg-indigo-700 text-white"
                )}
              >
                 {isSubmitting ? <Loader2 className="animate-spin h-10 w-10" /> : profile?.kycStatus === 'Verified' ? "Verification Active" : "Initiate Audit Signal"}
              </Button>
           </form>
        </div>
      </div>
    </div>
  );
}

function Uploader({ label, url, uploading, onUpload }: any) {
    const inputRef = useRef<HTMLInputElement>(null);
    return (
        <div 
          className="relative aspect-square bg-slate-50 border-4 border-dashed border-slate-100 rounded-[40px] flex flex-col items-center justify-center cursor-pointer hover:bg-indigo-50/50 hover:border-indigo-200 transition-all overflow-hidden group shadow-inner" 
          onClick={() => !uploading && inputRef.current?.click()}
        >
            {url ? (
                <>
                    <Image src={url} alt={label} fill className="object-cover" unoptimized />
                    <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex flex-col items-center justify-center gap-2">
                        <Camera className="h-8 w-8 text-white" />
                        <p className="text-white font-black uppercase text-[8px] tracking-widest">Update File</p>
                    </div>
                </>
            ) : uploading ? (
                <div className="text-center space-y-4">
                    <Loader2 className="animate-spin h-10 w-10 text-indigo-600 mx-auto" />
                    <p className="text-[10px] font-black uppercase text-indigo-600 tracking-widest">Saving...</p>
                </div>
            ) : (
                <div className="text-center space-y-4">
                    <div className="h-12 w-12 bg-white rounded-2xl flex items-center justify-center mx-auto shadow-sm group-hover:scale-110 transition-transform">
                        <Upload className="h-6 w-6 text-slate-200 group-hover:text-indigo-600" />
                    </div>
                    <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">{label}</p>
                </div>
            )}
            <input type="file" ref={inputRef} className="hidden" onChange={e => e.target.files?.[0] && onUpload(e.target.files[0])} accept="image/*" />
        </div>
    )
}

'use client';

import { useState, useRef, useEffect } from 'react';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { 
  Briefcase, 
  IndianRupee, 
  ImageIcon, 
  Plus, 
  Upload, 
  ChevronRight, 
  Loader2, 
  ShieldCheck,
  CheckCircle2,
  Sparkles,
  Award,
  Diamond,
  Copy,
  MapPin,
  Users,
  Link2,
  ExternalLink
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { useUser, useFirestore, useStorage } from '@/firebase';
import { doc, setDoc } from 'firebase/firestore';
import { uploadMediaFile } from '@/lib/upload-media';
import { useToast } from '@/hooks/use-toast';
import { errorEmitter } from '@/firebase/error-emitter';
import { FirestorePermissionError } from '@/firebase/errors';
import Image from 'next/image';
import { QRCodeSVG } from 'qrcode.react';
import { cn } from '@/lib/utils';
import Link from 'next/link';

const STEPS = [
  { id: 1, name: 'Company & Post', sub: 'Step 1/6', icon: Briefcase, color: 'bg-sky-500' },
  { id: 2, name: 'Salary & Fees', sub: 'Step 2/6', icon: IndianRupee, color: 'bg-pink-500' },
  { id: 3, name: 'Earning Structure', sub: 'Step 3/6', icon: Sparkles, color: 'bg-indigo-500' },
  { id: 4, name: 'Media Studio', sub: 'Step 4/6', icon: ImageIcon, color: 'bg-blue-400' },
  { id: 5, name: 'Requirements', sub: 'Step 5/6', icon: ShieldCheck, color: 'bg-pink-400' },
  { id: 6, name: 'Final Skills', sub: 'Step 6/6', icon: Award, color: 'bg-emerald-500' },
];

const DEFAULT_FORM_VALUES = {
  title: 'Senior Retail Vendor Onboarding Partner',
  companyName: 'DukaanGo Merchant Network',
  category: 'Direct Sales',
  jobType: 'Full-Time Field Partner',
  vacancies: 150,
  location: 'Mumbai, Pune & Delhi NCR',
  qualification: '12th Pass / Higher Secondary',
  experience: '0–1 Year (Freshers Welcome)',
  skills: 'Field Sales, Merchant KYC, QR & POS Setup, Digital Billing Demo',
  description: 'Visit local retail shops, explain DukaanGo digital catalog & billing benefits, complete merchant KYC registration on our partner portal, and activate their store QR.',
  responsibilities: 'Onboard 5+ shops daily, complete digital KYC, setup store QR codes, provide billing software demo.',
  salaryFixed: 12000,
  salaryMin: 18000,
  salaryMax: 35000,
  salaryPeriod: 'Monthly',
  earningsType: 'Fixed + Commission',
  perRegCommission: 250,
  payoutCycle: 'Instant Same-Day UPI',
  milestoneBonus: '₹2,500 Extra on 15 Vendors/wk',
  recurringShare: '10% Lifetime Renewal Cut',
  bannerHeadline: 'HIRING NOW • EARN UP TO ₹35,000/MONTH',
  bannerTheme: 'from-indigo-950 via-sky-600 to-pink-600',
  photoUrl: 'https://picsum.photos/seed/jobposter/600/800',
  videoUrl: 'https://youtu.be/dukaango-vendor-onboarding-hd',
  trainingTitle: 'Module 1: Complete Shop KYC, QR Activation & Billing Demo',
  docsReq: 'Aadhaar, PAN, Bank UPI & Android Phone',
  trainingFee: 0,
  status: 'Published'
};

function generateShortJobCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return code;
}

export default function AdminJobStudio() {
  const { user } = useUser();
  const db = useFirestore();
  const storage = useStorage();
  const { toast } = useToast();
  
  const [currentStep, setCurrentStep] = useState(1);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isUploadingMedia, setIsUploadingMedia] = useState(false);
  const [activeJobId, setActiveJobId] = useState<string>('');
  const [publishedLink, setPublishedLink] = useState<string | null>(null);

  const [formValues, setFormValues] = useState<any>(DEFAULT_FORM_VALUES);

  useEffect(() => {
    if (!activeJobId) {
      setActiveJobId(generateShortJobCode());
    }
  }, [activeJobId]);

  const handleInputChange = (key: string, value: any) => {
    setFormValues((prev: any) => ({ ...prev, [key]: value }));
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>, fieldName: string) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsUploadingMedia(true);
    try {
      const downloadUrl = await uploadMediaFile(
        storage,
        `job-assets/${activeJobId || 'draft'}/${fieldName}_${Date.now()}.jpg`,
        file,
        { maxDimension: 1000, quality: 0.72 }
      );
      handleInputChange(fieldName, downloadUrl);
      toast({ title: "Asset Uploaded!", description: "Synchronized with live job poster preview." });
    } catch (err) {
      console.error('Job media upload error:', err);
      toast({
        title: "Upload Fault",
        description: err instanceof Error ? err.message : "Could not process the selected image.",
        variant: "destructive",
      });
    } finally {
      setIsUploadingMedia(false);
      e.target.value = '';
    }
  };

  const handlePublish = async () => {
    if (!db || !user) return;
    setIsSubmitting(true);

    const shortCode = activeJobId || generateShortJobCode();
    const jobData = {
      ...formValues,
      id: shortCode,
      shortCode,
      posterUrl: formValues.photoUrl || '',
      bannerUrl: formValues.bannerUrl || formValues.photoUrl || '',
      status: 'Published',
      createdAt: new Date().toISOString(),
      adminUid: user.uid
    };

    const docRef = doc(db, 'jobs', shortCode);
    setDoc(docRef, jobData)
      .then(() => {
        const shortLink = `${window.location.origin}/j/${shortCode}`;
        setPublishedLink(shortLink);
        setIsSubmitting(false);
        toast({ title: "Signal Broadcasted!", description: `Short Apply Link ready: /j/${shortCode}` });
      })
      .catch((err) => {
        console.error('Job publish error:', err);
        setIsSubmitting(false);
        const permissionError = new FirestorePermissionError({ path: docRef.path, operation: 'write', requestResourceData: jobData });
        errorEmitter.emit('permission-error', permissionError);
      });
  };

  return (
    <div className="max-w-7xl mx-auto space-y-6 sm:space-y-8 lg:space-y-12 pb-16 animate-in fade-in duration-1000">
      <div className="p-4 sm:p-5 bg-amber-100 border-2 border-amber-300 rounded-2xl sm:rounded-[32px] text-amber-900 font-black uppercase text-[11px] sm:text-xs tracking-wider sm:tracking-widest text-center shadow-sm">
        yaha se ak dami job post karo chek karne ke liy
      </div>

      <header className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 sm:gap-6 border-b-2 border-sky-100 pb-6 sm:pb-8">
        <div className="space-y-3">
           <Badge className="bg-pink-100 text-pink-600 border-pink-200 px-3 sm:px-4 py-1 rounded-full font-black text-[9px] sm:text-[10px] uppercase tracking-[0.25em] sm:tracking-[0.4em] shadow-sm">
              ENTERPRISE JOB & BANNER STUDIO
           </Badge>
           <h1 className="text-3xl sm:text-4xl lg:text-6xl font-black text-indigo-950 tracking-tighter uppercase leading-[0.9]">Post New Job <br/> <span className="text-sky-600">& Publish Banner.</span></h1>
           <p className="text-slate-500 font-medium text-sm sm:text-base lg:text-lg max-w-2xl">Publish professional job nodes with integrated media assets and earning structures.</p>
        </div>
      </header>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-10 items-start">
        <div className="lg:col-span-3 flex lg:flex-col gap-3 overflow-x-auto pb-2 lg:pb-0 scrollbar-hide lg:sticky lg:top-6">
           {STEPS.map((s) => (
               <div 
                 key={s.id}
                 className={cn(
                    "shrink-0 min-w-[175px] sm:min-w-[200px] lg:min-w-0 p-3.5 sm:p-4 lg:p-5 rounded-2xl lg:rounded-[28px] flex items-center gap-3.5 lg:gap-5 cursor-pointer border-l-[6px] lg:border-l-[10px] bg-white shadow-sm transition-all",
                    currentStep === s.id ? "border-l-indigo-600 lg:scale-[1.02] shadow-lg bg-slate-50" : "border-l-transparent opacity-70"
                 )}
                 onClick={() => !publishedLink && setCurrentStep(s.id)}
               >
                  <div className={cn("h-10 w-10 lg:h-11 lg:w-11 rounded-xl lg:rounded-2xl flex items-center justify-center text-white shadow-md shrink-0 transition-transform", s.color, currentStep === s.id && "rotate-6")}>
                    <s.icon className="h-5 w-5" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-[9px] font-black uppercase text-slate-400 tracking-widest">{s.sub}</p>
                    <p className={cn("text-xs font-black uppercase tracking-tight mt-0.5 truncate", currentStep === s.id ? "text-indigo-600" : "text-indigo-950")}>{s.name}</p>
                  </div>
               </div>
           ))}
        </div>

        <div className="lg:col-span-9 space-y-8 min-w-0">
           {publishedLink ? (
             <div className="bg-white rounded-3xl sm:rounded-[48px] lg:rounded-[56px] p-4 sm:p-8 lg:p-12 text-center space-y-8 sm:space-y-10 animate-in zoom-in-95 duration-700 shadow-2xl">
                <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl sm:rounded-[32px] bg-emerald-100 text-emerald-600 flex items-center justify-center mx-auto shadow-xl rotate-12">
                   <CheckCircle2 className="h-8 w-8 sm:h-10 sm:w-10" />
                </div>
                <div className="space-y-2 sm:space-y-3">
                  <h2 className="text-3xl sm:text-4xl lg:text-5xl font-black text-indigo-950 uppercase tracking-tighter">Signal Broadcasted!</h2>
                  <p className="text-slate-500 font-medium text-sm sm:text-base lg:text-lg">Your job node is live and ready to share across mobile, tablet, and desktop.</p>
                </div>
                
                <div className="flex flex-col gap-5 sm:gap-7 p-4 sm:p-6 md:p-8 bg-slate-50 rounded-3xl sm:rounded-[40px] border-2 sm:border-4 border-white shadow-inner text-left">
                   {/* Large Top Poster (Clickable to Open Apply Form) */}
                   <Link
                     href={`/j/${activeJobId}`}
                     className="block w-full group/poster"
                   >
                     <div className="relative w-full h-[260px] sm:h-[380px] md:h-[460px] rounded-2xl sm:rounded-[32px] overflow-hidden shadow-2xl border-2 sm:border-4 border-white bg-slate-900">
                       <Image
                         src={formValues.photoUrl || formValues.bannerUrl || "https://picsum.photos/seed/jobposter/1200/800"}
                         alt={formValues.title || "Job Poster"}
                         fill
                         className="object-cover transition-transform duration-700 group-hover/poster:scale-105"
                         unoptimized
                       />
                       <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-950/35 to-transparent" />
                       <div className="absolute top-3 left-3 right-3 sm:top-5 sm:left-5 sm:right-5 flex flex-wrap items-center justify-between gap-2">
                         <Badge className="bg-emerald-500 text-white border-none px-3 sm:px-4 py-1 sm:py-1.5 rounded-full font-black text-[9px] sm:text-[10px] uppercase tracking-wider sm:tracking-widest shadow-lg">
                           LIVE POSTER • TAP TO APPLY
                         </Badge>
                         {formValues.vacancies ? (
                           <Badge className="bg-white/90 text-slate-900 border-none px-3 sm:px-4 py-1 sm:py-1.5 rounded-full font-black text-[9px] sm:text-[10px] uppercase tracking-wider sm:tracking-widest shadow-lg">
                             <Users className="h-3 w-3 sm:h-3.5 sm:w-3.5 mr-1 inline" /> {formValues.vacancies} Vacancies
                           </Badge>
                         ) : null}
                       </div>
                       <div className="absolute bottom-4 left-4 right-4 sm:bottom-6 sm:left-6 sm:right-6 text-white space-y-1.5 sm:space-y-2">
                         <p className="text-[10px] sm:text-xs font-black uppercase tracking-[0.2em] text-sky-300 truncate">
                           {formValues.companyName}
                         </p>
                         <h3 className="text-xl sm:text-3xl lg:text-4xl font-black uppercase tracking-tight leading-tight drop-shadow-md">
                           {formValues.title}
                         </h3>
                         <p className="text-xs sm:text-sm font-bold text-slate-200 flex items-center gap-1.5">
                           <MapPin className="h-3.5 w-3.5 sm:h-4 sm:w-4 text-pink-400 shrink-0" />
                           <span className="truncate">{formValues.location} • {formValues.jobType}</span>
                         </p>
                       </div>
                     </div>
                   </Link>

                   {/* Salary & Description Details */}
                   <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4">
                     <div className="bg-white rounded-2xl sm:rounded-3xl p-4 sm:p-5 border border-slate-100 shadow-sm">
                       <p className="text-[10px] font-black uppercase tracking-widest text-slate-400">Salary Range</p>
                       <p className="text-lg sm:text-xl lg:text-2xl font-black text-emerald-600 mt-1">
                         ₹{Number(formValues.salaryMin || 0).toLocaleString()} – ₹{Number(formValues.salaryMax || 0).toLocaleString()}
                       </p>
                       <p className="text-[11px] font-bold text-slate-500 mt-1">
                         {formValues.salaryPeriod || 'Monthly'} • {formValues.earningsType || 'Fixed + Commission'}
                       </p>
                     </div>
                     <div className="bg-white rounded-2xl sm:rounded-3xl p-4 sm:p-5 border border-slate-100 shadow-sm">
                       <p className="text-[10px] font-black uppercase tracking-widest text-slate-400">Fixed Base Salary</p>
                       <p className="text-lg sm:text-xl lg:text-2xl font-black text-indigo-950 mt-1">
                         ₹{Number(formValues.salaryFixed || 0).toLocaleString()}
                       </p>
                       <p className="text-[11px] font-bold text-slate-500 mt-1">
                         Base Payout ({formValues.salaryPeriod || 'Monthly'})
                       </p>
                     </div>
                     <div className="bg-white rounded-2xl sm:rounded-3xl p-4 sm:p-5 border border-slate-100 shadow-sm">
                       <p className="text-[10px] font-black uppercase tracking-widest text-slate-400">Commission</p>
                       <p className="text-lg sm:text-xl lg:text-2xl font-black text-sky-600 mt-1">
                         +₹{Number(formValues.perRegCommission || 250).toLocaleString()}
                       </p>
                       <p className="text-[11px] font-bold text-slate-500 mt-1">
                         {formValues.payoutCycle || 'Instant Same-Day UPI'}
                       </p>
                     </div>
                   </div>

                   <div className="bg-white rounded-2xl sm:rounded-3xl p-4 sm:p-6 border border-slate-100 shadow-sm space-y-4">
                     <div>
                       <p className="text-[10px] font-black uppercase tracking-widest text-indigo-600 mb-1.5">Job Description</p>
                       <p className="text-sm sm:text-base font-medium text-slate-700 leading-relaxed whitespace-pre-line">
                         {formValues.description}
                       </p>
                     </div>
                     {formValues.responsibilities ? (
                       <div className="pt-4 border-t border-slate-100">
                         <p className="text-[10px] font-black uppercase tracking-widest text-slate-400 mb-1.5">Key Responsibilities</p>
                         <p className="text-xs sm:text-sm font-medium text-slate-600 leading-relaxed whitespace-pre-line">
                           {formValues.responsibilities}
                         </p>
                       </div>
                     ) : null}
                   </div>

                   {/* Short Apply Link, QR Code & Direct Apply Form CTA */}
                   <div className="bg-white rounded-3xl sm:rounded-[32px] p-4 sm:p-6 md:p-8 border border-slate-100 shadow-md flex flex-col md:flex-row items-center gap-6">
                     <div className="p-3.5 bg-slate-50 rounded-2xl border border-slate-200 shrink-0 text-center">
                       <QRCodeSVG value={publishedLink} size={120} />
                       <p className="text-[9px] font-black text-slate-400 uppercase tracking-widest mt-2.5">Scan to Apply</p>
                     </div>

                     <div className="flex-1 w-full space-y-4 min-w-0">
                       <div className="space-y-1.5">
                         <div className="flex items-center justify-between gap-2">
                           <p className="text-[10px] font-black uppercase tracking-widest text-indigo-600 flex items-center gap-1.5">
                             <Link2 className="h-3.5 w-3.5" /> Short Apply Link
                           </p>
                           <Badge className="bg-indigo-50 text-indigo-700 border-none font-mono text-[10px] font-black px-2.5 py-0.5">
                             /j/{activeJobId}
                           </Badge>
                         </div>
                         <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 bg-slate-50 p-2 rounded-2xl border border-slate-200">
                           <Link
                             href={`/j/${activeJobId}`}
                             className="flex-1 text-xs sm:text-sm font-black text-indigo-700 hover:text-indigo-900 underline truncate px-2 py-1.5"
                             title={publishedLink}
                           >
                             {`/j/${activeJobId}`}
                           </Link>
                           <Button
                             type="button"
                             variant="outline"
                             size="sm"
                             onClick={() => {
                               navigator.clipboard
                                 .writeText(publishedLink)
                                 .then(() => toast({ title: 'Short Link Copied!', description: publishedLink }))
                                 .catch((err) => {
                                   console.error('Copy apply link error:', err);
                                   toast({ title: 'Copy Failed', variant: 'destructive' });
                                 });
                             }}
                             className="h-10 px-4 rounded-xl font-black uppercase text-[10px] tracking-widest shrink-0"
                           >
                             <Copy className="h-3.5 w-3.5 mr-1.5" /> Copy Short Link
                           </Button>
                         </div>
                       </div>

                       <div className="flex flex-col sm:flex-row gap-3">
                         <Button
                           asChild
                           className="flex-1 h-12 sm:h-14 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white font-black uppercase tracking-wider sm:tracking-widest text-xs shadow-xl shadow-emerald-600/20"
                         >
                           <Link href={`/j/${activeJobId}`}>
                             Apply Now — Open Form <ChevronRight className="ml-1.5 h-4 w-4" />
                           </Link>
                         </Button>
                         <Button
                           asChild
                           variant="outline"
                           className="h-12 sm:h-14 px-5 rounded-2xl border-2 font-black uppercase tracking-wider text-[10px]"
                         >
                           <Link href={`/apply?jobId=${activeJobId}`}>
                             <ExternalLink className="mr-1.5 h-4 w-4" /> Job Details
                           </Link>
                         </Button>
                       </div>
                     </div>
                   </div>
                </div>

                <Button onClick={() => window.location.reload()} variant="ghost" className="text-indigo-600 font-black uppercase tracking-widest text-xs hover:bg-indigo-50 rounded-xl px-6 h-12">Initialize New Node Signal</Button>
             </div>
           ) : (
             <div className="space-y-8">
                <Card className="bg-white rounded-3xl sm:rounded-[48px] overflow-hidden p-5 sm:p-8 lg:p-12 transition-all border-none shadow-sm">
                  <div className="space-y-8">
                    {currentStep === 1 && (
                      <div className="space-y-6 sm:space-y-8 animate-in slide-in-from-right-8 duration-500">
                         <h3 className="text-xl sm:text-3xl font-black text-indigo-950 uppercase tracking-tighter flex items-center gap-3 sm:gap-4">
                            <span className="h-9 w-9 sm:h-10 sm:w-10 rounded-xl bg-sky-100 text-sky-600 flex items-center justify-center text-xs sm:text-sm font-black shrink-0">01</span>
                            Company & Post Node
                         </h3>
                         <div className="grid grid-cols-1 md:grid-cols-2 gap-5 sm:gap-6">
                            <FormGroup label="Company / Brand Name" value={formValues.companyName} onChange={(v: string) => handleInputChange('companyName', v)} />
                            <FormGroup label="Job Post Title" value={formValues.title} onChange={(v: string) => handleInputChange('title', v)} />
                            <FormGroup label="Work City / Region" value={formValues.location} onChange={(v: string) => handleInputChange('location', v)} />
                            <FormGroup label="Total Openings" type="number" value={formValues.vacancies} onChange={(v: number) => handleInputChange('vacancies', v)} />
                         </div>
                         <FormGroup label="Job Description" isTextArea value={formValues.description} onChange={(v: string) => handleInputChange('description', v)} />
                         <FormGroup label="Job Responsibilities" isTextArea value={formValues.responsibilities} onChange={(v: string) => handleInputChange('responsibilities', v)} />
                      </div>
                    )}

                    {currentStep === 2 && (
                       <div className="space-y-6 sm:space-y-8 animate-in slide-in-from-right-8 duration-500">
                         <h3 className="text-xl sm:text-3xl font-black text-indigo-950 uppercase tracking-tighter flex items-center gap-3 sm:gap-4">
                            <span className="h-9 w-9 sm:h-10 sm:w-10 rounded-xl bg-pink-100 text-pink-600 flex items-center justify-center text-xs sm:text-sm font-black shrink-0">02</span>
                            Salary & Access Fees
                         </h3>
                         <div className="grid grid-cols-1 sm:grid-cols-3 gap-5 sm:gap-6">
                            <FormGroup label="Fixed Base Salary (₹)" type="number" value={formValues.salaryFixed} onChange={(v: number) => handleInputChange('salaryFixed', v)} />
                            <FormGroup label="Min Potential (₹)" type="number" value={formValues.salaryMin} onChange={(v: number) => handleInputChange('salaryMin', v)} />
                            <FormGroup label="Max Potential (₹)" type="number" value={formValues.salaryMax} onChange={(v: number) => handleInputChange('salaryMax', v)} />
                         </div>
                       </div>
                    )}

                    {currentStep === 4 && (
                       <div className="space-y-6 sm:space-y-8 animate-in slide-in-from-right-8 duration-500">
                         <h3 className="text-xl sm:text-3xl font-black text-indigo-950 uppercase tracking-tighter flex items-center gap-3 sm:gap-4">
                            <span className="h-9 w-9 sm:h-10 sm:w-10 rounded-xl bg-sky-100 text-sky-600 flex items-center justify-center text-xs sm:text-sm font-black shrink-0">04</span>
                            Media Studio Node
                         </h3>
                         <div className="grid grid-cols-1 md:grid-cols-2 gap-6 sm:gap-8">
                            <Uploader label="Master Job Banner (1200x400)" value={formValues.bannerUrl} onUpload={(e: any) => handleFileUpload(e, 'bannerUrl')} isUploading={isUploadingMedia} />
                            <Uploader label="Recruitment Poster (800x1000)" value={formValues.photoUrl} onUpload={(e: any) => handleFileUpload(e, 'photoUrl')} isUploading={isUploadingMedia} />
                         </div>
                      </div>
                    )}

                    <div className="flex flex-col-reverse sm:flex-row justify-between pt-6 sm:pt-8 border-t gap-3 sm:gap-4 mt-8">
                       <button type="button" disabled={currentStep === 1} onClick={() => setCurrentStep(prev => prev - 1)} className="h-12 sm:h-14 px-6 sm:px-8 rounded-2xl font-black uppercase text-xs text-slate-400 disabled:opacity-40">Back Phase</button>
                       {currentStep < 6 ? (
                         <Button onClick={() => setCurrentStep(prev => prev === 2 ? 4 : prev + 1)} className="h-14 sm:h-16 px-8 sm:px-12 rounded-2xl sm:rounded-[28px] bg-indigo-600 hover:bg-indigo-700 font-black uppercase text-xs sm:text-sm tracking-[0.2em] group text-white w-full sm:w-auto">
                            Next Protocol Phase <ChevronRight className="ml-2 h-5 w-5 group-hover:translate-x-1 transition-transform" />
                         </Button>
                       ) : (
                         <Button onClick={handlePublish} disabled={isSubmitting} className="h-14 sm:h-16 px-8 sm:px-14 rounded-2xl sm:rounded-[28px] bg-emerald-600 hover:bg-emerald-700 text-white border-emerald-700 border-b-4 font-black uppercase text-xs sm:text-sm tracking-[0.2em] shadow-2xl w-full sm:w-auto">
                            {isSubmitting ? <Loader2 className="animate-spin h-5 w-5" /> : "🚀 Broadcast Live Signal"}
                         </Button>
                       )}
                    </div>
                  </div>
                </Card>
             </div>
           )}
        </div>
      </div>
    </div>
  );
}

function FormGroup({ label, value, onChange, type = "text", isTextArea = false }: any) {
  return (
    <div className="space-y-3">
      <Label className="text-[10px] font-black uppercase tracking-widest text-slate-400 ml-2">{label}</Label>
      {isTextArea ? (
        <Textarea value={value} onChange={e => onChange(e.target.value)} className="h-32 bg-slate-50 border-none font-medium rounded-2xl p-6 shadow-inner" />
      ) : (
        <Input type={type} value={value} onChange={e => onChange(e.target.value)} className="h-16 bg-slate-50 border-none font-bold rounded-2xl px-8 shadow-inner" />
      )}
    </div>
  )
}

function Uploader({ label, value, onUpload, isUploading }: any) {
  const inputRef = useRef<HTMLInputElement>(null);
  return (
    <div 
      onClick={() => !isUploading && inputRef.current?.click()}
      className={cn(
        "relative aspect-video bg-slate-50 border-4 border-dashed border-slate-200 rounded-[40px] flex flex-col items-center justify-center cursor-pointer hover:bg-sky-50 transition-all overflow-hidden group shadow-inner",
        value && "border-none"
      )}
    >
      {value && !isUploading ? (
        <Image src={value} alt="Asset" fill className="object-cover group-hover:scale-105 transition-transform duration-700" unoptimized />
      ) : isUploading ? (
        <Loader2 className="h-10 w-10 animate-spin text-sky-600" />
      ) : (
        <div className="text-center space-y-4">
          <Upload className="h-10 w-10 text-slate-200 mx-auto group-hover:text-sky-600 group-hover:scale-110 transition-all" />
          <p className="text-[9px] font-black text-slate-400 uppercase tracking-widest">{label}</p>
        </div>
      )}
      <input type="file" ref={inputRef} className="hidden" accept="image/*" onChange={onUpload} />
    </div>
  )
}

'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useFirestore } from '@/firebase';
import { collection, doc, getDoc, getDocs, query, where } from 'firebase/firestore';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import {
  Briefcase,
  MapPin,
  IndianRupee,
  Clock,
  GraduationCap,
  Award,
  Users,
  ChevronRight,
  CheckCircle2,
  Share2,
  Copy,
  Check,
  Loader2,
  AlertCircle,
  Sparkles,
  Building2,
  MessageCircle,
  Send,
} from 'lucide-react';
import type { PublicJobRecord } from '@/lib/public-job-fetch';
import { normalizeReferralCode, storePendingReferralCode } from '@/lib/referral-system';
import { useToast } from '@/hooks/use-toast';
import { UserProfileButton } from '@/components/UserProfileButton';
import { BrandLogo } from '@/components/BrandLogo';
import { InstallAppButton } from '@/components/pwa/InstallAppButton';

interface PublicJobLandingClientProps {
  initialJob: PublicJobRecord | null;
  code: string;
}

export function PublicJobLandingClient({ initialJob, code }: PublicJobLandingClientProps) {
  const db = useFirestore();
  const searchParams = useSearchParams();
  const { toast } = useToast();

  const [job, setJob] = useState<PublicJobRecord | null>(initialJob);
  const [loading, setLoading] = useState(!initialJob);
  const [copied, setCopied] = useState(false);

  const rawRef = searchParams.get('ref') || '';
  const cleanRef = normalizeReferralCode(rawRef);

  useEffect(() => {
    if (cleanRef) {
      storePendingReferralCode(cleanRef);
    }
  }, [cleanRef]);

  // Client Firestore fallback if server fetch didn't find the job
  useEffect(() => {
    if (initialJob || !db || !code) {
      setLoading(false);
      return;
    }

    let active = true;
    const loadJob = async () => {
      try {
        const directSnap = await getDoc(doc(db, 'jobs', code));
        if (directSnap.exists()) {
          const d = directSnap.data() as any;
          if (active) {
            setJob({
              id: directSnap.id,
              shortCode: d.shortCode || directSnap.id,
              title: d.title || 'Job Opportunity',
              companyName: d.companyName || 'JobConnect Pro Partner',
              location: d.location || 'Pan India',
              jobType: d.jobType || 'Full Time',
              salaryMin: Number(d.salaryMin || 0),
              salaryMax: Number(d.salaryMax || 0),
              salaryPeriod: d.salaryPeriod || 'Monthly',
              earningsType: d.earningsType || 'Fixed + Incentive',
              description: d.description || '',
              responsibilities: d.responsibilities || '',
              qualification: d.qualification || '10th / 12th / Any',
              experience: d.experience || 'Fresher / Experienced',
              vacancies: Number(d.vacancies || 10),
              workingHours: d.workingHours || 'Flexible',
              trainingFee: Number(d.trainingFee || 0),
              status: d.status || 'Published',
              posterUrl: d.posterUrl || d.photoUrl || d.bannerUrl || '',
              bannerUrl: d.bannerUrl || '',
              photoUrl: d.photoUrl || d.posterUrl || '',
              logoUrl: d.logoUrl || '',
              createdAt: d.createdAt || '',
            });
          }
          return;
        }

        const q = query(collection(db, 'jobs'), where('shortCode', '==', code.toUpperCase()));
        const querySnap = await getDocs(q);
        if (!querySnap.empty && active) {
          const first = querySnap.docs[0];
          const d = first.data() as any;
          setJob({
            id: first.id,
            shortCode: d.shortCode || first.id,
            title: d.title || 'Job Opportunity',
            companyName: d.companyName || 'JobConnect Pro Partner',
            location: d.location || 'Pan India',
            jobType: d.jobType || 'Full Time',
            salaryMin: Number(d.salaryMin || 0),
            salaryMax: Number(d.salaryMax || 0),
            salaryPeriod: d.salaryPeriod || 'Monthly',
            earningsType: d.earningsType || 'Fixed + Incentive',
            description: d.description || '',
            responsibilities: d.responsibilities || '',
            qualification: d.qualification || '10th / 12th / Any',
            experience: d.experience || 'Fresher / Experienced',
            vacancies: Number(d.vacancies || 10),
            workingHours: d.workingHours || 'Flexible',
            trainingFee: Number(d.trainingFee || 0),
            status: d.status || 'Published',
            posterUrl: d.posterUrl || d.photoUrl || d.bannerUrl || '',
            bannerUrl: d.bannerUrl || '',
            photoUrl: d.photoUrl || d.posterUrl || '',
            logoUrl: d.logoUrl || '',
            createdAt: d.createdAt || '',
          });
        }
      } catch (err) {
        console.error('Job lookup failed:', err);
      } finally {
        if (active) setLoading(false);
      }
    };

    loadJob();
    return () => {
      active = false;
    };
  }, [initialJob, db, code]);

  const applyFormHref = job
    ? `/apply/form?jobId=${encodeURIComponent(job.id)}${cleanRef ? `&ref=${encodeURIComponent(cleanRef)}` : ''}`
    : `/apply/form?jobId=${encodeURIComponent(code)}${cleanRef ? `&ref=${encodeURIComponent(cleanRef)}` : ''}`;

  const getCurrentShareUrl = () => {
    if (typeof window === 'undefined') return '';
    return window.location.href;
  };

  const getShareCaption = () => {
    if (!job) return '';
    const salaryStr =
      job.salaryMin > 0 || job.salaryMax > 0
        ? `₹${job.salaryMin.toLocaleString('en-IN')} - ₹${job.salaryMax.toLocaleString('en-IN')}/${job.salaryPeriod || 'Month'}`
        : 'Attractive Salary';
    return `🔥 HIRING NOW: ${job.title}\n🏢 ${job.companyName}\n💰 Salary: ${salaryStr}\n📍 Location: ${job.location}\n✅ Apply Direct (No Login Needed): ${getCurrentShareUrl()}`;
  };

  const handleCopyLink = () => {
    const url = getCurrentShareUrl();
    if (!url || typeof navigator === 'undefined') return;
    navigator.clipboard
      ?.writeText(url)
      .then(() => {
        setCopied(true);
        toast({
          title: 'Job Link Copied!',
          description: 'अब आप इसे Facebook, Instagram, YouTube या WhatsApp पर पोस्ट कर सकते हैं — पोस्टर थंबनेल अपने-आप दिखेगा।',
        });
        setTimeout(() => setCopied(false), 2500);
      })
      .catch(() => {});
  };

  const handleNativeShare = () => {
    const url = getCurrentShareUrl();
    const text = getShareCaption();
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      navigator
        .share({
          title: job?.title || 'Job Opening — Apply Now',
          text,
          url,
        })
        .catch(() => handleCopyLink());
    } else {
      handleCopyLink();
    }
  };

  if (loading) {
    return (
      <div className="min-h-[100dvh] bg-gradient-to-br from-sky-50 via-white to-indigo-50 flex flex-col items-center justify-center p-6 gap-4">
        <div className="w-16 h-16 rounded-3xl bg-gradient-to-br from-sky-500 to-indigo-600 flex items-center justify-center shadow-xl border-2 border-white">
          <Loader2 className="h-8 w-8 animate-spin text-white" />
        </div>
        <p className="text-sm font-black uppercase tracking-widest text-sky-800">Loading Job Poster...</p>
      </div>
    );
  }

  if (!job) {
    return (
      <div className="min-h-[100dvh] bg-gradient-to-br from-sky-50 via-white to-indigo-50 flex items-center justify-center p-4">
        <Card className="max-w-md w-full rounded-[32px] p-8 text-center space-y-5 shadow-xl border-2 border-sky-200 bg-white">
          <div className="w-14 h-14 rounded-2xl bg-amber-50 text-amber-600 flex items-center justify-center mx-auto border border-amber-200">
            <AlertCircle className="h-7 w-7" />
          </div>
          <h1 className="text-2xl font-black text-slate-900 uppercase">Job Opening Not Found</h1>
          <p className="text-sm font-bold text-slate-600">
            यह जॉब पोस्ट अभी उपलब्ध नहीं है, लेकिन आप सीधे नीचे से अन्य लाइव जॉब्स में अप्लाई कर सकते हैं।
          </p>
          <div className="grid grid-cols-1 gap-3">
            <Button asChild className="h-13 rounded-2xl btn-3d-primary text-white font-black uppercase text-xs tracking-wider">
              <Link href={applyFormHref}>Open Direct Apply Form</Link>
            </Button>
            <Button asChild variant="outline" className="h-12 rounded-2xl border-2 font-black uppercase text-xs">
              <Link href="/apply">View All Live Jobs</Link>
            </Button>
          </div>
        </Card>
      </div>
    );
  }

  const posterSrc = job.posterUrl || job.photoUrl || job.bannerUrl || '';
  const encodedShareUrl = typeof window !== 'undefined' ? encodeURIComponent(window.location.href) : '';
  const encodedCaption = typeof window !== 'undefined' ? encodeURIComponent(getShareCaption()) : '';

  return (
    <div className="min-h-[100dvh] w-full bg-gradient-to-br from-sky-50 via-white to-indigo-50 text-slate-900 pb-24 sm:pb-14">
      <div className="max-w-5xl mx-auto px-3 sm:px-6 pt-5 sm:pt-8 space-y-5">
        {/* Brand Header + Install App + Right-side Profile Button */}
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <Link href="/" aria-label="Dukaango Job Hub Home">
            <BrandLogo variant="compact" />
          </Link>
          <div className="flex items-center gap-2">
            <InstallAppButton compact />
            <UserProfileButton />
          </div>
        </div>
        {/* Main Job Poster + Instant Apply Card */}
        <Card className="rounded-[30px] sm:rounded-[38px] overflow-hidden border-2 border-sky-200 bg-white shadow-2xl">
          {/* Full Clear Uncropped Job Poster */}
          {posterSrc && (
            <div className="w-full bg-slate-950/5 border-b-2 border-sky-100 flex items-center justify-center">
              <img
                src={posterSrc}
                alt={job.title}
                referrerPolicy="no-referrer"
                className="w-full max-h-[680px] object-contain block"
              />
            </div>
          )}

          {/* Instant Action Header — Apply Button First, ZERO Login Wall */}
          <div className="p-5 sm:p-8 space-y-6">
            <div className="flex flex-wrap items-center gap-2">
              <Badge className="bg-emerald-600 text-white border-none px-3.5 py-1 rounded-full font-black text-[10px] uppercase tracking-widest shadow-sm">
                <Sparkles className="h-3 w-3 mr-1 inline" /> LIVE HIRING • DIRECT APPLY
              </Badge>
              {job.companyName && (
                <Badge className="bg-indigo-50 text-indigo-800 border border-indigo-200 px-3.5 py-1 rounded-full font-black text-[10px] uppercase tracking-wider">
                  <Building2 className="h-3 w-3 mr-1 inline" /> {job.companyName}
                </Badge>
              )}
              <Badge className="bg-sky-50 text-sky-800 border border-sky-200 px-3 py-1 rounded-full font-black text-[10px] uppercase">
                {job.jobType || 'Full Time'}
              </Badge>
            </div>

            <div className="space-y-2">
              <h1 className="text-2xl sm:text-4xl font-black text-slate-950 uppercase tracking-tight leading-tight">
                {job.title}
              </h1>
              <p className="text-xs sm:text-sm font-bold text-emerald-700">
                बिना अकाउंट बनाए सीधे Apply करें — फॉर्म भरते ही आपका अकाउंट और पासवर्ड अपने-आप तैयार हो जाएगा!
              </p>
            </div>

            {/* Primary Giant Apply Now CTA */}
            <div className="flex flex-col sm:flex-row gap-3">
              <Button
                asChild
                className="flex-1 h-16 rounded-2xl bg-gradient-to-r from-emerald-600 via-teal-600 to-sky-600 hover:from-emerald-700 hover:to-sky-700 text-white font-black uppercase tracking-wider text-base sm:text-lg shadow-xl border-b-4 border-emerald-900 transition-all active:scale-[0.99]"
              >
                <Link href={applyFormHref}>
                  Apply Now (सीधे आवेदन करें) <ChevronRight className="ml-2 h-6 w-6" />
                </Link>
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={handleNativeShare}
                className="h-16 px-6 rounded-2xl border-2 border-indigo-300 bg-indigo-50/70 hover:bg-indigo-100 text-indigo-800 font-black uppercase text-xs tracking-wider shrink-0"
              >
                <Share2 className="h-5 w-5 mr-2" /> Share Poster Link
              </Button>
            </div>

            {/* Key Stats Strip */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="p-4 rounded-2xl bg-emerald-50/70 border-2 border-emerald-200">
                <p className="text-[10px] font-black uppercase tracking-wider text-emerald-700">Salary / Earning</p>
                <p className="text-base sm:text-lg font-black text-slate-950 flex items-center gap-1 mt-0.5">
                  <IndianRupee className="h-4 w-4 text-emerald-600 shrink-0" />
                  <span>
                    {job.salaryMin > 0 || job.salaryMax > 0
                      ? `₹${job.salaryMin.toLocaleString('en-IN')} - ₹${job.salaryMax.toLocaleString('en-IN')}`
                      : 'Best in Industry'}
                  </span>
                </p>
                <p className="text-[11px] font-bold text-slate-600">{job.salaryPeriod || 'Monthly'} • {job.earningsType}</p>
              </div>

              <div className="p-4 rounded-2xl bg-sky-50/70 border-2 border-sky-200">
                <p className="text-[10px] font-black uppercase tracking-wider text-sky-700">Job Location</p>
                <p className="text-base sm:text-lg font-black text-slate-950 flex items-center gap-1.5 mt-0.5">
                  <MapPin className="h-4 w-4 text-sky-600 shrink-0" />
                  <span className="truncate">{job.location || 'Pan India'}</span>
                </p>
                <p className="text-[11px] font-bold text-slate-600">Open Vacancies: {job.vacancies || 10}</p>
              </div>

              <div className="p-4 rounded-2xl bg-violet-50/70 border-2 border-violet-200">
                <p className="text-[10px] font-black uppercase tracking-wider text-violet-700">Eligibility</p>
                <p className="text-base sm:text-lg font-black text-slate-950 flex items-center gap-1.5 mt-0.5">
                  <GraduationCap className="h-4 w-4 text-violet-600 shrink-0" />
                  <span className="truncate">{job.qualification || '10th / 12th / Any'}</span>
                </p>
                <p className="text-[11px] font-bold text-slate-600">{job.experience || 'Fresher / Experienced'}</p>
              </div>
            </div>

            {/* Social Media Share Strip (Facebook, WhatsApp, Telegram, Instagram/YouTube Copy) */}
            <div className="rounded-2xl bg-slate-50 border-2 border-slate-200 p-4 space-y-3">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <span className="text-[11px] font-black uppercase tracking-wider text-slate-700">
                  Share on Facebook, Instagram, YouTube &amp; WhatsApp (With Poster Thumbnail)
                </span>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  size="sm"
                  onClick={handleCopyLink}
                  className="h-10 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-black text-xs px-4"
                >
                  {copied ? <Check className="h-4 w-4 mr-1.5 text-emerald-400" /> : <Copy className="h-4 w-4 mr-1.5" />}
                  {copied ? 'Copied!' : 'Copy Link (Instagram / YouTube)'}
                </Button>
                {encodedShareUrl && (
                  <>
                    <Button
                      asChild
                      size="sm"
                      className="h-10 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-black text-xs px-4"
                    >
                      <a
                        href={`https://wa.me/?text=${encodedCaption}`}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        <MessageCircle className="h-4 w-4 mr-1.5" /> WhatsApp
                      </a>
                    </Button>
                    <Button
                      asChild
                      size="sm"
                      className="h-10 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-black text-xs px-4"
                    >
                      <a
                        href={`https://www.facebook.com/sharer/sharer.php?u=${encodedShareUrl}`}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        Facebook
                      </a>
                    </Button>
                    <Button
                      asChild
                      size="sm"
                      className="h-10 rounded-xl bg-sky-500 hover:bg-sky-600 text-white font-black text-xs px-4"
                    >
                      <a
                        href={`https://t.me/share/url?url=${encodedShareUrl}&text=${encodedCaption}`}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        <Send className="h-4 w-4 mr-1.5" /> Telegram
                      </a>
                    </Button>
                  </>
                )}
              </div>
            </div>
          </div>
        </Card>

        {/* Job Details & Responsibilities */}
        {(job.description || job.responsibilities) && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-8 space-y-6">
              {job.description && (
                <Card className="rounded-[28px] p-6 sm:p-8 border-2 border-sky-200 bg-white shadow-md space-y-3">
                  <h2 className="text-xl font-black uppercase text-slate-950 flex items-center gap-2">
                    <Briefcase className="h-5 w-5 text-sky-600" /> Job Description
                  </h2>
                  <p className="text-sm sm:text-base font-bold text-slate-700 leading-relaxed whitespace-pre-line">
                    {job.description}
                  </p>
                </Card>
              )}

              {job.responsibilities && (
                <Card className="rounded-[28px] p-6 sm:p-8 border-2 border-violet-200 bg-white shadow-md space-y-4">
                  <h2 className="text-xl font-black uppercase text-slate-950">Key Responsibilities</h2>
                  <div className="space-y-2.5">
                    {job.responsibilities
                      .split('\n')
                      .filter((line) => line.trim())
                      .map((line, i) => (
                        <div
                          key={`resp-${i}`}
                          className="flex items-start gap-3 p-3.5 rounded-2xl bg-violet-50/60 border border-violet-200"
                        >
                          <CheckCircle2 className="h-5 w-5 text-violet-600 shrink-0 mt-0.5" />
                          <p className="text-sm font-bold text-slate-800">{line}</p>
                        </div>
                      ))}
                  </div>
                </Card>
              )}
            </div>

            <div className="lg:col-span-4 space-y-4">
              <Card className="rounded-[28px] p-6 border-2 border-amber-200 bg-amber-50/50 shadow-md space-y-4">
                <h3 className="text-sm font-black uppercase tracking-wider text-amber-900">Quick Job Facts</h3>
                <div className="space-y-3 text-xs font-bold text-slate-800">
                  <div className="flex items-center gap-3 bg-white p-3 rounded-xl border border-amber-200">
                    <Clock className="h-4 w-4 text-amber-600 shrink-0" />
                    <span>Working Hours: {job.workingHours || 'Flexible'}</span>
                  </div>
                  <div className="flex items-center gap-3 bg-white p-3 rounded-xl border border-amber-200">
                    <Award className="h-4 w-4 text-amber-600 shrink-0" />
                    <span>Experience: {job.experience || 'Fresher / Experienced'}</span>
                  </div>
                  <div className="flex items-center gap-3 bg-white p-3 rounded-xl border border-amber-200">
                    <Users className="h-4 w-4 text-amber-600 shrink-0" />
                    <span>Vacancies: {job.vacancies || 10}</span>
                  </div>
                </div>

                <Button
                  asChild
                  className="w-full h-14 rounded-2xl btn-3d-primary text-white font-black uppercase text-sm tracking-wider"
                >
                  <Link href={applyFormHref}>
                    Apply Now <ChevronRight className="ml-1.5 h-5 w-5" />
                  </Link>
                </Button>
              </Card>
            </div>
          </div>
        )}
      </div>

      {/* Mobile Sticky Bottom Apply Bar */}
      <div className="fixed bottom-0 left-0 right-0 z-40 sm:hidden bg-white/95 backdrop-blur-md border-t-2 border-sky-200 p-3 shadow-2xl">
        <Button
          asChild
          className="w-full h-13 rounded-2xl bg-gradient-to-r from-emerald-600 to-sky-600 hover:from-emerald-700 hover:to-sky-700 text-white font-black uppercase text-sm tracking-wider shadow-lg"
        >
          <Link href={applyFormHref}>
            Apply Now (सीधे फॉर्म भरें) <ChevronRight className="ml-1.5 h-5 w-5" />
          </Link>
        </Button>
      </div>
    </div>
  );
}

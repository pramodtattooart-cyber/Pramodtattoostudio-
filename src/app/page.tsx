'use client';

import { useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  ShieldCheck,
  ChevronRight,
  Zap,
  Sparkles,
  LogIn,
  UserPlus,
  Briefcase,
  CheckCircle2,
  MapPin,
  IndianRupee,
  Building2,
} from 'lucide-react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { useVendorAuth } from '@/hooks/useVendorAuth';
import { useUser } from '@/firebase';
import { UserProfileButton } from '@/components/UserProfileButton';
import { ContactSupportStrip } from '@/components/ContactSupportFooter';
import { BrandLogo } from '@/components/BrandLogo';
import { InstallAppButton } from '@/components/pwa/InstallAppButton';
import { isAdminRole } from '@/lib/rbac';
import { db } from '@/lib/firebase';
import { collection, getDocs, limit, query, where } from 'firebase/firestore';
import type { Job } from '@/lib/types';
import { getStoredPendingReferralCode } from '@/lib/referral-system';

function parseJobTime(val: unknown): number {
  if (!val) return 0;
  if (typeof val === 'number') return val;
  if (typeof (val as { toMillis?: () => number })?.toMillis === 'function') {
    return (val as { toMillis: () => number }).toMillis();
  }
  const parsed = Date.parse(String(val));
  return Number.isFinite(parsed) ? parsed : 0;
}

export default function LandingPage() {
  const router = useRouter();
  const { user } = useUser();
  const { currentUser } = useVendorAuth();
  const isLoggedIn = Boolean(user || currentUser);
  const [isClient, setIsClient] = useState(false);
  const [publishedJobs, setPublishedJobs] = useState<Job[]>([]);
  const [jobsLoading, setJobsLoading] = useState(true);

  useEffect(() => {
    setIsClient(true);
    getStoredPendingReferralCode();
    let active = true;
    const loadPublishedJobs = async () => {
      try {
        const snap = await getDocs(
          query(collection(db, 'jobs'), where('status', '==', 'Published'), limit(6))
        );
        const items: Job[] = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<Job, 'id'>) }))
          .sort((a, b) => parseJobTime(b.createdAt) - parseJobTime(a.createdAt));
        if (active) {
          setPublishedJobs(items);
        }
      } catch {
        if (active) setPublishedJobs([]);
      } finally {
        if (active) setJobsLoading(false);
      }
    };
    loadPublishedJobs();
    return () => {
      active = false;
    };
  }, []);

  const liveJobsCount = publishedJobs.length;
  const featuredJob = publishedJobs[0] || null;
  const directApplyHref = featuredJob ? `/apply/form?jobId=${encodeURIComponent(featuredJob.id)}` : '/apply/form';

  if (!isClient) return null;

  return (
    <div className="min-h-screen bg-gradient-to-b from-slate-50 via-white to-indigo-50/40 dark:from-[#060b16] dark:via-[#091124] dark:to-[#060b16] overflow-x-hidden">
      {/* NAVIGATION */}
      <nav className="min-h-20 lg:h-24 border-b-2 border-slate-200 dark:border-slate-800 flex items-center px-3 sm:px-6 lg:px-12 py-2 justify-between gap-2 sticky top-0 bg-white/95 dark:bg-[#091124]/95 backdrop-blur-xl z-50">
        <Link href="/" className="flex items-center gap-2 shrink-0" aria-label="Dukaango Job Hub Home">
          <BrandLogo variant="full" imageClassName="h-9 sm:h-11 lg:h-12 w-auto" />
        </Link>
        <div className="flex items-center gap-1.5 sm:gap-2.5 flex-wrap justify-end">
          <InstallAppButton />
          {isLoggedIn ? (
            <>
              <Button
                onClick={() => router.push(isAdminRole(currentUser?.role) ? '/admin/dashboard' : '/candidate/dashboard')}
                className="btn-3d-primary text-white font-black uppercase text-xs tracking-wider h-10 sm:h-11 px-3 sm:px-5 rounded-2xl border-0"
              >
                <span className="hidden sm:inline">Open Dashboard</span>
                <span className="sm:hidden">Dashboard</span>
              </Button>
              <UserProfileButton />
            </>
          ) : (
            <>
              <Button
                variant="outline"
                onClick={() => router.push('/login')}
                className="sidebar-3d-box font-black uppercase text-xs tracking-wider text-slate-900 dark:text-white h-10 sm:h-11 px-3 sm:px-5 rounded-2xl"
              >
                <LogIn className="h-4 w-4 sm:mr-1.5" />
                <span className="hidden xs:inline sm:inline">Sign In</span>
              </Button>
              <Button
                onClick={() => router.push('/signup')}
                className="btn-3d-primary text-white font-black uppercase text-xs tracking-wider h-10 sm:h-11 px-3 sm:px-5 rounded-2xl border-0"
              >
                <UserPlus className="h-4 w-4 sm:mr-1.5" />
                <span className="hidden xs:inline sm:inline">Sign Up</span>
              </Button>
            </>
          )}
        </div>
      </nav>

      {/* HERO SECTION */}
      <section className="py-14 sm:py-20 lg:py-28 px-4 sm:px-6 lg:px-12 max-w-5xl mx-auto text-center space-y-9">
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-center gap-3.5">
            <Badge className="hero-3d-badge text-white px-5 sm:px-6 py-2.5 rounded-2xl font-black text-[11px] sm:text-xs uppercase tracking-[0.2em] gap-2.5 cursor-default">
              <span className="inline-flex h-6 w-6 items-center justify-center rounded-lg bg-amber-400 text-slate-950 shadow-[0_2px_0_0_#92400e] shrink-0">
                <ShieldCheck className="h-4 w-4 stroke-[2.75]" />
              </span>
              <span>Verified Recruitment &amp; Partner Platform</span>
            </Badge>
            {liveJobsCount !== null && liveJobsCount > 0 && (
              <Badge className="bg-gradient-to-r from-emerald-500 to-teal-500 text-white border-2 border-emerald-200/70 px-4 py-2.5 rounded-2xl font-black text-[11px] uppercase tracking-wider shadow-[0_6px_0_0_#065f46,0_14px_24px_-6px_rgba(16,185,129,0.45)] gap-1.5">
                <Briefcase className="h-3.5 w-3.5" /> {liveJobsCount} Live Open Jobs
              </Badge>
            )}
          </div>

          <h2 className="text-5xl sm:text-6xl lg:text-8xl font-black tracking-tight leading-[1.02] uppercase select-none py-2">
            <span className="hero-3d-connect inline-block transition-transform duration-200 hover:-translate-y-1">
              Connect.
            </span>{' '}
            <br />
            <span className="hero-3d-scale inline-block transition-transform duration-200 hover:-translate-y-1">
              Scale.
            </span>{' '}
            <br />
            <span className="hero-3d-earn inline-block transition-transform duration-200 hover:-translate-y-1">
              Earn.
            </span>
          </h2>
          <p className="text-base sm:text-lg lg:text-2xl text-slate-700 dark:text-slate-200 font-extrabold max-w-2xl mx-auto leading-relaxed">
            हमारा प्लेटफॉर्म भारत के युवाओं को सीधे बड़े ब्रांड्स और वेंडर्स के साथ जोड़ता है। बिना किसी बिचौलिए के, सीधा काम और सीधा पेमेंट। अपना अकाउंट बनाएं और आज ही शुरुआत करें।
          </p>
        </div>

        <div className="space-y-8 pt-2">
          {/* Primary Direct Apply + Account Buttons */}
          <div className="flex flex-col items-center justify-center gap-5">
            <Button
              asChild
              className="w-full max-w-2xl min-h-[76px] sm:min-h-[86px] lg:min-h-[96px] h-auto px-6 sm:px-10 lg:px-14 py-4 sm:py-5 rounded-[24px] sm:rounded-[28px] bg-gradient-to-r from-blue-600 via-indigo-600 to-violet-600 hover:from-blue-500 hover:via-indigo-500 hover:to-violet-500 text-white font-black uppercase tracking-wider text-xl sm:text-2xl lg:text-3xl border-2 border-sky-200/80 shadow-[0_10px_0_0_#1e1b4b,0_24px_44px_-8px_rgba(37,99,235,0.62)] hover:-translate-y-1 hover:shadow-[0_12px_0_0_#1e1b4b,0_28px_50px_-8px_rgba(37,99,235,0.75)] active:translate-y-1 active:shadow-[0_4px_0_0_#1e1b4b] transition-all duration-200 group"
            >
              <Link href={directApplyHref} className="flex items-center justify-center gap-3.5 sm:gap-5">
                <span className="flex flex-col sm:flex-row items-center gap-0.5 sm:gap-3 text-center leading-tight">
                  <span>APPLY NOW</span>
                  <span className="text-xs sm:text-base lg:text-lg font-extrabold tracking-widest text-amber-300">
                    (Direct Form)
                  </span>
                </span>
                <span className="inline-flex h-11 w-11 sm:h-13 sm:w-13 lg:h-14 lg:w-14 items-center justify-center rounded-2xl bg-amber-400 text-slate-950 shadow-[0_4px_0_0_#92400e] shrink-0 group-hover:translate-x-1.5 transition-transform">
                  <ChevronRight className="h-6 w-6 sm:h-7 sm:w-7 lg:h-8 lg:w-8 stroke-[3]" />
                </span>
              </Link>
            </Button>

            {!currentUser && (
              <div className="flex flex-col sm:flex-row flex-wrap items-center justify-center gap-3.5 w-full">
                <Button
                  asChild
                  className="btn-3d-emerald w-full sm:w-auto h-13 px-8 text-white font-black uppercase tracking-widest text-xs rounded-2xl border-0 gap-2"
                >
                  <Link href="/signup">
                    <UserPlus className="h-4 w-4" /> Create Agent Account
                  </Link>
                </Button>
                <Button
                  asChild
                  className="btn-3d-violet w-full sm:w-auto h-13 px-8 text-white font-black uppercase tracking-widest text-xs rounded-2xl border-0 gap-2"
                >
                  <Link href="/login">
                    <LogIn className="h-4 w-4" /> Agent Login
                  </Link>
                </Button>
              </div>
            )}
          </div>

          {/* LIVE ADMIN-POSTED JOB POSTERS (Direct Click Opens Application Form) */}
          {jobsLoading ? (
            <div className="max-w-4xl mx-auto rounded-[32px] box-3d-sky p-6 animate-pulse">
              <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-center">
                <div className="md:col-span-5 h-56 rounded-2xl bg-sky-200/70" />
                <div className="md:col-span-7 space-y-3 text-left">
                  <div className="h-5 w-36 bg-sky-200/80 rounded-lg" />
                  <div className="h-8 w-3/4 bg-sky-200/80 rounded-xl" />
                  <div className="h-12 w-48 bg-indigo-200/80 rounded-2xl mt-4" />
                </div>
              </div>
            </div>
          ) : publishedJobs.length > 0 ? (
            <div className="space-y-5 text-left">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-1">
                <div>
                  <p className="text-xs font-black uppercase tracking-[0.2em] text-sky-700">
                    Admin Posted Live Jobs
                  </p>
                  <h3 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
                    Latest Job Posters — Click to Apply Directly
                  </h3>
                </div>
                {publishedJobs.length > 1 && (
                  <Link
                    href="/apply"
                    className="text-xs font-black text-indigo-700 hover:text-indigo-900 underline underline-offset-4 shrink-0"
                  >
                    View All {publishedJobs.length} Open Jobs
                  </Link>
                )}
              </div>

              {publishedJobs.length === 1 && featuredJob ? (
                <Link
                  href={`/apply/form?jobId=${encodeURIComponent(featuredJob.id)}`}
                  className="block max-w-4xl mx-auto box-3d-sky rounded-[32px] overflow-hidden group transition-transform duration-200 hover:-translate-y-1 bg-white"
                >
                  <div className="w-full bg-white overflow-hidden">
                    {featuredJob.posterUrl || featuredJob.bannerUrl || featuredJob.photoUrl ? (
                      <img
                        src={featuredJob.posterUrl || featuredJob.bannerUrl || featuredJob.photoUrl}
                        alt={featuredJob.title}
                        referrerPolicy="no-referrer"
                        className="w-full h-auto block object-contain transition-transform duration-300 group-hover:scale-[1.01]"
                      />
                    ) : (
                      <div className="min-h-[280px] w-full bg-gradient-to-br from-sky-200 via-indigo-100 to-emerald-100 flex flex-col items-center justify-center p-8 text-center gap-2">
                        <Briefcase className="h-14 w-14 text-sky-700" />
                        <span className="text-xs font-black uppercase tracking-wider text-sky-900">
                          Official Job Poster
                        </span>
                      </div>
                    )}
                  </div>
                  <div className="p-5 sm:p-7 flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white border-t border-sky-100">
                    <div className="space-y-2 min-w-0">
                      <div className="flex flex-wrap items-center gap-2 text-xs font-extrabold text-slate-600">
                        <span className="text-emerald-700">Live Hiring</span>
                        <span aria-hidden="true">·</span>
                        <span className="inline-flex items-center gap-1 text-indigo-700">
                          <Building2 className="h-3.5 w-3.5" /> {featuredJob.companyName || 'Dukaango Partner'}
                        </span>
                      </div>
                      <h4 className="text-xl sm:text-2xl font-black text-slate-950 tracking-tight leading-tight">
                        {featuredJob.title}
                      </h4>
                      {featuredJob.description && (
                        <p className="text-xs sm:text-sm font-semibold text-slate-600 line-clamp-2 leading-relaxed">
                          {featuredJob.description}
                        </p>
                      )}
                      <div className="flex flex-wrap gap-2 pt-0.5">
                        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-black text-emerald-800 tabular-nums">
                          <IndianRupee className="h-3.5 w-3.5" />
                          ₹{Number(featuredJob.salaryMin || 0).toLocaleString('en-IN')} – ₹{Number(featuredJob.salaryMax || 0).toLocaleString('en-IN')}
                        </span>
                        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-sky-50 border border-sky-200 text-xs font-black text-sky-800">
                          <MapPin className="h-3.5 w-3.5" />
                          {featuredJob.location || 'Pan India'}
                        </span>
                      </div>
                    </div>

                    <div className="shrink-0">
                      <span className="btn-3d-primary inline-flex items-center justify-center w-full md:w-auto h-12 px-7 rounded-2xl text-white font-black uppercase tracking-wider text-xs whitespace-nowrap">
                        Apply Now — Open Form <ChevronRight className="ml-2 h-4 w-4 group-hover:translate-x-1 transition-transform" />
                      </span>
                    </div>
                  </div>
                </Link>
              ) : (
                <div
                  className={`grid grid-cols-1 ${publishedJobs.length === 2 ? 'md:grid-cols-2 max-w-5xl mx-auto' : 'md:grid-cols-2'} gap-6 items-start`}
                >
                  {publishedJobs.slice(0, 6).map((job, idx) => {
                    const posterSrc = job.posterUrl || job.bannerUrl || job.photoUrl || '';
                    const cardTone = idx % 3 === 0 ? 'box-3d-sky' : idx % 3 === 1 ? 'box-3d-violet' : 'box-3d-emerald';
                    return (
                      <Link
                        key={job.id}
                        href={`/apply/form?jobId=${encodeURIComponent(job.id)}`}
                        className={`${cardTone} rounded-[28px] overflow-hidden flex flex-col group transition-transform duration-200 hover:-translate-y-1 bg-white`}
                      >
                        <div className="w-full bg-white overflow-hidden">
                          {posterSrc ? (
                            <img
                              src={posterSrc}
                              alt={job.title}
                              referrerPolicy="no-referrer"
                              className="w-full h-auto block object-contain group-hover:scale-[1.01] transition-transform duration-300"
                            />
                          ) : (
                            <div className="min-h-[220px] w-full bg-gradient-to-br from-sky-200 via-indigo-100 to-emerald-100 flex flex-col items-center justify-center p-4 text-center gap-1.5">
                              <Briefcase className="h-11 w-11 text-sky-700" />
                              <span className="text-[11px] font-black uppercase tracking-wider text-sky-900">
                                Official Job Poster
                              </span>
                            </div>
                          )}
                        </div>
                        <div className="p-5 flex-1 flex flex-col justify-between gap-3.5 bg-white border-t border-slate-100">
                          <div className="space-y-1.5">
                            <p className="text-xs font-extrabold text-indigo-700 truncate">
                              {job.companyName || 'Dukaango Partner'} · {job.jobType || 'Full Time'}
                            </p>
                            <h4 className="text-lg sm:text-xl font-black text-slate-950 leading-snug line-clamp-2">
                              {job.title}
                            </h4>
                            <div className="flex flex-wrap gap-2 text-xs font-bold text-slate-700 pt-0.5">
                              <span className="inline-flex items-center gap-1 text-emerald-700 font-black tabular-nums">
                                <IndianRupee className="h-3.5 w-3.5" />
                                ₹{Number(job.salaryMin || 0).toLocaleString('en-IN')}–₹{Number(job.salaryMax || 0).toLocaleString('en-IN')}
                              </span>
                              <span aria-hidden="true">·</span>
                              <span className="inline-flex items-center gap-1 text-sky-800 truncate">
                                <MapPin className="h-3.5 w-3.5 shrink-0" />
                                {job.location || 'Pan India'}
                              </span>
                            </div>
                          </div>

                          <span className="btn-3d-primary inline-flex items-center justify-center w-full h-11 rounded-xl text-white font-black uppercase tracking-wider text-xs">
                            Apply Now (Open Form) <ChevronRight className="ml-1.5 h-4 w-4 group-hover:translate-x-1 transition-transform" />
                          </span>
                        </div>
                      </Link>
                    );
                  })}
                </div>
              )}
            </div>
          ) : null}
        </div>
      </section>

      {/* COLORFUL 3D FEATURES GRID (BOTTOM 3 BOXES) */}
      <section className="py-16 sm:py-20 px-4 sm:px-6 lg:px-12">
        <div className="max-w-7xl mx-auto space-y-10">
          <div className="text-center space-y-2">
            <p className="text-xs font-black uppercase tracking-[0.25em] text-indigo-600 dark:text-indigo-400">
              Live Platform Advantages
            </p>
            <h3 className="text-3xl sm:text-4xl font-black uppercase tracking-tight text-slate-900 dark:text-white">
              Fast Onboarding. Real Earnings. Full Control.
            </h3>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
            <Colorful3DFeatureBox
              icon={Zap}
              boxClass="box-3d-blue"
              iconBg="bg-gradient-to-br from-blue-500 to-indigo-700 shadow-[0_5px_0_0_#1e3a8a]"
              badgeBg="bg-blue-600 text-white"
              badgeText="Step 01 • Fast Start"
              title="Instant Activation"
              desc="एक बार वेरिफिकेशन के बाद तुरंत अर्निंग टास्क, रेफरल आईडी और वेंडर ऑनबोर्डिंग शुरू करें।"
              highlight="Auto & Verified Approval"
              titleColor="text-blue-950 dark:text-blue-100"
              descColor="text-blue-900/90 dark:text-blue-200"
            />
            <Colorful3DFeatureBox
              icon={ShieldCheck}
              boxClass="box-3d-emerald"
              iconBg="bg-gradient-to-br from-emerald-500 to-teal-700 shadow-[0_5px_0_0_#064e3b]"
              badgeBg="bg-emerald-600 text-white"
              badgeText="Step 02 • 100% Real Wallet"
              title="Verified Payments"
              desc="सीधे आपके डिजिटल वॉलेट और बैंक अकाउंट में सुरक्षित, लाइव ट्रैक और समय पर पेमेंट।"
              highlight="Direct Bank & UPI Payouts"
              titleColor="text-emerald-950 dark:text-emerald-100"
              descColor="text-emerald-900/90 dark:text-emerald-200"
            />
            <Colorful3DFeatureBox
              icon={Sparkles}
              boxClass="box-3d-rose"
              iconBg="bg-gradient-to-br from-rose-500 to-pink-700 shadow-[0_5px_0_0_#881337]"
              badgeBg="bg-rose-600 text-white"
              badgeText="Step 03 • Full Growth"
              title="Complete Training"
              desc="बड़े ब्रांड्स और वेबसाइट वेंडर्स के साथ काम करने के लिए आसान और स्पष्ट गाइड व ट्रेनिंग प्राप्त करें।"
              highlight="Vendor Sync & Support"
              titleColor="text-rose-950 dark:text-rose-100"
              descColor="text-rose-900/90 dark:text-rose-200"
            />
          </div>
        </div>
      </section>

      {/* FOOTER */}
      <footer className="py-10 border-t-2 border-slate-200 dark:border-slate-800 px-4 sm:px-6 lg:px-12 bg-white/90 dark:bg-[#091124]/95">
        <div className="max-w-7xl mx-auto space-y-8">
          <ContactSupportStrip />
          <div className="flex flex-col md:flex-row justify-between items-center gap-6 pt-4 border-t border-slate-200 dark:border-slate-800">
            <div className="flex flex-wrap items-center gap-3">
              <BrandLogo variant="compact" imageClassName="h-8 w-auto" />
              <p className="text-xs font-black uppercase text-slate-700 dark:text-slate-300 tracking-wider">
                © {new Date().getFullYear()} Dukaango Job Hub • JobConnect Pro
              </p>
            </div>

            <div className="flex items-center gap-8 text-xs font-black uppercase text-slate-700 dark:text-slate-300 tracking-wider">
              <Link href="/terms" className="hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors">
                Terms
              </Link>
              <span className="inline-flex items-center gap-2">
                <Link href="/privacy" className="hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors">
                  Privacy
                </Link>
                <Link
                  href="/admin-login"
                  aria-label="Admin Portal"
                  title="Admin"
                  className="inline-flex items-center justify-center p-1 -m-1 rounded-full focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  <span className="block h-2.5 w-2.5 rounded-full bg-blue-600 hover:bg-blue-700 hover:scale-125 transition-transform shadow-sm shadow-blue-500/40" />
                </Link>
              </span>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}

interface FeatureBoxProps {
  icon: React.ComponentType<{ className?: string }>;
  boxClass: string;
  iconBg: string;
  badgeBg: string;
  badgeText: string;
  title: string;
  desc: string;
  highlight: string;
  titleColor: string;
  descColor: string;
}

function Colorful3DFeatureBox({
  icon: Icon,
  boxClass,
  iconBg,
  badgeBg,
  badgeText,
  title,
  desc,
  highlight,
  titleColor,
  descColor,
}: FeatureBoxProps) {
  return (
    <div className={`${boxClass} p-8 rounded-[32px] space-y-6 group cursor-default flex flex-col justify-between`}>
      <div className="space-y-5">
        <div className="flex items-center justify-between gap-3">
          <div className={`h-16 w-16 rounded-2xl flex items-center justify-center text-white ${iconBg} group-hover:scale-105 transition-transform`}>
            <Icon className="h-8 w-8" />
          </div>
          <span className={`${badgeBg} px-3.5 py-1.5 rounded-xl font-black text-[10px] uppercase tracking-wider shadow-sm`}>
            {badgeText}
          </span>
        </div>

        <div className="space-y-2.5">
          <h4 className={`text-2xl font-black uppercase tracking-tight ${titleColor}`}>
            {title}
          </h4>
          <p className={`font-extrabold leading-relaxed text-sm sm:text-base ${descColor}`}>
            {desc}
          </p>
        </div>
      </div>

      <div className="pt-4 border-t-2 border-black/10 dark:border-white/10 flex items-center gap-2">
        <CheckCircle2 className={`h-4 w-4 shrink-0 ${titleColor}`} />
        <span className={`text-xs font-black uppercase tracking-wider ${titleColor}`}>
          {highlight}
        </span>
      </div>
    </div>
  );
}

'use client';

import { Suspense, useMemo, useState } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import { useFirestore, useDoc, useCollection } from '@/firebase';
import { doc, collection, query, where } from 'firebase/firestore';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import {
  Briefcase,
  MapPin,
  IndianRupee,
  Clock,
  GraduationCap,
  Zap,
  ChevronRight,
  ArrowLeft,
  Award,
  Users,
  Search,
  Sparkles,
  CheckCircle2,
  Building2,
} from 'lucide-react';
import type { Job } from '@/lib/types';
import Image from 'next/image';
import Link from 'next/link';
import { getStoredPendingReferralCode } from '@/lib/referral-system';
import { UserProfileButton } from '@/components/UserProfileButton';

const CARD_THEMES = [
  'box-3d-sky',
  'box-3d-violet',
  'box-3d-emerald',
  'box-3d-orange',
  'box-3d-blue',
];

function JobDetailsContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const jobId = searchParams.get('jobId');
  const refParam = searchParams.get('ref');
  if (typeof window !== 'undefined' && refParam) {
    getStoredPendingReferralCode();
  }
  const db = useFirestore();
  const [searchTerm, setSearchTerm] = useState('');

  const { data: job, loading } = useDoc<Job>(db && jobId ? doc(db, 'jobs', jobId) : null);
  const publishedJobsQuery = useMemo(
    () => (db && !jobId ? query(collection(db, 'jobs'), where('status', '==', 'Published')) : null),
    [db, jobId]
  );
  const { data: allJobs, loading: jobsLoading } = useCollection<Job>(publishedJobsQuery);

  const filteredJobs = useMemo(() => {
    const list = allJobs || [];
    const q = searchTerm.trim().toLowerCase();
    if (!q) return list;
    return list.filter((j) =>
      [j.title, j.companyName, j.location, j.jobType, j.description]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
        .includes(q)
    );
  }, [allJobs, searchTerm]);

  // If no jobId is provided, show a Full-Screen Light 3D Job Board so User / Agent / Vendor can pick any published job
  if (!jobId) {
    return (
      <div className="min-h-[100dvh] w-full bg-gradient-to-br from-sky-50 via-white to-indigo-50 text-slate-900 px-4 sm:px-8 lg:px-12 py-8 sm:py-12">
        <div className="max-w-7xl mx-auto space-y-8">
          <div className="box-3d-sky rounded-[32px] p-6 sm:p-10 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => router.push('/')}
                  className="h-9 px-4 rounded-xl bg-white border-2 border-sky-200 text-sky-800 font-black uppercase text-[11px]"
                >
                  <ArrowLeft className="h-4 w-4 mr-1.5" /> Home
                </Button>
                <Badge className="bg-gradient-to-r from-sky-600 to-indigo-600 text-white border-none px-4 py-1 rounded-full font-black text-[10px] uppercase tracking-widest shadow-sm">
                  <Sparkles className="h-3.5 w-3.5 mr-1.5 inline" /> Live Job Opportunities
                </Badge>
              </div>
              <h1 className="text-3xl sm:text-5xl font-black text-slate-950 uppercase tracking-tight leading-tight">
                OPEN JOBS &amp; <span className="text-sky-700">FULL-SCREEN APPLY</span>
              </h1>
              <p className="text-sm sm:text-base font-bold text-slate-700 max-w-2xl">
                किसी भी प्रकाशित जॉब पर क्लिक करें और बड़ा, साफ Full-Screen Job Application Form भरें (User, Agent और Vendor सभी के लिए)।
              </p>
            </div>
            <div className="w-full lg:w-auto flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
              <div className="w-full lg:w-80 relative">
                <Search className="h-5 w-5 text-sky-600 absolute left-4 top-1/2 -translate-y-1/2" />
                <Input
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="Search job title, city, company..."
                  className="h-14 pl-12 pr-4 rounded-2xl input-3d-light text-base font-bold"
                />
              </div>
              <div className="flex justify-end shrink-0">
                <UserProfileButton />
              </div>
            </div>
          </div>

          {jobsLoading ? (
            <div className="py-20 flex flex-col items-center justify-center gap-4">
              <Zap className="h-12 w-12 text-sky-600 animate-pulse" />
              <p className="text-sm font-black uppercase tracking-widest text-sky-800">Loading Published Jobs...</p>
            </div>
          ) : filteredJobs.length === 0 ? (
            <Card className="box-3d-global rounded-[32px] p-12 text-center space-y-4">
              <Briefcase className="h-14 w-14 text-sky-500 mx-auto" />
              <h2 className="text-2xl font-black text-slate-900 uppercase">No Published Jobs Found</h2>
              <p className="text-sm font-bold text-slate-600">
                अभी कोई प्रकाशित जॉब नहीं मिली है या खोज के अनुसार कोई परिणाम नहीं है।
              </p>
              <Button onClick={() => setSearchTerm('')} className="btn-3d-primary text-white rounded-2xl h-12 px-8 font-black uppercase text-xs">
                Reset Filter
              </Button>
            </Card>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 sm:gap-8">
              {filteredJobs.map((item, idx) => (
                <div
                  key={item.id}
                  className={`${CARD_THEMES[idx % CARD_THEMES.length]} rounded-[30px] overflow-hidden flex flex-col`}
                >
                  <div className="relative h-44 w-full bg-white/80 overflow-hidden">
                    {item.posterUrl || item.bannerUrl || item.photoUrl ? (
                      <Image
                        src={item.posterUrl || item.bannerUrl || item.photoUrl || ''}
                        alt={item.title}
                        fill
                        className="object-cover"
                        unoptimized
                      />
                    ) : (
                      <div className="h-full w-full bg-gradient-to-br from-sky-200 via-indigo-100 to-emerald-100 flex items-center justify-center">
                        <Briefcase className="h-14 w-14 text-sky-600/70" />
                      </div>
                    )}
                    <Badge className="absolute top-3 left-3 bg-emerald-600 text-white border-2 border-white font-black text-[10px] uppercase tracking-wider shadow-md">
                      LIVE • {item.jobType || 'Full Time'}
                    </Badge>
                  </div>
                  <div className="p-6 flex-1 flex flex-col justify-between gap-5">
                    <div className="space-y-3">
                      <div className="flex items-center gap-2 text-xs font-black uppercase text-slate-700">
                        <Building2 className="h-4 w-4 text-sky-700 shrink-0" />
                        <span className="truncate">{item.companyName || 'Dukaango Partner'}</span>
                      </div>
                      <h2 className="text-xl sm:text-2xl font-black text-slate-950 uppercase leading-tight">
                        {item.title}
                      </h2>
                      <div className="flex flex-wrap gap-2 pt-1">
                        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-white/90 border border-slate-200 text-xs font-black text-emerald-700">
                          <IndianRupee className="h-3.5 w-3.5" />
                          ₹{Number(item.salaryMin || 0).toLocaleString()} - ₹{Number(item.salaryMax || 0).toLocaleString()}
                        </span>
                        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-white/90 border border-slate-200 text-xs font-black text-sky-800">
                          <MapPin className="h-3.5 w-3.5" />
                          {item.location || 'Pan India'}
                        </span>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2.5 pt-2">
                      <Button
                        asChild
                        variant="outline"
                        className="h-12 rounded-2xl bg-white border-2 border-slate-300 text-slate-900 font-black uppercase text-[11px]"
                      >
                        <Link href={`/apply?jobId=${item.id}`}>View Details</Link>
                      </Button>
                      <Button
                        asChild
                        className="h-12 rounded-2xl btn-3d-primary text-white font-black uppercase text-[11px]"
                      >
                        <Link href={`/apply/form?jobId=${item.id}`}>
                          Apply Now <ChevronRight className="h-4 w-4 ml-1" />
                        </Link>
                      </Button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="min-h-[100dvh] flex flex-col items-center justify-center gap-4 bg-gradient-to-br from-sky-50 via-white to-indigo-50">
        <div className="w-16 h-16 rounded-3xl bg-gradient-to-br from-sky-500 to-indigo-600 flex items-center justify-center shadow-xl border-2 border-white">
          <Zap className="animate-pulse h-8 w-8 text-white" />
        </div>
        <p className="text-xs font-black uppercase tracking-widest text-sky-800">Loading Job Opportunity...</p>
      </div>
    );
  }

  if (!job || job.status !== 'Published') {
    return (
      <div className="min-h-[100dvh] bg-gradient-to-br from-sky-50 via-white to-indigo-50 flex items-center justify-center p-6">
        <Card className="max-w-lg w-full p-10 text-center rounded-[36px] box-3d-global space-y-5">
          <div className="w-16 h-16 rounded-2xl bg-orange-100 text-orange-600 border-2 border-orange-200 flex items-center justify-center mx-auto">
            <Briefcase className="h-8 w-8" />
          </div>
          <h2 className="text-3xl font-black text-slate-950 uppercase tracking-tight">Job Not Available</h2>
          <p className="text-slate-700 font-bold leading-relaxed">
            यह जॉब पोस्ट अभी उपलब्ध नहीं है या समाप्त हो चुकी है। नीचे क्लिक करके अन्य लाइव जॉब्स देखें।
          </p>
          <div className="grid sm:grid-cols-2 gap-3 pt-2">
            <Button onClick={() => router.push('/apply')} className="h-13 btn-3d-primary text-white rounded-2xl font-black uppercase text-xs">
              Browse Live Jobs
            </Button>
            <Button onClick={() => router.push('/')} variant="outline" className="h-13 rounded-2xl border-2 font-black uppercase text-xs">
              Return Home
            </Button>
          </div>
        </Card>
      </div>
    );
  }

  return (
    <div className="min-h-[100dvh] w-full overflow-x-hidden bg-gradient-to-br from-sky-50 via-white to-indigo-50 text-slate-900">
      {/* Light 3D Bright Hero Section */}
      <section className="w-full px-4 sm:px-8 lg:px-12 pt-6 sm:pt-10">
        <div className="max-w-7xl mx-auto box-3d-sky rounded-[36px] overflow-hidden">
          <div className="grid grid-cols-1 lg:grid-cols-12">
            <div className="lg:col-span-7 p-6 sm:p-10 lg:p-12 space-y-6 flex flex-col justify-between">
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-3">
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => router.push('/apply')}
                      className="h-9 px-4 rounded-xl bg-white border-2 border-sky-200 text-sky-800 font-black uppercase text-[11px]"
                    >
                      <ArrowLeft className="h-4 w-4 mr-1.5" /> All Jobs
                    </Button>
                    <Badge className="bg-emerald-600 text-white border-2 border-white font-black px-4 py-1 rounded-full uppercase text-[10px] tracking-widest shadow-sm">
                      LIVE OPPORTUNITY
                    </Badge>
                    {job.companyName && (
                      <Badge className="bg-white text-indigo-700 border-2 border-indigo-200 font-black px-3.5 py-1 rounded-full uppercase text-[10px]">
                        {job.companyName}
                      </Badge>
                    )}
                  </div>
                  <UserProfileButton compact />
                </div>

                <div className="flex items-center gap-4">
                  {job.logoUrl && (
                    <Image
                      src={job.logoUrl}
                      alt="Logo"
                      width={64}
                      height={64}
                      className="rounded-2xl border-2 border-white shadow-lg bg-white shrink-0"
                      unoptimized
                    />
                  )}
                  <h1 className="text-3xl sm:text-5xl font-black text-slate-950 tracking-tight uppercase leading-[1.05]">
                    {job.title}
                  </h1>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2">
                  <HeroStat icon={MapPin} label="Location" val={job.location} color="bg-white border-sky-200 text-sky-800" />
                  <HeroStat
                    icon={IndianRupee}
                    label="Salary Range"
                    val={`₹${Number(job.salaryMin || 0).toLocaleString()} - ₹${Number(job.salaryMax || 0).toLocaleString()}`}
                    color="bg-white border-emerald-200 text-emerald-800"
                  />
                  <HeroStat icon={Briefcase} label="Job Type" val={job.jobType} color="bg-white border-violet-200 text-violet-800" />
                </div>
              </div>

              <div className="flex flex-wrap gap-3 pt-2">
                <Button
                  asChild
                  className="h-14 px-8 btn-3d-primary text-white font-black uppercase tracking-wider text-sm sm:text-base rounded-2xl"
                >
                  <Link href={`/apply/form?jobId=${job.id}`}>
                    Open Full-Screen Application Form <ChevronRight className="ml-2 h-5 w-5" />
                  </Link>
                </Button>
              </div>
            </div>

            <div className="lg:col-span-5 relative min-h-[260px] lg:min-h-full bg-white/70 border-t-2 lg:border-t-0 lg:border-l-2 border-sky-200">
              {job.bannerUrl || job.posterUrl ? (
                <Image
                  src={job.bannerUrl || job.posterUrl || ''}
                  alt={job.title}
                  fill
                  className="object-cover"
                  unoptimized
                />
              ) : (
                <div className="h-full w-full bg-gradient-to-br from-sky-200 via-indigo-100 to-emerald-100 flex flex-col items-center justify-center p-8 text-center gap-3">
                  <Briefcase className="h-20 w-20 text-sky-600" />
                  <p className="text-sm font-black uppercase text-sky-900 tracking-wider">Verified Partner Recruitment</p>
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      <div className="max-w-7xl mx-auto px-4 sm:px-8 lg:px-12 py-10 grid grid-cols-1 lg:grid-cols-12 gap-8">
        <div className="lg:col-span-8 space-y-8">
          <div className="box-3d-global rounded-[32px] p-6 sm:p-8 space-y-4">
            <SectionHeader title="Job Overview" sub="Role & Mission" />
            <p className="text-base sm:text-lg text-slate-800 font-bold leading-relaxed border-l-4 border-sky-500 pl-5">
              {job.description}
            </p>
          </div>

          {job.responsibilities && (
            <div className="box-3d-violet rounded-[32px] p-6 sm:p-8 space-y-5">
              <SectionHeader title="Key Responsibilities" sub="Work Scope" />
              <div className="grid gap-3">
                {job.responsibilities
                  .split('\n')
                  .filter((r) => r.trim())
                  .map((r, i) => (
                    <div
                      key={i}
                      className="flex gap-3.5 items-start p-4 bg-white/90 rounded-2xl border-2 border-violet-200 shadow-sm"
                    >
                      <CheckCircle2 className="h-5 w-5 text-violet-600 mt-0.5 shrink-0" />
                      <p className="text-sm sm:text-base font-bold text-slate-900">{r}</p>
                    </div>
                  ))}
              </div>
            </div>
          )}

          <div className="box-3d-emerald rounded-[32px] p-6 sm:p-8 space-y-6">
            <SectionHeader title="Salary & Earnings" sub="Compensation Details" />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <YieldBox label="Maximum Earning" val={`₹ ${Number(job.salaryMax || 0).toLocaleString()}`} sub="High Potential" />
              <YieldBox label="Earning Model" val={job.earningsType || 'Fixed + Incentive'} sub="Structure" />
              <YieldBox label="Payout Cycle" val={job.salaryPeriod || 'Monthly'} sub="Interval" />
              <YieldBox
                label="Training Access"
                val={job.trainingFee > 0 ? `₹ ${job.trainingFee}` : 'FREE ACCESS'}
                sub="Onboarding & Video Portal"
              />
            </div>
          </div>
        </div>

        <div className="lg:col-span-4 space-y-6">
          <Card className="box-3d-orange rounded-[32px] p-6 sm:p-8 space-y-6 lg:sticky lg:top-8">
            <div className="space-y-4">
              <Badge className="bg-orange-600 text-white font-black uppercase text-[10px] px-3.5 py-1 rounded-full border-none shadow-sm">
                Eligibility &amp; Summary
              </Badge>
              <div className="space-y-3.5">
                <SideStat icon={GraduationCap} label="Qualification" val={job.qualification || '10th / 12th / Any'} />
                <SideStat icon={Award} label="Experience" val={job.experience || 'Fresher / Experienced'} />
                <SideStat icon={Users} label="Open Vacancies" val={String(job.vacancies || 10)} />
                <SideStat icon={Clock} label="Working Hours" val={job.workingHours || 'Flexible'} />
              </div>
            </div>

            <Button
              asChild
              className="w-full h-16 btn-3d-primary text-white font-black uppercase tracking-wider text-base rounded-2xl"
            >
              <Link href={`/apply/form?jobId=${job.id}`}>
                Apply Now (Full Screen) <ChevronRight className="ml-2 h-6 w-6" />
              </Link>
            </Button>

            <p className="text-center text-[11px] font-black text-orange-900 uppercase tracking-wider">
              Google Cloud Protected Application
            </p>
          </Card>
        </div>
      </div>
    </div>
  );
}

function HeroStat({ icon: Icon, label, val, color }: any) {
  return (
    <div className={`p-3.5 rounded-2xl border-2 shadow-sm ${color}`}>
      <p className="text-[10px] font-black uppercase tracking-wider text-slate-500">{label}</p>
      <p className="text-sm sm:text-base font-black uppercase flex items-center gap-1.5 mt-0.5 truncate">
        <Icon className="h-4 w-4 shrink-0" /> <span className="truncate">{val}</span>
      </p>
    </div>
  );
}

function SectionHeader({ title, sub }: any) {
  return (
    <div className="space-y-1">
      <div className="flex items-center gap-2.5">
        <div className="h-1.5 w-8 bg-sky-600 rounded-full" />
        <p className="text-[11px] font-black uppercase tracking-[0.25em] text-sky-700">{sub}</p>
      </div>
      <h3 className="text-2xl sm:text-3xl font-black text-slate-950 uppercase tracking-tight leading-none">{title}</h3>
    </div>
  );
}

function SideStat({ icon: Icon, label, val }: any) {
  return (
    <div className="flex items-center gap-4 bg-white/90 p-3.5 rounded-2xl border-2 border-orange-200 shadow-sm">
      <div className="h-11 w-11 rounded-xl bg-gradient-to-br from-orange-500 to-amber-500 text-white flex items-center justify-center shadow-sm shrink-0">
        <Icon className="h-5 w-5" />
      </div>
      <div className="min-w-0">
        <p className="text-[10px] font-black text-slate-500 uppercase tracking-wider">{label}</p>
        <p className="text-sm font-black text-slate-950 uppercase truncate">{val}</p>
      </div>
    </div>
  );
}

function YieldBox({ label, val, sub }: any) {
  return (
    <div className="p-5 rounded-2xl bg-white/90 border-2 border-emerald-200 shadow-sm space-y-1">
      <p className="text-[10px] font-black text-emerald-700 uppercase tracking-widest">{label}</p>
      <p className="text-2xl sm:text-3xl font-black text-slate-950 tracking-tight">{val}</p>
      <p className="text-[11px] font-bold text-slate-600 uppercase">{sub}</p>
    </div>
  );
}

export default function JobDetailsPage() {
  return (
    <Suspense>
      <JobDetailsContent />
    </Suspense>
  );
}

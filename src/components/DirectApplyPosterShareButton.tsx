'use client';

import { useEffect, useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  Share2,
  Copy,
  Check,
  Download,
  MessageCircle,
  Send,
  Loader2,
  Sparkles,
  ExternalLink,
  Briefcase,
} from 'lucide-react';
import { useFirestore } from '@/firebase';
import { collection, getDocs, limit, query, where } from 'firebase/firestore';
import { normalizeReferralCode, getStoredPendingReferralCode } from '@/lib/referral-system';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';

export interface ShareableJobItem {
  id: string;
  shortCode?: string;
  title?: string;
  companyName?: string;
  location?: string;
  jobType?: string;
  salaryMin?: number;
  salaryMax?: number;
  salaryPeriod?: string;
  posterUrl?: string;
  photoUrl?: string;
  bannerUrl?: string;
  createdAt?: unknown;
}

interface DirectApplyPosterShareButtonProps {
  job?: ShareableJobItem | null;
  referralCode?: string;
  variant?: 'banner' | 'hero' | 'compact';
  label?: string;
  className?: string;
}

function parseTimeMs(val: unknown): number {
  if (!val) return 0;
  if (typeof val === 'number') return val;
  if (typeof (val as { toMillis?: () => number })?.toMillis === 'function') {
    return (val as { toMillis: () => number }).toMillis();
  }
  const parsed = Date.parse(String(val));
  return Number.isFinite(parsed) ? parsed : 0;
}

async function svgBlobToPngFile(blob: Blob, fileName: string): Promise<File | null> {
  try {
    const url = URL.createObjectURL(blob);
    const img = new window.Image();
    img.crossOrigin = 'anonymous';
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error('Image load failed'));
      img.src = url;
    });
    const canvas = document.createElement('canvas');
    canvas.width = img.naturalWidth || 1200;
    canvas.height = img.naturalHeight || 630;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      URL.revokeObjectURL(url);
      return null;
    }
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    URL.revokeObjectURL(url);
    const pngBlob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob((b) => resolve(b), 'image/png', 0.95)
    );
    if (!pngBlob) return null;
    return new File([pngBlob], fileName, { type: 'image/png' });
  } catch {
    return null;
  }
}

export function DirectApplyPosterShareButton({
  job,
  referralCode,
  variant = 'banner',
  label,
  className,
}: DirectApplyPosterShareButtonProps) {
  const db = useFirestore();
  const { toast } = useToast();

  const [open, setOpen] = useState(false);
  const [liveJobs, setLiveJobs] = useState<ShareableJobItem[]>([]);
  const [selectedJobId, setSelectedJobId] = useState<string>(job?.id || '');
  const [sharingNative, setSharingNative] = useState(false);
  const [downloadingPoster, setDownloadingPoster] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [copiedCaption, setCopiedCaption] = useState(false);

  useEffect(() => {
    if (job?.id) {
      setSelectedJobId(job.id);
    }
  }, [job?.id]);

  // Load live published jobs when no explicit job prop is locked (or when dialog opens)
  useEffect(() => {
    if (!db) return;
    if (job?.id && !open) return;

    let active = true;
    getDocs(query(collection(db, 'jobs'), where('status', '==', 'Published'), limit(12)))
      .then((snap) => {
        if (!active) return;
        const items: ShareableJobItem[] = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<ShareableJobItem, 'id'>) }))
          .sort((a, b) => parseTimeMs(b.createdAt) - parseTimeMs(a.createdAt));
        setLiveJobs(items);
        if (!job?.id && items[0]?.id) {
          setSelectedJobId((prev) => prev || items[0].id);
        }
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, [db, job?.id, open]);

  const activeJob = useMemo<ShareableJobItem | null>(() => {
    if (job?.id) return job;
    return liveJobs.find((j) => j.id === selectedJobId) || liveJobs[0] || null;
  }, [job, liveJobs, selectedJobId]);

  const effectiveRef = useMemo(() => {
    const explicit = normalizeReferralCode(referralCode || '');
    if (explicit) return explicit;
    if (typeof window !== 'undefined') {
      return normalizeReferralCode(getStoredPendingReferralCode() || '');
    }
    return '';
  }, [referralCode]);

  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  const jobCode = activeJob?.id || 'general';
  const posterApiPath = `/api/jobs/poster/${encodeURIComponent(activeJob?.shortCode || jobCode)}`;
  const posterPreviewUrl = activeJob?.posterUrl || activeJob?.photoUrl || activeJob?.bannerUrl || posterApiPath;

  const directApplyUrl = useMemo(() => {
    const params = new URLSearchParams();
    if (activeJob?.id) {
      params.set('jobId', activeJob.id);
    }
    if (effectiveRef) {
      params.set('ref', effectiveRef);
    }
    const qs = params.toString();
    const path = qs ? `/apply/form?${qs}` : '/apply/form';
    return origin ? `${origin}${path}` : path;
  }, [origin, activeJob?.id, effectiveRef]);

  const salaryText = useMemo(() => {
    const min = Number(activeJob?.salaryMin || 0);
    const max = Number(activeJob?.salaryMax || 0);
    if (min > 0 || max > 0) {
      return `₹${min.toLocaleString('en-IN')} – ₹${max.toLocaleString('en-IN')} / ${activeJob?.salaryPeriod || 'Monthly'}`;
    }
    return 'Attractive Salary + Incentives';
  }, [activeJob]);

  const shareCaption = useMemo(() => {
    const title = activeJob?.title || 'Job Opening – Apply Now';
    const company = activeJob?.companyName || 'Dukaango Job Hub';
    const location = activeJob?.location || 'Pan India';
    return [
      `🔥 HIRING NOW: ${title}`,
      `🏢 ${company}`,
      `💰 Salary: ${salaryText}`,
      `📍 Location: ${location}`,
      `📝 बिना लॉगिन के सीधे Apply Form भरें (Direct Apply):`,
      directApplyUrl,
    ].join('\n');
  }, [activeJob, salaryText, directApplyUrl]);

  const fetchPosterAsFile = async (): Promise<File | null> => {
    try {
      const res = await fetch(`${posterApiPath}?v=2`, { cache: 'no-store' });
      if (!res.ok) return null;
      const blob = await res.blob();
      const safeName = String(activeJob?.shortCode || activeJob?.id || 'job-poster')
        .replace(/[^a-zA-Z0-9_-]/g, '_')
        .slice(0, 40);

      if (blob.type.includes('svg')) {
        const converted = await svgBlobToPngFile(blob, `${safeName}-poster.png`);
        if (converted) return converted;
      }

      const ext = blob.type.includes('png')
        ? 'png'
        : blob.type.includes('webp')
          ? 'webp'
          : 'jpg';
      return new File([blob], `${safeName}-poster.${ext}`, {
        type: blob.type || 'image/jpeg',
      });
    } catch {
      return null;
    }
  };

  const handleNativeShareWithPoster = async () => {
    if (typeof navigator === 'undefined') return;
    setSharingNative(true);
    try {
      const posterFile = await fetchPosterAsFile();
      const title = activeJob?.title
        ? `${activeJob.title} — Direct Apply`
        : 'Job Opening — Direct Apply Form';

      if (
        posterFile &&
        typeof navigator.canShare === 'function' &&
        navigator.canShare({ files: [posterFile] }) &&
        typeof navigator.share === 'function'
      ) {
        await navigator.share({
          title,
          text: shareCaption,
          url: directApplyUrl,
          files: [posterFile],
        });
        toast({
          title: 'Shared with Poster & Apply Link!',
          description: 'पोस्टर और डायरेक्ट अप्लाई फॉर्म लिंक सफलतापूर्वक शेयर किया गया।',
        });
        return;
      }

      if (typeof navigator.share === 'function') {
        await navigator.share({
          title,
          text: shareCaption,
          url: directApplyUrl,
        });
        return;
      }

      await navigator.clipboard?.writeText(shareCaption);
      setCopiedCaption(true);
      setTimeout(() => setCopiedCaption(false), 2500);
      toast({
        title: 'Direct Apply Caption & Link Copied!',
        description: 'अब आप इसे WhatsApp, Facebook या Instagram पर सीधे पेस्ट कर सकते हैं।',
      });
    } catch (err: any) {
      if (err?.name !== 'AbortError') {
        toast({
          title: 'Share Panel Ready',
          description: 'नीचे दिए गए WhatsApp, Facebook या Download Poster बटन का उपयोग करें।',
        });
      }
    } finally {
      setSharingNative(false);
    }
  };

  const handleDownloadPoster = async () => {
    setDownloadingPoster(true);
    try {
      const file = await fetchPosterAsFile();
      if (!file) {
        toast({
          title: 'Poster Unavailable',
          description: 'पोस्टर डाउनलोड नहीं हो सका, कृपया फिर प्रयास करें।',
          variant: 'destructive',
        });
        return;
      }
      const url = URL.createObjectURL(file);
      const a = document.createElement('a');
      a.href = url;
      a.download = file.name;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      toast({
        title: 'Job Poster Downloaded!',
        description: 'अब आप यह पोस्टर WhatsApp Status, Instagram या Facebook पर Direct Apply लिंक के साथ पोस्ट कर सकते हैं।',
      });
    } finally {
      setDownloadingPoster(false);
    }
  };

  const handleCopyText = async (value: string, type: 'link' | 'caption') => {
    try {
      await navigator.clipboard?.writeText(value);
      if (type === 'link') {
        setCopiedLink(true);
        setTimeout(() => setCopiedLink(false), 2500);
      } else {
        setCopiedCaption(true);
        setTimeout(() => setCopiedCaption(false), 2500);
      }
      toast({
        title: type === 'link' ? 'Direct Apply Link Copied!' : 'Caption + Link Copied!',
        description: 'लिंक खुलते ही सीधे Apply Form खुलेगा और सोशल मीडिया पर जॉब पोस्टर दिखेगा।',
      });
    } catch {
      // Ignore clipboard failure
    }
  };

  const encodedUrl = encodeURIComponent(directApplyUrl);
  const encodedCaption = encodeURIComponent(shareCaption);

  const buttonClasses =
    variant === 'hero'
      ? 'h-13 px-6 rounded-2xl bg-gradient-to-r from-amber-400 via-orange-400 to-rose-500 hover:from-amber-300 hover:to-rose-400 text-slate-950 font-black uppercase text-xs tracking-wider shadow-xl border-b-4 border-amber-700 whitespace-nowrap'
      : variant === 'compact'
        ? 'h-11 px-4 rounded-2xl bg-gradient-to-r from-emerald-600 via-teal-600 to-sky-600 hover:from-emerald-700 hover:to-sky-700 text-white font-black uppercase text-xs tracking-wider shadow-lg border-b-4 border-emerald-900 whitespace-nowrap'
        : 'h-11 px-5 rounded-xl bg-gradient-to-r from-indigo-600 via-blue-600 to-emerald-600 hover:from-indigo-700 hover:to-emerald-700 text-white font-black uppercase text-xs tracking-wider shadow-lg border-b-4 border-indigo-900 whitespace-nowrap';

  return (
    <>
      <Button
        type="button"
        onClick={() => setOpen(true)}
        className={cn(buttonClasses, className)}
      >
        <Share2 className="h-4 w-4 mr-2 shrink-0" />
        <span>{label || 'Share Job Poster & Direct Apply'}</span>
      </Button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-2xl rounded-[28px] border-2 border-sky-200 bg-white text-slate-900 p-5 sm:p-7 max-h-[90dvh] overflow-y-auto">
          <DialogHeader className="space-y-1.5 text-left">
            <div className="flex flex-wrap items-center gap-2">
              <Badge className="bg-emerald-600 text-white border-none px-3 py-1 rounded-full font-black text-[10px] uppercase tracking-wider">
                <Sparkles className="h-3 w-3 mr-1 inline" /> Direct Apply Form + Poster
              </Badge>
              {effectiveRef && (
                <Badge className="bg-indigo-50 text-indigo-800 border border-indigo-200 px-3 py-1 rounded-full font-black text-[10px] uppercase">
                  Ref ID Attached: {effectiveRef}
                </Badge>
              )}
            </div>
            <DialogTitle className="text-xl sm:text-2xl font-black uppercase tracking-tight text-slate-950">
              Social Media Share (Poster + Direct Form)
            </DialogTitle>
            <DialogDescription className="text-xs sm:text-sm font-bold text-slate-600">
              शेयर करने पर यह लिंक सीधे Apply Form पर ले जाएगा ताकि कोई भी बिना लॉगिन तुरंत आवेदन कर सके — साथ में जॉब पोस्टर भी दिखेगा।
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-5 mt-2">
            {/* Job Selector when multiple live jobs exist and parent didn't lock a single job */}
            {!job?.id && liveJobs.length > 1 && (
              <div className="space-y-1.5">
                <label className="text-[11px] font-black uppercase tracking-wider text-slate-600 flex items-center gap-1.5">
                  <Briefcase className="h-3.5 w-3.5 text-sky-600" /> Select Live Job Poster to Share
                </label>
                <select
                  value={activeJob?.id || ''}
                  onChange={(e) => setSelectedJobId(e.target.value)}
                  className="w-full h-11 rounded-xl border-2 border-sky-200 bg-sky-50/50 px-3.5 text-xs sm:text-sm font-black text-slate-900 focus:outline-none focus:border-indigo-500"
                >
                  {liveJobs.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.title || 'Job Opening'} — {item.companyName || 'Dukaango'} ({item.location || 'India'})
                    </option>
                  ))}
                </select>
              </div>
            )}

            {/* Poster + Direct Job Summary Card */}
            <div className="rounded-2xl border-2 border-sky-200 bg-gradient-to-br from-sky-50/80 via-white to-indigo-50/80 overflow-hidden grid grid-cols-1 sm:grid-cols-12">
              <div className="sm:col-span-5 bg-slate-100 min-h-[160px] flex items-center justify-center border-b sm:border-b-0 sm:border-r border-sky-200">
                <img
                  src={posterPreviewUrl}
                  alt={activeJob?.title || 'Job Poster'}
                  referrerPolicy="no-referrer"
                  className="w-full h-48 sm:h-full object-cover"
                />
              </div>
              <div className="sm:col-span-7 p-4 space-y-2.5 flex flex-col justify-between">
                <div className="space-y-1">
                  <p className="text-[10px] font-black uppercase tracking-wider text-indigo-700">
                    {activeJob?.companyName || 'Dukaango Job Hub'}
                  </p>
                  <h3 className="text-base sm:text-lg font-black uppercase text-slate-950 leading-tight">
                    {activeJob?.title || 'Open Job — Direct Apply'}
                  </h3>
                  <p className="text-xs font-extrabold text-emerald-700">{salaryText}</p>
                  <p className="text-xs font-bold text-slate-600">
                    📍 {activeJob?.location || 'Pan India'} • {activeJob?.jobType || 'Full Time'}
                  </p>
                </div>

                <div className="flex flex-wrap gap-2 pt-1">
                  <Button
                    type="button"
                    size="sm"
                    disabled={sharingNative}
                    onClick={handleNativeShareWithPoster}
                    className="h-10 rounded-xl bg-gradient-to-r from-indigo-600 to-sky-600 hover:from-indigo-700 hover:to-sky-700 text-white font-black text-xs px-3.5"
                  >
                    {sharingNative ? (
                      <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" />
                    ) : (
                      <Share2 className="h-3.5 w-3.5 mr-1.5" />
                    )}
                    Share Poster + Form
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={downloadingPoster}
                    onClick={handleDownloadPoster}
                    className="h-10 rounded-xl border-2 border-sky-300 text-sky-900 hover:bg-sky-50 font-black text-xs px-3.5"
                  >
                    {downloadingPoster ? (
                      <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" />
                    ) : (
                      <Download className="h-3.5 w-3.5 mr-1.5" />
                    )}
                    Download Poster
                  </Button>
                </div>
              </div>
            </div>

            {/* Direct Apply Form URL Box */}
            <div className="rounded-2xl bg-slate-50 border-2 border-slate-200 p-3.5 space-y-2">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <span className="text-[11px] font-black uppercase tracking-wider text-slate-700">
                  Direct Apply Form Link (सीधे आवेदन लिंक + पोस्टर प्रीव्यू)
                </span>
                <a
                  href={directApplyUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-[11px] font-black text-indigo-700 hover:underline"
                >
                  Open Form <ExternalLink className="h-3 w-3" />
                </a>
              </div>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  readOnly
                  value={directApplyUrl}
                  onFocus={(e) => e.currentTarget.select()}
                  className="flex-1 h-10 rounded-xl border border-slate-300 bg-white px-3 text-xs font-mono font-bold text-slate-800"
                />
                <Button
                  type="button"
                  size="sm"
                  onClick={() => handleCopyText(directApplyUrl, 'link')}
                  className="h-10 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-black text-xs px-4 shrink-0"
                >
                  {copiedLink ? <Check className="h-4 w-4 mr-1.5 text-emerald-400" /> : <Copy className="h-4 w-4 mr-1.5" />}
                  {copiedLink ? 'Copied!' : 'Copy Link'}
                </Button>
              </div>
            </div>

            {/* 1-Click Social Media Platforms */}
            <div className="space-y-2">
              <p className="text-[11px] font-black uppercase tracking-wider text-slate-600">
                Share Directly on Social Media Platforms
              </p>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <Button
                  asChild
                  className="h-11 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-black text-xs"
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
                  className="h-11 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-black text-xs"
                >
                  <a
                    href={`https://www.facebook.com/sharer/sharer.php?u=${encodedUrl}`}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    Facebook
                  </a>
                </Button>
                <Button
                  asChild
                  className="h-11 rounded-xl bg-sky-500 hover:bg-sky-600 text-white font-black text-xs"
                >
                  <a
                    href={`https://t.me/share/url?url=${encodedUrl}&text=${encodedCaption}`}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    <Send className="h-4 w-4 mr-1.5" /> Telegram
                  </a>
                </Button>
                <Button
                  type="button"
                  onClick={() => handleCopyText(shareCaption, 'caption')}
                  className="h-11 rounded-xl bg-gradient-to-r from-fuchsia-600 to-pink-600 hover:from-fuchsia-700 hover:to-pink-700 text-white font-black text-xs"
                >
                  {copiedCaption ? <Check className="h-4 w-4 mr-1.5" /> : <Copy className="h-4 w-4 mr-1.5" />}
                  {copiedCaption ? 'Copied!' : 'Instagram / YT'}
                </Button>
              </div>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}

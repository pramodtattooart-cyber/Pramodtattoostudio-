'use client';

import { useState, useMemo, useEffect } from 'react';
import { useFirestore, useCollection } from '@/firebase';
import { collection, doc, deleteDoc, query, orderBy } from 'firebase/firestore';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  Plus,
  Trash2,
  Briefcase,
  Loader2,
  Search,
  ArrowUpRight,
  Copy,
  Check,
  CheckCircle2,
  Zap,
  Eye,
  Share2,
  MapPin,
  IndianRupee,
  Building2,
  Link2,
  MessageCircle,
  Send,
  Globe,
} from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { Input } from '@/components/ui/input';
import { format } from 'date-fns';
import type { Job } from '@/lib/types';
import Link from 'next/link';
import { QRCodeSVG } from 'qrcode.react';

export default function JobPostingsPage() {
  const db = useFirestore();
  const { data: jobs, loading } = useCollection<Job>(
    db ? query(collection(db, 'jobs'), orderBy('createdAt', 'desc')) : null
  );
  const { toast } = useToast();
  const [searchTerm, setSearchTerm] = useState('');
  const [origin, setOrigin] = useState('');
  const [previewJob, setPreviewJob] = useState<Job | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [copiedCaption, setCopiedCaption] = useState(false);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      setOrigin(window.location.origin);
    }
  }, []);

  const filteredJobs = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return jobs || [];
    return (jobs || []).filter(
      (job) =>
        (job.title || '').toLowerCase().includes(q) ||
        (job.companyName || '').toLowerCase().includes(q) ||
        (job.shortCode || job.id || '').toLowerCase().includes(q)
    );
  }, [jobs, searchTerm]);

  const getJobShareUrl = (job: Job) => {
    const code = job.shortCode || job.id;
    const base = origin || (typeof window !== 'undefined' ? window.location.origin : '');
    return base ? `${base}/j/${code}` : `/j/${code}`;
  };

  const getJobShareText = (job: Job) => {
    const url = getJobShareUrl(job);
    const salaryText =
      job.salaryMin || job.salaryMax
        ? `Salary: ₹${Number(job.salaryMin || 0).toLocaleString('en-IN')} – ₹${Number(job.salaryMax || 0).toLocaleString('en-IN')}`
        : '';
    const locText = job.location ? `Location: ${job.location}` : '';
    return [
      `🔥 ${job.title || 'New Job Opening'} — ${job.companyName || 'JobConnect Pro'}`,
      [salaryText, locText].filter(Boolean).join(' | '),
      `Apply Directly Now: ${url}`,
    ]
      .filter(Boolean)
      .join('\n');
  };

  const handleDeleteJob = (id: string) => {
    if (!db) return;
    deleteDoc(doc(db, 'jobs', id))
      .then(() => {
        if (previewJob?.id === id) setPreviewJob(null);
        toast({
          title: 'Job Post Deleted',
          description: 'Job signal permanently removed.',
          variant: 'destructive',
        });
      })
      .catch((err) => {
        console.error('Error deleting job:', err);
        toast({ title: 'Delete Error', description: 'Could not delete job post.', variant: 'destructive' });
      });
  };

  const copyJobLink = (job: Job) => {
    const link = getJobShareUrl(job);
    navigator.clipboard
      .writeText(link)
      .then(() => {
        setCopiedId(job.id);
        setTimeout(() => setCopiedId((prev) => (prev === job.id ? null : prev)), 1800);
        toast({ title: 'Job Link Copied!', description: link });
      })
      .catch((err) => {
        console.error('Error copying job link:', err);
        toast({ title: 'Copy Error', description: 'Could not copy link.', variant: 'destructive' });
      });
  };

  const copyFullShareMessage = (job: Job) => {
    const text = getJobShareText(job);
    navigator.clipboard
      .writeText(text)
      .then(() => {
        setCopiedCaption(true);
        setTimeout(() => setCopiedCaption(false), 1800);
        toast({
          title: 'Post Text & Link Copied!',
          description: 'अब आप इसे WhatsApp, Facebook, Instagram या कहीं भी Paste कर सकते हैं।',
        });
      })
      .catch(() => {
        toast({ title: 'Copy Error', description: 'Could not copy share message.', variant: 'destructive' });
      });
  };

  const handleNativeShare = (job: Job) => {
    const url = getJobShareUrl(job);
    const text = getJobShareText(job);
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      navigator
        .share({
          title: job.title || 'Job Opening',
          text,
          url,
        })
        .catch(() => copyJobLink(job));
    } else {
      setPreviewJob(job);
      copyJobLink(job);
    }
  };

  const previewUrl = previewJob ? getJobShareUrl(previewJob) : '';
  const previewShareText = previewJob ? getJobShareText(previewJob) : '';
  const previewPosterSrc = previewJob
    ? previewJob.posterUrl || previewJob.bannerUrl || previewJob.photoUrl || ''
    : '';

  return (
    <div className="space-y-10 pb-20 max-w-7xl mx-auto animate-in fade-in duration-700">
      <header className="flex flex-col md:flex-row md:items-end justify-between gap-6">
        <div className="space-y-2">
          <Badge className="bg-emerald-600 text-white border-none px-4 py-1 rounded-full font-black text-[10px] uppercase tracking-widest shadow-lg shadow-emerald-600/30">
            Master Node Archive
          </Badge>
          <h1 className="text-4xl lg:text-5xl font-black text-slate-900 tracking-tight uppercase leading-none">
            Recruitment <br /> Signals
          </h1>
          <p className="text-slate-500 font-medium text-sm">
            Manage global live opportunities, preview posters, and share links across social media.
          </p>
        </div>
        <div className="flex gap-4">
          <Button
            asChild
            className="h-14 px-8 rounded-2xl bg-indigo-600 hover:bg-indigo-700 shadow-xl font-black uppercase text-[10px] tracking-widest text-white transition-all active:scale-95"
          >
            <Link href="/admin/jobs">
              <Plus className="mr-3 h-4 w-4" /> Post New Signal
            </Link>
          </Button>
        </div>
      </header>

      <Card className="border-none shadow-2xl rounded-3xl sm:rounded-[48px] overflow-hidden bg-white">
        <CardHeader className="bg-slate-50/50 p-5 sm:p-8 lg:p-10 border-b border-slate-100 flex flex-col md:flex-row md:items-center justify-between gap-4 sm:gap-6">
          <div className="relative max-w-md w-full">
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 h-5 w-5 text-slate-400" />
            <Input
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search live signals..."
              className="h-12 sm:h-14 pl-12 bg-white border-none rounded-2xl font-bold shadow-inner focus-visible:ring-indigo-600"
            />
          </div>
          <div className="flex items-center gap-6">
            <div className="flex items-center gap-2 text-[10px] font-black text-slate-400 uppercase tracking-widest">
              <Zap className="h-4 w-4 text-amber-500" /> Active Nodes: {filteredJobs.length}
            </div>
          </div>
        </CardHeader>
        <CardContent className="p-0 overflow-x-auto">
          <Table className="min-w-[780px]">
            <TableHeader className="bg-slate-50/80">
              <TableRow className="border-slate-100 hover:bg-transparent">
                <TableHead className="px-6 sm:px-10 py-5 font-black uppercase text-[10px] tracking-[0.2em] text-slate-400">
                  Sync Inception
                </TableHead>
                <TableHead className="font-black uppercase text-[10px] tracking-[0.2em] text-slate-400">
                  Signal Identity (Preview &amp; Share)
                </TableHead>
                <TableHead className="font-black uppercase text-[10px] tracking-[0.2em] text-slate-400 text-center">
                  Protocol Status
                </TableHead>
                <TableHead className="font-black uppercase text-[10px] tracking-[0.2em] text-slate-400 text-right">
                  Node Fee
                </TableHead>
                <TableHead className="text-right pr-6 sm:pr-10 font-black uppercase text-[10px] tracking-[0.2em] text-slate-400">
                  Command
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableRow>
                  <TableCell colSpan={5} className="text-center py-24">
                    <Loader2 className="animate-spin h-10 w-10 text-indigo-600 mx-auto" />
                  </TableCell>
                </TableRow>
              ) : filteredJobs.length === 0 ? (
                <TableRow>
                  <TableCell
                    colSpan={5}
                    className="text-center py-24 font-black uppercase text-slate-300 tracking-widest"
                  >
                    No signals detected in current grid.
                  </TableCell>
                </TableRow>
              ) : (
                filteredJobs.map((job, idx) => {
                  const shortCode = job.shortCode || job.id;
                  const thumbSrc = job.posterUrl || job.bannerUrl || job.photoUrl || '';
                  const isCopied = copiedId === job.id;

                  return (
                    <TableRow
                      key={`job-signal-${job.id}-${idx}`}
                      className="hover:bg-slate-50/50 transition-colors border-slate-100 group"
                    >
                      <TableCell className="px-6 sm:px-10 py-6">
                        <div className="flex flex-col">
                          <span className="text-sm font-black text-slate-900">
                            {job.createdAt ? format(new Date(job.createdAt), 'dd MMM yyyy') : 'Recently'}
                          </span>
                          <span className="text-[10px] font-bold text-slate-400 uppercase mt-1">
                            {job.createdAt ? format(new Date(job.createdAt), 'hh:mm aa') : ''}
                          </span>
                        </div>
                      </TableCell>
                      <TableCell>
                        <div className="flex items-start gap-4">
                          <button
                            type="button"
                            onClick={() => setPreviewJob(job)}
                            title="Preview Full Job Poster"
                            className="h-14 w-14 sm:h-16 sm:w-16 rounded-2xl bg-slate-100 overflow-hidden shadow-md shrink-0 flex items-center justify-center border-2 border-indigo-100 hover:border-indigo-400 transition-all cursor-pointer relative group/thumb"
                          >
                            {thumbSrc ? (
                              <img
                                src={thumbSrc}
                                className="h-full w-full object-contain bg-white"
                                alt={job.title || 'Poster'}
                              />
                            ) : (
                              <Briefcase className="h-6 w-6 text-indigo-600" />
                            )}
                            <span className="absolute inset-0 bg-slate-900/40 opacity-0 group-hover/thumb:opacity-100 transition-opacity flex items-center justify-center">
                              <Eye className="h-5 w-5 text-white" />
                            </span>
                          </button>

                          <div className="min-w-0 space-y-1.5">
                            <button
                              type="button"
                              onClick={() => setPreviewJob(job)}
                              className="text-left font-black text-slate-900 hover:text-indigo-700 text-sm sm:text-base uppercase leading-tight tracking-tight cursor-pointer block"
                            >
                              {job.title}
                            </button>

                            <div className="text-[10px] font-bold text-indigo-600 uppercase tracking-widest flex flex-wrap items-center gap-2">
                              <span className="flex items-center gap-1">
                                <CheckCircle2 className="h-3 w-3" /> {job.companyName}
                              </span>
                              <Link
                                href={`/j/${shortCode}`}
                                className="px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-700 font-mono lowercase hover:underline"
                              >
                                /j/{shortCode}
                              </Link>
                            </div>

                            {/* Quick Inline Preview / Copy / Share Actions */}
                            <div className="flex flex-wrap items-center gap-1.5 pt-1">
                              <button
                                type="button"
                                onClick={() => setPreviewJob(job)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-sky-50 hover:bg-sky-100 border border-sky-200 text-sky-800 font-black text-[10px] uppercase tracking-wider cursor-pointer transition-colors"
                              >
                                <Eye className="h-3 w-3" /> Preview / View
                              </button>
                              <button
                                type="button"
                                onClick={() => copyJobLink(job)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 text-indigo-800 font-black text-[10px] uppercase tracking-wider cursor-pointer transition-colors"
                              >
                                {isCopied ? <Check className="h-3 w-3 text-emerald-600" /> : <Copy className="h-3 w-3" />}
                                {isCopied ? 'Copied!' : 'Copy Link'}
                              </button>
                              <button
                                type="button"
                                onClick={() => setPreviewJob(job)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-800 font-black text-[10px] uppercase tracking-wider cursor-pointer transition-colors"
                              >
                                <Share2 className="h-3 w-3" /> Share
                              </button>
                            </div>
                          </div>
                        </div>
                      </TableCell>
                      <TableCell className="text-center">
                        <Badge className="bg-emerald-50 text-emerald-600 border-none uppercase text-[8px] font-black tracking-widest px-4 py-1.5 rounded-full shadow-sm flex items-center justify-center gap-2 mx-auto w-fit">
                          <span className="h-1.5 w-1.5 bg-emerald-500 rounded-full animate-pulse" />{' '}
                          {job.status || 'LIVE'}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right">
                        <span className="text-sm font-black text-slate-900">₹ {job.trainingFee || 0}</span>
                      </TableCell>
                      <TableCell className="text-right pr-6 sm:pr-10">
                        <div className="flex items-center justify-end gap-1.5">
                          <Button
                            onClick={() => setPreviewJob(job)}
                            variant="ghost"
                            size="icon"
                            className="h-10 w-10 text-sky-600 hover:text-sky-800 hover:bg-sky-50 rounded-2xl"
                            title="Preview Poster & Share"
                          >
                            <Eye className="h-4 w-4 sm:h-5 sm:w-5" />
                          </Button>
                          <Button
                            onClick={() => copyJobLink(job)}
                            variant="ghost"
                            size="icon"
                            className="h-10 w-10 text-slate-500 hover:text-indigo-600 hover:bg-indigo-50 rounded-2xl"
                            title="Copy Short Apply Link"
                          >
                            {isCopied ? (
                              <Check className="h-4 w-4 text-emerald-600" />
                            ) : (
                              <Copy className="h-4 w-4 sm:h-5 sm:w-5" />
                            )}
                          </Button>
                          <Button
                            asChild
                            variant="ghost"
                            size="icon"
                            className="h-10 w-10 text-slate-500 hover:text-blue-600 hover:bg-blue-50 rounded-2xl shadow-sm"
                            title="Open Apply Form"
                          >
                            <Link href={`/j/${shortCode}`}>
                              <ArrowUpRight className="h-5 w-5" />
                            </Link>
                          </Button>
                          <Button
                            onClick={() => handleDeleteJob(job.id)}
                            variant="ghost"
                            size="icon"
                            className="h-10 w-10 text-slate-300 hover:text-red-600 hover:bg-red-50 rounded-2xl transition-all"
                            title="Delete Job"
                          >
                            <Trash2 className="h-5 w-5" />
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {/* JOB POST PREVIEW & SOCIAL MEDIA SHARE MODAL */}
      <Dialog open={Boolean(previewJob)} onOpenChange={(open) => !open && setPreviewJob(null)}>
        <DialogContent className="rounded-3xl max-w-3xl max-h-[90dvh] overflow-y-auto p-5 sm:p-7">
          {previewJob && (
            <div className="space-y-6">
              <DialogHeader className="text-left space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge className="bg-emerald-100 text-emerald-800 border-none text-[10px] font-black uppercase px-3 py-0.5">
                    {previewJob.status || 'Published'}
                  </Badge>
                  <span className="text-xs font-black text-indigo-700 inline-flex items-center gap-1">
                    <Building2 className="h-3.5 w-3.5" /> {previewJob.companyName || 'JobConnect Pro'}
                  </span>
                </div>
                <DialogTitle className="text-2xl font-black text-slate-900 tracking-tight uppercase">
                  {previewJob.title}
                </DialogTitle>
                <DialogDescription className="text-xs font-bold text-slate-500">
                  पूरा पोस्टर प्रिव्यू देखें और किसी भी सोशल मीडिया पर डायरेक्ट शेयर या कॉपी-पेस्ट करें।
                </DialogDescription>
              </DialogHeader>

              {/* FULL UNCROPPED POSTER IMAGE PREVIEW */}
              {previewPosterSrc && (
                <div className="rounded-2xl bg-slate-50 border-2 border-slate-200 p-2 sm:p-3 flex items-center justify-center">
                  <img
                    src={previewPosterSrc}
                    alt={previewJob.title || 'Job Poster'}
                    referrerPolicy="no-referrer"
                    className="w-full h-auto max-h-[420px] object-contain rounded-xl"
                  />
                </div>
              )}

              {/* KEY JOB DETAILS */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="rounded-2xl bg-emerald-50 border border-emerald-200 p-3.5">
                  <p className="text-[10px] font-black uppercase text-emerald-700">Salary Range</p>
                  <p className="text-sm font-black text-emerald-950 mt-0.5 flex items-center gap-1 tabular-nums">
                    <IndianRupee className="h-3.5 w-3.5" />
                    ₹{Number(previewJob.salaryMin || 0).toLocaleString('en-IN')} – ₹
                    {Number(previewJob.salaryMax || 0).toLocaleString('en-IN')}
                  </p>
                </div>
                <div className="rounded-2xl bg-sky-50 border border-sky-200 p-3.5">
                  <p className="text-[10px] font-black uppercase text-sky-700">Location</p>
                  <p className="text-sm font-black text-sky-950 mt-0.5 flex items-center gap-1 truncate">
                    <MapPin className="h-3.5 w-3.5 shrink-0" />
                    {previewJob.location || 'Pan India'}
                  </p>
                </div>
                <div className="rounded-2xl bg-indigo-50 border border-indigo-200 p-3.5">
                  <p className="text-[10px] font-black uppercase text-indigo-700">Training / Reg Fee</p>
                  <p className="text-sm font-black text-indigo-950 mt-0.5 tabular-nums">
                    ₹{Number(previewJob.trainingFee || 0).toLocaleString('en-IN')}
                  </p>
                </div>
              </div>

              {previewJob.description && (
                <p className="text-xs sm:text-sm font-semibold text-slate-600 leading-relaxed bg-slate-50 rounded-2xl p-4 border border-slate-200">
                  {previewJob.description}
                </p>
              )}

              {/* SHARE LINK & SOCIAL MEDIA SHARE HUB */}
              <div className="rounded-3xl bg-gradient-to-br from-indigo-50 via-sky-50 to-emerald-50 border-2 border-indigo-200 p-4 sm:p-5 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="space-y-1 flex-1 min-w-0">
                    <p className="text-xs font-black uppercase tracking-wider text-indigo-800 flex items-center gap-1.5">
                      <Link2 className="h-4 w-4" /> Direct Apply &amp; Share Link (Copy / Paste)
                    </p>
                    <div className="flex flex-col sm:flex-row gap-2 pt-1">
                      <Input
                        readOnly
                        value={previewUrl}
                        onFocus={(e) => e.currentTarget.select()}
                        className="h-11 bg-white border-2 border-indigo-200 rounded-xl font-mono font-bold text-xs text-slate-900"
                      />
                      <Button
                        type="button"
                        onClick={() => copyJobLink(previewJob)}
                        className="h-11 px-5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-black text-xs shrink-0"
                      >
                        {copiedId === previewJob.id ? (
                          <>
                            <Check className="h-4 w-4 mr-1.5" /> Link Copied!
                          </>
                        ) : (
                          <>
                            <Copy className="h-4 w-4 mr-1.5" /> Copy Link
                          </>
                        )}
                      </Button>
                    </div>
                  </div>

                  {previewUrl && (
                    <div className="bg-white p-2.5 rounded-2xl border-2 border-indigo-200 shadow-sm w-fit mx-auto sm:mx-0 shrink-0">
                      <QRCodeSVG value={previewUrl} size={76} level="M" />
                    </div>
                  )}
                </div>

                {/* SOCIAL MEDIA ONE-TAP SHARE BUTTONS */}
                <div className="space-y-2 pt-1">
                  <p className="text-[11px] font-black uppercase tracking-wider text-slate-600">
                    Share on Social Media (सोशल मीडिया पर शेयर करें)
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <Button
                      asChild
                      size="sm"
                      className="h-10 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-black text-xs"
                    >
                      <a
                        href={`https://wa.me/?text=${encodeURIComponent(previewShareText)}`}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        <MessageCircle className="h-4 w-4 mr-1.5" /> WhatsApp
                      </a>
                    </Button>

                    <Button
                      asChild
                      size="sm"
                      className="h-10 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-black text-xs"
                    >
                      <a
                        href={`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(previewUrl)}`}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        <Globe className="h-4 w-4 mr-1.5" /> Facebook
                      </a>
                    </Button>

                    <Button
                      asChild
                      size="sm"
                      className="h-10 px-4 rounded-xl bg-sky-500 hover:bg-sky-600 text-white font-black text-xs"
                    >
                      <a
                        href={`https://t.me/share/url?url=${encodeURIComponent(previewUrl)}&text=${encodeURIComponent(previewShareText)}`}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        <Send className="h-4 w-4 mr-1.5" /> Telegram
                      </a>
                    </Button>

                    <Button
                      asChild
                      size="sm"
                      className="h-10 px-4 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-black text-xs"
                    >
                      <a
                        href={`https://twitter.com/intent/tweet?text=${encodeURIComponent(previewShareText)}`}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        <Share2 className="h-4 w-4 mr-1.5" /> X / Twitter
                      </a>
                    </Button>

                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => copyFullShareMessage(previewJob)}
                      className="h-10 px-4 rounded-xl bg-white hover:bg-indigo-50 border-2 border-indigo-200 text-indigo-800 font-black text-xs"
                    >
                      {copiedCaption ? (
                        <>
                          <Check className="h-4 w-4 mr-1.5 text-emerald-600" /> Post Text Copied!
                        </>
                      ) : (
                        <>
                          <Copy className="h-4 w-4 mr-1.5" /> Copy Post Text + Link
                        </>
                      )}
                    </Button>

                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => handleNativeShare(previewJob)}
                      className="h-10 px-4 rounded-xl bg-white hover:bg-emerald-50 border-2 border-emerald-200 text-emerald-800 font-black text-xs"
                    >
                      <Share2 className="h-4 w-4 mr-1.5" /> More Apps
                    </Button>
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <Button
                  asChild
                  className="h-11 px-5 rounded-xl bg-gradient-to-r from-indigo-600 to-sky-600 hover:from-indigo-700 hover:to-sky-700 text-white font-black text-xs uppercase tracking-wider"
                >
                  <Link href={`/j/${previewJob.shortCode || previewJob.id}`}>
                    Open Live Apply Form <ArrowUpRight className="h-4 w-4 ml-1.5" />
                  </Link>
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setPreviewJob(null)}
                  className="h-11 px-5 rounded-xl font-black text-xs"
                >
                  Close
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

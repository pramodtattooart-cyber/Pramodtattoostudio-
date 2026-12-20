'use client';

import { useState, useMemo, useRef, useEffect, useCallback } from 'react';
import { useFirestore, useUser, useDoc, useCollection } from '@/firebase';
import { collection, doc, setDoc } from 'firebase/firestore';
import { useVendorAuth } from '@/hooks/useVendorAuth';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import {
  Play,
  RotateCcw,
  CheckCircle2,
  GraduationCap,
  FileText,
  Clock,
  Eye,
  Search,
  Sparkles,
  Award,
  MonitorPlay,
  Loader2,
  BookmarkCheck,
  ShieldCheck,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { useToast } from '@/hooks/use-toast';
import { TrainingVideoThumbnail } from '@/components/TrainingVideoThumbnail';
import {
  extractYouTubeId,
  formatRoleBadges,
  formatSeconds,
  getCourseThumbnail,
  isCourseVisibleToRole,
  normalizeRoleForTraining,
  type TrainingCourseItem,
  type TrainingUserSummary,
  type TrainingVideoProgressItem,
} from '@/lib/training-utils';

export default function TrainingCenterPage() {
  const { user, loading: authLoading } = useUser();
  const { currentUser } = useVendorAuth();
  const db = useFirestore();
  const { toast } = useToast();

  const [selectedCourseId, setSelectedCourseId] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [replayNonce, setReplayNonce] = useState(0);
  const [forceStartFromZero, setForceStartFromZero] = useState(false);
  const [isPlayerStarted, setIsPlayerStarted] = useState(false);
  const [savingProgress, setSavingProgress] = useState(false);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const lastSavedTimeRef = useRef<number>(0);

  const profileRef = useMemo(() => (db && user ? doc(db, 'candidates', user.uid) : null), [db, user]);
  const { data: profile } = useDoc<any>(profileRef);

  const coursesQuery = useMemo(() => (db ? collection(db, 'training_courses') : null), [db]);
  const { data: rawCourses, loading: coursesLoading } = useCollection<TrainingCourseItem>(coursesQuery as any);

  const progressSummaryRef = useMemo(
    () => (db && user ? doc(db, 'training_progress', user.uid) : null),
    [db, user]
  );
  const { data: progressSummary } = useDoc<TrainingUserSummary>(progressSummaryRef as any);

  const videoProgressQuery = useMemo(
    () => (db && user ? collection(db, 'training_progress', user.uid, 'videos') : null),
    [db, user]
  );
  const { data: videoProgressList } = useCollection<TrainingVideoProgressItem>(videoProgressQuery as any);

  const userTrainingRole = useMemo(
    () => normalizeRoleForTraining(currentUser?.role || profile?.role),
    [currentUser?.role, profile?.role]
  );

  // Filter only active courses assigned to this user's role — videos NEVER disappear after completion
  const assignedCourses = useMemo(() => {
    const list = (rawCourses || []).filter((c) => isCourseVisibleToRole(c, userTrainingRole));
    return [...list].sort((a, b) =>
      String(b.updatedAt || b.createdAt || '').localeCompare(String(a.updatedAt || a.createdAt || ''))
    );
  }, [rawCourses, userTrainingRole]);

  const categories = useMemo(() => {
    const set = new Set<string>(['All']);
    assignedCourses.forEach((c) => {
      if (c.category) set.add(c.category);
    });
    return Array.from(set);
  }, [assignedCourses]);

  const filteredCourses = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return assignedCourses.filter((c) => {
      const catOk = categoryFilter === 'All' || (c.category || 'General') === categoryFilter;
      const searchOk =
        !q ||
        [c.title, c.description, c.category]
          .filter(Boolean)
          .join(' ')
          .toLowerCase()
          .includes(q);
      return catOk && searchOk;
    });
  }, [assignedCourses, categoryFilter, searchTerm]);

  const progressMap = useMemo(() => {
    const map: Record<string, TrainingVideoProgressItem> = {};
    (videoProgressList || []).forEach((item) => {
      const key = item.videoId || item.id;
      map[key] = item;
    });
    return map;
  }, [videoProgressList]);

  // Select first available course automatically
  useEffect(() => {
    if (!selectedCourseId && assignedCourses.length > 0) {
      setSelectedCourseId(assignedCourses[0].id);
    } else if (selectedCourseId && !assignedCourses.some((c) => c.id === selectedCourseId) && assignedCourses.length > 0) {
      setSelectedCourseId(assignedCourses[0].id);
    }
  }, [assignedCourses, selectedCourseId]);

  const activeCourse = useMemo(
    () => assignedCourses.find((c) => c.id === selectedCourseId) || assignedCourses[0] || null,
    [assignedCourses, selectedCourseId]
  );

  const activeProgress = activeCourse ? progressMap[activeCourse.id] : undefined;

  const completedAssignedIds = useMemo(() => {
    const fromSub = assignedCourses
      .filter((c) => Boolean(progressMap[c.id]?.completed))
      .map((c) => c.id);
    const fromSummary = Array.isArray(progressSummary?.completedVideoIds)
      ? progressSummary!.completedVideoIds.filter((id) => assignedCourses.some((c) => c.id === id))
      : [];
    return Array.from(new Set([...fromSub, ...fromSummary]));
  }, [assignedCourses, progressMap, progressSummary]);

  const totalAssigned = assignedCourses.length;
  const completedCount = completedAssignedIds.length;
  const completionPercent =
    totalAssigned > 0 ? Math.min(100, Math.round((completedCount / totalAssigned) * 100)) : 0;

  // Separate persistent completion status — NEVER resets when replaying videos!
  const isOverallTrainingCompleted = Boolean(
    progressSummary?.trainingCompleted ||
      profile?.trainingCompleted ||
      (totalAssigned > 0 && completedCount >= totalAssigned)
  );

  const totalWatchSessions = useMemo(() => {
    return Object.values(progressMap).reduce((sum, item) => sum + (Number(item.watchCount) || 0), 0);
  }, [progressMap]);

  /**
   * Persist per-video & summary progress to Firestore.
   * CRITICAL: `completed` can only transition false -> true and NEVER resets back to false on replay.
   */
  const persistVideoProgress = useCallback(
    async (
      course: TrainingCourseItem,
      opts: {
        watchedSeconds?: number;
        durationSeconds?: number;
        markCompleted?: boolean;
        incrementWatchCount?: boolean;
      }
    ) => {
      if (!db || !user) return;
      const existing = progressMap[course.id];
      const nowIso = new Date().toISOString();

      const nextCompleted = Boolean(existing?.completed || opts.markCompleted);
      const nextCompletedAt =
        existing?.completedAt || (nextCompleted ? nowIso : undefined);
      const nextWatchCount =
        (Number(existing?.watchCount) || 0) + (opts.incrementWatchCount ? 1 : 0);
      const nextWatchedSeconds =
        typeof opts.watchedSeconds === 'number'
          ? Math.max(0, Math.floor(opts.watchedSeconds))
          : Number(existing?.watchedSeconds) || 0;
      const nextDurationSeconds =
        typeof opts.durationSeconds === 'number' && opts.durationSeconds > 0
          ? Math.floor(opts.durationSeconds)
          : Number(existing?.durationSeconds) || 0;

      const videoDocPayload: Record<string, any> = {
        videoId: course.id,
        videoTitle: course.title,
        completed: nextCompleted,
        watchedSeconds: nextWatchedSeconds,
        durationSeconds: nextDurationSeconds,
        watchCount: Math.max(nextWatchCount, nextCompleted || nextWatchedSeconds > 0 ? 1 : 0),
        lastWatchedAt: nowIso,
        updatedAt: nowIso,
      };
      if (nextCompletedAt) {
        videoDocPayload.completedAt = nextCompletedAt;
      }

      const nextCompletedIds = nextCompleted
        ? Array.from(new Set([...completedAssignedIds, course.id]))
        : completedAssignedIds;
      const nextOverallDone = Boolean(
        isOverallTrainingCompleted ||
          (totalAssigned > 0 && nextCompletedIds.length >= totalAssigned)
      );
      const nextProgressPct =
        totalAssigned > 0
          ? Math.min(100, Math.round((nextCompletedIds.length / totalAssigned) * 100))
          : nextOverallDone
          ? 100
          : 0;

      const summaryPayload: Record<string, any> = {
        uid: user.uid,
        userName: profile?.name || currentUser?.ownerName || user.displayName || 'Verified Member',
        userEmail: user.email || profile?.email || '',
        userRole: userTrainingRole,
        completedVideoIds: nextCompletedIds,
        completedCount: nextCompletedIds.length,
        totalAssignedCount: totalAssigned,
        totalWatchSessions:
          totalWatchSessions + (opts.incrementWatchCount ? 1 : 0),
        trainingCompleted: nextOverallDone,
        lastWatchedVideoId: course.id,
        lastWatchedVideoTitle: course.title,
        lastWatchedAt: nowIso,
        updatedAt: nowIso,
      };
      if (progressSummary?.completedAt || nextOverallDone) {
        summaryPayload.completedAt = progressSummary?.completedAt || nowIso;
      }

      try {
        await setDoc(doc(db, 'training_progress', user.uid, 'videos', course.id), videoDocPayload, {
          merge: true,
        });
        await setDoc(doc(db, 'training_progress', user.uid), summaryPayload, { merge: true });
        await setDoc(
          doc(db, 'candidates', user.uid),
          {
            trainingProgress: Math.max(Number(profile?.trainingProgress) || 0, nextProgressPct),
            trainingCompleted: nextOverallDone,
            updatedAt: nowIso,
          },
          { merge: true }
        );
      } catch (err) {
        console.error('Failed to save training progress:', err);
      }
    },
    [
      db,
      user,
      progressMap,
      completedAssignedIds,
      isOverallTrainingCompleted,
      totalAssigned,
      totalWatchSessions,
      profile,
      currentUser,
      userTrainingRole,
      progressSummary,
    ]
  );

  const handleSelectCourse = (course: TrainingCourseItem, replayFromZero = false) => {
    setSelectedCourseId(course.id);
    setForceStartFromZero(replayFromZero);
    setIsPlayerStarted(true);
    setReplayNonce((n) => n + 1);
    lastSavedTimeRef.current = 0;

    if (replayFromZero) {
      persistVideoProgress(course, {
        watchedSeconds: 0,
        incrementWatchCount: true,
      });
      toast({
        title: 'Replaying from Start (0:00)',
        description: `आप "${course.title}" फिर से देख रहे हैं। आपका Training Completion Status सुरक्षित है।`,
      });
    } else {
      persistVideoProgress(course, {
        incrementWatchCount: true,
      });
    }

    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const handleReplayActiveFromStart = () => {
    if (!activeCourse) return;
    setForceStartFromZero(true);
    setIsPlayerStarted(true);
    setReplayNonce((n) => n + 1);
    if (videoRef.current) {
      videoRef.current.currentTime = 0;
      videoRef.current.play().catch(() => {});
    }
    persistVideoProgress(activeCourse, {
      watchedSeconds: 0,
      incrementWatchCount: true,
    });
    toast({
      title: 'Replay Started (0:00)',
      description: 'वीडियो शुरुआत से शुरू हो गया है — आपका Completed स्टेटस नहीं बदलेगा।',
    });
  };

  const handleMarkActiveCompleted = async () => {
    if (!activeCourse) return;
    setSavingProgress(true);
    await persistVideoProgress(activeCourse, {
      markCompleted: true,
      watchedSeconds: videoRef.current ? videoRef.current.currentTime : activeProgress?.watchedSeconds || 0,
      durationSeconds: videoRef.current?.duration || activeProgress?.durationSeconds || 0,
    });
    setSavingProgress(false);
    toast({
      title: 'Video Marked Completed ✓',
      description: `"${activeCourse.title}" पूरा हो गया है। आप इसे कभी भी दोबारा Replay कर सकते हैं।`,
    });
  };

  const handleHtml5LoadedMetadata = () => {
    if (!videoRef.current || !activeCourse) return;
    if (forceStartFromZero) {
      videoRef.current.currentTime = 0;
      return;
    }
    const savedSec = Number(activeProgress?.watchedSeconds) || 0;
    const duration = videoRef.current.duration || 0;
    if (savedSec > 2 && (!duration || savedSec < duration - 3)) {
      videoRef.current.currentTime = savedSec;
    }
  };

  const handleHtml5TimeUpdate = () => {
    if (!videoRef.current || !activeCourse) return;
    const current = videoRef.current.currentTime;
    const duration = videoRef.current.duration || 0;
    if (Math.abs(current - lastSavedTimeRef.current) >= 5) {
      lastSavedTimeRef.current = current;
      const reachedEnd = duration > 0 && current / duration >= 0.9;
      persistVideoProgress(activeCourse, {
        watchedSeconds: current,
        durationSeconds: duration,
        markCompleted: reachedEnd,
      });
    }
  };

  const handleHtml5Ended = () => {
    if (!activeCourse) return;
    const duration = videoRef.current?.duration || 0;
    persistVideoProgress(activeCourse, {
      watchedSeconds: duration,
      durationSeconds: duration,
      markCompleted: true,
    });
    toast({
      title: 'Module Completed! 🎉',
      description: 'आपका प्रोग्रेस सेव हो गया है। आप कभी भी Replay बटन से दोबारा देख सकते हैं।',
    });
  };

  if (authLoading || coursesLoading) {
    return (
      <div className="min-h-[60vh] flex flex-col items-center justify-center gap-4">
        <div className="w-16 h-16 rounded-3xl bg-gradient-to-br from-sky-500 to-indigo-600 flex items-center justify-center shadow-xl border-2 border-white">
          <Loader2 className="h-8 w-8 animate-spin text-white" />
        </div>
        <p className="text-xs font-black uppercase tracking-widest text-sky-800">
          Loading Training Center...
        </p>
      </div>
    );
  }

  const activeYoutubeId = activeCourse ? extractYouTubeId(activeCourse.videoUrl) : null;
  const resumeStartSec =
    forceStartFromZero ? 0 : Math.floor(Number(activeProgress?.watchedSeconds) || 0);

  return (
    <div className="space-y-8 pb-20 max-w-7xl mx-auto animate-in fade-in duration-500">
      {/* Bright Light 3D Header */}
      <header className="box-3d-sky rounded-[32px] p-6 sm:p-8 lg:p-10 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <Badge className="bg-gradient-to-r from-sky-600 to-indigo-600 text-white border-none px-4 py-1 rounded-full font-black text-[10px] uppercase tracking-widest shadow-sm">
              <GraduationCap className="h-3.5 w-3.5 mr-1.5 inline" /> Training &amp; Replay Center
            </Badge>
            <Badge className="bg-white text-sky-800 border-2 border-sky-200 px-3 py-1 rounded-full font-black text-[10px] uppercase">
              Role: {userTrainingRole.toUpperCase()}
            </Badge>
          </div>
          <h1 className="text-3xl sm:text-4xl lg:text-5xl font-black text-slate-950 tracking-tight uppercase leading-tight">
            VIDEO <span className="text-sky-700">TRAINING HUB</span>
          </h1>
          <p className="text-sm sm:text-base font-bold text-slate-700 max-w-2xl">
            एडमिन द्वारा जोड़े गए सभी ट्रेनिंग वीडियो यहां हमेशा उपलब्ध रहेंगे — ट्रेनिंग पूरी होने के बाद भी आप इन्हें कभी भी दोबारा (Replay) या जहां से छोड़ा था वहां से (Resume) देख सकते हैं।
          </p>
        </div>

        {/* Live Progress Summary Tile */}
        <div className="grid grid-cols-3 gap-3 shrink-0">
          <div className="bg-white/95 border-2 border-sky-200 rounded-2xl p-4 text-center shadow-sm min-w-[96px]">
            <p className="text-[10px] font-black uppercase text-slate-500">Videos</p>
            <p className="text-2xl sm:text-3xl font-black text-sky-700">{totalAssigned}</p>
          </div>
          <div className="bg-white/95 border-2 border-emerald-200 rounded-2xl p-4 text-center shadow-sm min-w-[96px]">
            <p className="text-[10px] font-black uppercase text-slate-500">Completed</p>
            <p className="text-2xl sm:text-3xl font-black text-emerald-700">
              {completedCount}/{totalAssigned}
            </p>
          </div>
          <div className="bg-white/95 border-2 border-violet-200 rounded-2xl p-4 text-center shadow-sm min-w-[96px]">
            <p className="text-[10px] font-black uppercase text-slate-500">Replays</p>
            <p className="text-2xl sm:text-3xl font-black text-violet-700">{totalWatchSessions}</p>
          </div>
        </div>
      </header>

      {/* Separate Persistent Training Completed Status Banner (NEVER hides videos!) */}
      {isOverallTrainingCompleted ? (
        <div className="box-3d-emerald rounded-[28px] p-5 sm:p-7 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="w-14 h-14 rounded-2xl bg-emerald-600 text-white border-2 border-white shadow-lg flex items-center justify-center shrink-0">
              <Award className="h-8 w-8" />
            </div>
            <div>
              <Badge className="bg-emerald-600 text-white border-none text-[10px] font-black uppercase tracking-widest mb-1">
                TRAINING COMPLETED ✓ PERMANENT BADGE
              </Badge>
              <h2 className="text-xl sm:text-2xl font-black text-emerald-950">
                बधाई हो! आपकी ट्रेनिंग पूरी हो चुकी है — सभी वीडियो Replay के लिए हमेशा उपलब्ध हैं
              </h2>
              <p className="text-xs sm:text-sm font-bold text-slate-700 mt-0.5">
                कोई भी वीडियो दोबारा देखने (Replay) पर आपका Completed स्टेटस कभी Reset नहीं होगा।
              </p>
            </div>
          </div>
          <div className="bg-white px-5 py-3 rounded-2xl border-2 border-emerald-300 text-center shrink-0 shadow-sm">
            <p className="text-[10px] font-black uppercase text-emerald-700">Status</p>
            <p className="text-xl font-black text-emerald-700">100% DONE</p>
          </div>
        </div>
      ) : (
        <div className="box-3d-violet rounded-[28px] p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-2xl bg-violet-600 text-white border-2 border-white shadow-md flex items-center justify-center shrink-0">
              <Sparkles className="h-6 w-6" />
            </div>
            <div>
              <p className="text-xs font-black uppercase text-violet-800 tracking-wider">
                Training Progress • {completionPercent}% Complete
              </p>
              <p className="text-sm font-bold text-slate-700">
                सभी ट्रेनिंग वीडियो देखें और &quot;Mark Completed&quot; करें। आपका समय ऑटोमैटिक सेव होता रहता है।
              </p>
            </div>
          </div>
          <div className="w-full sm:w-56 h-3.5 bg-white rounded-full overflow-hidden border-2 border-violet-200">
            <div
              className="h-full bg-gradient-to-r from-sky-500 via-violet-500 to-emerald-500 transition-all duration-500"
              style={{ width: `${completionPercent}%` }}
            />
          </div>
        </div>
      )}

      {/* Main Inline Video Player + Playlist */}
      {assignedCourses.length === 0 ? (
        <Card className="box-3d-global rounded-[32px] p-12 text-center space-y-4">
          <div className="w-16 h-16 rounded-3xl bg-sky-100 text-sky-600 flex items-center justify-center mx-auto border-2 border-sky-200">
            <MonitorPlay className="h-8 w-8" />
          </div>
          <h2 className="text-2xl font-black text-slate-950 uppercase">No Training Videos Assigned Yet</h2>
          <p className="text-sm font-bold text-slate-600 max-w-md mx-auto">
            जैसे ही Admin नए Training Videos अपलोड या Assign करेंगे, वे तुरंत यहां लाइव दिखने लगेंगे।
          </p>
        </Card>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          {/* Active Inline Video Player */}
          <div className="lg:col-span-8 space-y-6">
            {activeCourse && (
              <Card className="box-3d-global rounded-[32px] overflow-hidden">
                {/* Inline Player Surface (Thumbnail + Play Button until clicked) */}
                <div className="relative aspect-video bg-slate-950 border-b-2 border-sky-200 overflow-hidden">
                  {!isPlayerStarted ? (
                    <TrainingVideoThumbnail
                      title={activeCourse.title}
                      videoUrl={activeCourse.videoUrl}
                      thumbnailUrl={activeCourse.thumbnailUrl}
                      category={activeCourse.category || 'Training Video'}
                      durationLabel={activeCourse.durationLabel}
                      isCompleted={Boolean(activeProgress?.completed)}
                      size="lg"
                      onClick={() => {
                        setIsPlayerStarted(true);
                        persistVideoProgress(activeCourse, { incrementWatchCount: true });
                      }}
                    />
                  ) : activeYoutubeId ? (
                    <iframe
                      key={`${activeCourse.id}-${replayNonce}`}
                      src={`https://www.youtube.com/embed/${activeYoutubeId}?start=${resumeStartSec}&autoplay=1&rel=0`}
                      title={activeCourse.title}
                      className="w-full h-full border-0"
                      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                      allowFullScreen
                    />
                  ) : (
                    <video
                      key={`${activeCourse.id}-${replayNonce}`}
                      ref={videoRef}
                      src={activeCourse.videoUrl}
                      poster={getCourseThumbnail(activeCourse) || undefined}
                      controls
                      autoPlay
                      playsInline
                      onLoadedMetadata={handleHtml5LoadedMetadata}
                      onTimeUpdate={handleHtml5TimeUpdate}
                      onPause={handleHtml5TimeUpdate}
                      onEnded={handleHtml5Ended}
                      className="w-full h-full object-contain bg-slate-950/90"
                    />
                  )}
                </div>

                {/* Controls & Details */}
                <CardContent className="p-6 sm:p-8 space-y-6 bg-white">
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div className="space-y-2 flex-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge className="bg-sky-100 text-sky-800 border border-sky-200 font-black uppercase text-[10px]">
                          {activeCourse.category || 'Training Module'}
                        </Badge>
                        {formatRoleBadges(activeCourse.assignedRoles).map((r) => (
                          <Badge
                            key={r}
                            className="bg-violet-100 text-violet-800 border border-violet-200 font-black uppercase text-[10px]"
                          >
                            {r}
                          </Badge>
                        ))}
                        {activeProgress?.completed && (
                          <Badge className="bg-emerald-600 text-white border-none font-black uppercase text-[10px]">
                            <CheckCircle2 className="h-3 w-3 mr-1 inline" /> Completed
                          </Badge>
                        )}
                      </div>
                      <h2 className="text-2xl sm:text-3xl font-black text-slate-950 uppercase tracking-tight leading-tight">
                        {activeCourse.title}
                      </h2>
                      <p className="text-sm sm:text-base font-bold text-slate-700 leading-relaxed">
                        {activeCourse.description || 'इस ट्रेनिंग वीडियो को ध्यान से देखें और सभी निर्देशों का पालन करें।'}
                      </p>
                    </div>
                  </div>

                  {/* Watch Stats Strip */}
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 bg-sky-50/80 border-2 border-sky-100 rounded-2xl p-4">
                    <div className="flex items-center gap-2.5">
                      <Clock className="h-5 w-5 text-sky-600 shrink-0" />
                      <div>
                        <p className="text-[10px] font-black uppercase text-slate-500">Saved Position</p>
                        <p className="text-sm font-black text-slate-900">
                          {formatSeconds(activeProgress?.watchedSeconds)}
                          {activeProgress?.durationSeconds
                            ? ` / ${formatSeconds(activeProgress.durationSeconds)}`
                            : ''}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2.5">
                      <Eye className="h-5 w-5 text-violet-600 shrink-0" />
                      <div>
                        <p className="text-[10px] font-black uppercase text-slate-500">Times Watched</p>
                        <p className="text-sm font-black text-slate-900">
                          {activeProgress?.watchCount || 0} {activeProgress?.watchCount === 1 ? 'Time' : 'Times'}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2.5 col-span-2 sm:col-span-1">
                      <ShieldCheck className="h-5 w-5 text-emerald-600 shrink-0" />
                      <div>
                        <p className="text-[10px] font-black uppercase text-slate-500">Completion</p>
                        <p className="text-sm font-black text-emerald-700">
                          {activeProgress?.completed ? 'Completed (Locked ✓)' : 'In Progress'}
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* Action Buttons: Replay from Start + Mark Completed + PDF Guide */}
                  <div className="flex flex-wrap items-center gap-3 pt-1">
                    <Button
                      type="button"
                      onClick={handleReplayActiveFromStart}
                      className="h-13 px-6 rounded-2xl btn-3d-primary text-white font-black uppercase text-xs tracking-wider"
                    >
                      <RotateCcw className="h-4 w-4 mr-2" />
                      Replay from Start (0:00)
                    </Button>

                    <Button
                      type="button"
                      disabled={savingProgress}
                      onClick={handleMarkActiveCompleted}
                      className={cn(
                        'h-13 px-6 rounded-2xl font-black uppercase text-xs tracking-wider text-white',
                        activeProgress?.completed ? 'bg-emerald-600 hover:bg-emerald-700' : 'btn-3d-emerald'
                      )}
                    >
                      {savingProgress ? (
                        <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                      ) : (
                        <BookmarkCheck className="h-4 w-4 mr-2" />
                      )}
                      {activeProgress?.completed ? 'Completed ✓ (Replay Safe)' : 'Mark Video Completed'}
                    </Button>

                    {activeCourse.pdfUrl && (
                      <Button
                        asChild
                        variant="outline"
                        className="h-13 px-6 rounded-2xl border-2 border-indigo-200 bg-indigo-50 hover:bg-indigo-100 text-indigo-800 font-black uppercase text-xs"
                      >
                        <a href={activeCourse.pdfUrl} download>
                          <FileText className="h-4 w-4 mr-2" /> Download Study PDF
                        </a>
                      </Button>
                    )}
                  </div>
                </CardContent>
              </Card>
            )}
          </div>

          {/* Right Sidebar: Search + All Available Videos (Always Replayable) */}
          <div className="lg:col-span-4 space-y-5">
            <Card className="box-3d-global rounded-[28px] p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-black uppercase text-slate-950">All Training Videos</h3>
                <Badge className="bg-sky-100 text-sky-800 border-none font-black text-xs">
                  {filteredCourses.length} Videos
                </Badge>
              </div>

              <div className="relative">
                <Search className="h-4 w-4 text-sky-600 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <Input
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="Search training video..."
                  className="h-11 pl-10 rounded-xl input-3d-light text-sm font-bold"
                />
              </div>

              {categories.length > 1 && (
                <div className="flex flex-wrap gap-1.5">
                  {categories.map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setCategoryFilter(cat)}
                      className={cn(
                        'px-3 py-1 rounded-xl text-[11px] font-black uppercase transition border',
                        categoryFilter === cat
                          ? 'bg-sky-600 text-white border-sky-600 shadow-sm'
                          : 'bg-sky-50 text-sky-800 border-sky-200 hover:bg-sky-100'
                      )}
                    >
                      {cat}
                    </button>
                  ))}
                </div>
              )}

              <div className="space-y-3 max-h-[650px] overflow-y-auto pr-1">
                {filteredCourses.map((course, idx) => {
                  const prog = progressMap[course.id];
                  const isSelected = activeCourse?.id === course.id;
                  return (
                    <div
                      key={course.id}
                      className={cn(
                        'rounded-2xl border-2 p-3.5 transition space-y-3',
                        isSelected
                          ? 'bg-sky-50 border-sky-500 shadow-md'
                          : prog?.completed
                          ? 'bg-emerald-50/60 border-emerald-200 hover:border-emerald-400'
                          : 'bg-white border-slate-200 hover:border-sky-300'
                      )}
                    >
                      <div className="flex gap-3 items-start">
                        <div className="relative w-24 h-16 rounded-xl bg-slate-900 border border-sky-200 overflow-hidden shrink-0">
                          <TrainingVideoThumbnail
                            title={course.title}
                            videoUrl={course.videoUrl}
                            thumbnailUrl={course.thumbnailUrl}
                            isCompleted={Boolean(prog?.completed)}
                            size="sm"
                            showPlayHint={false}
                            onClick={() => handleSelectCourse(course, false)}
                          />
                          <span className="absolute bottom-1 right-1 z-[4] bg-slate-900/85 text-white text-[9px] font-black px-1.5 py-0.5 rounded pointer-events-none">
                            #{idx + 1}
                          </span>
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            {prog?.completed ? (
                              <span className="inline-flex items-center gap-1 text-[10px] font-black uppercase text-emerald-700 bg-emerald-100 px-2 py-0.5 rounded-md">
                                <CheckCircle2 className="h-3 w-3" /> Done
                              </span>
                            ) : prog?.watchedSeconds ? (
                              <span className="inline-flex items-center gap-1 text-[10px] font-black uppercase text-sky-700 bg-sky-100 px-2 py-0.5 rounded-md">
                                <Clock className="h-3 w-3" /> {formatSeconds(prog.watchedSeconds)}
                              </span>
                            ) : (
                              <span className="text-[10px] font-black uppercase text-orange-700 bg-orange-100 px-2 py-0.5 rounded-md">
                                New
                              </span>
                            )}
                            {prog?.watchCount ? (
                              <span className="text-[10px] font-bold text-slate-500">
                                {prog.watchCount}x watched
                              </span>
                            ) : null}
                          </div>
                          <p className="text-xs sm:text-sm font-black text-slate-950 uppercase leading-snug mt-1 line-clamp-2">
                            {course.title}
                          </p>
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-2">
                        <Button
                          type="button"
                          size="sm"
                          onClick={() => handleSelectCourse(course, false)}
                          className="h-9 rounded-xl btn-3d-primary text-white font-black uppercase text-[10px]"
                        >
                          <Play className="h-3.5 w-3.5 mr-1" />
                          {prog?.watchedSeconds && !prog.completed
                            ? `Resume ${formatSeconds(prog.watchedSeconds)}`
                            : 'Play'}
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => handleSelectCourse(course, true)}
                          className="h-9 rounded-xl border-2 border-emerald-300 bg-white hover:bg-emerald-50 text-emerald-800 font-black uppercase text-[10px]"
                        >
                          <RotateCcw className="h-3.5 w-3.5 mr-1" />
                          Replay
                        </Button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </Card>
          </div>
        </div>
      )}
    </div>
  );
}

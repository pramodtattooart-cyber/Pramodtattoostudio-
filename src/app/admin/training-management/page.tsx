'use client';

import { useState, useMemo, useRef } from 'react';
import { useFirestore, useCollection, useStorage, useUser } from '@/firebase';
import { collection, doc, setDoc, deleteDoc, updateDoc, query, limit } from 'firebase/firestore';
import { ref, uploadBytesResumable, getDownloadURL } from 'firebase/storage';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import {
  Video,
  Plus,
  Trash2,
  Loader2,
  FileText,
  MonitorPlay,
  Youtube,
  Upload,
  CheckCircle2,
  Edit3,
  Power,
  Users,
  Eye,
  Search,
  Award,
  X,
  ImageIcon,
  Clock,
} from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';
import { uploadMediaFile } from '@/lib/upload-media';
import { TrainingVideoThumbnail } from '@/components/TrainingVideoThumbnail';
import {
  captureVideoThumbnailFile,
  extractYouTubeId,
  formatRoleBadges,
  getCourseThumbnail,
  type TrainingAudienceRole,
  type TrainingCourseItem,
  type TrainingUserSummary,
} from '@/lib/training-utils';

const ROLE_OPTIONS: { id: TrainingAudienceRole; label: string; color: string }[] = [
  { id: 'all', label: 'All Roles', color: 'bg-sky-100 text-sky-800 border-sky-300' },
  { id: 'user', label: 'User', color: 'bg-indigo-100 text-indigo-800 border-indigo-300' },
  { id: 'agent', label: 'Agent', color: 'bg-emerald-100 text-emerald-800 border-emerald-300' },
  { id: 'vendor', label: 'Vendor', color: 'bg-orange-100 text-orange-800 border-orange-300' },
];

const INITIAL_FORM = {
  title: '',
  description: '',
  videoUrl: '',
  thumbnailUrl: '',
  pdfUrl: '',
  category: 'Onboarding',
  type: 'Youtube' as 'Youtube' | 'Video' | 'PDF',
  assignedRoles: ['all'] as TrainingAudienceRole[],
  isActive: true,
};

export default function AdminTrainingManagementPage() {
  const db = useFirestore();
  const storage = useStorage();
  const { user } = useUser();
  const { toast } = useToast();

  const coursesQuery = useMemo(
    () => (db ? query(collection(db, 'training_courses'), limit(200)) : null),
    [db]
  );
  const { data: courses, loading } = useCollection<TrainingCourseItem>(coursesQuery);

  const progressQuery = useMemo(
    () => (db ? query(collection(db, 'training_progress'), limit(200)) : null),
    [db]
  );
  const { data: learnerProgress } = useCollection<TrainingUserSummary>(progressQuery);

  const [formData, setFormData] = useState(INITIAL_FORM);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [uploadingThumb, setUploadingThumb] = useState(false);
  const [videoSearch, setVideoSearch] = useState('');
  const [learnerSearch, setLearnerSearch] = useState('');
  const [learnerFilter, setLearnerFilter] = useState<'all' | 'completed' | 'in_progress'>('all');
  const [previewCourse, setPreviewCourse] = useState<TrainingCourseItem | null>(null);

  const videoInputRef = useRef<HTMLInputElement>(null);
  const thumbInputRef = useRef<HTMLInputElement>(null);

  const sortedCourses = useMemo(() => {
    const q = videoSearch.trim().toLowerCase();
    return [...(courses || [])]
      .filter((c) => {
        if (!q) return true;
        return [c.title, c.description, c.category, ...(c.assignedRoles || [])]
          .filter(Boolean)
          .join(' ')
          .toLowerCase()
          .includes(q);
      })
      .sort((a, b) =>
        String(b.updatedAt || b.createdAt || '').localeCompare(String(a.updatedAt || a.createdAt || ''))
      );
  }, [courses, videoSearch]);

  const activeCount = useMemo(
    () => (courses || []).filter((c) => c.isActive !== false).length,
    [courses]
  );
  const disabledCount = useMemo(
    () => (courses || []).filter((c) => c.isActive === false).length,
    [courses]
  );

  const sortedLearners = useMemo(() => {
    const q = learnerSearch.trim().toLowerCase();
    return [...(learnerProgress || [])]
      .filter((l) => {
        if (learnerFilter === 'completed' && !l.trainingCompleted) return false;
        if (learnerFilter === 'in_progress' && l.trainingCompleted) return false;
        if (!q) return true;
        return [l.userName, l.userEmail, l.userRole, l.lastWatchedVideoTitle]
          .filter(Boolean)
          .join(' ')
          .toLowerCase()
          .includes(q);
      })
      .sort((a, b) => String(b.lastWatchedAt || '').localeCompare(String(a.lastWatchedAt || '')));
  }, [learnerProgress, learnerSearch, learnerFilter]);

  const completedLearnersCount = useMemo(
    () => (learnerProgress || []).filter((l) => l.trainingCompleted).length,
    [learnerProgress]
  );

  const toggleRoleSelection = (roleId: TrainingAudienceRole) => {
    setFormData((prev) => {
      if (roleId === 'all') {
        return { ...prev, assignedRoles: ['all'] };
      }
      const withoutAll = prev.assignedRoles.filter((r) => r !== 'all');
      const exists = withoutAll.includes(roleId);
      const next = exists ? withoutAll.filter((r) => r !== roleId) : [...withoutAll, roleId];
      return {
        ...prev,
        assignedRoles: next.length === 0 ? ['all'] : next,
      };
    });
  };

  const handleVideoFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!storage) {
      toast({
        title: 'Cloud Storage Unavailable',
        description: 'Storage service not ready. You can paste a YouTube or direct MP4 URL instead.',
        variant: 'destructive',
      });
      return;
    }

    // Auto-extract a frame thumbnail from the uploaded video if no custom thumbnail is set yet
    const autoCapturePromise = !formData.thumbnailUrl.trim()
      ? captureVideoThumbnailFile(file)
          .then(async (thumbFile) => {
            if (!thumbFile) return '';
            const thumbUrl = await uploadMediaFile(
              storage,
              `training-thumbnails/${Date.now()}_${thumbFile.name}`,
              thumbFile,
              { maxDimension: 900, quality: 0.8 }
            );
            return thumbUrl;
          })
          .catch(() => '')
      : Promise.resolve('');

    const storageRef = ref(storage, `training-videos/${Date.now()}_${file.name}`);
    const uploadTask = uploadBytesResumable(storageRef, file);

    uploadTask.on(
      'state_changed',
      (snapshot) => {
        const pct = Math.round((snapshot.bytesTransferred / snapshot.totalBytes) * 100);
        setUploadProgress(pct);
      },
      (error) => {
        console.error('Video upload error:', error);
        setUploadProgress(null);
        toast({
          title: 'Video Upload Failed',
          description:
            'Cloud Storage bucket may need rules or activation in Firebase Console. You can still add a YouTube URL.',
          variant: 'destructive',
        });
      },
      async () => {
        const downloadUrl = await getDownloadURL(uploadTask.snapshot.ref);
        const autoThumb = await autoCapturePromise;
        setFormData((prev) => ({
          ...prev,
          videoUrl: downloadUrl,
          type: 'Video',
          thumbnailUrl: prev.thumbnailUrl.trim() || autoThumb || prev.thumbnailUrl,
        }));
        setUploadProgress(null);
        toast({
          title: 'Video & Thumbnail Ready ✓',
          description: autoThumb
            ? 'Direct MP4 video और उसका Auto-Thumbnail दोनों सेव हो गए हैं।'
            : 'Direct MP4 video link saved and ready to publish.',
        });
      }
    );
    e.target.value = '';
  };

  const handleThumbUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingThumb(true);
    try {
      const url = await uploadMediaFile(storage, `training-thumbnails/${Date.now()}_${file.name}`, file, {
        maxDimension: 900,
        quality: 0.78,
      });
      setFormData((prev) => ({ ...prev, thumbnailUrl: url }));
      toast({ title: 'Thumbnail Ready ✓', description: 'Training cover thumbnail uploaded.' });
    } catch (err) {
      console.error('Thumbnail upload error:', err);
      toast({ title: 'Thumbnail Upload Failed', variant: 'destructive' });
    } finally {
      setUploadingThumb(false);
      e.target.value = '';
    }
  };

  const handleSaveCourse = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!db) return;
    if (!formData.title.trim() || !formData.videoUrl.trim()) {
      toast({
        title: 'Title & Video Required',
        description: 'कृपया वीडियो का Title और Video URL / Upload दोनों भरें।',
        variant: 'destructive',
      });
      return;
    }

    setIsSaving(true);
    try {
      const nowIso = new Date().toISOString();
      const detectedType = extractYouTubeId(formData.videoUrl) ? 'Youtube' : formData.type || 'Video';
      const targetId = editingId || doc(collection(db, 'training_courses')).id;

      const payload: Record<string, any> = {
        id: targetId,
        title: formData.title.trim(),
        description: formData.description.trim(),
        videoUrl: formData.videoUrl.trim(),
        thumbnailUrl: formData.thumbnailUrl.trim(),
        pdfUrl: formData.pdfUrl.trim(),
        category: formData.category || 'Onboarding',
        type: detectedType,
        assignedRoles:
          formData.assignedRoles.length > 0 ? formData.assignedRoles : (['all'] as TrainingAudienceRole[]),
        isActive: formData.isActive,
        updatedAt: nowIso,
      };
      if (!editingId) {
        payload.createdAt = nowIso;
        payload.createdBy = user?.uid || 'admin';
      }

      await setDoc(doc(db, 'training_courses', targetId), payload, { merge: true });
      toast({
        title: editingId ? 'Training Video Updated ✓' : 'Training Video Published ✓',
        description: editingId
          ? 'ट्रेनिंग वीडियो सफलतापूर्वक अपडेट हो गया है।'
          : 'नया ट्रेनिंग वीडियो चयनित Roles के लिए लाइव हो गया है।',
      });
      setFormData(INITIAL_FORM);
      setEditingId(null);
    } catch (err) {
      console.error('Save training course error:', err);
      toast({
        title: 'Save Failed',
        description: 'Could not save training video to Firestore.',
        variant: 'destructive',
      });
    } finally {
      setIsSaving(false);
    }
  };

  const handleStartEdit = (course: TrainingCourseItem) => {
    setEditingId(course.id);
    setFormData({
      title: course.title || '',
      description: course.description || '',
      videoUrl: course.videoUrl || '',
      thumbnailUrl: course.thumbnailUrl || '',
      pdfUrl: course.pdfUrl || '',
      category: course.category || 'Onboarding',
      type: (course.type as 'Youtube' | 'Video' | 'PDF') || 'Youtube',
      assignedRoles:
        Array.isArray(course.assignedRoles) && course.assignedRoles.length > 0
          ? course.assignedRoles
          : ['all'],
      isActive: course.isActive !== false,
    });
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const handleToggleActive = async (course: TrainingCourseItem) => {
    if (!db) return;
    const nextState = course.isActive === false;
    try {
      await updateDoc(doc(db, 'training_courses', course.id), {
        isActive: nextState,
        updatedAt: new Date().toISOString(),
      });
      toast({
        title: nextState ? 'Video Enabled ✓' : 'Video Disabled',
        description: nextState
          ? `"${course.title}" अब डैशबोर्ड पर फिर से दिखाई देगा।`
          : `"${course.title}" को अस्थायी रूप से छुपा दिया गया है।`,
      });
    } catch (err) {
      console.error('Toggle active error:', err);
      toast({ title: 'Status Update Failed', variant: 'destructive' });
    }
  };

  const handleDeleteCourse = async (course: TrainingCourseItem) => {
    if (!db) return;
    try {
      await deleteDoc(doc(db, 'training_courses', course.id));
      if (editingId === course.id) {
        setEditingId(null);
        setFormData(INITIAL_FORM);
      }
      toast({ title: 'Training Video Deleted', description: `"${course.title}" हटा दिया गया है।` });
    } catch (err) {
      console.error('Delete course error:', err);
      toast({ title: 'Delete Failed', variant: 'destructive' });
    }
  };

  return (
    <div className="space-y-8 pb-24 max-w-7xl mx-auto animate-in fade-in duration-500">
      {/* Bright Light 3D Admin Training Header */}
      <header className="box-3d-sky rounded-[32px] p-6 sm:p-8 lg:p-10 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        <div className="space-y-3">
          <Badge className="bg-gradient-to-r from-sky-600 to-indigo-600 text-white border-none px-4 py-1 rounded-full font-black text-[10px] uppercase tracking-widest shadow-sm">
            <MonitorPlay className="h-3.5 w-3.5 mr-1.5 inline" /> Admin Training Control Center
          </Badge>
          <h1 className="text-3xl sm:text-4xl lg:text-5xl font-black text-slate-950 tracking-tight uppercase leading-tight">
            TRAINING VIDEO <span className="text-sky-700">MANAGEMENT</span>
          </h1>
          <p className="text-sm sm:text-base font-bold text-slate-700 max-w-2xl">
            नए ट्रेनिंग वीडियो (YouTube या Google Cloud MP4) अपलोड करें, Role (User / Agent / Vendor) असाइन करें, पुराने वीडियो Update / Disable करें, और देखें कि किसने कितनी ट्रेनिंग पूरी की है।
          </p>
        </div>

        {/* Live 3D KPI Mini-Cards */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 shrink-0">
          <div className="bg-white/95 border-2 border-sky-200 rounded-2xl p-3.5 text-center shadow-sm">
            <p className="text-[10px] font-black uppercase text-slate-500">Active Videos</p>
            <p className="text-2xl font-black text-sky-700">{activeCount}</p>
          </div>
          <div className="bg-white/95 border-2 border-orange-200 rounded-2xl p-3.5 text-center shadow-sm">
            <p className="text-[10px] font-black uppercase text-slate-500">Disabled</p>
            <p className="text-2xl font-black text-orange-700">{disabledCount}</p>
          </div>
          <div className="bg-white/95 border-2 border-emerald-200 rounded-2xl p-3.5 text-center shadow-sm">
            <p className="text-[10px] font-black uppercase text-slate-500">Completed</p>
            <p className="text-2xl font-black text-emerald-700">{completedLearnersCount}</p>
          </div>
          <div className="bg-white/95 border-2 border-violet-200 rounded-2xl p-3.5 text-center shadow-sm">
            <p className="text-[10px] font-black uppercase text-slate-500">Total Learners</p>
            <p className="text-2xl font-black text-violet-700">{learnerProgress?.length || 0}</p>
          </div>
        </div>
      </header>

      {/* Main Split: Upload / Edit Form + Video Library */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* Left: Add / Edit Training Video Form */}
        <div className="lg:col-span-5">
          <Card className="box-3d-global rounded-[32px] overflow-hidden">
            <CardHeader className="p-6 sm:p-8 bg-gradient-to-r from-indigo-50 via-sky-50 to-emerald-50 border-b-2 border-sky-200 flex flex-row items-center justify-between gap-3">
              <div>
                <CardTitle className="text-xl font-black text-slate-950 uppercase flex items-center gap-2">
                  {editingId ? <Edit3 className="h-5 w-5 text-orange-600" /> : <Plus className="h-5 w-5 text-sky-600" />}
                  {editingId ? 'Edit Training Video' : 'Add New Training Video'}
                </CardTitle>
                <CardDescription className="text-xs font-bold text-slate-600 mt-1">
                  Upload MP4 to Google Cloud Storage or paste YouTube link
                </CardDescription>
              </div>
              {editingId && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setEditingId(null);
                    setFormData(INITIAL_FORM);
                  }}
                  className="rounded-xl border-2 border-rose-200 text-rose-700 font-black text-[11px]"
                >
                  Cancel Edit
                </Button>
              )}
            </CardHeader>

            <CardContent className="p-6 sm:p-8 bg-white">
              <form onSubmit={handleSaveCourse} className="space-y-5">
                <div className="space-y-1.5">
                  <Label className="text-xs font-black uppercase text-slate-800 ml-1">
                    Video Title (शीर्षक) *
                  </Label>
                  <Input
                    required
                    value={formData.title}
                    onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                    placeholder="e.g. Field Onboarding & Client KYC Guide"
                    className="h-13 rounded-2xl input-3d-light text-base font-bold"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label className="text-xs font-black uppercase text-slate-800 ml-1">Category</Label>
                    <Select
                      value={formData.category}
                      onValueChange={(v) => setFormData({ ...formData, category: v })}
                    >
                      <SelectTrigger className="h-12 rounded-2xl input-3d-light font-bold">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent className="bg-white rounded-2xl border-2 border-sky-200 font-bold">
                        <SelectItem value="Onboarding">Onboarding</SelectItem>
                        <SelectItem value="Sales & Field">Sales &amp; Field</SelectItem>
                        <SelectItem value="Vendor Guide">Vendor Guide</SelectItem>
                        <SelectItem value="KYC & Safety">KYC &amp; Safety</SelectItem>
                        <SelectItem value="Payouts">Payouts</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-xs font-black uppercase text-slate-800 ml-1">Source Type</Label>
                    <Select
                      value={formData.type}
                      onValueChange={(v: 'Youtube' | 'Video' | 'PDF') =>
                        setFormData({ ...formData, type: v })
                      }
                    >
                      <SelectTrigger className="h-12 rounded-2xl input-3d-light font-bold">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent className="bg-white rounded-2xl border-2 border-sky-200 font-bold">
                        <SelectItem value="Youtube">YouTube Link</SelectItem>
                        <SelectItem value="Video">Direct Cloud MP4</SelectItem>
                        <SelectItem value="PDF">Guide / Mixed</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                {/* Role Assignment Multi-Select */}
                <div className="space-y-2">
                  <Label className="text-xs font-black uppercase text-slate-800 ml-1">
                    Assign To Roles (किसे दिखाएं) *
                  </Label>
                  <div className="grid grid-cols-2 gap-2">
                    {ROLE_OPTIONS.map((role) => {
                      const active = formData.assignedRoles.includes(role.id);
                      return (
                        <button
                          key={role.id}
                          type="button"
                          onClick={() => toggleRoleSelection(role.id)}
                          className={cn(
                            'h-11 px-3 rounded-xl border-2 text-xs font-black uppercase flex items-center justify-between transition',
                            active
                              ? `${role.color} shadow-sm`
                              : 'bg-white border-slate-200 text-slate-600 hover:border-sky-300'
                          )}
                        >
                          <span>{role.label}</span>
                          {active && <CheckCircle2 className="h-4 w-4" />}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Video URL or Direct MP4 Upload */}
                <div className="space-y-2">
                  <Label className="text-xs font-black uppercase text-slate-800 ml-1">
                    Video URL or Direct MP4 Upload *
                  </Label>
                  <div className="relative">
                    <Youtube className="h-5 w-5 text-rose-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <Input
                      required
                      value={formData.videoUrl}
                      onChange={(e) => setFormData({ ...formData, videoUrl: e.target.value })}
                      placeholder="https://youtube.com/watch?v=... or MP4 link"
                      className="h-13 pl-11 rounded-2xl input-3d-light text-sm font-bold"
                    />
                  </div>
                  <div
                    onClick={() => videoInputRef.current?.click()}
                    className="p-4 rounded-2xl border-2 border-dashed border-sky-300 bg-sky-50/70 hover:bg-sky-100/70 transition cursor-pointer flex items-center justify-center gap-3 text-sky-800"
                  >
                    {uploadProgress !== null ? (
                      <>
                        <Loader2 className="h-5 w-5 animate-spin text-sky-600" />
                        <span className="text-xs font-black uppercase">
                          Uploading Video to Cloud... {uploadProgress}%
                        </span>
                      </>
                    ) : (
                      <>
                        <Upload className="h-5 w-5 text-sky-600" />
                        <span className="text-xs font-black uppercase">
                          Upload Direct Video File (.MP4 / .WebM)
                        </span>
                      </>
                    )}
                    <input
                      ref={videoInputRef}
                      type="file"
                      accept="video/*"
                      className="hidden"
                      onChange={handleVideoFileUpload}
                    />
                  </div>
                </div>

                {/* Custom Thumbnail */}
                <div className="space-y-2">
                  <Label className="text-xs font-black uppercase text-slate-800 ml-1">
                    Thumbnail (Optional — auto-detected for YouTube)
                  </Label>
                  <div className="flex gap-2">
                    <Input
                      value={formData.thumbnailUrl}
                      onChange={(e) => setFormData({ ...formData, thumbnailUrl: e.target.value })}
                      placeholder="Thumbnail URL or upload image"
                      className="h-12 rounded-2xl input-3d-light text-sm font-bold flex-1"
                    />
                    <Button
                      type="button"
                      variant="outline"
                      disabled={uploadingThumb}
                      onClick={() => thumbInputRef.current?.click()}
                      className="h-12 px-4 rounded-2xl border-2 border-violet-300 bg-violet-50 text-violet-800 font-black text-xs shrink-0"
                    >
                      {uploadingThumb ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <>
                          <ImageIcon className="h-4 w-4 mr-1.5" /> Upload
                        </>
                      )}
                    </Button>
                    <input
                      ref={thumbInputRef}
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={handleThumbUpload}
                    />
                  </div>
                  {(formData.videoUrl.trim() || formData.thumbnailUrl.trim()) && (
                    <div className="relative aspect-video rounded-2xl overflow-hidden border-2 border-sky-200 bg-slate-900">
                      <TrainingVideoThumbnail
                        title={formData.title.trim() || 'Training Video Preview'}
                        videoUrl={formData.videoUrl}
                        thumbnailUrl={formData.thumbnailUrl}
                        category={formData.category}
                        showPlayHint={false}
                      />
                    </div>
                  )}
                </div>

                <div className="space-y-1.5">
                  <Label className="text-xs font-black uppercase text-slate-800 ml-1">
                    PDF Study Guide URL (Optional)
                  </Label>
                  <Input
                    value={formData.pdfUrl}
                    onChange={(e) => setFormData({ ...formData, pdfUrl: e.target.value })}
                    placeholder="https://.../training-guide.pdf"
                    className="h-12 rounded-2xl input-3d-light text-sm font-bold"
                  />
                </div>

                <div className="space-y-1.5">
                  <Label className="text-xs font-black uppercase text-slate-800 ml-1">
                    Description / Instructions
                  </Label>
                  <Textarea
                    value={formData.description}
                    onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                    placeholder="Explain what learners will learn in this module..."
                    className="min-h-[96px] rounded-2xl input-3d-light p-4 text-sm font-bold"
                  />
                </div>

                <div className="flex items-center justify-between p-3.5 rounded-2xl bg-emerald-50 border-2 border-emerald-200">
                  <div>
                    <p className="text-xs font-black uppercase text-emerald-950">Video Status</p>
                    <p className="text-[11px] font-bold text-slate-600">
                      {formData.isActive ? 'Visible immediately to assigned roles' : 'Hidden (Disabled)'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setFormData((prev) => ({ ...prev, isActive: !prev.isActive }))}
                    className={cn(
                      'px-4 py-2 rounded-xl text-xs font-black uppercase border-2 transition',
                      formData.isActive
                        ? 'bg-emerald-600 text-white border-emerald-500'
                        : 'bg-slate-200 text-slate-700 border-slate-300'
                    )}
                  >
                    {formData.isActive ? 'Active ✓' : 'Disabled'}
                  </button>
                </div>

                <Button
                  type="submit"
                  disabled={isSaving}
                  className="w-full h-14 rounded-2xl btn-3d-primary text-white font-black uppercase tracking-wider text-sm"
                >
                  {isSaving ? (
                    <Loader2 className="h-5 w-5 animate-spin mr-2" />
                  ) : editingId ? (
                    <CheckCircle2 className="h-5 w-5 mr-2" />
                  ) : (
                    <Plus className="h-5 w-5 mr-2" />
                  )}
                  {editingId ? 'Save Video Updates' : 'Publish Training Video'}
                </Button>
              </form>
            </CardContent>
          </Card>
        </div>

        {/* Right: Published & Disabled Training Videos Library */}
        <div className="lg:col-span-7 space-y-5">
          <Card className="box-3d-global rounded-[32px] p-6 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h2 className="text-xl font-black text-slate-950 uppercase">Training Video Library</h2>
                <p className="text-xs font-bold text-slate-600">
                  Edit, Enable/Disable, Preview, or Delete any video anytime
                </p>
              </div>
              <div className="relative w-full sm:w-64">
                <Search className="h-4 w-4 text-sky-600 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <Input
                  value={videoSearch}
                  onChange={(e) => setVideoSearch(e.target.value)}
                  placeholder="Search videos..."
                  className="h-11 pl-10 rounded-xl input-3d-light text-sm font-bold"
                />
              </div>
            </div>

            {loading ? (
              <div className="py-16 text-center">
                <Loader2 className="h-10 w-10 animate-spin text-sky-600 mx-auto" />
              </div>
            ) : sortedCourses.length === 0 ? (
              <div className="py-16 text-center bg-sky-50/70 rounded-3xl border-2 border-dashed border-sky-200 space-y-2">
                <Video className="h-12 w-12 text-sky-400 mx-auto" />
                <p className="text-sm font-black uppercase text-slate-700">No training videos found</p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                {sortedCourses.map((course) => {
                  const isDisabled = course.isActive === false;
                  return (
                    <div
                      key={course.id}
                      className={cn(
                        'rounded-[24px] border-2 overflow-hidden flex flex-col justify-between transition shadow-sm',
                        isDisabled
                          ? 'bg-slate-50 border-slate-300 opacity-80'
                          : 'bg-white border-sky-200 hover:border-sky-400 hover:shadow-md'
                      )}
                    >
                      <div>
                        <div className="relative aspect-video bg-slate-900 overflow-hidden">
                          <TrainingVideoThumbnail
                            title={course.title}
                            videoUrl={course.videoUrl}
                            thumbnailUrl={course.thumbnailUrl}
                            durationLabel={course.durationLabel}
                            size="md"
                            onClick={() => setPreviewCourse(course)}
                          />
                          <div className="absolute top-2.5 left-2.5 z-[4] flex gap-1.5 flex-wrap pointer-events-none">
                            <Badge
                              className={cn(
                                'border-2 border-white font-black uppercase text-[9px] shadow-sm',
                                isDisabled ? 'bg-slate-600 text-white' : 'bg-emerald-600 text-white'
                              )}
                            >
                              {isDisabled ? 'Disabled' : 'Active'}
                            </Badge>
                            <Badge className="bg-white/95 text-sky-800 border border-sky-200 font-black uppercase text-[9px]">
                              {course.category || 'Training'}
                            </Badge>
                          </div>
                        </div>

                        <div className="p-4 space-y-2">
                          <h3 className="text-base font-black text-slate-950 uppercase leading-snug line-clamp-2">
                            {course.title}
                          </h3>
                          <p className="text-xs font-bold text-slate-600 line-clamp-2">
                            {course.description || 'Training video module'}
                          </p>
                          <div className="flex flex-wrap gap-1.5 pt-1">
                            {formatRoleBadges(course.assignedRoles).map((r) => (
                              <span
                                key={r}
                                className="px-2 py-0.5 rounded-lg bg-violet-100 text-violet-800 text-[10px] font-black uppercase"
                              >
                                {r}
                              </span>
                            ))}
                            {course.pdfUrl && (
                              <span className="px-2 py-0.5 rounded-lg bg-amber-100 text-amber-800 text-[10px] font-black uppercase flex items-center gap-1">
                                <FileText className="h-3 w-3" /> PDF
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="p-3.5 pt-0 grid grid-cols-4 gap-2">
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => setPreviewCourse(course)}
                          className="h-9 rounded-xl border-sky-200 bg-sky-50 hover:bg-sky-100 text-sky-800 font-black text-[10px] px-2"
                          title="Preview Video"
                        >
                          <Eye className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => handleStartEdit(course)}
                          className="h-9 rounded-xl border-indigo-200 bg-indigo-50 hover:bg-indigo-100 text-indigo-800 font-black text-[10px] px-2"
                          title="Edit Video"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => handleToggleActive(course)}
                          className={cn(
                            'h-9 rounded-xl font-black text-[10px] px-2',
                            isDisabled
                              ? 'border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-emerald-800'
                              : 'border-orange-200 bg-orange-50 hover:bg-orange-100 text-orange-800'
                          )}
                          title={isDisabled ? 'Enable Video' : 'Disable Video'}
                        >
                          <Power className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => handleDeleteCourse(course)}
                          className="h-9 rounded-xl border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 font-black text-[10px] px-2"
                          title="Delete Video"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </Card>
        </div>
      </div>

      {/* Learner Training Completion & Watch Progress Analytics Table */}
      <Card className="box-3d-global rounded-[32px] overflow-hidden">
        <CardHeader className="p-6 sm:p-8 bg-gradient-to-r from-emerald-50 via-sky-50 to-violet-50 border-b-2 border-sky-200 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <CardTitle className="text-xl sm:text-2xl font-black text-slate-950 uppercase flex items-center gap-2.5">
              <Users className="h-6 w-6 text-emerald-600" />
              Learner Training Progress &amp; Completion Tracking
            </CardTitle>
            <CardDescription className="text-xs sm:text-sm font-bold text-slate-600 mt-1">
              देखें कि किस User / Agent / Vendor ने ट्रेनिंग पूरी कर ली है और कितने वीडियो देखे / Replay किए हैं
            </CardDescription>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative w-full sm:w-56">
              <Search className="h-4 w-4 text-sky-600 absolute left-3 top-1/2 -translate-y-1/2" />
              <Input
                value={learnerSearch}
                onChange={(e) => setLearnerSearch(e.target.value)}
                placeholder="Search learner name..."
                className="h-10 pl-9 rounded-xl input-3d-light text-xs font-bold"
              />
            </div>
            {(['all', 'completed', 'in_progress'] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setLearnerFilter(tab)}
                className={cn(
                  'h-10 px-3.5 rounded-xl text-[11px] font-black uppercase border-2 transition',
                  learnerFilter === tab
                    ? 'bg-sky-600 text-white border-sky-600 shadow-sm'
                    : 'bg-white text-slate-700 border-slate-200 hover:border-sky-300'
                )}
              >
                {tab === 'all' ? 'All' : tab === 'completed' ? 'Completed ✓' : 'In Progress'}
              </button>
            ))}
          </div>
        </CardHeader>

        <CardContent className="p-6 bg-white overflow-x-auto">
          {sortedLearners.length === 0 ? (
            <div className="py-12 text-center space-y-2">
              <Award className="h-12 w-12 text-emerald-400 mx-auto" />
              <p className="text-sm font-black uppercase text-slate-700">No Learner Activity Recorded Yet</p>
              <p className="text-xs font-bold text-slate-500">
                जैसे ही कोई User, Agent या Vendor ट्रेनिंग वीडियो प्ले करेगा, उसका लाइव रिकॉर्ड यहां दिखने लगेगा।
              </p>
            </div>
          ) : (
            <table className="w-full text-left border-collapse min-w-[760px]">
              <thead>
                <tr className="bg-sky-50 border-b-2 border-sky-200 text-[11px] font-black uppercase text-sky-950">
                  <th className="p-3.5 rounded-tl-xl">Learner</th>
                  <th className="p-3.5">Role</th>
                  <th className="p-3.5">Videos Completed</th>
                  <th className="p-3.5">Watch / Replay Count</th>
                  <th className="p-3.5">Status</th>
                  <th className="p-3.5 rounded-tr-xl">Last Watched</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {sortedLearners.map((learner) => {
                  const total = Math.max(learner.totalAssignedCount || activeCount || 1, learner.completedCount || 0);
                  const pct = Math.min(100, Math.round(((learner.completedCount || 0) / total) * 100));
                  return (
                    <tr key={learner.id} className="hover:bg-sky-50/40 transition-colors">
                      <td className="p-3.5">
                        <p className="font-black text-slate-950 uppercase">{learner.userName || 'Member'}</p>
                        <p className="text-xs font-bold text-slate-500">{learner.userEmail || learner.uid}</p>
                      </td>
                      <td className="p-3.5">
                        <Badge className="bg-indigo-100 text-indigo-800 border border-indigo-200 font-black uppercase text-[10px]">
                          {learner.userRole || 'agent'}
                        </Badge>
                      </td>
                      <td className="p-3.5">
                        <div className="space-y-1 min-w-[140px]">
                          <div className="flex justify-between text-xs font-black">
                            <span className="text-slate-800">
                              {learner.completedCount || 0} / {total}
                            </span>
                            <span className="text-sky-700">{pct}%</span>
                          </div>
                          <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                            <div
                              className="h-full bg-gradient-to-r from-sky-500 to-emerald-500 rounded-full"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>
                      </td>
                      <td className="p-3.5 font-black text-violet-700">
                        {learner.totalWatchSessions || 0} sessions
                      </td>
                      <td className="p-3.5">
                        {learner.trainingCompleted ? (
                          <Badge className="bg-emerald-600 text-white border-none font-black uppercase text-[10px]">
                            <CheckCircle2 className="h-3 w-3 mr-1 inline" /> Completed
                          </Badge>
                        ) : (
                          <Badge className="bg-amber-100 text-amber-800 border border-amber-300 font-black uppercase text-[10px]">
                            <Clock className="h-3 w-3 mr-1 inline" /> In Progress
                          </Badge>
                        )}
                      </td>
                      <td className="p-3.5 text-xs">
                        <p className="font-black text-slate-800 truncate max-w-[190px]">
                          {learner.lastWatchedVideoTitle || '—'}
                        </p>
                        <p className="font-bold text-slate-500">
                          {learner.lastWatchedAt ? new Date(learner.lastWatchedAt).toLocaleString() : '—'}
                        </p>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </CardContent>
      </Card>

      {/* Inline Video Preview Modal */}
      {previewCourse && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm">
          <div className="box-3d-global max-w-3xl w-full rounded-[32px] overflow-hidden bg-white">
            <div className="px-6 py-4 bg-gradient-to-r from-sky-50 to-indigo-50 border-b-2 border-sky-200 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[10px] font-black uppercase text-sky-700 tracking-wider">Inline Preview</p>
                <h3 className="text-base font-black text-slate-950 uppercase truncate">{previewCourse.title}</h3>
              </div>
              <button
                type="button"
                onClick={() => setPreviewCourse(null)}
                className="p-2 rounded-xl bg-white border border-slate-200 hover:bg-rose-50"
              >
                <X className="h-5 w-5 text-slate-700" />
              </button>
            </div>
            <div className="p-6 space-y-4">
              <div className="aspect-video rounded-2xl overflow-hidden bg-slate-950 border-2 border-sky-200">
                {extractYouTubeId(previewCourse.videoUrl) ? (
                  <iframe
                    src={`https://www.youtube.com/embed/${extractYouTubeId(previewCourse.videoUrl)}?autoplay=1&rel=0`}
                    title={previewCourse.title}
                    className="w-full h-full border-0"
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                    allowFullScreen
                  />
                ) : (
                  <video
                    src={previewCourse.videoUrl}
                    poster={getCourseThumbnail(previewCourse) || undefined}
                    controls
                    autoPlay
                    playsInline
                    className="w-full h-full object-contain bg-slate-950"
                  />
                )}
              </div>
              <p className="text-sm font-bold text-slate-700">{previewCourse.description}</p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

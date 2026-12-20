'use client';

import { useState, useEffect, useRef, useMemo } from 'react';
import Link from 'next/link';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Textarea } from '@/components/ui/textarea';
import {
  User,
  Phone,
  Mail,
  MapPin,
  Briefcase,
  ShieldCheck,
  Camera,
  Save,
  CheckCircle2,
  Loader2,
  Globe,
  Award,
  Copy,
  Check,
  Share2,
  RefreshCw,
  Wand2,
  CreditCard,
  Calendar,
  Building2,
  Lock,
  ArrowRight,
} from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { useUser, useFirestore, useStorage, useDoc } from '@/firebase';
import { doc, setDoc } from 'firebase/firestore';
import { uploadMediaFile } from '@/lib/upload-media';
import { cn } from '@/lib/utils';
import { normalizeCustomReferId, reserveUniqueReferId } from '@/lib/id-generator';

function getInitials(name?: string, email?: string): string {
  const source = (name || email?.split('@')[0] || 'AG').trim();
  const parts = source.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return source.slice(0, 2).toUpperCase();
}

export default function CandidateProfilePage() {
  const { user } = useUser();
  const db = useFirestore();
  const storage = useStorage();
  const { toast } = useToast();

  const profileRef = useMemo(() => (db && user ? doc(db, 'candidates', user.uid) : null), [db, user]);
  const { data: profile, loading: profileLoading } = useDoc<any>(profileRef);

  const [isSaving, setIsSaving] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [savingReferId, setSavingReferId] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [customReferInput, setCustomReferInput] = useState('');
  const [referError, setReferError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isClient, setIsClient] = useState(false);

  const [formData, setFormData] = useState({
    name: '',
    phone: '',
    email: '',
    dob: '',
    gender: 'male',
    education: 'graduate',
    businessName: '',
    experience: 'Fresher',
    skills: '',
    address: '',
    city: '',
    state: '',
    pincode: '',
    summary: '',
    linkedin: '',
    portfolio: '',
  });

  useEffect(() => {
    setIsClient(true);
    if (profile) {
      setFormData({
        name: profile.name || '',
        phone: profile.phone || '',
        email: profile.email || user?.email || '',
        dob: profile.dob || '',
        gender: profile.gender || 'male',
        education: profile.education || 'graduate',
        businessName: profile.businessName || '',
        experience: profile.experience || 'Fresher',
        skills: profile.skills || '',
        address: profile.address || '',
        city: profile.city || '',
        state: profile.state || '',
        pincode: profile.pincode || '',
        summary: profile.summary || '',
        linkedin: profile.linkedin || '',
        portfolio: profile.portfolio || '',
      });
    } else if (user) {
      setFormData((prev) => ({
        ...prev,
        name: user.displayName || '',
        email: user.email || '',
      }));
    }
  }, [profile, user]);

  const activeReferId = useMemo(() => {
    if (profile?.referralId) return String(profile.referralId).trim().toUpperCase();
    if (profile?.candidateId) return String(profile.candidateId).trim().toUpperCase();
    return '';
  }, [profile]);

  const activeAgentId = useMemo(() => {
    if (profile?.candidateId) return String(profile.candidateId).trim().toUpperCase();
    return '';
  }, [profile]);

  const completionPct = useMemo(() => {
    const checks = [
      Boolean(formData.name.trim()),
      Boolean(formData.phone.trim()),
      Boolean(formData.email.trim()),
      Boolean(formData.city.trim()),
      Boolean(formData.skills.trim()),
      Boolean(formData.summary.trim()),
      Boolean(profile?.selfieUrl || user?.photoURL),
      Boolean(activeReferId),
    ];
    const done = checks.filter(Boolean).length;
    return Math.round((done / checks.length) * 100);
  }, [formData, profile?.selfieUrl, user?.photoURL, activeReferId]);

  const joinedDateText = useMemo(() => {
    const raw = profile?.createdAt || user?.metadata?.creationTime;
    if (!raw) return 'Active Member';
    const parsed = Date.parse(String(raw));
    if (!Number.isFinite(parsed)) return 'Active Member';
    return new Date(parsed).toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  }, [profile?.createdAt, user?.metadata?.creationTime]);

  const handleCopy = (val: string, label: string, key: string) => {
    if (!val) return;
    navigator.clipboard.writeText(val);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 1800);
    toast({
      title: `${label} Copied!`,
      description: `${val} कॉपी हो गया है।`,
    });
  };

  const handleShareReferId = () => {
    if (!activeReferId) return;
    const text = `Use my official Refer ID ${activeReferId} when registering on Dukaango.`;
    if (typeof navigator !== 'undefined' && navigator.share) {
      navigator.share({ title: 'My Refer ID', text }).catch(() => handleCopy(activeReferId, 'Refer ID', 'refer'));
    } else {
      handleCopy(activeReferId, 'Refer ID', 'refer');
    }
  };

  const handleCreateOrUpdateReferId = async (useCustom: boolean) => {
    if (!db || !user) return;
    setReferError(null);
    setSavingReferId(true);
    try {
      const displayName = formData.name.trim() || user.displayName || user.email?.split('@')[0] || 'Agent';
      const res = await reserveUniqueReferId(db, {
        uid: user.uid,
        displayName,
        email: formData.email || user.email,
        candidateId: activeAgentId || undefined,
        preferredCode: useCustom ? customReferInput : undefined,
      });

      if (!res.ok || !res.referId) {
        setReferError(res.error || 'Refer ID could not be updated.');
        toast({
          title: 'ID Not Available',
          description: res.error || 'कृपया दूसरा Refer ID चुनें।',
          variant: 'destructive',
        });
        return;
      }

      setCustomReferInput('');
      toast({
        title: `Refer ID Saved: ${res.referId}`,
        description: 'आपका नया यूनिक Refer ID प्रोफाइल और एक्सटर्नल सिंक के लिए लाइव हो गया है।',
      });
    } catch (err) {
      console.error('Update Refer ID error:', err);
      setReferError('Could not save Refer ID right now. Please try again.');
    } finally {
      setSavingReferId(false);
    }
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !user || !db) return;

    setIsUploading(true);
    try {
      const downloadUrl = await uploadMediaFile(
        storage,
        `profiles/${user.uid}/avatar.jpg`,
        file,
        { maxDimension: 500, quality: 0.78 }
      );
      await setDoc(doc(db, 'candidates', user.uid), { selfieUrl: downloadUrl }, { merge: true });
      toast({ title: 'Photo Updated!', description: 'आपकी प्रोफाइल फोटो सफलतापूर्वक सेव हो गई है।' });
    } catch (err) {
      console.error('Profile avatar upload error:', err);
      toast({
        title: 'Upload Failed',
        description: err instanceof Error ? err.message : 'Could not upload profile photo.',
        variant: 'destructive',
      });
    } finally {
      setIsUploading(false);
      e.target.value = '';
    }
  };

  const handleSaveProfile = async () => {
    if (!user || !db) return;
    if (!formData.name.trim()) {
      toast({
        title: 'Name Required',
        description: 'कृपया अपना पूरा नाम दर्ज करें।',
        variant: 'destructive',
      });
      return;
    }

    setIsSaving(true);
    try {
      const nowIso = new Date().toISOString();
      await setDoc(
        doc(db, 'candidates', user.uid),
        {
          ...formData,
          name: formData.name.trim(),
          updatedAt: nowIso,
        },
        { merge: true }
      );

      if (activeReferId) {
        await setDoc(
          doc(db, 'referral_codes', activeReferId),
          {
            candidateName: formData.name.trim(),
            updatedAt: nowIso,
          },
          { merge: true }
        ).catch(() => {});
      }

      toast({
        title: 'Profile Saved!',
        description: 'आपकी प्रोफाइल जानकारी सफलतापूर्वक अपडेट हो गई है।',
      });
    } catch (err) {
      console.error('Error saving candidate profile:', err);
      toast({
        title: 'Save Failed',
        description: 'Could not save profile details. Please try again.',
        variant: 'destructive',
      });
    } finally {
      setIsSaving(false);
    }
  };

  if (!isClient || profileLoading) {
    return (
      <div className="flex flex-col items-center justify-center h-[70vh] gap-4">
        <Loader2 className="h-12 w-12 animate-spin text-indigo-600" />
        <p className="text-sm font-bold text-slate-500">Loading your profile...</p>
      </div>
    );
  }

  const isKycVerified = profile?.kycStatus === 'Verified';
  const avatarSrc = profile?.selfieUrl || user?.photoURL || '';
  const initials = getInitials(formData.name, formData.email);

  return (
    <div className="space-y-8 pb-20 max-w-7xl mx-auto">
      {/* HERO PROFILE BANNER + BIG BOLD REFER ID */}
      <Card className="box-3d-global rounded-[32px] overflow-hidden bg-white">
        <div className="h-28 sm:h-36 bg-gradient-to-r from-sky-200 via-blue-100 to-indigo-200 relative border-b-2 border-sky-200/80">
          <div className="absolute inset-0 bg-[radial-gradient(circle_at_top_right,rgba(99,102,241,0.18),transparent_55%)]" />
          <div className="absolute top-4 right-5 flex flex-wrap items-center gap-2">
            <Button
              asChild
              variant="outline"
              className="h-10 px-4 rounded-xl bg-white/95 hover:bg-white border-2 border-sky-200 text-slate-800 font-bold text-xs shadow-sm"
            >
              <Link href="/candidate/id-card">
                <CreditCard className="h-4 w-4 mr-1.5 text-indigo-600" /> Digital ID Card
              </Link>
            </Button>
          </div>
        </div>

        <CardContent className="px-5 sm:px-8 pb-8 -mt-14 sm:-mt-16 relative z-10 space-y-6">
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
            {/* Avatar + Name + Meta */}
            <div className="flex flex-col sm:flex-row sm:items-end gap-5">
              <div className="relative w-fit group">
                <Avatar className="h-28 w-28 sm:h-32 sm:w-32 border-[6px] border-white shadow-xl bg-gradient-to-br from-sky-500 via-indigo-600 to-violet-600">
                  {avatarSrc ? <AvatarImage src={avatarSrc} alt={formData.name || 'Profile'} className="object-cover" /> : null}
                  <AvatarFallback className="bg-gradient-to-br from-sky-500 via-indigo-600 to-violet-600 text-white text-3xl font-black">
                    {initials}
                  </AvatarFallback>
                </Avatar>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={isUploading}
                  aria-label="Upload Profile Photo"
                  className="absolute bottom-1 right-1 h-10 w-10 bg-indigo-600 hover:bg-indigo-700 rounded-xl border-2 border-white text-white shadow-lg flex items-center justify-center transition-transform active:scale-95"
                >
                  {isUploading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Camera className="h-4 w-4" />}
                </button>
                <input
                  type="file"
                  ref={fileInputRef}
                  className="hidden"
                  accept="image/*"
                  onChange={handlePhotoUpload}
                />
              </div>

              <div className="space-y-1.5 pb-1">
                <div className="flex flex-wrap items-center gap-2 text-xs font-bold text-slate-600">
                  <span className={cn('font-extrabold', isKycVerified ? 'text-emerald-700' : 'text-amber-700')}>
                    {isKycVerified ? 'KYC Verified Partner' : `KYC: ${profile?.kycStatus || 'Pending'}`}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>Joined {joinedDateText}</span>
                  {formData.city ? (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>{formData.city}</span>
                    </>
                  ) : null}
                </div>
                <h1 className="text-3xl sm:text-4xl font-black text-slate-900 tracking-tight leading-none">
                  {formData.name || 'Your Partner Profile'}
                </h1>
                <p className="text-sm font-semibold text-slate-600">
                  {formData.email || user?.email || 'Manage your profile, official Agent ID, and Refer ID'}
                </p>
              </div>
            </div>

            {/* Profile Completion Meter */}
            <div className="w-full lg:w-72 rounded-2xl bg-sky-50/80 border-2 border-sky-200 p-4 space-y-2">
              <div className="flex items-center justify-between text-xs font-black">
                <span className="text-slate-700">Profile Completion</span>
                <span className="text-indigo-700 tabular-nums">{completionPct}%</span>
              </div>
              <div className="h-2.5 w-full bg-white rounded-full overflow-hidden border border-sky-200">
                <div
                  className="h-full bg-gradient-to-r from-sky-500 via-indigo-600 to-emerald-500 transition-all duration-500"
                  style={{ width: `${completionPct}%` }}
                />
              </div>
              <p className="text-[11px] font-semibold text-slate-600">
                {completionPct === 100
                  ? 'आपका प्रोफाइल 100% पूरा और तैयार है।'
                  : 'बेहतर वेरिफिकेशन के लिए सभी जरूरी जानकारी भरें।'}
              </p>
            </div>
          </div>

          {/* BIG & BOLD PERMANENT REFER ID + AGENT ID SHOWCASE */}
          <div className="rounded-3xl bg-gradient-to-r from-sky-50 via-indigo-50/90 to-emerald-50 border-2 border-indigo-300 p-5 sm:p-7 shadow-md flex flex-col lg:flex-row lg:items-center justify-between gap-6">
            <div className="space-y-2.5 min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <p className="text-xs font-black uppercase tracking-[0.2em] text-indigo-700">
                  Permanent Official Refer ID &amp; Agent ID
                </p>
                {(Boolean(user?.phoneNumber) || Boolean(profile?.phoneVerified)) && (
                  <span className="px-2.5 py-0.5 rounded-lg bg-emerald-100 text-emerald-800 border border-emerald-300 text-[10px] font-black uppercase">
                    Mobile Verified ✓
                  </span>
                )}
                {(Boolean(user?.emailVerified) || Boolean(profile?.emailVerified)) && (
                  <span className="px-2.5 py-0.5 rounded-lg bg-sky-100 text-sky-800 border border-sky-300 text-[10px] font-black uppercase">
                    Email Verified ✓
                  </span>
                )}
              </div>

              {activeReferId ? (
                <div className="flex flex-wrap items-baseline gap-x-6 gap-y-2">
                  <div>
                    <p className="text-[10px] font-black uppercase tracking-widest text-slate-500">Refer ID</p>
                    <p className="text-3xl sm:text-4xl font-mono font-black tracking-[0.12em] text-slate-950 break-all select-all tabular-nums leading-tight">
                      {activeReferId}
                    </p>
                  </div>
                  <div className="sm:pl-5 sm:border-l-2 border-indigo-200">
                    <p className="text-[10px] font-black uppercase tracking-widest text-slate-500">Agent ID</p>
                    <p className="text-xl sm:text-2xl font-mono font-black tracking-[0.1em] text-indigo-800 break-all select-all tabular-nums leading-tight">
                      {activeAgentId || 'Auto-creating'}
                    </p>
                  </div>
                </div>
              ) : (
                <p className="text-xl font-black text-amber-700">
                  Generating your permanent Agent ID &amp; Refer ID...
                </p>
              )}

              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-bold text-slate-700 pt-0.5">
                {activeAgentId && (
                  <button
                    type="button"
                    onClick={() => handleCopy(activeAgentId, 'Agent ID', 'agent')}
                    className="text-indigo-700 hover:text-indigo-900 underline font-extrabold cursor-pointer"
                  >
                    {copiedKey === 'agent' ? 'Agent ID Copied ✓' : 'Copy Agent ID'}
                  </button>
                )}
                {activeReferId && (
                  <span className="inline-flex items-center gap-1 text-emerald-700 font-extrabold">
                    <Lock className="h-3.5 w-3.5" /> Permanent &amp; Collision-Free
                  </span>
                )}
              </div>
            </div>

            <div className="flex flex-wrap sm:flex-nowrap items-center gap-3 shrink-0">
              <Button
                type="button"
                disabled={!activeReferId}
                onClick={() => handleCopy(activeReferId, 'Refer ID', 'refer')}
                className="h-13 px-6 rounded-2xl bg-gradient-to-r from-indigo-600 via-blue-600 to-sky-600 hover:from-indigo-700 hover:to-sky-700 text-white font-black text-sm shadow-lg whitespace-nowrap"
              >
                {copiedKey === 'refer' ? (
                  <>
                    <Check className="h-5 w-5 mr-2" /> Copied!
                  </>
                ) : (
                  <>
                    <Copy className="h-5 w-5 mr-2" /> Copy Refer ID
                  </>
                )}
              </Button>
              <Button
                type="button"
                variant="outline"
                disabled={!activeReferId}
                onClick={handleShareReferId}
                className="h-13 px-5 rounded-2xl bg-white hover:bg-sky-50 border-2 border-indigo-200 text-indigo-800 font-black text-sm whitespace-nowrap"
              >
                <Share2 className="h-4 w-4 mr-2" /> Share Referral Link
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* MAIN TWO-COLUMN LAYOUT */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* LEFT COLUMN: ID CREATOR + ACCOUNT SUMMARY */}
        <div className="lg:col-span-4 space-y-6">
          {/* Permanent Agent ID & Refer ID Card */}
          <Card className="box-3d-sky rounded-[28px] overflow-hidden">
            <CardHeader className="p-6 pb-3">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-sky-500 to-indigo-600 text-white flex items-center justify-center shadow-md shrink-0">
                  <Lock className="h-5 w-5" />
                </div>
                <div>
                  <CardTitle className="text-lg font-black text-slate-900">Permanent Agent IDs</CardTitle>
                  <CardDescription className="text-xs font-semibold text-slate-600">
                    स्थायी और 100% यूनिक Agent ID एवं Refer ID
                  </CardDescription>
                </div>
              </div>
            </CardHeader>
            <CardContent className="p-6 pt-3 space-y-4">
              {activeReferId && activeAgentId ? (
                <>
                  <div className="rounded-2xl bg-white border-2 border-sky-200 p-4 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-black uppercase text-slate-500">Agent ID</span>
                      <span className="font-mono font-black text-sm text-indigo-800">{activeAgentId}</span>
                    </div>
                    <div className="flex items-center justify-between gap-2 border-t border-slate-100 pt-2">
                      <span className="text-[11px] font-black uppercase text-slate-500">Refer ID</span>
                      <span className="font-mono font-black text-sm text-emerald-700">{activeReferId}</span>
                    </div>
                  </div>
                  <p className="text-xs font-semibold text-slate-600 leading-relaxed">
                    सुरक्षा और सही कमीशन ट्रैकिंग के लिए आपका Agent ID और Refer ID स्थायी रूप से लॉक रहता है।
                  </p>
                  <div className="flex flex-col gap-2">
                    <Button
                      type="button"
                      onClick={() => handleCopy(activeReferId, 'Refer ID', 'refer')}
                      className="w-full h-11 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-black text-xs"
                    >
                      <Copy className="h-4 w-4 mr-2" /> Copy Refer ID
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      onClick={handleShareReferId}
                      className="w-full h-11 rounded-xl bg-white hover:bg-sky-50 border-2 border-indigo-200 text-indigo-800 font-black text-xs"
                    >
                      <Share2 className="h-4 w-4 mr-2" /> Share Referral Link
                    </Button>
                  </div>
                </>
              ) : (
                <>
                  <Button
                    type="button"
                    disabled={savingReferId}
                    onClick={() => handleCreateOrUpdateReferId(false)}
                    className="w-full h-11 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-black text-xs"
                  >
                    {savingReferId ? (
                      <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                    ) : (
                      <Wand2 className="h-4 w-4 mr-2" />
                    )}
                    Generate Permanent Agent &amp; Refer ID
                  </Button>
                  {referError && (
                    <p className="text-xs font-bold text-rose-700 bg-rose-50 border border-rose-200 rounded-xl px-3.5 py-2.5">
                      {referError}
                    </p>
                  )}
                </>
              )}
            </CardContent>
          </Card>

          {/* KYC & Account Security (Light 3D Violet — zero dark screen) */}
          <Card className="box-3d-violet rounded-[28px] overflow-hidden">
            <CardContent className="p-6 space-y-5">
              <div className="flex items-center gap-3.5">
                <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-violet-500 to-indigo-600 text-white flex items-center justify-center shadow-md shrink-0">
                  {isKycVerified ? <CheckCircle2 className="h-6 w-6" /> : <ShieldCheck className="h-6 w-6" />}
                </div>
                <div>
                  <p className="text-xs font-bold text-violet-700">Account Verification</p>
                  <h3 className="text-xl font-black text-slate-900">
                    {isKycVerified ? 'Verified Partner' : profile?.kycStatus || 'KYC Pending'}
                  </h3>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-2xl bg-white/95 border border-violet-200 p-3.5">
                  <p className="text-[11px] font-bold text-slate-500">Wallet Balance</p>
                  <p className="text-lg font-black text-slate-900 tabular-nums mt-0.5">
                    ₹{Number(profile?.walletBalance || 0).toLocaleString('en-IN')}
                  </p>
                </div>
                <div className="rounded-2xl bg-white/95 border border-violet-200 p-3.5">
                  <p className="text-[11px] font-bold text-slate-500">Total Earned</p>
                  <p className="text-lg font-black text-emerald-700 tabular-nums mt-0.5">
                    ₹{Number(profile?.totalEarnings || 0).toLocaleString('en-IN')}
                  </p>
                </div>
              </div>

              <div className="rounded-2xl bg-white/90 border border-violet-200 p-4 flex items-start gap-3">
                <Lock className="h-5 w-5 text-violet-600 shrink-0 mt-0.5" />
                <p className="text-xs font-semibold text-slate-700 leading-relaxed">
                  आपका प्रोफाइल, KYC दस्तावेज और Refer ID सुरक्षित Firebase क्लाउड में केवल आपके और वेरिफाइड एडमिन के लिए सुरक्षित हैं।
                </p>
              </div>

              <div className="flex flex-col gap-2">
                <Button
                  asChild
                  variant="outline"
                  className="w-full h-11 rounded-xl bg-white hover:bg-violet-50 border-2 border-violet-200 text-violet-800 font-black text-xs justify-between"
                >
                  <Link href="/candidate/kyc">
                    <span>Manage KYC Documents</span>
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                </Button>
                <Button
                  asChild
                  variant="outline"
                  className="w-full h-11 rounded-xl bg-white hover:bg-sky-50 border-2 border-sky-200 text-sky-800 font-black text-xs justify-between"
                >
                  <Link href="/candidate/referral">
                    <span>View Referred Vendors</span>
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* RIGHT COLUMN: PROFILE DETAILS FORM */}
        <div className="lg:col-span-8 space-y-6">
          {/* Personal & Contact Details */}
          <Card className="box-3d-global rounded-[28px] bg-white overflow-hidden">
            <CardHeader className="p-6 sm:p-8 pb-4 border-b border-slate-100 flex flex-row items-center gap-4">
              <div className="w-12 h-12 rounded-2xl bg-sky-100 text-sky-700 flex items-center justify-center shrink-0">
                <User className="h-6 w-6" />
              </div>
              <div>
                <CardTitle className="text-xl sm:text-2xl font-black text-slate-900">Personal &amp; Contact Details</CardTitle>
                <CardDescription className="text-xs sm:text-sm font-semibold text-slate-500">
                  आपका नाम, मोबाइल नंबर, पता और व्यक्तिगत जानकारी
                </CardDescription>
              </div>
            </CardHeader>
            <CardContent className="p-6 sm:p-8 space-y-6">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                <div className="space-y-2">
                  <Label className="text-xs font-black text-slate-700">Full Name (पूरा नाम) *</Label>
                  <div className="relative">
                    <User className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                    <Input
                      value={formData.name}
                      onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                      placeholder="Enter your full name"
                      className="h-12 pl-10 bg-slate-50 border-2 border-slate-200 focus:border-indigo-400 font-bold text-slate-900 rounded-xl"
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <Label className="text-xs font-black text-slate-700">Mobile Number (मोबाइल नंबर)</Label>
                  <div className="relative">
                    <Phone className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                    <Input
                      value={formData.phone}
                      onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                      placeholder="10 digit mobile number"
                      className="h-12 pl-10 bg-slate-50 border-2 border-slate-200 focus:border-indigo-400 font-bold text-slate-900 rounded-xl tabular-nums"
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <Label className="text-xs font-black text-slate-700">Email Address (ईमेल)</Label>
                  <div className="relative">
                    <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                    <Input
                      value={formData.email}
                      onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                      placeholder="name@example.com"
                      className="h-12 pl-10 bg-slate-50 border-2 border-slate-200 focus:border-indigo-400 font-bold text-slate-900 rounded-xl"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-2">
                    <Label className="text-xs font-black text-slate-700 flex items-center gap-1">
                      <Calendar className="h-3.5 w-3.5 text-slate-400" /> Date of Birth
                    </Label>
                    <Input
                      type="date"
                      value={formData.dob}
                      onChange={(e) => setFormData({ ...formData, dob: e.target.value })}
                      className="h-12 bg-slate-50 border-2 border-slate-200 font-bold text-slate-900 rounded-xl"
                    />
                  </div>

                  <div className="space-y-2">
                    <Label className="text-xs font-black text-slate-700">Gender</Label>
                    <Select value={formData.gender} onValueChange={(v) => setFormData({ ...formData, gender: v })}>
                      <SelectTrigger className="h-12 bg-slate-50 border-2 border-slate-200 font-bold text-slate-900 rounded-xl">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent className="rounded-xl">
                        <SelectItem value="male">Male</SelectItem>
                        <SelectItem value="female">Female</SelectItem>
                        <SelectItem value="other">Other</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                <div className="space-y-2">
                  <Label className="text-xs font-black text-slate-700">City (शहर)</Label>
                  <div className="relative">
                    <MapPin className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                    <Input
                      value={formData.city}
                      onChange={(e) => setFormData({ ...formData, city: e.target.value })}
                      placeholder="e.g. Jaipur, Patna, Mumbai"
                      className="h-12 pl-10 bg-slate-50 border-2 border-slate-200 font-bold text-slate-900 rounded-xl"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-2">
                    <Label className="text-xs font-black text-slate-700">State (राज्य)</Label>
                    <Input
                      value={formData.state}
                      onChange={(e) => setFormData({ ...formData, state: e.target.value })}
                      placeholder="State"
                      className="h-12 bg-slate-50 border-2 border-slate-200 font-bold text-slate-900 rounded-xl"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label className="text-xs font-black text-slate-700">PIN Code</Label>
                    <Input
                      value={formData.pincode}
                      onChange={(e) => setFormData({ ...formData, pincode: e.target.value })}
                      placeholder="6 digit PIN"
                      className="h-12 bg-slate-50 border-2 border-slate-200 font-bold text-slate-900 rounded-xl tabular-nums"
                    />
                  </div>
                </div>
              </div>

              <div className="space-y-2">
                <Label className="text-xs font-black text-slate-700">Full Address (पूरा पता)</Label>
                <Input
                  value={formData.address}
                  onChange={(e) => setFormData({ ...formData, address: e.target.value })}
                  placeholder="House/Shop No., Street, Area, Landmark"
                  className="h-12 bg-slate-50 border-2 border-slate-200 font-bold text-slate-900 rounded-xl"
                />
              </div>

              <div className="space-y-2">
                <Label className="text-xs font-black text-slate-700">About You / Bio (संक्षिप्त परिचय)</Label>
                <Textarea
                  value={formData.summary}
                  onChange={(e) => setFormData({ ...formData, summary: e.target.value })}
                  placeholder="अपने काम, अनुभव और फील्ड एरिया के बारे में लिखें..."
                  className="min-h-[110px] bg-slate-50 border-2 border-slate-200 rounded-2xl p-4 font-semibold text-sm text-slate-900 leading-relaxed"
                />
              </div>
            </CardContent>
          </Card>

          {/* Professional & Business Details */}
          <Card className="box-3d-global rounded-[28px] bg-white overflow-hidden">
            <CardHeader className="p-6 sm:p-8 pb-4 border-b border-slate-100 flex flex-row items-center gap-4">
              <div className="w-12 h-12 rounded-2xl bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                <Briefcase className="h-6 w-6" />
              </div>
              <div>
                <CardTitle className="text-xl sm:text-2xl font-black text-slate-900">Work, Skills &amp; Business</CardTitle>
                <CardDescription className="text-xs sm:text-sm font-semibold text-slate-500">
                  आपका अनुभव, कौशल और बिजनेस लिंक
                </CardDescription>
              </div>
            </CardHeader>
            <CardContent className="p-6 sm:p-8 space-y-5">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                <div className="space-y-2">
                  <Label className="text-xs font-black text-slate-700">Business / Shop Name (Optional)</Label>
                  <div className="relative">
                    <Building2 className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                    <Input
                      value={formData.businessName}
                      onChange={(e) => setFormData({ ...formData, businessName: e.target.value })}
                      placeholder="Your business or agency name"
                      className="h-12 pl-10 bg-slate-50 border-2 border-slate-200 font-bold text-slate-900 rounded-xl"
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <Label className="text-xs font-black text-slate-700">Work Experience</Label>
                  <Input
                    value={formData.experience}
                    onChange={(e) => setFormData({ ...formData, experience: e.target.value })}
                    placeholder="e.g. Fresher, 2 Years Field Sales"
                    className="h-12 bg-slate-50 border-2 border-slate-200 font-bold text-slate-900 rounded-xl"
                  />
                </div>

                <div className="space-y-2 md:col-span-2">
                  <Label className="text-xs font-black text-slate-700">Key Skills</Label>
                  <Input
                    value={formData.skills}
                    onChange={(e) => setFormData({ ...formData, skills: e.target.value })}
                    placeholder="e.g. Vendor Onboarding, Field Sales, Merchant Support, CRM"
                    className="h-12 bg-slate-50 border-2 border-slate-200 font-bold text-slate-900 rounded-xl"
                  />
                </div>

                <div className="space-y-2">
                  <Label className="text-xs font-black text-slate-700">LinkedIn Profile URL</Label>
                  <div className="relative">
                    <Globe className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                    <Input
                      value={formData.linkedin}
                      onChange={(e) => setFormData({ ...formData, linkedin: e.target.value })}
                      placeholder="https://linkedin.com/in/..."
                      className="h-12 pl-10 bg-slate-50 border-2 border-slate-200 font-semibold text-slate-900 rounded-xl"
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <Label className="text-xs font-black text-slate-700">Website / Portfolio URL</Label>
                  <div className="relative">
                    <Award className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                    <Input
                      value={formData.portfolio}
                      onChange={(e) => setFormData({ ...formData, portfolio: e.target.value })}
                      placeholder="https://..."
                      className="h-12 pl-10 bg-slate-50 border-2 border-slate-200 font-semibold text-slate-900 rounded-xl"
                    />
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>

          <Button
            type="button"
            onClick={handleSaveProfile}
            disabled={isSaving}
            className="w-full h-14 bg-gradient-to-r from-indigo-600 via-blue-600 to-sky-600 hover:from-indigo-700 hover:to-sky-700 text-white font-black text-base rounded-2xl shadow-xl transition-transform active:scale-[0.99]"
          >
            {isSaving ? (
              <>
                <Loader2 className="animate-spin h-5 w-5 mr-2" /> Saving Profile...
              </>
            ) : (
              <>
                <Save className="h-5 w-5 mr-2" /> Save Profile Changes
              </>
            )}
          </Button>
        </div>
      </div>
    </div>
  );
}

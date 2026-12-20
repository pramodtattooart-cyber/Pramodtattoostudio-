'use client';

import { useState, useEffect, useRef, useMemo } from 'react';
import { useUser, useFirestore, useStorage, useDoc } from '@/firebase';
import { doc, setDoc } from 'firebase/firestore';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Download,
  ShieldCheck,
  Palette,
  Loader2,
  Diamond,
  Copy,
  Check,
  Share2,
  RefreshCw,
  Layout,
  Smartphone,
  Camera,
  Pencil,
  Save,
  X,
  RotateCcw,
  UserCheck,
} from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { QRCodeSVG } from 'qrcode.react';
import { cn } from '@/lib/utils';
import { format, differenceInYears } from 'date-fns';
import { reserveUniqueReferId } from '@/lib/id-generator';
import { uploadMediaFile } from '@/lib/upload-media';

const THEMES = [
  {
    name: 'Sky Indigo',
    header: 'from-sky-500 via-blue-600 to-indigo-600',
    accent: 'text-indigo-700',
    softBg: 'bg-sky-50 border-sky-200',
    swatch: 'from-sky-500 to-indigo-600',
  },
  {
    name: 'Emerald Mint',
    header: 'from-emerald-500 via-teal-600 to-cyan-600',
    accent: 'text-emerald-700',
    softBg: 'bg-emerald-50 border-emerald-200',
    swatch: 'from-emerald-500 to-teal-600',
  },
  {
    name: 'Lavender Violet',
    header: 'from-violet-500 via-purple-600 to-indigo-600',
    accent: 'text-violet-700',
    softBg: 'bg-violet-50 border-violet-200',
    swatch: 'from-violet-500 to-purple-600',
  },
  {
    name: 'Coral Rose',
    header: 'from-rose-500 via-pink-500 to-orange-500',
    accent: 'text-rose-700',
    softBg: 'bg-rose-50 border-rose-200',
    swatch: 'from-rose-500 to-orange-500',
  },
  {
    name: 'Sunset Amber',
    header: 'from-amber-500 via-orange-500 to-rose-500',
    accent: 'text-amber-700',
    softBg: 'bg-amber-50 border-amber-200',
    swatch: 'from-amber-500 to-orange-600',
  },
];

function getInitials(name?: string, email?: string): string {
  const source = (name || email?.split('@')[0] || 'AG').trim();
  const parts = source.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  return source.slice(0, 2).toUpperCase();
}

export default function ProfessionalIdPage() {
  const { user } = useUser();
  const db = useFirestore();
  const storage = useStorage();
  const { toast } = useToast();
  const idCardRef = useRef<HTMLDivElement>(null);
  const photoInputRef = useRef<HTMLInputElement>(null);

  const profileRef = useMemo(() => (db && user ? doc(db, 'candidates', user.uid) : null), [db, user]);
  const { data: profile, loading } = useDoc<any>(profileRef);

  const [activeTheme, setActiveTheme] = useState(THEMES[0]);
  const [layout, setLayout] = useState<'portrait' | 'landscape'>('portrait');
  const [isClient, setIsClient] = useState(false);
  const [copied, setCopied] = useState(false);
  const [generating, setGenerating] = useState(false);

  // ID Card photo & name editing states
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [resettingPhoto, setResettingPhoto] = useState(false);
  const [syncProfilePhoto, setSyncProfilePhoto] = useState(false);
  const [isEditingName, setIsEditingName] = useState(false);
  const [editedName, setEditedName] = useState('');
  const [syncProfileName, setSyncProfileName] = useState(true);
  const [savingName, setSavingName] = useState(false);

  useEffect(() => {
    setIsClient(true);
  }, []);

  const savedDisplayName =
    profile?.idCardName?.trim() ||
    profile?.name?.trim() ||
    user?.displayName?.trim() ||
    user?.email?.split('@')[0] ||
    'Partner';

  useEffect(() => {
    if (!isEditingName) {
      setEditedName(savedDisplayName);
    }
  }, [savedDisplayName, isEditingName]);

  const displayName = isEditingName && editedName.trim() ? editedName.trim() : savedDisplayName;
  const agentId = profile?.candidateId ? String(profile.candidateId).trim().toUpperCase() : '';
  const referId = profile?.referralId
    ? String(profile.referralId).trim().toUpperCase()
    : agentId;

  const hasCustomIdPhoto = Boolean(profile?.idCardPhotoUrl);
  const profileFallbackPhoto = profile?.selfieUrl || user?.photoURL || '';
  const avatarSrc = profile?.idCardPhotoUrl || profileFallbackPhoto;

  const handleIdPhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !user || !db) return;

    setUploadingPhoto(true);
    try {
      const downloadUrl = await uploadMediaFile(
        storage,
        `profiles/${user.uid}/id-card-photo.jpg`,
        file,
        { maxDimension: 640, quality: 0.82 }
      );
      const nowIso = new Date().toISOString();
      const payload: Record<string, string> = {
        idCardPhotoUrl: downloadUrl,
        updatedAt: nowIso,
      };
      if (syncProfilePhoto) {
        payload.selfieUrl = downloadUrl;
      }
      await setDoc(doc(db, 'candidates', user.uid), payload, { merge: true });
      toast({
        title: 'ID फोटो अपडेट हो गई!',
        description: syncProfilePhoto
          ? 'नई फोटो आपके ID कार्ड और प्रोफाइल दोनों पर लग गई है।'
          : 'नई फोटो आपके ID कार्ड पर सफलतापूर्वक लग गई है।',
      });
    } catch (err) {
      console.error('ID Card photo upload error:', err);
      toast({
        title: 'फोटो अपलोड नहीं हो सकी',
        description: err instanceof Error ? err.message : 'कृपया दूसरी साफ फोटो चुनें और दोबारा प्रयास करें।',
        variant: 'destructive',
      });
    } finally {
      setUploadingPhoto(false);
      e.target.value = '';
    }
  };

  const handleResetToProfilePhoto = async () => {
    if (!user || !db) return;
    setResettingPhoto(true);
    try {
      await setDoc(
        doc(db, 'candidates', user.uid),
        {
          idCardPhotoUrl: '',
          updatedAt: new Date().toISOString(),
        },
        { merge: true }
      );
      toast({
        title: 'प्रोफाइल फोटो वापस लग गई',
        description: 'अब ID कार्ड पर आपकी प्रोफाइल फोटो दिखाई देगी।',
      });
    } catch (err) {
      console.error('Reset ID photo error:', err);
      toast({
        title: 'अपडेट विफल रहा',
        description: 'कृपया दोबारा प्रयास करें।',
        variant: 'destructive',
      });
    } finally {
      setResettingPhoto(false);
    }
  };

  const handleSaveName = async () => {
    if (!user || !db) return;
    const cleanName = editedName.trim().slice(0, 120);
    if (!cleanName) {
      toast({
        title: 'नाम दर्ज करें',
        description: 'कृपया ID कार्ड के लिए अपना सही नाम लिखें।',
        variant: 'destructive',
      });
      return;
    }

    setSavingName(true);
    try {
      const nowIso = new Date().toISOString();
      const payload: Record<string, string> = {
        idCardName: cleanName,
        updatedAt: nowIso,
      };
      if (syncProfileName) {
        payload.name = cleanName;
      }
      await setDoc(doc(db, 'candidates', user.uid), payload, { merge: true });

      if (syncProfileName && referId) {
        await setDoc(
          doc(db, 'referral_codes', referId),
          {
            candidateName: cleanName,
            updatedAt: nowIso,
          },
          { merge: true }
        ).catch(() => {});
      }

      setIsEditingName(false);
      toast({
        title: 'नाम अपडेट हो गया!',
        description: syncProfileName
          ? `आपका नाम "${cleanName}" ID कार्ड और प्रोफाइल दोनों में सेव हो गया है।`
          : `ID कार्ड का नाम "${cleanName}" सफलतापूर्वक सेव हो गया है।`,
      });
    } catch (err) {
      console.error('Save ID card name error:', err);
      toast({
        title: 'नाम सेव नहीं हो सका',
        description: 'कृपया दोबारा प्रयास करें।',
        variant: 'destructive',
      });
    } finally {
      setSavingName(false);
    }
  };

  const copyReferral = () => {
    if (!referId) return;
    navigator.clipboard
      .writeText(referId)
      .then(() => {
        setCopied(true);
        setTimeout(() => setCopied(false), 1800);
        toast({
          title: 'Refer ID Copied!',
          description: `${referId} कॉपी हो गया है — इसे वेंडर्स के साथ शेयर करें।`,
        });
      })
      .catch(() => {
        toast({ title: 'Copy Error', description: 'Could not copy Refer ID.', variant: 'destructive' });
      });
  };

  const handleShare = () => {
    if (!referId) return;
    const text = `My Official Refer ID is ${referId} (${displayName}).`;
    if (typeof navigator !== 'undefined' && navigator.share) {
      navigator.share({ title: 'My Official Refer ID', text }).catch(() => copyReferral());
    } else {
      copyReferral();
    }
  };

  const handleGenerateCleanId = async () => {
    if (!db || !user) return;
    setGenerating(true);
    try {
      const res = await reserveUniqueReferId(db, {
        uid: user.uid,
        displayName,
        email: user.email,
        candidateId: agentId || undefined,
      });
      if (res.ok && res.referId) {
        toast({
          title: `Official ID Ready: ${res.referId}`,
          description: 'आपका यूनिक Refer ID और Digital ID कार्ड अपडेट हो गया है।',
        });
      }
    } catch (err) {
      console.error('Error generating clean ID:', err);
      toast({ title: 'ID Creation Failed', variant: 'destructive' });
    } finally {
      setGenerating(false);
    }
  };

  const calculateAge = (dobString?: string) => {
    if (!dobString) return 'N/A';
    try {
      const years = differenceInYears(new Date(), new Date(dobString));
      return Number.isFinite(years) && years > 0 ? `${years} Yrs` : 'N/A';
    } catch {
      return 'N/A';
    }
  };

  const handlePrint = () => {
    window.print();
    toast({ title: 'Print Dialog Opened', description: 'Save as PDF or print your official ID card.' });
  };

  if (!isClient || loading) {
    return (
      <div className="flex flex-col items-center justify-center h-[70vh] gap-4">
        <Loader2 className="animate-spin h-10 w-10 text-indigo-600" />
        <p className="text-xs font-bold text-slate-500">Loading your Digital ID Card...</p>
      </div>
    );
  }

  const age = calculateAge(profile?.dob);
  const initials = getInitials(displayName, user?.email || undefined);
  const joinedLabel = profile?.createdAt
    ? (() => {
        try {
          return format(new Date(profile.createdAt), 'MMM yyyy');
        } catch {
          return 'Active';
        }
      })()
    : 'Active';

  return (
    <div className="space-y-8 pb-20 max-w-7xl mx-auto print:p-0">
      {/* Shared hidden photo input for both on-card Camera button and control panel button */}
      <input
        type="file"
        ref={photoInputRef}
        className="hidden"
        accept="image/*"
        onChange={handleIdPhotoUpload}
      />

      <header className="flex flex-col md:flex-row md:items-end justify-between gap-6 print:hidden">
        <div className="space-y-1.5">
          <p className="text-xs font-black uppercase tracking-[0.2em] text-indigo-700">
            Official Partner Identity
          </p>
          <h1 className="text-3xl sm:text-4xl font-black text-slate-900 tracking-tight">
            Digital ID Card &amp; Refer ID
          </h1>
          <p className="text-slate-600 font-semibold text-sm sm:text-base">
            अपने ID कार्ड की फोटो और नाम यहीं से बदलें, एडिट करें और प्रिंट करें।
          </p>
        </div>
        <div className="flex flex-wrap gap-3">
          <Button
            type="button"
            disabled={generating}
            onClick={handleGenerateCleanId}
            variant="outline"
            className="h-12 px-5 rounded-2xl bg-white hover:bg-emerald-50 border-2 border-emerald-300 text-emerald-800 font-black text-xs shadow-sm"
          >
            {generating ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <RefreshCw className="mr-2 h-4 w-4" />}
            Generate Clean ID
          </Button>
          <Button
            type="button"
            onClick={handlePrint}
            className="h-12 px-6 bg-gradient-to-r from-indigo-600 via-blue-600 to-sky-600 hover:from-indigo-700 hover:to-sky-700 text-white rounded-2xl font-black text-xs shadow-lg"
          >
            <Download className="mr-2 h-4 w-4" /> Print / Save PDF ID
          </Button>
        </div>
      </header>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Controls Column */}
        <div className="lg:col-span-4 space-y-6 print:hidden">
          {/* Edit ID Card Photo & Name Card */}
          <Card className="box-3d-sky rounded-[28px] bg-white p-6 space-y-5">
            <div className="flex items-center gap-2.5">
              <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-sky-500 to-indigo-600 text-white flex items-center justify-center shadow-md shrink-0">
                <UserCheck className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-base font-black text-slate-900 leading-tight">
                  Edit ID Photo &amp; Name
                </h2>
                <p className="text-xs font-semibold text-slate-600">
                  ID कार्ड की फोटो और नाम बदलें
                </p>
              </div>
            </div>

            {/* ID Photo Upload / Change Section */}
            <div className="p-4 rounded-2xl bg-white border-2 border-sky-200 space-y-3">
              <div className="flex items-center gap-3.5">
                <div className="h-16 w-16 rounded-2xl overflow-hidden border-2 border-indigo-200 bg-gradient-to-br from-sky-500 to-indigo-600 text-white font-black text-lg flex items-center justify-center shrink-0 shadow-sm">
                  {avatarSrc ? (
                    <img
                      src={avatarSrc}
                      alt={displayName}
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    initials
                  )}
                </div>
                <div className="min-w-0 flex-1 space-y-1">
                  <p className="text-xs font-black text-slate-900">ID Card Photo (आईडी फोटो)</p>
                  <span
                    className={cn(
                      'inline-block px-2 py-0.5 rounded-md text-[10px] font-black',
                      hasCustomIdPhoto
                        ? 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                        : 'bg-sky-100 text-sky-800 border border-sky-200'
                    )}
                  >
                    {hasCustomIdPhoto ? 'Custom ID Photo Active' : profileFallbackPhoto ? 'Using Profile Photo' : 'No Photo Yet'}
                  </span>
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  disabled={uploadingPhoto}
                  onClick={() => photoInputRef.current?.click()}
                  className="flex-1 h-10 rounded-xl bg-gradient-to-r from-indigo-600 to-sky-600 hover:from-indigo-700 hover:to-sky-700 text-white font-black text-xs shadow-sm"
                >
                  {uploadingPhoto ? (
                    <>
                      <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> Uploading...
                    </>
                  ) : (
                    <>
                      <Camera className="mr-1.5 h-4 w-4" /> {avatarSrc ? 'Change ID Photo' : 'Add ID Photo'}
                    </>
                  )}
                </Button>

                {hasCustomIdPhoto && (
                  <Button
                    type="button"
                    variant="outline"
                    disabled={resettingPhoto}
                    onClick={handleResetToProfilePhoto}
                    title="Reset back to Profile photo"
                    className="h-10 px-3 rounded-xl border-2 border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 font-bold text-xs"
                  >
                    {resettingPhoto ? <Loader2 className="h-4 w-4 animate-spin" /> : <RotateCcw className="h-4 w-4" />}
                  </Button>
                )}
              </div>

              <label className="flex items-center gap-2 text-[11px] font-bold text-slate-600 cursor-pointer select-none pt-0.5">
                <input
                  type="checkbox"
                  checked={syncProfilePhoto}
                  onChange={(e) => setSyncProfilePhoto(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                />
                <span>प्रोफाइल फोटो भी साथ में बदलें (Also update Profile photo)</span>
              </label>
            </div>

            {/* ID Name Edit Section */}
            <div className="p-4 rounded-2xl bg-white border-2 border-sky-200 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <Label htmlFor="id-card-name-input" className="text-xs font-black text-slate-900">
                  ID Card Name (आईडी पर नाम)
                </Label>
                {!isEditingName && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditedName(savedDisplayName);
                      setIsEditingName(true);
                    }}
                    className="inline-flex items-center gap-1 text-[11px] font-black text-indigo-700 hover:text-indigo-900 cursor-pointer"
                  >
                    <Pencil className="h-3.5 w-3.5" /> Edit Name
                  </button>
                )}
              </div>

              {isEditingName ? (
                <div className="space-y-2.5">
                  <Input
                    id="id-card-name-input"
                    value={editedName}
                    onChange={(e) => setEditedName(e.target.value)}
                    placeholder="Enter name for ID card"
                    maxLength={120}
                    className="h-11 rounded-xl border-2 border-indigo-300 bg-sky-50/40 font-bold text-slate-900"
                  />
                  <label className="flex items-center gap-2 text-[11px] font-bold text-slate-600 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={syncProfileName}
                      onChange={(e) => setSyncProfileName(e.target.checked)}
                      className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                    />
                    <span>प्रोफाइल का नाम भी बदलें (Also update Profile name)</span>
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <Button
                      type="button"
                      disabled={savingName}
                      onClick={handleSaveName}
                      className="h-10 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-black text-xs"
                    >
                      {savingName ? (
                        <>
                          <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> Saving...
                        </>
                      ) : (
                        <>
                          <Save className="mr-1.5 h-4 w-4" /> Save Name
                        </>
                      )}
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      disabled={savingName}
                      onClick={() => {
                        setEditedName(savedDisplayName);
                        setIsEditingName(false);
                      }}
                      className="h-10 rounded-xl border-2 border-slate-200 font-bold text-xs text-slate-700"
                    >
                      <X className="mr-1 h-4 w-4" /> Cancel
                    </Button>
                  </div>
                </div>
              ) : (
                <div className="flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200">
                  <span className="text-sm font-black text-slate-900 truncate">{savedDisplayName}</span>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      setEditedName(savedDisplayName);
                      setIsEditingName(true);
                    }}
                    className="h-8 px-3 rounded-lg border-indigo-200 text-indigo-700 hover:bg-indigo-50 font-black text-[11px] shrink-0"
                  >
                    <Pencil className="h-3 w-3 mr-1" /> बदलें
                  </Button>
                </div>
              )}
            </div>
          </Card>

          <Card className="box-3d-global rounded-[28px] bg-white p-6 space-y-6">
            {/* Theme Selector */}
            <div className="space-y-3">
              <div className="flex items-center gap-2.5">
                <Palette className="h-5 w-5 text-indigo-600" />
                <h2 className="text-sm font-black text-slate-900">Card Color Theme</h2>
              </div>
              <div className="grid grid-cols-5 gap-2.5">
                {THEMES.map((t) => (
                  <button
                    key={t.name}
                    type="button"
                    onClick={() => setActiveTheme(t)}
                    className={cn(
                      'h-11 rounded-xl bg-gradient-to-br transition-all border-2',
                      t.swatch,
                      activeTheme.name === t.name
                        ? 'border-slate-900 scale-105 shadow-md'
                        : 'border-white opacity-75 hover:opacity-100'
                    )}
                    title={t.name}
                    aria-label={t.name}
                  />
                ))}
              </div>
            </div>

            {/* Orientation Toggle */}
            <div className="space-y-3">
              <div className="flex items-center gap-2.5">
                <Layout className="h-5 w-5 text-sky-600" />
                <h2 className="text-sm font-black text-slate-900">Card Layout</h2>
              </div>
              <div className="grid grid-cols-2 gap-2 p-1 bg-slate-100 rounded-xl">
                <button
                  type="button"
                  onClick={() => setLayout('portrait')}
                  className={cn(
                    'py-2 rounded-lg text-xs font-black transition-all',
                    layout === 'portrait' ? 'bg-white text-indigo-700 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                  )}
                >
                  Portrait
                </button>
                <button
                  type="button"
                  onClick={() => setLayout('landscape')}
                  className={cn(
                    'py-2 rounded-lg text-xs font-black transition-all',
                    layout === 'landscape' ? 'bg-white text-indigo-700 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                  )}
                >
                  Landscape
                </button>
              </div>
            </div>

            {/* Big Bold Refer ID Box */}
            <div className="space-y-3 pt-2 border-t border-slate-100">
              <div className="flex items-center gap-2.5">
                <Smartphone className="h-5 w-5 text-emerald-600" />
                <h2 className="text-sm font-black text-slate-900">Official Refer ID</h2>
              </div>
              <div className="p-4 bg-gradient-to-r from-sky-50 to-indigo-50 rounded-2xl border-2 border-indigo-200 space-y-3">
                <p className="font-mono font-black text-2xl sm:text-3xl text-slate-950 tracking-[0.12em] break-all select-all tabular-nums text-center">
                  {referId || 'PENDING'}
                </p>
                <div className="grid grid-cols-2 gap-2">
                  <Button
                    type="button"
                    onClick={copyReferral}
                    className="h-10 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-black text-xs"
                  >
                    {copied ? <Check className="mr-1.5 h-4 w-4" /> : <Copy className="mr-1.5 h-4 w-4" />}
                    {copied ? 'Copied' : 'Copy ID'}
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={handleShare}
                    className="h-10 rounded-xl border-2 border-indigo-200 bg-white text-indigo-800 font-black text-xs"
                  >
                    <Share2 className="mr-1.5 h-4 w-4" /> Share
                  </Button>
                </div>
              </div>
            </div>

            <div className="p-4 bg-emerald-50/70 rounded-2xl border border-emerald-200 flex items-start gap-3">
              <ShieldCheck className="h-5 w-5 text-emerald-700 shrink-0 mt-0.5" />
              <p className="text-xs font-semibold text-slate-700 leading-relaxed">
                यह आईडी आपके रियल प्रोफाइल और KYC रिकॉर्ड से जुड़ा हुआ है। QR कोड स्कैन करके तुरंत वेरिफिकेशन किया जा सकता है।
              </p>
            </div>
          </Card>
        </div>

        {/* ID Card Preview Area */}
        <div className="lg:col-span-8 flex justify-center">
          <div
            ref={idCardRef}
            className={cn(
              'relative overflow-hidden box-3d-global bg-white transition-all duration-300 print:shadow-none print:m-0',
              layout === 'portrait'
                ? 'w-full max-w-[420px] rounded-[36px]'
                : 'w-full max-w-[660px] rounded-[32px]'
            )}
          >
            {/* Header Strip */}
            <div className={cn('bg-gradient-to-r p-6 sm:p-7 text-white', activeTheme.header)}>
              <div className="flex items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <div className="bg-white/20 p-2 rounded-xl border border-white/30">
                    <Diamond className="h-6 w-6 text-white rotate-45" />
                  </div>
                  <div>
                    <p className="text-lg font-black tracking-tight leading-none">Dukaango · JobConnect</p>
                    <p className="text-xs font-bold text-white/85 mt-0.5">Authorized Partner Identity</p>
                  </div>
                </div>
                <span className="text-[11px] font-black uppercase tracking-widest bg-white/20 px-3 py-1 rounded-lg border border-white/30">
                  Official ID
                </span>
              </div>
            </div>

            <CardContent
              className={cn(
                'p-6 sm:p-8',
                layout === 'landscape' ? 'grid sm:grid-cols-12 gap-6 items-center' : 'space-y-6 text-center'
              )}
            >
              {/* Avatar + Name (with quick on-card Edit Photo & Edit Name controls hidden in print) */}
              <div className={cn(layout === 'landscape' ? 'sm:col-span-5 text-center space-y-3' : 'space-y-4')}>
                <div className="relative inline-block mx-auto group">
                  <div className={cn('p-1.5 rounded-[28px] border-2 shadow-lg bg-white', activeTheme.softBg)}>
                    <div className="relative h-28 w-28 sm:h-32 sm:w-32 rounded-[22px] overflow-hidden flex items-center justify-center bg-gradient-to-br from-sky-500 to-indigo-600 text-white text-3xl font-black">
                      {avatarSrc ? (
                        <img
                          src={avatarSrc}
                          alt={displayName}
                          referrerPolicy="no-referrer"
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        initials
                      )}
                      {uploadingPhoto && (
                        <div className="absolute inset-0 bg-slate-900/60 flex items-center justify-center">
                          <Loader2 className="h-7 w-7 animate-spin text-white" />
                        </div>
                      )}
                    </div>
                  </div>
                  {/* Verified Badge */}
                  <div className="absolute -bottom-2 -right-2 bg-emerald-500 p-2 rounded-xl border-4 border-white shadow-md text-white">
                    <ShieldCheck className="h-5 w-5" />
                  </div>
                  {/* Direct On-Card Add / Change Photo Button (hidden on print) */}
                  <button
                    type="button"
                    disabled={uploadingPhoto}
                    onClick={() => photoInputRef.current?.click()}
                    title="Add or Change ID Photo"
                    aria-label="Add or Change ID Photo"
                    className="print:hidden absolute -top-2 -right-2 h-9 w-9 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white border-2 border-white shadow-lg flex items-center justify-center transition-transform active:scale-95 cursor-pointer"
                  >
                    {uploadingPhoto ? <Loader2 className="h-4 w-4 animate-spin" /> : <Camera className="h-4 w-4" />}
                  </button>
                </div>

                <div>
                  <div className="inline-flex items-center justify-center gap-2 max-w-full">
                    <h3 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight leading-tight break-words">
                      {displayName}
                    </h3>
                    <button
                      type="button"
                      onClick={() => {
                        setEditedName(savedDisplayName);
                        setIsEditingName(true);
                        setTimeout(() => document.getElementById('id-card-name-input')?.focus(), 50);
                      }}
                      title="Edit Name on ID Card"
                      aria-label="Edit Name on ID Card"
                      className="print:hidden h-8 w-8 rounded-lg bg-sky-100 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 flex items-center justify-center shrink-0 transition cursor-pointer"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <p className={cn('text-sm font-mono font-black tracking-wider mt-1 tabular-nums', activeTheme.accent)}>
                    Agent ID: {agentId || 'PENDING'}
                  </p>
                </div>
              </div>

              {/* Big Bold Refer ID + Details + QR */}
              <div className={cn(layout === 'landscape' ? 'sm:col-span-7 space-y-4' : 'space-y-5')}>
                {/* BIG BOLD REFER ID ON THE CARD */}
                <div className={cn('rounded-2xl border-2 p-4 text-center space-y-1', activeTheme.softBg)}>
                  <p className="text-[10px] font-black uppercase tracking-[0.2em] text-slate-600">
                    Official Refer ID
                  </p>
                  <p className="text-2xl sm:text-3xl font-mono font-black tracking-[0.14em] text-slate-950 break-all tabular-nums">
                    {referId || 'PENDING'}
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-3 bg-slate-50 p-4 rounded-2xl border border-slate-200 text-left">
                  <IDMeta label="Status" val={profile?.kycStatus || 'Active'} />
                  <IDMeta label="Role" val="Field Partner" />
                  <IDMeta label="Joined" val={joinedLabel} />
                  <IDMeta label="City / Age" val={profile?.city || age} />
                </div>

                {/* Light 3D QR Verification Footer */}
                <div className="flex items-center justify-between gap-4 bg-gradient-to-r from-sky-50 via-white to-indigo-50 p-4 rounded-2xl border-2 border-sky-200 text-left">
                  <div className="space-y-1 min-w-0">
                    <p className="text-[11px] font-black uppercase tracking-wider text-indigo-700">
                      Scan to Verify
                    </p>
                    <p className="text-xs font-bold text-slate-600 leading-snug">
                      Ref: <span className="font-mono text-slate-900">{referId || user?.uid?.slice(0, 8)}</span>
                    </p>
                  </div>
                  <div className="bg-white p-2 rounded-xl border border-slate-200 shadow-sm shrink-0">
                    <QRCodeSVG value={`https://dukaango.com/?ref=${encodeURIComponent(referId || user?.uid || '')}`} size={64} />
                  </div>
                </div>
              </div>
            </CardContent>
          </div>
        </div>
      </div>
    </div>
  );
}

function IDMeta({ label, val }: { label: string; val: string }) {
  return (
    <div className="space-y-0.5 min-w-0">
      <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">{label}</p>
      <p className="text-sm font-black text-slate-900 truncate">{val}</p>
    </div>
  );
}

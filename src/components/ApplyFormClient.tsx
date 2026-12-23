'use client';

import { useState, useEffect, Suspense, useRef, useMemo } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import {
  CheckCircle2,
  ChevronRight,
  Upload,
  MapPin,
  User,
  Briefcase,
  ShieldCheck,
  Loader2,
  Zap,
  Camera,
  Smartphone,
  Bike,
  Landmark,
  Clock,
  PlayCircle,
  Play,
  BadgeCheck,
  X,
  CreditCard,
  QrCode,
  Sparkles,
  CheckSquare,
  Shield,
  UserCheck,
  IndianRupee,
  FileText,
  Building2,
  CalendarClock,
  AlertCircle,
  RefreshCw,
  Copy,
  Check,
  ArrowLeft,
  KeyRound,
  Eye,
  EyeOff,
  Lock,
  Info,
  Volume2,
  VolumeX
} from 'lucide-react';
import Image from 'next/image';
import { cn } from '@/lib/utils';
import { useAuth as useFirebaseAuth, useFirestore, useUser, useStorage, useDoc, useCollection } from '@/firebase';
import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  updateProfile,
  browserLocalPersistence,
  setPersistence,
} from 'firebase/auth';
import { doc, setDoc, getDoc, addDoc, collection, query, where, getDocs, limit } from 'firebase/firestore';
import { uploadMediaFile } from '@/lib/upload-media';
import { UserProfileButton } from '@/components/UserProfileButton';
import { useGeminiVoiceGuide } from '@/hooks/useGeminiVoiceGuide';
import { useToast } from '@/hooks/use-toast';
import { DirectApplyPosterShareButton } from '@/components/DirectApplyPosterShareButton';
import { errorEmitter } from '@/firebase/error-emitter';
import { FirestorePermissionError } from '@/firebase/errors';
import type { Job } from '@/lib/types';
import { ProfessionalGatewayCheckout } from '@/components/ProfessionalGatewayCheckout';
import { ensureAccountIds } from '@/lib/id-generator';
import { resolveAuthoritativeRole } from '@/lib/rbac';
import { saveBrowserCredentials } from '@/lib/credential-persistence';
import {
  clearStoredPendingReferralCode,
  evaluateAndSyncReferralEligibility,
  getStoredPendingReferralCode,
  registerCandidateReferralRelationship,
} from '@/lib/referral-system';
import { TrainingVideoThumbnail } from '@/components/TrainingVideoThumbnail';
import {
  extractYouTubeId,
  getCourseThumbnail,
  isCourseVisibleToRole,
  type TrainingCourseItem,
} from '@/lib/training-utils';

const ACTIVE_APPLY_STORAGE_KEY = 'jobconnect-active-application';
const AUTO_APPROVAL_DELAY_MS = 30 * 60 * 1000; // 30 minutes automatic approval

const formSchema = z.object({
  fullName: z.string().optional(),
  fatherName: z.string().optional(),
  motherName: z.string().optional(),
  dob: z.string().optional(),
  gender: z.string().optional(),
  phone: z.string().optional(),
  email: z.string().optional(),
  accountPassword: z.string().optional(),
  hometown: z.string().optional(),
  gps: z.string().optional(),
  address: z.string().optional(),
  landmark: z.string().optional(),
  city: z.string().optional(),
  district: z.string().optional(),
  state: z.string().optional(),
  pincode: z.string().optional(),
  highestQual: z.string().optional(),
  vehicleType: z.string().optional(),
  vehicleModel: z.string().optional(),
  vehicleReg: z.string().optional(),
  mobileBrand: z.string().optional(),
  mobileModel: z.string().optional(),
  mobileRam: z.string().optional(),
  // Step 3: Documents & Job Proof Details
  aadharNumber: z.string().optional(),
  panNumber: z.string().optional(),
  previousCompany: z.string().optional(),
  jobExperienceDuration: z.string().optional(),
  previousJobRole: z.string().optional(),
  extraSkills: z.string().optional(),
  trainingDeclaration: z.string().optional(),
});

type FormValues = z.infer<typeof formSchema>;

const STEPS = [
  { id: 1, name: 'IDENTITY', icon: User },
  { id: 2, name: 'JOB INFO', icon: Briefcase },
  { id: 3, name: 'DOCS & PROOF', icon: FileText },
  { id: 4, name: 'TRAINING FEE', icon: QrCode },
  { id: 5, name: 'TRAINING', icon: PlayCircle },
  { id: 6, name: 'VERIFIED', icon: CheckCircle2 },
];

const TRAINING_MODULES = [
  {
    id: 1,
    title: 'Module 01: Partner Code of Conduct & Field Safety',
    duration: '04:15',
    desc: 'Learn professional merchant greeting etiquette, digital ID verification protocols, and field safety guidelines.',
  },
  {
    id: 2,
    title: 'Module 02: Merchant KYC & Document Verification Standards',
    duration: '06:30',
    desc: 'Step-by-step guide to capturing clear Aadhaar, PAN, and shop storefront photos for zero-rejection approval.',
  },
  {
    id: 3,
    title: 'Module 03: Digital QR & POS Terminal Activation',
    duration: '05:45',
    desc: 'How to link merchant bank accounts, test ₹1 UPI settlement, and activate soundbox/QR kits.',
  },
  {
    id: 4,
    title: 'Module 04: Commission Payouts, Wallet & Referral Growth',
    duration: '03:50',
    desc: 'Understand instant ₹250 per verified vendor payouts, referral bonuses, and bank withdrawal cycles.',
  },
];

type AvailabilityKey =
  | 'passportPhoto'
  | 'fullAddress'
  | 'vehicle'
  | 'smartphone'
  | 'aadhaar'
  | 'pan'
  | 'certificate'
  | 'jobProof';

type AvailabilityMap = Record<AvailabilityKey, boolean>;

const AVAILABILITY_ITEMS: Array<{
  key: AvailabilityKey;
  titleHi: string;
  titleEn: string;
  step: number;
  hint: string;
  previewImage?: string;
  kycField?: 'photoUrl' | 'aadharFrontUrl' | 'panUrl' | 'schoolCert' | 'jobProofUrl';
  imgPosition?: string;
}> = [
  {
    key: 'passportPhoto',
    titleHi: 'पासपोर्ट फोटो',
    titleEn: 'Passport Size Photo',
    step: 1,
    hint: 'साफ चेहरे वाली पासपोर्ट फोटो (ID कार्ड व प्रोफाइल के लिए)',
    previewImage: '/images/availability/passport_photo_sample_1797432971235.jpg',
    kycField: 'photoUrl',
    imgPosition: 'object-top',
  },
  {
    key: 'aadhaar',
    titleHi: 'पूरा आधार कार्ड',
    titleEn: 'Full Aadhaar Card',
    step: 3,
    hint: 'पूरा आधार कार्ड — आगे व पीछे की साफ फोटो (पहचान सत्यापन)',
    previewImage: '/images/availability/aadhaar_card_sample_1797432973584.jpg',
    kycField: 'aadharFrontUrl',
  },
  {
    key: 'pan',
    titleHi: 'पूरा पैन कार्ड',
    titleEn: 'Full PAN Card',
    step: 3,
    hint: '10 अंकों वाला पूरा पैन कार्ड (पेआउट व KYC वेरिफिकेशन)',
    previewImage: '/images/availability/pan_card_sample_1797432973476.jpg',
    kycField: 'panUrl',
  },
  {
    key: 'vehicle',
    titleHi: 'गाड़ी / बाइक',
    titleEn: 'Personal Bike / Vehicle',
    step: 2,
    hint: 'फील्ड विज़िट और डिलीवरी / सर्वे काम के लिए बाइक या स्कूटी',
    previewImage: '/images/availability/commuter_bike_sample_1797432974256.jpg',
  },
  {
    key: 'smartphone',
    titleHi: 'एंड्रॉयड स्मार्टफोन',
    titleEn: 'Android Smartphone',
    step: 2,
    hint: 'ऐप चलाने, फोटो अपलोड व ऑनलाइन काम के लिए स्मार्टफोन',
    previewImage: '/images/availability/android_smartphone_sample_1797432976659.jpg',
  },
  {
    key: 'certificate',
    titleHi: 'शिक्षा सर्टिफिकेट',
    titleEn: 'Education Marksheet',
    step: 3,
    hint: '10वीं / 12वीं / ग्रेजुएशन की मार्कशीट या सर्टिफिकेट',
    previewImage: '/images/availability/education_certificate_sample_1797432977114.jpg',
    kycField: 'schoolCert',
  },
  {
    key: 'fullAddress',
    titleHi: 'पूरा पता / PIN कोड',
    titleEn: 'Full Address & PIN',
    step: 1,
    hint: 'घर का पता, शहर, राज्य और 6 अंकों का PIN कोड',
  },
  {
    key: 'jobProof',
    titleHi: 'अनुभव / जॉब प्रूफ',
    titleEn: 'Work / Experience Proof',
    step: 3,
    hint: 'पिछले काम का ID कार्ड, सैलरी स्लिप या ऑफर लेटर',
    kycField: 'jobProofUrl',
  },
];

function AvailabilityPreviewThumb({
  item,
  uploadedUrl,
}: {
  item: (typeof AVAILABILITY_ITEMS)[number];
  uploadedUrl?: string;
}) {
  const activeSrc = uploadedUrl || item.previewImage;
  const isUserUploaded = Boolean(uploadedUrl);

  return (
    <div className="relative w-28 h-24 sm:w-36 sm:h-28 rounded-2xl border-2 border-[#FFFCEB] bg-white shadow-[0_6px_14px_rgba(120,72,4,0.28),inset_0_1px_2px_rgba(255,255,255,0.95)] overflow-hidden shrink-0">
      {activeSrc ? (
        <img
          src={activeSrc}
          alt={item.titleEn}
          referrerPolicy="no-referrer"
          className={cn('w-full h-full object-cover', item.imgPosition || 'object-center')}
        />
      ) : item.key === 'fullAddress' ? (
        <svg viewBox="0 0 160 120" className="w-full h-full" aria-label={item.titleEn}>
          <defs>
            <linearGradient id="addrBg" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#EFF6FF" />
              <stop offset="100%" stopColor="#DBEAFE" />
            </linearGradient>
            <linearGradient id="pinGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#EF4444" />
              <stop offset="100%" stopColor="#B91C1C" />
            </linearGradient>
          </defs>
          <rect width="160" height="120" fill="url(#addrBg)" />
          {/* Subtle map roads */}
          <path d="M0 30 L160 50 M0 88 L160 66 M45 0 L68 120 M112 0 L95 120" stroke="#BFDBFE" strokeWidth="5" fill="none" />
          <path d="M0 30 L160 50 M45 0 L68 120" stroke="#FFFFFF" strokeWidth="2.5" fill="none" />
          {/* House card */}
          <rect x="14" y="18" width="132" height="84" rx="10" fill="#FFFFFF" stroke="#93C5FD" strokeWidth="1.5" />
          {/* Top postal stripe */}
          <rect x="14" y="18" width="132" height="16" rx="6" fill="#1D4ED8" />
          <text x="24" y="29" fill="#FFFFFF" fontSize="8" fontWeight="800" fontFamily="sans-serif">ADDRESS • PIN CODE</text>
          {/* Red Map Pin */}
          <g transform="translate(26,42)">
            <path d="M16 0 C7.2 0 0 7.2 0 16 C0 27.5 16 42 16 42 C16 42 32 27.5 32 16 C32 7.2 24.8 0 16 0 Z" fill="url(#pinGrad)" />
            <circle cx="16" cy="15" r="6.5" fill="#FFFFFF" />
            <circle cx="16" cy="15" r="3" fill="#DC2626" />
          </g>
          {/* Address lines + PIN boxes */}
          <rect x="68" y="44" width="68" height="7" rx="3.5" fill="#1E3A8A" opacity="0.85" />
          <rect x="68" y="56" width="54" height="5.5" rx="2.75" fill="#64748B" opacity="0.7" />
          <rect x="68" y="66" width="44" height="5.5" rx="2.75" fill="#64748B" opacity="0.55" />
          {/* 6 PIN digits */}
          <g transform="translate(68,78)">
            {[0, 11, 22, 33, 44, 55].map((x, idx) => (
              <g key={x}>
                <rect x={x} y="0" width="9.5" height="14" rx="2" fill="#FEF3C7" stroke="#D97706" strokeWidth="1" />
                <text x={x + 2.7} y="10" fill="#92400E" fontSize="8" fontWeight="800" fontFamily="monospace">
                  {idx + 1}
                </text>
              </g>
            ))}
          </g>
        </svg>
      ) : (
        <svg viewBox="0 0 160 120" className="w-full h-full" aria-label={item.titleEn}>
          <defs>
            <linearGradient id="idBg" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#F8FAFC" />
              <stop offset="100%" stopColor="#E2E8F0" />
            </linearGradient>
            <linearGradient id="idHdr" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#0F172A" />
              <stop offset="100%" stopColor="#1E40AF" />
            </linearGradient>
          </defs>
          <rect width="160" height="120" fill="url(#idBg)" />
          {/* Lanyard slot */}
          <rect x="66" y="4" width="28" height="7" rx="3.5" fill="#94A3B8" />
          {/* Employee ID / Proof card */}
          <rect x="14" y="15" width="132" height="92" rx="10" fill="#FFFFFF" stroke="#CBD5E1" strokeWidth="1.5" />
          <rect x="14" y="15" width="132" height="22" rx="8" fill="url(#idHdr)" />
          <text x="24" y="29" fill="#FDE68A" fontSize="8.5" fontWeight="800" fontFamily="sans-serif">EMPLOYEE ID / WORK PROOF</text>
          {/* Portrait box */}
          <rect x="24" y="45" width="34" height="42" rx="6" fill="#DBEAFE" stroke="#60A5FA" strokeWidth="1.2" />
          <circle cx="41" cy="59" r="7.5" fill="#2563EB" />
          <path d="M29 82 C29 73 53 73 53 82" fill="#2563EB" />
          {/* Details */}
          <rect x="66" y="47" width="66" height="7" rx="3.5" fill="#0F172A" opacity="0.85" />
          <rect x="66" y="59" width="52" height="5.5" rx="2.75" fill="#475569" opacity="0.7" />
          <rect x="66" y="69" width="44" height="5.5" rx="2.75" fill="#64748B" opacity="0.55" />
          {/* Verified stamp */}
          <rect x="66" y="81" width="68" height="15" rx="4" fill="#DCFCE7" stroke="#16A34A" strokeWidth="1" />
          <text x="74" y="91.5" fill="#15803D" fontSize="7.5" fontWeight="800" fontFamily="sans-serif">✓ VERIFIED EXP.</text>
        </svg>
      )}
      <span
        className={cn(
          'absolute bottom-1 left-1 px-1.5 py-0.5 rounded-md text-[9px] font-black tracking-wide shadow-sm',
          isUserUploaded
            ? 'bg-emerald-600/95 text-white'
            : 'bg-[#2E1600]/85 text-[#FFE699]'
        )}
      >
        {isUserUploaded ? 'आपकी फोटो ✓' : 'रियल सैंपल'}
      </span>
    </div>
  );
}

const DEFAULT_AVAILABILITY: AvailabilityMap = {
  passportPhoto: true,
  fullAddress: true,
  vehicle: true,
  smartphone: true,
  aadhaar: true,
  pan: true,
  certificate: true,
  jobProof: true,
};

function ApplyFormContent() {
  const [currentStep, setCurrentStep] = useState(1);
  const [maxUnlockedStep, setMaxUnlockedStep] = useState(1);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [checkingApproval, setCheckingApproval] = useState(false);
  const [detectingLocation, setDetectingLocation] = useState(false);
  const [uploadingField, setUploadingField] = useState<string | null>(null);
  const [adminApproved, setAdminApproved] = useState(false);
  const [adminRejected, setAdminRejected] = useState(false);
  const [feePaid, setFeePaid] = useState(false);
  const [watchedVideos, setWatchedVideos] = useState<string[]>([]);
  const [inlinePlayingVideoId, setInlinePlayingVideoId] = useState<string | null>(null);
  const [workerId, setWorkerId] = useState('SUP-2026-8841');
  const [paymentMethod, setPaymentMethod] = useState('upi_direct');
  const [paymentUtr, setPaymentUtr] = useState('');
  const [copiedUpiId, setCopiedUpiId] = useState(false);
  const [activeCandidateDocId, setActiveCandidateDocId] = useState<string | null>(null);
  const [activeApplicationId, setActiveApplicationId] = useState<string | null>(null);
  const [submittedAtMs, setSubmittedAtMs] = useState<number | null>(null);
  const [autoApproveRemainingMs, setAutoApproveRemainingMs] = useState<number | null>(null);

  const router = useRouter();
  const searchParams = useSearchParams();
  const jobId = searchParams.get('jobId') || 'general';
  useEffect(() => {
    getStoredPendingReferralCode();
  }, []);

  const [showPassword, setShowPassword] = useState(false);
  const [creatingAccount, setCreatingAccount] = useState(false);
  const [autoCreatedInfo, setAutoCreatedInfo] = useState<{
    candidateId: string;
    referralId: string;
    email: string;
  } | null>(null);
  const [availability, setAvailability] = useState<AvailabilityMap>(DEFAULT_AVAILABILITY);

  const toggleAvailability = (key: AvailabilityKey, nextValue?: boolean) => {
    setAvailability((prev) => ({
      ...prev,
      [key]: typeof nextValue === 'boolean' ? nextValue : !prev[key],
    }));
  };

  const availableCount = useMemo(
    () => AVAILABILITY_ITEMS.filter((item) => availability[item.key]).length,
    [availability]
  );
  const unavailableCount = AVAILABILITY_ITEMS.length - availableCount;

  const auth = useFirebaseAuth();
  const db = useFirestore();
  const storage = useStorage();
  const { user: authUser, loading: authLoading } = useUser();
  const { toast } = useToast();

  // Live Admin Payment Settings & Active Gateways
  const paymentConfigRef = useMemo(() => (db ? doc(db, 'site_settings', 'payment_config') : null), [db]);
  const { data: livePaymentConfig } = useDoc<any>(paymentConfigRef);

  const liveGatewaysRef = useMemo(() => (db ? collection(db, 'payment_gateways') : null), [db]);
  const { data: rawPaymentGateways } = useCollection<any>(liveGatewaysRef);

  const activeLiveGateways = useMemo(() => {
    const enabled = (rawPaymentGateways || []).filter((g: any) => Boolean(g.enabled));
    if (enabled.length > 0) return enabled;
    return [
      {
        id: 'upi_direct',
        name: 'UPI / QR',
        enabled: true,
        upiId: livePaymentConfig?.upiId || '',
        qrUrl: livePaymentConfig?.upiQrUrl || '',
        merchantId: livePaymentConfig?.upiMerchantName || 'JobConnect Pro AI',
        instructions: livePaymentConfig?.paymentInstructions || '',
      },
    ];
  }, [rawPaymentGateways, livePaymentConfig]);

  useEffect(() => {
    if (activeLiveGateways.length > 0 && !activeLiveGateways.some((g: any) => (g.id || g.name) === paymentMethod)) {
      setPaymentMethod(activeLiveGateways[0].id || activeLiveGateways[0].name);
    }
  }, [activeLiveGateways, paymentMethod]);

  const selectedLiveGateway = useMemo(
    () => activeLiveGateways.find((g: any) => (g.id || g.name) === paymentMethod) || activeLiveGateways[0] || null,
    [activeLiveGateways, paymentMethod]
  );

  const jobDocRef = useMemo(
    () => (db && jobId && jobId !== 'general' ? doc(db, 'jobs', jobId) : null),
    [db, jobId]
  );
  const { data: explicitJob } = useDoc<Job & { photoUrl?: string; trainingFee?: number }>(jobDocRef);
  const [fallbackPublishedJob, setFallbackPublishedJob] = useState<(Job & { photoUrl?: string; trainingFee?: number }) | null>(null);

  useEffect(() => {
    if (!db || (jobId && jobId !== 'general')) {
      setFallbackPublishedJob(null);
      return;
    }
    let active = true;
    getDocs(query(collection(db, 'jobs'), where('status', '==', 'Published'), limit(10)))
      .then((snap) => {
        if (!active || snap.empty) return;
        const sorted = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<Job, 'id'>) }))
          .sort((a, b) => Date.parse(String(b.createdAt || '')) - Date.parse(String(a.createdAt || '')));
        if (sorted[0]) {
          setFallbackPublishedJob(sorted[0] as Job & { photoUrl?: string; trainingFee?: number });
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [db, jobId]);

  const selectedJob = explicitJob || fallbackPublishedJob;

  const trainingFeeAmount = useMemo(() => {
    const jobFee = Number(selectedJob?.trainingFee);
    if (Number.isFinite(jobFee) && jobFee > 0) return jobFee;
    const globalFee = Number(livePaymentConfig?.defaultTrainingFee);
    if (Number.isFinite(globalFee) && globalFee > 0) return globalFee;
    return 1000;
  }, [selectedJob, livePaymentConfig]);

  // Live Admin-uploaded Training Courses from Firestore
  const trainingCoursesQuery = useMemo(
    () => (db && authUser ? collection(db, 'training_courses') : null),
    [db, authUser]
  );
  const { data: rawTrainingCourses } = useCollection<TrainingCourseItem>(trainingCoursesQuery);

  const step5TrainingVideos = useMemo(() => {
    const liveActive = (rawTrainingCourses || [])
      .filter((c) => isCourseVisibleToRole(c, 'user'))
      .sort((a, b) =>
        String(a.createdAt || a.updatedAt || '').localeCompare(String(b.createdAt || b.updatedAt || ''))
      );

    if (liveActive.length > 0) {
      return liveActive.map((c, idx) => ({
        id: c.id,
        title: c.title,
        description: c.description || 'इस ट्रेनिंग वीडियो को ध्यान से देखें और सभी निर्देशों का पालन करें।',
        videoUrl: c.videoUrl || '',
        thumbnailUrl: c.thumbnailUrl || '',
        category: c.category || `Module 0${idx + 1}`,
        durationLabel: c.durationLabel || '',
        isLiveCourse: true,
      }));
    }

    return TRAINING_MODULES.map((m) => ({
      id: String(m.id),
      title: m.title,
      description: m.desc,
      videoUrl: '',
      thumbnailUrl: '',
      category: `Module 0${m.id}`,
      durationLabel: m.duration,
      isLiveCourse: false,
    }));
  }, [rawTrainingCourses]);

  const completedStep5Count = useMemo(
    () => step5TrainingVideos.filter((v) => watchedVideos.includes(v.id)).length,
    [step5TrainingVideos, watchedVideos]
  );
  const allStep5VideosWatched =
    step5TrainingVideos.length > 0 && completedStep5Count >= step5TrainingVideos.length;

  // Restore pending application if the candidate returns while waiting for Admin Approval
  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      const savedRaw = localStorage.getItem(ACTIVE_APPLY_STORAGE_KEY);
      if (savedRaw) {
        const saved = JSON.parse(savedRaw);
        if (saved?.candidateDocId) {
          setActiveCandidateDocId(saved.candidateDocId);
          setActiveApplicationId(saved.applicationId || null);
          if (saved.workerId) setWorkerId(saved.workerId);
          if (typeof saved.submittedAtMs === 'number' && Number.isFinite(saved.submittedAtMs)) {
            setSubmittedAtMs(saved.submittedAtMs);
          }
          if (saved.step && saved.step >= 4) {
            setCurrentStep(saved.step);
            setMaxUnlockedStep(saved.step);
          }
        }
      }
    } catch {
      // Ignore malformed local storage
    }
  }, []);

  // Also bind to signed-in candidate doc if already submitted
  useEffect(() => {
    if (authUser?.uid && !activeCandidateDocId) {
      setActiveCandidateDocId(authUser.uid);
    }
  }, [authUser, activeCandidateDocId]);

  // Real-time Firestore listener for Admin Approval -> unlocks Training Fee Payment automatically!
  const candidateDocRef = useMemo(
    () => (db && activeCandidateDocId ? doc(db, 'candidates', activeCandidateDocId) : null),
    [db, activeCandidateDocId]
  );
  const { data: liveCandidate } = useDoc<any>(candidateDocRef);

  useEffect(() => {
    if (!liveCandidate) return;
    const appStatus = liveCandidate.applicationStatus;
    const kycStatus = liveCandidate.kycStatus;

    if (appStatus === 'Rejected' || kycStatus === 'Rejected') {
      setAdminRejected(true);
      setAdminApproved(false);
      return;
    }

    const isNowApproved =
      appStatus === 'Approved' ||
      appStatus === 'Verified' ||
      kycStatus === 'Approved' ||
      kycStatus === 'Verified';

    if (isNowApproved) {
      setAdminRejected(false);
      setAdminApproved(true);
    }

    if (liveCandidate.feePaid) {
      setFeePaid(true);
      setMaxUnlockedStep((prev) => Math.max(prev, 5));
    }

    if (!submittedAtMs) {
      const parsedTime = Date.parse(liveCandidate.submittedAt || liveCandidate.kycSubmittedAt || '');
      if (Number.isFinite(parsedTime)) {
        setSubmittedAtMs(parsedTime);
      }
    }
  }, [liveCandidate, submittedAtMs]);

  // Automatic approval after 30 minutes even if Admin does not manually approve
  useEffect(() => {
    if (currentStep !== 4 || adminApproved || adminRejected) {
      return;
    }

    const effectiveStart =
      submittedAtMs ||
      (liveCandidate?.submittedAt ? Date.parse(liveCandidate.submittedAt) : NaN);

    if (!Number.isFinite(effectiveStart)) {
      const now = Date.now();
      setSubmittedAtMs(now);
      return;
    }

    const checkAndTick = () => {
      const remaining = Math.max(0, effectiveStart + AUTO_APPROVAL_DELAY_MS - Date.now());
      setAutoApproveRemainingMs(remaining);

      if (remaining === 0) {
        setAdminRejected(false);
        setAdminApproved(true);
        if (db && activeCandidateDocId && authUser?.uid === activeCandidateDocId) {
          setDoc(
            doc(db, 'candidates', activeCandidateDocId),
            {
              applicationStatus: 'Approved',
              kycStatus: 'Approved',
              autoApproved: true,
              adminApprovedAt: new Date().toISOString(),
            },
            { merge: true }
          ).catch(() => {});
        }
        toast({
          title: '30 मिनट पूरे • ऑटो-अप्रूवल हो गया!',
          description: 'अब आप ट्रेनिंग फीस पेमेंट पूरा कर सकते हैं।',
        });
      }
    };

    checkAndTick();
    const interval = setInterval(checkAndTick, 1000);
    return () => clearInterval(interval);
  }, [currentStep, adminApproved, adminRejected, submittedAtMs, liveCandidate, db, activeCandidateDocId, authUser, toast]);

  // Auto-open User Dashboard once Step 6 (Verified) is reached
  useEffect(() => {
    if (currentStep !== 6) return;
    const timer = setTimeout(() => {
      router.push('/candidate/dashboard');
    }, 2500);
    return () => clearTimeout(timer);
  }, [currentStep, router]);

  const [kycUrls, setKycUrls] = useState<any>({
    photoUrl: '',
    aadharFrontUrl: '',
    aadharBackUrl: '',
    panUrl: '',
    schoolCert: '',
    jobProofUrl: '',
  });

  const form = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      fullName: '',
      fatherName: '',
      motherName: '',
      phone: '',
      email: '',
      accountPassword: '',
      dob: '',
      gender: '',
      hometown: '',
      gps: '',
      address: '',
      landmark: '',
      city: '',
      district: '',
      state: '',
      pincode: '',
      highestQual: 'Graduate (B.A / B.Com / B.Sc)',
      vehicleType: 'Motorcycle / Bike',
      vehicleModel: '',
      vehicleReg: '',
      mobileBrand: '',
      mobileModel: '',
      mobileRam: '8 GB',
      aadharNumber: '',
      panNumber: '',
      previousCompany: '',
      jobExperienceDuration: '',
      previousJobRole: '',
      extraSkills: '',
      trainingDeclaration: '',
    },
  });

  // Auto-prefill Name, Email, and Mobile for returning logged-in users so they never re-enter basics
  useEffect(() => {
    if (!authUser && !liveCandidate) return;
    const currentVals = form.getValues();
    if (!currentVals.fullName && (liveCandidate?.name || authUser?.displayName)) {
      form.setValue('fullName', liveCandidate?.name || authUser?.displayName || '');
    }
    if (!currentVals.email && (liveCandidate?.email || authUser?.email)) {
      form.setValue('email', liveCandidate?.email || authUser?.email || '');
    }
    if (!currentVals.phone && (liveCandidate?.phone || authUser?.phoneNumber)) {
      form.setValue('phone', liveCandidate?.phone || authUser?.phoneNumber || '');
    }
  }, [authUser, liveCandidate, form]);

  const handleDetectLocation = () => {
    if (typeof window === 'undefined' || !navigator.geolocation) {
      toast({
        title: 'Location Not Supported',
        description: 'कृपया अपना लोकेशन या एरिया मैन्युअली लिखें।',
        variant: 'destructive',
      });
      return;
    }
    setDetectingLocation(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const coords = `${pos.coords.latitude.toFixed(6)}, ${pos.coords.longitude.toFixed(6)}`;
        form.setValue('gps', coords, { shouldDirty: true });
        setDetectingLocation(false);
        toast({
          title: 'Live Location Captured!',
          description: `GPS Coordinates saved: ${coords}`,
        });
      },
      () => {
        setDetectingLocation(false);
        toast({
          title: 'Location Permission Blocked',
          description: 'ब्राउज़र से लोकेशन परमिशन दें या अपना पूरा लोकेशन हाथ से लिखें।',
          variant: 'destructive',
        });
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>, fieldName: string) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingField(fieldName);
    try {
      const storageOwnerPath = authUser?.uid || 'applicant';
      const url = await uploadMediaFile(storage, `kyc/${storageOwnerPath}/${Date.now()}_${file.name}`, file, {
        maxDimension: 800,
        quality: 0.72,
      });
      setKycUrls((prev: any) => ({ ...prev, [fieldName]: url }));
      const uploadFieldToAvailabilityKey: Record<string, AvailabilityKey> = {
        photoUrl: 'passportPhoto',
        aadharFrontUrl: 'aadhaar',
        aadharBackUrl: 'aadhaar',
        panUrl: 'pan',
        schoolCert: 'certificate',
        jobProofUrl: 'jobProof',
      };
      const matchedKey = uploadFieldToAvailabilityKey[fieldName];
      if (matchedKey) {
        setAvailability((prev) => ({ ...prev, [matchedKey]: true }));
      }
      toast({ title: 'Document Uploaded', description: 'Document safely saved in Cloud Storage and ready for Admin approval.' });
    } catch (err) {
      console.error('Apply form document upload error:', err);
      toast({
        title: 'Upload Fault',
        description: err instanceof Error ? err.message : 'Could not process the selected document.',
        variant: 'destructive',
      });
    } finally {
      setUploadingField(null);
      e.target.value = '';
    }
  };

  const [validationError, setValidationError] = useState<string | null>(null);
  const [copiedAppId, setCopiedAppId] = useState(false);
  const {
    voiceEnabled,
    toggleVoice,
    isLoadingVoice,
    isSpeaking,
    speak: speakVoice,
    stop: stopVoice,
  } = useGeminiVoiceGuide();

  const validateCurrentStep = (step: number): string | null => {
    const v = form.getValues();
    if (step === 1) {
      if (!(v.fullName || '').trim() || (v.fullName || '').trim().length < 2) {
        return 'कृपया अपना पूरा नाम (Full Name) सही से दर्ज करें।';
      }
      const digits = (v.phone || '').replace(/\D/g, '');
      if (digits.length < 10) {
        return 'कृपया सही 10 अंकों का मोबाइल नंबर (Mobile Number) दर्ज करें।';
      }
      if (!(v.email || '').trim() || !(v.email || '').includes('@')) {
        return 'कृपया सही ईमेल पता (Valid Email Address / Gmail) दर्ज करें।';
      }
      if (!authUser) {
        const typedPass = (v.accountPassword || '').trim();
        if (typedPass.length > 0 && typedPass.length < 6) {
          return 'पासवर्ड कम से कम 6 अक्षरों का होना चाहिए (या खाली छोड़ दें तो मोबाइल नंबर पासवर्ड बन जाएगा)।';
        }
      }
      if (availability.fullAddress) {
        const rawPin = (v.pincode || '').trim();
        if (rawPin.length > 0 && rawPin.replace(/\D/g, '').length !== 6) {
          return 'यदि आप PIN Code डाल रहे हैं तो कृपया सही 6 अंकों का PIN Code दर्ज करें (या ऊपर "नहीं है" चुनकर आगे बढ़ें)।';
        }
      }
    }
    if (step === 3) {
      if (availability.aadhaar) {
        const rawAadhaar = (v.aadharNumber || '').trim();
        const aadharDigits = rawAadhaar.replace(/\D/g, '');
        if (rawAadhaar.length > 0 && aadharDigits.length !== 12) {
          return 'यदि आप आधार नंबर डाल रहे हैं तो सही 12 अंकों का नंबर दर्ज करें (या "नहीं है" चुनकर बिना इसके सबमिट करें)।';
        }
      }
      if (availability.pan) {
        const panClean = (v.panNumber || '').trim().toUpperCase();
        if (panClean.length > 0 && !/^[A-Z]{5}[0-9]{4}[A-Z]$/.test(panClean)) {
          return 'यदि आप PAN नंबर डाल रहे हैं तो सही फॉर्मेट डालें (उदाहरण: ABCDE1234F) या "नहीं है" चुनकर आगे बढ़ें।';
        }
      }
    }
    return null;
  };

  // Auto-creates Firebase Auth + Firestore Agent Account directly from Job Application Form
  const ensureApplicantAccount = async (): Promise<{
    ok: boolean;
    uid?: string;
    candidateId?: string;
    referralId?: string;
    error?: string;
  }> => {
    if (auth?.currentUser?.uid) {
      return {
        ok: true,
        uid: auth.currentUser.uid,
        candidateId: liveCandidate?.candidateId || autoCreatedInfo?.candidateId,
        referralId: liveCandidate?.referralId || autoCreatedInfo?.referralId,
      };
    }

    if (!auth || !db) {
      return { ok: false, error: 'कनेक्शन तैयार नहीं है। कृपया कुछ सेकंड बाद दोबारा प्रयास करें।' };
    }

    const values = form.getValues();
    const cleanEmail = (values.email || '').trim().toLowerCase();
    const cleanName = (values.fullName || '').trim() || cleanEmail.split('@')[0] || 'Applicant';
    const cleanPhone = (values.phone || '').trim();
    const phoneDigits = cleanPhone.replace(/\D/g, '');
    const effectivePassword = (values.accountPassword || '').trim() || phoneDigits;

    if (!cleanEmail || !cleanEmail.includes('@')) {
      return { ok: false, error: 'ऑटो अकाउंट बनाने के लिए कृपया सही Gmail / Email पता दर्ज करें।' };
    }
    if (effectivePassword.length < 6) {
      return { ok: false, error: 'कृपया कम से कम 6 अक्षरों का पासवर्ड या 10 अंकों का मोबाइल नंबर दर्ज करें।' };
    }

    setCreatingAccount(true);
    try {
      await setPersistence(auth, browserLocalPersistence).catch(() => {});

      let user;
      let isNewAccount = false;

      try {
        const cred = await createUserWithEmailAndPassword(auth, cleanEmail, effectivePassword);
        user = cred.user;
        isNewAccount = true;
        await updateProfile(user, { displayName: cleanName }).catch(() => {});
      } catch (createErr: any) {
        if (createErr?.code === 'auth/email-already-in-use') {
          try {
            const loginCred = await signInWithEmailAndPassword(auth, cleanEmail, effectivePassword);
            user = loginCred.user;
          } catch {
            return {
              ok: false,
              error:
                'यह Gmail पहले से रजिस्टर्ड है। कृपया इस अकाउंट का सही पासवर्ड डालें या दूसरा Gmail पता दर्ज करें।',
            };
          }
        } else if (createErr?.code === 'auth/weak-password') {
          return { ok: false, error: 'पासवर्ड कम से कम 6 अक्षरों का होना चाहिए।' };
        } else if (createErr?.code === 'auth/invalid-email') {
          return { ok: false, error: 'कृपया सही Gmail / Email पता दर्ज करें।' };
        } else {
          throw createErr;
        }
      }

      const docRef = doc(db, 'candidates', user.uid);
      const existingSnap = await getDoc(docRef);
      const existingData = existingSnap.exists() ? existingSnap.data() : null;

      const ensured = await ensureAccountIds(db, {
        uid: user.uid,
        displayName: existingData?.name || cleanName,
        email: cleanEmail,
        existingCandidateId: existingData?.candidateId,
        existingReferralId: existingData?.referralId,
      });

      const nowIso = new Date().toISOString();
      const role = resolveAuthoritativeRole({
        email: cleanEmail,
        emailVerified: Boolean(user.emailVerified),
      });

      await setDoc(
        docRef,
        {
          uid: user.uid,
          role,
          name: existingData?.name || cleanName,
          email: cleanEmail,
          emailVerified: Boolean(user.emailVerified),
          phone: cleanPhone || existingData?.phone || '',
          phoneVerified: Boolean(existingData?.phoneVerified),
          authProvider: existingData?.authProvider || 'password',
          authProviders: Array.from(new Set([...(existingData?.authProviders || []), 'password'])),
          ...(existingData?.candidateId ? {} : { candidateId: ensured.candidateId }),
          ...(existingData?.referralId ? {} : { referralId: ensured.referralId }),
          status: existingData?.status || 'ACTIVE',
          walletBalance: existingData?.walletBalance ?? 0,
          totalEarnings: existingData?.totalEarnings ?? 0,
          trainingProgress: existingData?.trainingProgress ?? 0,
          kycStatus: existingData?.kycStatus || 'Not Started',
          createdAt: existingData?.createdAt || nowIso,
          updatedAt: nowIso,
        },
        { merge: true }
      );

      const pendingRef = getStoredPendingReferralCode();
      if (isNewAccount && pendingRef && pendingRef !== ensured.referralId && pendingRef !== ensured.candidateId) {
        await registerCandidateReferralRelationship(db, {
          referredUid: user.uid,
          referredName: cleanName,
          referredEmail: cleanEmail,
          referredPhone: cleanPhone,
          referralCode: pendingRef,
          registrationCompleted: true,
          profileVerified: false,
          paymentApproved: false,
        }).catch(() => {});
        clearStoredPendingReferralCode();
      }

      // Prompt Mobile / Windows Browser Password Manager to save Email + Password automatically
      await saveBrowserCredentials({
        email: cleanEmail,
        password: effectivePassword,
        name: cleanName,
      });

      setActiveCandidateDocId(user.uid);
      setWorkerId(ensured.candidateId);
      setAutoCreatedInfo({
        candidateId: ensured.candidateId,
        referralId: ensured.referralId,
        email: cleanEmail,
      });

      toast({
        title: isNewAccount
          ? `ऑटो अकाउंट बन गया! (${ensured.candidateId})`
          : `ऑटो लॉगिन हो गया! (${ensured.candidateId})`,
        description: isNewAccount
          ? `आपका अकाउंट और पासवर्ड सेट हो गया है (Agent ID: ${ensured.candidateId})। ब्राउज़र में Save Password पर क्लिक करें ताकि बार-बार पासवर्ड न डालना पड़े।`
          : 'आपके मौजूदा अकाउंट से ऑटो लॉगिन हो गया है। अब फॉर्म आगे भरें।',
      });

      return {
        ok: true,
        uid: user.uid,
        candidateId: ensured.candidateId,
        referralId: ensured.referralId,
      };
    } catch (err: any) {
      console.error('Auto account creation error:', err);
      return {
        ok: false,
        error: err?.message || 'ऑटो अकाउंट बनाने में समस्या आई। कृपया ईमेल और पासवर्ड जांचें।',
      };
    } finally {
      setCreatingAccount(false);
    }
  };

  const submitDocumentsToAdmin = async () => {
    setValidationError(null);

    const step1Err = validateCurrentStep(1);
    if (step1Err) {
      setValidationError(step1Err);
      setCurrentStep(1);
      toast({ title: 'Validation Error', description: step1Err, variant: 'destructive' });
      void speakVoice(`कृपया ध्यान दें, फॉर्म में एक गलती है। ${step1Err}`, 'error');
      return;
    }
    const step3Err = validateCurrentStep(3);
    if (step3Err) {
      setValidationError(step3Err);
      toast({ title: 'Validation Error', description: step3Err, variant: 'destructive' });
      void speakVoice(`कृपया ध्यान दें, फॉर्म में एक गलती है। ${step3Err}`, 'error');
      return;
    }

    setIsSubmitting(true);
    const ensuredAccount = await ensureApplicantAccount();
    if (!ensuredAccount.ok || !ensuredAccount.uid) {
      setIsSubmitting(false);
      const errMsg = ensuredAccount.error || 'कृपया Step 1 में सही Gmail और पासवर्ड दर्ज करें।';
      setValidationError(errMsg);
      setCurrentStep(1);
      toast({ title: 'Account Setup Required', description: errMsg, variant: 'destructive' });
      void speakVoice(`अकाउंट बनाने में एक समस्या आई है। ${errMsg}`, 'error');
      return;
    }

    const values = form.getValues();
    const targetCandidateUid = ensuredAccount.uid;

    // Duplicate Application Prevention: check if this user already has an active application for this job
    if (db && !activeApplicationId) {
      try {
        const dupQuery = query(
          collection(db, 'applications'),
          where('candidateUid', '==', targetCandidateUid)
        );
        const dupSnap = await getDocs(dupQuery);
        const existing = dupSnap.docs.find((d) => {
          const data = d.data();
          return (
            String(data.jobId || '') === String(jobId || '') &&
            String(data.status || '') !== 'Rejected'
          );
        });
        if (existing) {
          const existingData = existing.data();
          const existingAppId = existing.id;
          const existingWorkerId = existingData.candidateId || ensuredAccount.candidateId || workerId;
          setActiveApplicationId(existingAppId);
          setWorkerId(existingWorkerId);
          setActiveCandidateDocId(targetCandidateUid);
          if (existingData.status === 'Approved' || existingData.status === 'Verified') {
            setAdminApproved(true);
          }
          setCurrentStep(4);
          setMaxUnlockedStep(4);
          setIsSubmitting(false);
          toast({
            title: 'Duplicate Submission Prevented',
            description: `आप इस जॉब के लिए पहले ही आवेदन कर चुके हैं। Application ID: ${existingAppId}`,
          });
          void speakVoice(
            'आपका आवेदन पहले से जमा हो चुका है। अब कृपया स्टेप 4 में अपना अप्रूवल और अगली प्रक्रिया पूरी करें।',
            'info'
          );
          return;
        }
      } catch (dupErr) {
        console.warn('Duplicate check skipped:', dupErr);
      }
    }

    const randomNum = Math.floor(1000 + Math.random() * 9000);
    const resolvedPermanentCandidateId =
      liveCandidate?.candidateId || ensuredAccount.candidateId || autoCreatedInfo?.candidateId || `SUP-2026-${randomNum}`;
    const generatedWorkerId = resolvedPermanentCandidateId;
    const generatedAppId = activeApplicationId || `APP_${Date.now()}_${randomNum}`;
    const nowIso = new Date().toISOString();

    const cleanName = (values.fullName || '').trim() || 'Applicant';
    const cleanPan = availability.pan ? (values.panNumber || '').trim().toUpperCase() : '';
    const cleanAadhaar = availability.aadhaar ? (values.aadharNumber || '').trim() : '';
    const fullFormattedAddress = availability.fullAddress
      ? [
          values.address,
          values.landmark ? `Near ${values.landmark}` : '',
          values.city,
          values.district,
          values.state,
          values.pincode ? `PIN - ${values.pincode}` : '',
        ]
          .map((s) => (s || '').trim())
          .filter(Boolean)
          .join(', ')
      : 'Not Available (Will Provide Later)';

    const availableItemsList = AVAILABILITY_ITEMS.filter((i) => availability[i.key]).map((i) => i.titleEn);
    const unavailableItemsList = AVAILABILITY_ITEMS.filter((i) => !availability[i.key]).map((i) => i.titleEn);

    const effectiveReferralId = liveCandidate?.referralId || ensuredAccount.referralId || autoCreatedInfo?.referralId || '';
    const applicationPayload = {
      id: generatedAppId,
      jobId,
      jobTitle: selectedJob?.title || 'Field Partner Position',
      candidateUid: targetCandidateUid,
      candidateId: resolvedPermanentCandidateId,
      ...(effectiveReferralId ? { referralId: effectiveReferralId } : {}),
      status: 'Pending',
      availabilityChecklist: { ...availability },
      availabilitySummary: {
        availableItems: availableItemsList,
        unavailableItems: unavailableItemsList,
      },
      personalInfo: {
        ...values,
        fullName: cleanName,
        aadharNumber: cleanAadhaar || 'Not Available',
        panNumber: cleanPan || 'Not Available',
        fullFormattedAddress: fullFormattedAddress || 'Not Available',
      },
      addressDetails: {
        address: availability.fullAddress ? (values.address || '').trim() : 'Not Available',
        landmark: (values.landmark || '').trim(),
        city: availability.fullAddress ? (values.city || '').trim() : '',
        district: availability.fullAddress ? (values.district || '').trim() : '',
        state: availability.fullAddress ? (values.state || '').trim() : '',
        pincode: availability.fullAddress ? (values.pincode || '').trim() : '',
        hometown: (values.hometown || '').trim(),
        gps: (values.gps || '').trim(),
        fullFormattedAddress: fullFormattedAddress || 'Not Available',
      },
      vehicleDetails: {
        available: availability.vehicle,
        vehicleType: availability.vehicle ? values.vehicleType || '' : 'No Vehicle / Not Available',
        vehicleModel: availability.vehicle ? (values.vehicleModel || '').trim() : '',
        vehicleReg: availability.vehicle ? (values.vehicleReg || '').trim().toUpperCase() : '',
      },
      mobileDetails: {
        available: availability.smartphone,
        mobileBrand: availability.smartphone ? (values.mobileBrand || '').trim() : 'Not Available',
        mobileModel: availability.smartphone ? (values.mobileModel || '').trim() : '',
        mobileRam: availability.smartphone ? values.mobileRam || '' : '',
      },
      kycDocs: { ...kycUrls },
      jobProof: {
        available: availability.jobProof,
        previousCompany: availability.jobProof ? (values.previousCompany || '').trim() || 'Not Provided' : 'Not Available',
        jobExperienceDuration: availability.jobProof ? (values.jobExperienceDuration || '').trim() || 'Not Provided' : 'Not Available',
        previousJobRole: availability.jobProof ? (values.previousJobRole || '').trim() : '',
        jobProofUrl: kycUrls.jobProofUrl || '',
      },
      trainingFeeAmount,
      submittedAt: nowIso,
    };

    const candidatePayload = {
      uid: targetCandidateUid,
      ...(liveCandidate?.candidateId || ensuredAccount.candidateId ? {} : { candidateId: generatedWorkerId }),
      ...(liveCandidate?.referralId || ensuredAccount.referralId ? {} : effectiveReferralId ? { referralId: effectiveReferralId } : {}),
      jobId,
      jobTitle: selectedJob?.title || 'Field Partner Position',
      applicationId: generatedAppId,
      name: cleanName,
      fatherName: (values.fatherName || '').trim(),
      motherName: (values.motherName || '').trim(),
      dob: (values.dob || '').trim(),
      gender: (values.gender || '').trim(),
      phone: (values.phone || '').trim(),
      email: (values.email || '').trim(),
      hometown: (values.hometown || '').trim(),
      address: availability.fullAddress ? (values.address || '').trim() : 'Not Available',
      landmark: (values.landmark || '').trim(),
      city: availability.fullAddress ? (values.city || '').trim() : '',
      district: availability.fullAddress ? (values.district || '').trim() : '',
      state: availability.fullAddress ? (values.state || '').trim() : '',
      pincode: availability.fullAddress ? (values.pincode || '').trim() : '',
      gps: (values.gps || '').trim(),
      fullFormattedAddress: fullFormattedAddress || 'Not Available',
      highestQual: values.highestQual || '',
      vehicleType: availability.vehicle ? values.vehicleType || '' : 'No Vehicle / Not Available',
      vehicleModel: availability.vehicle ? (values.vehicleModel || '').trim() : '',
      vehicleReg: availability.vehicle ? (values.vehicleReg || '').trim().toUpperCase() : '',
      mobileBrand: availability.smartphone ? (values.mobileBrand || '').trim() : 'Not Available',
      mobileModel: availability.smartphone ? (values.mobileModel || '').trim() : '',
      mobileRam: availability.smartphone ? values.mobileRam || '' : '',
      extraSkills: (values.extraSkills || '').trim(),
      aadharNumber: cleanAadhaar || 'Not Available',
      panNumber: cleanPan || 'Not Available',
      previousCompany: availability.jobProof ? (values.previousCompany || '').trim() || 'Not Provided' : 'Not Available',
      jobExperienceDuration: availability.jobProof ? (values.jobExperienceDuration || '').trim() || 'Not Provided' : 'Not Available',
      previousJobRole: availability.jobProof ? (values.previousJobRole || '').trim() : '',
      availabilityChecklist: { ...availability },
      availabilitySummary: {
        availableItems: availableItemsList,
        unavailableItems: unavailableItemsList,
      },
      selfieUrl: kycUrls.photoUrl || '',
      aadharFrontUrl: kycUrls.aadharFrontUrl || '',
      aadharBackUrl: kycUrls.aadharBackUrl || '',
      panUrl: kycUrls.panUrl || '',
      schoolCert: kycUrls.schoolCert || '',
      jobProofUrl: kycUrls.jobProofUrl || '',
      kycDocs: { ...kycUrls },
      jobProof: {
        available: availability.jobProof,
        previousCompany: availability.jobProof ? (values.previousCompany || '').trim() || 'Not Provided' : 'Not Available',
        jobExperienceDuration: availability.jobProof ? (values.jobExperienceDuration || '').trim() || 'Not Provided' : 'Not Available',
        previousJobRole: availability.jobProof ? (values.previousJobRole || '').trim() : '',
        jobProofUrl: kycUrls.jobProofUrl || '',
      },
      applicationStatus: 'Pending',
      kycStatus: 'Pending',
      feePaid: false,
      trainingCompleted: false,
      kycSubmittedAt: nowIso,
      submittedAt: nowIso,
      updatedAt: nowIso,
    };

    try {
      if (db) {
        await setDoc(doc(db, 'applications', generatedAppId), applicationPayload);
        await setDoc(doc(db, 'candidates', targetCandidateUid), candidatePayload, { merge: true });
        if (authUser && authUser.uid === targetCandidateUid) {
          const pendingRef = getStoredPendingReferralCode();
          if (pendingRef && !liveCandidate?.referredByUid) {
            await registerCandidateReferralRelationship(db, {
              referredUid: targetCandidateUid,
              referredName: cleanName,
              referredEmail: (values.email || authUser.email || '').trim(),
              referredPhone: (values.phone || '').trim(),
              referralCode: pendingRef,
              registrationCompleted: true,
              profileVerified: false,
              paymentApproved: false,
            }).catch(() => {});
            clearStoredPendingReferralCode();
          }
          await evaluateAndSyncReferralEligibility(db, targetCandidateUid, {
            registrationCompleted: true,
          });
        }
      }

      const submittedTimestamp = Date.now();
      setWorkerId(generatedWorkerId);
      setActiveCandidateDocId(targetCandidateUid);
      setActiveApplicationId(generatedAppId);
      setSubmittedAtMs(submittedTimestamp);
      setAutoApproveRemainingMs(AUTO_APPROVAL_DELAY_MS);
      setAdminApproved(false);
      setAdminRejected(false);

      if (typeof window !== 'undefined') {
        localStorage.setItem(
          ACTIVE_APPLY_STORAGE_KEY,
          JSON.stringify({
            applicationId: generatedAppId,
            candidateDocId: targetCandidateUid,
            workerId: generatedWorkerId,
            jobId,
            step: 4,
            submittedAtMs: submittedTimestamp,
          })
        );
      }

      setCurrentStep(4);
      setMaxUnlockedStep(4);
      window.scrollTo({ top: 0, behavior: 'smooth' });
      toast({
        title: 'Documents Sent to Admin!',
        description: 'आपकी जानकारी और डॉक्यूमेंट एडमिन अप्रूवल के लिए भेज दिए गए हैं।',
      });
      void speakVoice(
        'आपका स्टेप 3 पूरा हो चुका है और आपके डॉक्यूमेंट्स एडमिन अप्रूवल के लिए भेज दिए गए हैं। अब कृपया स्टेप 4 में अप्रूवल और ट्रेनिंग फीस की प्रक्रिया पूरी करें।',
        'success'
      );
    } catch (err) {
      console.error('Document submission error:', err);
      errorEmitter.emit('permission-error', new FirestorePermissionError({ path: 'applications', operation: 'create' }));
      toast({
        title: 'Submission Failed',
        description: 'Could not send documents to Admin. Please try again.',
        variant: 'destructive',
      });
      void speakVoice(
        'डॉक्यूमेंट्स सबमिट करने में तकनीकी समस्या आई है। कृपया कुछ सेकंड बाद दोबारा प्रयास करें।',
        'error'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleNext = async () => {
    const errMsg = validateCurrentStep(currentStep);
    if (errMsg) {
      setValidationError(errMsg);
      toast({ title: 'कृपया सही जानकारी भरें', description: errMsg, variant: 'destructive' });
      void speakVoice(`कृपया ध्यान दें, फॉर्म में एक गलती है। ${errMsg}`, 'error');
      return;
    }
    setValidationError(null);

    // On Step 1, automatically create/sign-in the user's account right from the form (no pre-login wall!)
    if (currentStep === 1 && !auth?.currentUser?.uid) {
      const acc = await ensureApplicantAccount();
      if (!acc.ok) {
        const msg = acc.error || 'ऑटो अकाउंट बनाने में त्रुटि आई। कृपया जांचें।';
        setValidationError(msg);
        toast({ title: 'Account Setup Error', description: msg, variant: 'destructive' });
        void speakVoice(`अकाउंट बनाने में एक समस्या आई है। ${msg}`, 'error');
        return;
      }
    }

    if (currentStep === 3) {
      await submitDocumentsToAdmin();
      return;
    }

    const completedStep = currentStep;
    const nextStep = currentStep + 1;
    setCurrentStep(nextStep);
    setMaxUnlockedStep((prev) => Math.max(prev, nextStep));
    window.scrollTo({ top: 0, behavior: 'smooth' });

    if (completedStep === 1) {
      void speakVoice(
        'बधाई हो! आपका स्टेप 1 पूरा हो चुका है और आपका अकाउंट तैयार है। अब कृपया स्टेप 2 में अपनी गाड़ी और स्मार्टफोन की जानकारी भरें।',
        'success'
      );
    } else if (completedStep === 2) {
      void speakVoice(
        'बहुत बढ़िया! आपका स्टेप 2 पूरा हो चुका है। अब कृपया स्टेप 3 में अपने जरूरी डॉक्यूमेंट्स, आधार, पैन और अनुभव की जानकारी भरकर सबमिट करें।',
        'success'
      );
    }
  };

  const copyApplicationId = () => {
    const idToCopy = activeApplicationId || workerId;
    if (!idToCopy || typeof navigator === 'undefined') return;
    navigator.clipboard?.writeText(idToCopy).then(() => {
      setCopiedAppId(true);
      toast({ title: 'Application ID Copied', description: idToCopy });
      setTimeout(() => setCopiedAppId(false), 2000);
    });
  };

  const handleCheckApproval = async () => {
    // Auto-approve immediately if 30 minutes have elapsed since submission
    if (submittedAtMs && Date.now() - submittedAtMs >= AUTO_APPROVAL_DELAY_MS) {
      setAdminApproved(true);
      setAdminRejected(false);
      toast({
        title: 'ऑटो-अप्रूवल पूरा हुआ!',
        description: '30 मिनट पूरे हो गए हैं — अब आप ट्रेनिंग फीस पेमेंट पूरा कर सकते हैं।',
      });
      return;
    }

    if (!db || !activeCandidateDocId) return;
    setCheckingApproval(true);
    try {
      const snap = await getDoc(doc(db, 'candidates', activeCandidateDocId));
      const data = snap.data();
      const status = data?.applicationStatus || data?.kycStatus;
      const docSubmittedMs = Date.parse(data?.submittedAt || data?.kycSubmittedAt || '');
      const hasTimedOut = Number.isFinite(docSubmittedMs) && Date.now() - docSubmittedMs >= AUTO_APPROVAL_DELAY_MS;

      if (status === 'Approved' || status === 'Verified' || hasTimedOut) {
        setAdminApproved(true);
        setAdminRejected(false);
        toast({
          title: hasTimedOut ? 'ऑटो-अप्रूवल पूरा हुआ!' : 'Admin Approval मिल गया!',
          description: 'अब आप ट्रेनिंग फीस पेमेंट पूरा कर सकते हैं।',
        });
        void speakVoice(
          'बधाई हो! आपका एडमिन अप्रूवल मिल गया है। अब कृपया ट्रेनिंग फीस पेमेंट पूरा करें ताकि स्टेप 5 की ट्रेनिंग शुरू हो सके।',
          'success'
        );
      } else if (status === 'Rejected') {
        setAdminRejected(true);
        setAdminApproved(false);
        toast({
          title: 'Application Rejected',
          description: 'एडमिन ने आपके डॉक्यूमेंट रिजेक्ट किए हैं। कृपया दोबारा अपलोड करें।',
          variant: 'destructive',
        });
        void speakVoice(
          'कृपया ध्यान दें, एडमिन ने आपके डॉक्यूमेंट्स में सुधार मांगा है। कृपया दोबारा सही डॉक्यूमेंट अपलोड करें।',
          'error'
        );
      } else {
        toast({
          title: 'अभी एडमिन अप्रूवल पेंडिंग है',
          description: 'यदि एडमिन पहले अप्रूव न करें तो 30 मिनट बाद अपने आप अप्रूव होकर ट्रेनिंग फीस पेमेंट खुल जाएगा।',
        });
        void speakVoice(
          'अभी आपका एडमिन अप्रूवल पेंडिंग है। कृपया थोड़ी देर प्रतीक्षा करें।',
          'info'
        );
      }
    } catch (err) {
      console.error('Error checking admin approval status:', err);
      toast({ title: 'Status Check Failed', variant: 'destructive' });
    } finally {
      setCheckingApproval(false);
    }
  };

  const handlePayTrainingFee = async (overrideRef?: string, gatewayLabelOverride?: string) => {
    const gwLabel = gatewayLabelOverride || selectedLiveGateway?.name || paymentMethod || 'UPI';
    const isUpiGw = String(selectedLiveGateway?.id || paymentMethod || '').toLowerCase().includes('upi');
    const hasLiveUpiOrLink = Boolean(
      (isUpiGw && (selectedLiveGateway?.upiId || selectedLiveGateway?.qrUrl || livePaymentConfig?.upiId || livePaymentConfig?.upiQrUrl)) ||
        selectedLiveGateway?.checkoutUrl
    );
    const cleanUtr = (overrideRef ?? paymentUtr).trim();

    if (hasLiveUpiOrLink && !cleanUtr) {
      toast({
        title: 'UTR / Payment Reference डालें',
        description: 'कृपया पेमेंट करने के बाद अपना UTR, Payment ID या Transaction Reference नंबर दर्ज करें।',
        variant: 'destructive',
      });
      void speakVoice(
        'कृपया ध्यान दें, फॉर्म में एक गलती है। पेमेंट करने के बाद अपना यू टी आर या ट्रांजैक्शन रेफरेंस नंबर जरूर दर्ज करें।',
        'error'
      );
      return;
    }

    setIsSubmitting(true);
    const nowIso = new Date().toISOString();
    const txnRef = cleanUtr || `TRN_${Date.now().toString(36).toUpperCase()}`;

    try {
      if (db && authUser) {
        if (activeCandidateDocId && authUser.uid === activeCandidateDocId) {
          await setDoc(
            doc(db, 'candidates', activeCandidateDocId),
            {
              feePaid: true,
              trainingFeeAmount,
              paymentMethod: gwLabel,
              paymentTransactionId: txnRef,
              feePaidAt: nowIso,
            },
            { merge: true }
          );
        }

        // Write live financial transaction record visible immediately in Admin > Payments
        await addDoc(collection(db, 'transactions'), {
          userId: authUser.uid,
          userName: form.getValues('fullName') || authUser.displayName || authUser.email || 'Applicant',
          type: 'training_fee',
          title: `Training Fee • ${selectedJob?.title || 'Job Onboarding'}`,
          amount: trainingFeeAmount,
          gateway: gwLabel,
          utrNumber: txnRef,
          transactionId: txnRef,
          jobId,
          status: 'Success',
          createdAt: nowIso,
        });

        await evaluateAndSyncReferralEligibility(db, authUser.uid, {
          paymentApproved: true,
        });
      }

      if (typeof window !== 'undefined') {
        localStorage.setItem(
          ACTIVE_APPLY_STORAGE_KEY,
          JSON.stringify({
            applicationId: activeApplicationId,
            candidateDocId: activeCandidateDocId,
            workerId,
            jobId,
            step: 5,
          })
        );
      }

      setFeePaid(true);
      setCurrentStep(5);
      setMaxUnlockedStep(5);
      window.scrollTo({ top: 0, behavior: 'smooth' });
      toast({
        title: 'ट्रेनिंग फीस पेमेंट सफल!',
        description: 'पेमेंट लाइव सेव हो गया है — अब सभी ट्रेनिंग मॉड्यूल खुल गए हैं।',
      });
      void speakVoice(
        'बधाई हो! आपका स्टेप 4, ट्रेनिंग फीस पेमेंट पूरा हो चुका है। अब कृपया स्टेप 5 के सभी 4 ट्रेनिंग वीडियो पूरे देखें।',
        'success'
      );
    } catch (err) {
      console.error('Training fee payment update error:', err);
      toast({ title: 'Payment Sync Error', description: 'Please try again.', variant: 'destructive' });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleVideoWatch = async (videoId: string) => {
    setWatchedVideos((prev) => (prev.includes(videoId) ? prev : [...prev, videoId]));
    const matched = step5TrainingVideos.find((v) => v.id === videoId);
    if (db && authUser && matched?.isLiveCourse) {
      const nowIso = new Date().toISOString();
      await setDoc(
        doc(db, 'training_progress', authUser.uid, 'videos', videoId),
        {
          videoId,
          videoTitle: matched.title,
          completed: true,
          completedAt: nowIso,
          watchCount: 1,
          lastWatchedAt: nowIso,
          updatedAt: nowIso,
        },
        { merge: true }
      ).catch(() => {});
    }
    toast({ title: 'Training Video Completed ✓', description: 'आपका ट्रेनिंग प्रोग्रेस सेव हो गया है।' });
  };

  const finalizeEnrollment = async () => {
    if (!allStep5VideosWatched) {
      toast({
        title: 'Training Incomplete',
        description: 'कृपया आगे बढ़ने से पहले सभी ट्रेनिंग वीडियो देखें और Mark as Watched करें।',
        variant: 'destructive',
      });
      void speakVoice(
        'कृपया ध्यान दें, अभी ट्रेनिंग पूरी नहीं हुई है। आगे बढ़ने से पहले सभी ट्रेनिंग वीडियो पूरे देखें।',
        'error'
      );
      return;
    }
    const declarationText = (form.getValues('trainingDeclaration') || '').trim();
    if (!declarationText) {
      toast({
        title: 'Declaration Required',
        description: 'कृपया शॉर्ट में कुछ भी लिखें (जैसे: Done, OK, Complete या पूरा हो गया)।',
        variant: 'destructive',
      });
      void speakVoice(
        'कृपया ध्यान दें, नीचे डिक्लेरेशन बॉक्स खाली है। कृपया उसमें डन, ओके या पूरा हो गया लिखें।',
        'error'
      );
      return;
    }

    setIsSubmitting(true);
    const finalUid = authUser?.uid || activeCandidateDocId || `CAND_${workerId}`;
    const nowIso = new Date().toISOString();

    try {
      if (db && (!authUser || authUser.uid === finalUid)) {
        await setDoc(
          doc(db, 'candidates', finalUid),
          {
            uid: finalUid,
            jobId,
            ...(liveCandidate?.candidateId ? {} : { candidateId: workerId }),
            ...(liveCandidate?.referralId ? { referralId: liveCandidate.referralId } : {}),
            status: 'CandidateAccepted',
            applicationStatus: 'Verified',
            kycStatus: 'Verified',
            trainingCompleted: true,
            trainingProgress: 100,
            trainingDeclaration: declarationText,
            feePaid: true,
            walletBalance: 250,
            totalEarnings: 250,
            verifiedAt: nowIso,
            updatedAt: nowIso,
          },
          { merge: true }
        );
        await evaluateAndSyncReferralEligibility(db, finalUid, {
          registrationCompleted: true,
          profileVerified: true,
          paymentApproved: true,
        });
      }

      if (typeof window !== 'undefined') {
        localStorage.removeItem(ACTIVE_APPLY_STORAGE_KEY);
      }

      setCurrentStep(6);
      setMaxUnlockedStep(6);
      window.scrollTo({ top: 0, behavior: 'smooth' });
      toast({
        title: 'ट्रेनिंग कंप्लीट & वेरिफाइड!',
        description: 'आपका यूजर डैशबोर्ड अब खुल रहा है...',
      });
      void speakVoice(
        'बधाई हो! आपका स्टेप 5 पूरा हो चुका है और आपका जॉब आवेदन सफलतापूर्वक वेरिफाई हो गया है। अब आप अपना यूजर डैशबोर्ड खोल सकते हैं।',
        'success'
      );
    } catch (err) {
      console.error('Enrollment finalization error:', err);
      // Still let verified user proceed to Step 6 & Dashboard cleanly if guest update is blocked by rules
      if (!authUser) {
        if (typeof window !== 'undefined') {
          localStorage.removeItem(ACTIVE_APPLY_STORAGE_KEY);
        }
        setCurrentStep(6);
        setMaxUnlockedStep(6);
      } else {
        errorEmitter.emit('permission-error', new FirestorePermissionError({ path: 'candidates', operation: 'write' }));
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const resetActiveApplication = () => {
    if (typeof window !== 'undefined') {
      localStorage.removeItem(ACTIVE_APPLY_STORAGE_KEY);
    }
    setActiveApplicationId(null);
    setSubmittedAtMs(null);
    setAutoApproveRemainingMs(null);
    setAdminApproved(false);
    setAdminRejected(false);
    setFeePaid(false);
    setCurrentStep(3);
  };

  const quickDemoAutoFill = () => {
    form.reset({
      ...form.getValues(),
      fullName: 'Rajesh Kumar Verma',
      fatherName: 'Suresh Prasad Verma',
      motherName: 'Sunita Devi Verma',
      dob: '1997-08-14',
      gender: 'Male',
      phone: '+91 98204 77190',
      email: 'rajesh.verma@jobconnect.in',
      accountPassword: form.getValues('accountPassword') || '9820477190',
      hometown: 'Patna, Bihar',
      address: 'Flat 302, Sai Krupa Residency, Andheri East',
      landmark: 'Near Metro Station Gate 2',
      city: 'Mumbai',
      district: 'Mumbai Suburban',
      state: 'Maharashtra',
      pincode: '400093',
      gps: '19.113645, 72.869734 (Andheri East, Mumbai)',
      vehicleModel: 'Hero Splendor Plus',
      vehicleReg: 'MH 02 DZ 8492',
      mobileBrand: 'Samsung',
      mobileModel: 'Galaxy M34 5G',
      mobileRam: '8 GB',
      extraSkills: 'Field Sales, Merchant QR Setup, Hindi & English Communication',
      aadharNumber: '4582 9103 7741',
      panNumber: 'ABCDE1234F',
      previousCompany: 'Flipkart Logistics Pvt Ltd',
      jobExperienceDuration: '1 Year 6 Months (540 Days)',
      previousJobRole: 'Field Sales & Merchant Onboarding Executive',
    });
    setKycUrls({
      photoUrl: 'https://picsum.photos/seed/p1/200/200',
      aadharFrontUrl: 'https://picsum.photos/seed/a1/600/400',
      aadharBackUrl: 'https://picsum.photos/seed/a2/600/400',
      panUrl: 'https://picsum.photos/seed/pa1/600/400',
      schoolCert: 'https://picsum.photos/seed/s1/600/400',
      jobProofUrl: 'https://picsum.photos/seed/jp1/600/400',
    });
    toast({ title: 'Demo Data Filled', description: 'Ready to submit for Admin approval.' });
  };

  const getStepMeta = (step: number) => {
    const metas: Record<number, any> = {
      1: { title: 'IDENTITY MATRIX', subtitle: 'STAGE 01 • PERSONAL PROFILE', icon: UserCheck },
      2: { title: 'JOB & HARDWARE SPECS', subtitle: 'STAGE 02 • VEHICLE & MOBILE', icon: Briefcase },
      3: { title: 'DOCUMENTS & JOB PROOF', subtitle: 'STAGE 03 • AADHAAR, PAN, CERTIFICATE & EXPERIENCE', icon: Shield },
      4: {
        title: adminApproved ? 'ट्रेनिंग फीस पेमेंट' : 'एडमिन अप्रूवल पेंडिंग',
        subtitle: adminApproved
          ? 'STAGE 04 • TRAINING FEE PAYMENT'
          : 'STAGE 04 • DOCUMENTS SENT TO ADMIN FOR APPROVAL',
        icon: adminApproved ? QrCode : Clock,
      },
      5: { title: 'MANDATORY VIDEO TRAINING', subtitle: 'STAGE 05 • WATCH TRAINING VIDEOS', icon: PlayCircle },
      6: { title: 'VERIFICATION COMPLETE', subtitle: 'STAGE 06 • OPENING USER DASHBOARD', icon: BadgeCheck },
    };
    return metas[step] || metas[1];
  };

  const meta = getStepMeta(currentStep);

  if (authLoading) {
    return (
      <div className="min-h-[100dvh] w-full bg-gradient-to-br from-sky-50 via-white to-indigo-50 text-slate-900 flex flex-col items-center justify-center gap-4">
        <div className="w-16 h-16 rounded-3xl bg-gradient-to-br from-sky-500 to-indigo-600 flex items-center justify-center shadow-xl border-2 border-white">
          <Loader2 className="h-8 w-8 animate-spin text-white" />
        </div>
        <p className="text-xs font-black uppercase tracking-widest text-sky-800">Loading Full-Screen Application...</p>
      </div>
    );
  }

  return (
    <div className="min-h-[100dvh] w-full overflow-x-hidden bg-gradient-to-br from-sky-50 via-white to-indigo-50 text-slate-900 flex flex-col font-sans antialiased">
      {/* Full-Screen Bright Light 3D Top Bar */}
      <header className="sticky top-0 z-50 bg-white/95 backdrop-blur-md border-b-2 border-sky-200 px-4 sm:px-8 py-3.5 shadow-md">
        <div className="max-w-7xl mx-auto flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <Link
              href="/apply"
              className="w-10 h-10 rounded-xl bg-sky-100 hover:bg-sky-200 border-2 border-sky-200 flex items-center justify-center text-sky-800 shrink-0 transition"
              aria-label="Back to Jobs"
            >
              <ArrowLeft className="w-5 h-5" />
            </Link>
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-sky-500 via-blue-600 to-indigo-600 flex items-center justify-center text-white shadow-md border-2 border-white shrink-0">
              <Zap className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="text-sm sm:text-base font-black tracking-wide uppercase text-slate-950 truncate">
                FULL-SCREEN JOB APPLICATION <span className="text-sky-600 hidden sm:inline">• JOBCONNECT PRO AI</span>
              </div>
              <div className="text-[11px] font-bold tracking-wider uppercase text-slate-600 truncate">
                Step {currentStep} of 6 • User, Agent &amp; Vendor Recruitment Portal
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={toggleVoice}
              title={voiceEnabled ? 'Gemini Voice Guide ON (Click to Mute)' : 'Gemini Voice Guide Muted (Click to Enable)'}
              aria-label={voiceEnabled ? 'Mute Voice Guide' : 'Enable Voice Guide'}
              className={cn(
                'h-10 px-3 sm:px-3.5 rounded-xl border-2 text-[11px] sm:text-xs font-black transition flex items-center gap-1.5 cursor-pointer shrink-0',
                voiceEnabled
                  ? isSpeaking || isLoadingVoice
                    ? 'bg-gradient-to-r from-indigo-600 to-sky-600 text-white border-sky-200 shadow-md'
                    : 'bg-sky-50 hover:bg-sky-100 text-indigo-800 border-sky-300'
                  : 'bg-slate-100 hover:bg-slate-200 text-slate-600 border-slate-300'
              )}
            >
              {isLoadingVoice ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : voiceEnabled ? (
                <Volume2 className={cn('w-4 h-4', isSpeaking && 'animate-pulse')} />
              ) : (
                <VolumeX className="w-4 h-4" />
              )}
              <span className="hidden sm:inline">
                {isSpeaking ? 'बोल रहा है...' : voiceEnabled ? 'Voice ON' : 'Voice OFF'}
              </span>
            </button>
            <button
              type="button"
              onClick={quickDemoAutoFill}
              className="btn-3d-emerald px-3 sm:px-4 py-2 rounded-xl text-white text-[11px] sm:text-xs font-black transition flex items-center gap-1.5 cursor-pointer shrink-0"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Auto Fill</span>
              <span className="sm:hidden">Fill</span>
            </button>
            {(authUser || autoCreatedInfo) && (
              <>
                <Link
                  href="/candidate/dashboard"
                  className="hidden md:inline-flex h-10 px-3.5 rounded-xl bg-indigo-50 hover:bg-indigo-100 border-2 border-indigo-200 text-indigo-800 text-xs font-black uppercase items-center gap-1.5"
                >
                  Dashboard
                </Link>
                <UserProfileButton
                  compact
                  forceVisible
                  fallbackName={form.watch('fullName') || liveCandidate?.name || ''}
                  fallbackPhotoUrl={kycUrls.photoUrl || liveCandidate?.selfieUrl || authUser?.photoURL || ''}
                  skipFirestoreFetch
                />
              </>
            )}
          </div>
        </div>
      </header>

      <main className="flex-1 w-full max-w-7xl mx-auto px-3 sm:px-6 lg:px-10 py-6 sm:py-8 flex flex-col gap-6">
        {/* Selected Job Banner in Vibrant Light 3D */}
        {selectedJob && (
          <div className="w-full box-3d-sky rounded-[28px] overflow-hidden">
            <div className="grid grid-cols-1 md:grid-cols-12 items-center">
              <div className="md:col-span-4 relative h-48 md:h-full min-h-[190px] bg-white">
                {selectedJob.posterUrl || selectedJob.photoUrl || selectedJob.bannerUrl ? (
                  <img
                    src={selectedJob.posterUrl || selectedJob.photoUrl || selectedJob.bannerUrl}
                    alt={selectedJob.title}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="h-full w-full bg-gradient-to-br from-sky-200 via-indigo-100 to-emerald-100 flex flex-col items-center justify-center p-6 text-center gap-2">
                    <Briefcase className="h-12 w-12 text-sky-700" />
                    <span className="text-xs font-black uppercase tracking-wider text-sky-900">
                      Official Job Poster
                    </span>
                  </div>
                )}
              </div>
              <div className="md:col-span-8 p-5 sm:p-7 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge className="bg-emerald-600 text-white border-2 border-white text-[10px] font-black uppercase tracking-widest shadow-sm">
                      Applying Now
                    </Badge>
                    <Badge className="bg-white text-indigo-700 border-2 border-indigo-200 text-[10px] font-black uppercase tracking-widest">
                      {selectedJob.companyName}
                    </Badge>
                  </div>
                  <DirectApplyPosterShareButton
                    job={selectedJob}
                    variant="banner"
                    label="Share Job & Poster"
                  />
                </div>
                <h2 className="text-2xl sm:text-3xl font-black uppercase tracking-tight text-slate-950 leading-tight">
                  {selectedJob.title}
                </h2>
                <div className="flex flex-wrap gap-3 pt-1">
                  <span className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-white border-2 border-emerald-200 text-xs sm:text-sm font-black text-emerald-700">
                    <IndianRupee className="h-4 w-4 shrink-0" />
                    ₹{Number(selectedJob.salaryMin || 0).toLocaleString()} – ₹{Number(selectedJob.salaryMax || 0).toLocaleString()} / {selectedJob.salaryPeriod || 'Monthly'}
                  </span>
                  <span className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-white border-2 border-sky-200 text-xs sm:text-sm font-black text-sky-800">
                    <MapPin className="h-4 w-4 shrink-0" />
                    {selectedJob.location}
                  </span>
                  <span className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-white border-2 border-violet-200 text-xs sm:text-sm font-black text-violet-800">
                    <Briefcase className="h-4 w-4 shrink-0" />
                    {selectedJob.jobType}
                  </span>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Full-Screen 3D Multi-Step Form Shell */}
        <div className="w-full box-3d-global rounded-[32px] overflow-hidden">
          {/* Bright Stepper Header */}
          <div className="bg-gradient-to-r from-sky-50 via-white to-indigo-50 border-b-2 border-sky-200 px-4 sm:px-8 pt-6 pb-6">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
              <div className="flex items-center gap-2.5 mx-auto sm:mx-0">
                <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-sky-500 to-indigo-600 flex items-center justify-center text-white shadow-md">
                  <ShieldCheck className="w-5 h-5" />
                </div>
                <h1 className="font-black text-lg sm:text-2xl tracking-tight uppercase text-slate-950 text-center sm:text-left">
                  JOB APPLICATION &amp; VERIFICATION FORM
                </h1>
              </div>
              {!selectedJob && (
                <div className="mx-auto sm:mx-0">
                  <DirectApplyPosterShareButton
                    variant="banner"
                    label="Share Job & Poster"
                  />
                </div>
              )}
            </div>

            <div className="grid grid-cols-3 sm:grid-cols-6 gap-3 max-w-5xl mx-auto">
              {STEPS.map((s) => {
                const Icon = s.icon;
                const isDone =
                  currentStep > s.id ||
                  (s.id === 4 && feePaid) ||
                  (s.id === 5 && allStep5VideosWatched);
                const isActive = currentStep === s.id;
                return (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => s.id <= maxUnlockedStep && setCurrentStep(s.id)}
                    className="flex flex-col items-center gap-1.5 group cursor-pointer"
                  >
                    <div
                      className={cn(
                        'w-11 h-11 sm:w-12 sm:h-12 rounded-2xl flex items-center justify-center border-2 transition',
                        isDone
                          ? 'orb-3d-done border-emerald-200 text-white'
                          : isActive
                          ? 'orb-3d-active border-sky-200 text-white'
                          : 'orb-3d-idle'
                      )}
                    >
                      {isDone ? <CheckCircle2 className="w-5 h-5 text-white" /> : <Icon className="w-5 h-5" />}
                    </div>
                    <span
                      className={cn(
                        'text-[10px] sm:text-xs font-black tracking-wide uppercase text-center',
                        isDone ? 'text-emerald-700' : isActive ? 'text-sky-700' : 'text-slate-500'
                      )}
                    >
                      {s.name}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="max-w-5xl mx-auto mt-5 h-2.5 bg-sky-100 rounded-full overflow-hidden border border-sky-200">
              <div
                className="h-full bg-gradient-to-r from-sky-500 via-indigo-500 to-emerald-500 transition-all duration-500 rounded-full"
                style={{ width: `${(currentStep / 6) * 100}%` }}
              />
            </div>
          </div>

          <div className="p-4 sm:p-8 lg:p-10 bg-gradient-to-br from-sky-50 via-blue-50/75 to-pink-50 border-t-2 border-sky-200">
            {/* UPFRONT PURE REAL 3D GOLD INFORMATION & AVAILABILITY PANEL (ONLY THIS BOX IN GOLD) */}
            <div className="mb-7 rounded-[28px] bg-[linear-gradient(138deg,#FFF8D6_0%,#F8D46B_24%,#D99B23_52%,#FCE995_75%,#BD7E0D_100%)] border-2 border-[#FFF7CC] ring-1 ring-[#9A6208]/50 p-5 sm:p-7 shadow-[0_10px_0_0_#945C08,0_22px_42px_-8px_rgba(148,92,8,0.5),inset_0_2px_5px_rgba(255,255,255,0.95),inset_0_-3px_8px_rgba(148,92,8,0.28)]">
              <div className="flex flex-wrap items-start justify-between gap-3 mb-5">
                <div className="flex items-start gap-3.5 max-w-3xl">
                  <div className="w-12 h-12 rounded-2xl bg-[linear-gradient(145deg,#FFFCE2_0%,#F4C44E_50%,#B8780A_100%)] text-[#3D2200] flex items-center justify-center border-2 border-[#FFF8D2] shadow-[0_4px_0_0_#875206,0_8px_16px_rgba(135,82,6,0.35),inset_0_2px_3px_rgba(255,255,255,0.95)] shrink-0">
                    <Info className="w-6 h-6" />
                  </div>
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center px-3.5 py-0.5 rounded-full bg-[linear-gradient(180deg,#FFF8D4_0%,#F2BE42_100%)] text-[#3B2000] font-black uppercase text-[10px] tracking-widest border border-[#FFFCE8] shadow-[0_3px_0_0_#9A6108]">
                        INFORMATION • जरूरी जानकारी
                      </span>
                      <span className="inline-flex items-center px-3 py-0.5 rounded-full bg-[#3B2000] text-[#FFE082] font-black uppercase text-[10px] tracking-wider border border-[#F5C54E]/70 shadow-[0_3px_0_0_#221100]">
                        ✓ Continue Without Blocking
                      </span>
                    </div>
                    <h3 className="text-base sm:text-xl font-black text-[#361D00] leading-snug drop-shadow-[0_1px_0_rgba(255,255,255,0.65)]">
                      आपके पास क्या है और क्या नहीं है? — पहले ही जानकारी देखें व चुनें
                    </h3>
                    <p className="text-xs sm:text-sm font-extrabold text-[#4A2800] leading-relaxed">
                      अगर आपके पास नीचे दी गई कोई भी चीज़ (जैसे गाड़ी, पैन कार्ड, आधार फोटो, सर्टिफिकेट या जॉब प्रूफ) <span className="underline font-black">नहीं है</span>, तो उस पर <strong className="text-[#2E1600]">&quot;नहीं है&quot;</strong> चुनें — आपका फॉर्म <strong className="text-[#2E1600]">फिर भी बिना रुके आगे बढ़ेगा और सबमिट होगा!</strong>
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <span className="px-3.5 py-1.5 rounded-xl bg-[linear-gradient(180deg,#FFFDF2_0%,#FFE48F_100%)] border border-[#FFFBE8] text-xs font-black text-[#3B2000] shadow-[0_3px_0_0_#9A6108]">
                    पास है: {availableCount}/{AVAILABILITY_ITEMS.length}
                  </span>
                  <span className="px-3.5 py-1.5 rounded-xl bg-[#3B2000] border border-[#F5C54E] text-xs font-black text-[#FFE082] shadow-[0_3px_0_0_#221100]">
                    नहीं है: {unavailableCount} (Continue OK)
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {AVAILABILITY_ITEMS.map((item) => {
                  const hasItem = availability[item.key];
                  const uploadedUrl = item.kycField ? String(kycUrls?.[item.kycField] || '') : '';
                  return (
                    <button
                      key={item.key}
                      type="button"
                      onClick={() => toggleAvailability(item.key)}
                      className={cn(
                        'p-4 sm:p-5 rounded-[22px] border-2 text-left transition-all flex items-center gap-4 min-h-[124px] sm:min-h-[138px] cursor-pointer active:translate-y-0.5',
                        hasItem
                          ? 'bg-[linear-gradient(155deg,#FFFDF0_0%,#FFE38B_48%,#E5A92C_100%)] border-[#FFFCEB] shadow-[0_6px_0_0_#965D07,0_12px_22px_rgba(135,82,6,0.28),inset_0_2px_3px_rgba(255,255,255,0.95)] hover:brightness-105'
                          : 'bg-[linear-gradient(155deg,#F3DDA6_0%,#D7AD58_100%)] border-[#A97114] shadow-[0_4px_0_0_#7A4B06,inset_0_1px_2px_rgba(255,248,220,0.55)] hover:brightness-105'
                      )}
                    >
                      {/* Realistic Side Preview Image for Instant Recognition */}
                      <AvailabilityPreviewThumb item={item} uploadedUrl={uploadedUrl} />

                      {/* Large Readable Document Info + Status Toggle */}
                      <div className="flex-1 min-w-0 flex flex-col justify-between self-stretch gap-2">
                        <div>
                          <div className="flex items-start justify-between gap-2">
                            <p className="text-base sm:text-lg font-black text-[#331B00] leading-tight">
                              {item.titleHi}
                            </p>
                            <span className="text-[10px] sm:text-xs font-black px-2 py-0.5 rounded-lg bg-[#3B2000]/15 text-[#3B2000] border border-[#9A6108]/35 shrink-0">
                              Step {item.step}
                            </span>
                          </div>
                          <p className="text-xs sm:text-sm font-extrabold text-[#5C3400] mt-0.5">
                            {item.titleEn}
                          </p>
                          <p className="text-[11px] sm:text-xs font-bold text-[#4A2800]/90 mt-1 leading-snug line-clamp-2">
                            {item.hint}
                          </p>
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                          <span
                            className={cn(
                              'inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs sm:text-sm font-black uppercase',
                              hasItem
                                ? 'bg-[linear-gradient(180deg,#FFF8D2_0%,#F0B937_100%)] text-[#381E00] border border-[#FFFBE8] shadow-[0_3px_0_0_#8E5806]'
                                : 'bg-[#3B2000] text-[#FFE082] shadow-[0_3px_0_0_#1E0F00]'
                            )}
                          >
                            {hasItem ? (
                              <>
                                <Check className="w-4 h-4 stroke-[3]" />
                                <span>मेरे पास है</span>
                              </>
                            ) : (
                              <>
                                <X className="w-4 h-4 stroke-[3]" />
                                <span>नहीं है</span>
                              </>
                            )}
                          </span>
                          <span className="text-[11px] font-black text-[#4A2800] underline decoration-[#8E5806]/60">
                            टैप कर बदलें
                          </span>
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Step Banner in Light Blue-Pink Mix 3D */}
            <div className="px-6 py-6 rounded-[24px] text-center mb-6 bg-gradient-to-r from-sky-100 via-blue-50 to-pink-100 border-2 border-white shadow-[0_12px_28px_-8px_rgba(56,189,248,0.28),0_6px_0_0_rgba(244,114,182,0.28),inset_0_2px_4px_rgba(255,255,255,0.95)] text-slate-900">
              <div className="w-12 h-12 mx-auto mb-2.5 rounded-2xl bg-gradient-to-br from-sky-400 via-blue-500 to-pink-400 border-2 border-white flex items-center justify-center text-white shadow-md">
                <meta.icon className="w-6 h-6" />
              </div>
              <h2 className="font-black text-xl sm:text-3xl uppercase tracking-wide text-slate-900">
                {meta.title}
              </h2>
              <p className="text-xs font-black tracking-[0.2em] uppercase text-pink-700 mt-1">
                {meta.subtitle}
              </p>
            </div>

            {/* Clear Validation Error Banner with Gemini Voice Replay */}
            {validationError && (
              <div className="mb-6 p-4 sm:p-5 rounded-2xl bg-rose-50 border-2 border-rose-300 text-rose-900 flex flex-wrap sm:flex-nowrap items-start gap-3 shadow-sm">
                <AlertCircle className="w-6 h-6 text-rose-600 shrink-0 mt-0.5" />
                <div className="flex-1 min-w-0">
                  <p className="text-xs font-black uppercase tracking-wider text-rose-700">Validation Error • कृपया सुधार करें</p>
                  <p className="text-sm sm:text-base font-bold mt-0.5">{validationError}</p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() =>
                      void speakVoice(`कृपया ध्यान दें, फॉर्म में एक गलती है। ${validationError}`, 'error', true)
                    }
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-black shadow-sm cursor-pointer"
                  >
                    <Volume2 className="w-3.5 h-3.5" />
                    <span>सुनें</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      stopVoice();
                      setValidationError(null);
                    }}
                    className="text-rose-600 hover:text-rose-800 p-1 cursor-pointer"
                    aria-label="Close validation alert"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>
              </div>
            )}

            <div className="w-full">
              {/* STEP 1: IDENTITY + AUTO ACCOUNT & PASSWORD */}
              {currentStep === 1 && (
                <form
                  autoComplete="on"
                  onSubmit={(e) => {
                    e.preventDefault();
                    handleNext();
                  }}
                  className="space-y-8 animate-in slide-in-from-right-4 duration-300"
                >
                  <div className="bg-gradient-to-r from-sky-100/80 via-blue-50/80 to-pink-100/80 p-5 sm:p-6 rounded-[24px] border-2 border-sky-200 shadow-[0_8px_22px_-8px_rgba(56,189,248,0.22),0_4px_0_0_rgba(244,114,182,0.22),inset_0_2px_4px_rgba(255,255,255,0.9)] space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-sky-200/80">
                      <span className="text-xs font-black uppercase tracking-wider text-sky-950">
                        पासपोर्ट फोटो स्थिति (Passport Photo Status)
                      </span>
                      <AvailabilityTogglePill
                        hasItem={availability.passportPhoto}
                        onChange={(val) => toggleAvailability('passportPhoto', val)}
                      />
                    </div>
                    {availability.passportPhoto ? (
                      <div className="flex flex-col sm:flex-row items-center gap-5">
                        <div className="relative w-24 h-24 rounded-3xl bg-white border-4 border-pink-200 flex items-center justify-center overflow-hidden shrink-0 shadow-md">
                          {kycUrls.photoUrl ? (
                            <Image src={kycUrls.photoUrl} alt="Preview" fill className="object-cover" unoptimized />
                          ) : (
                            <Camera className="w-9 h-9 text-sky-500" />
                          )}
                        </div>
                        <div className="text-center sm:text-left flex-1">
                          <div className="text-base sm:text-lg font-black text-slate-900">
                            Live Passport Photograph (पासपोर्ट फोटो)
                          </div>
                          <p className="text-xs sm:text-sm font-bold text-slate-600 mt-1">
                            अपनी साफ पासपोर्ट साइज फोटो अपलोड करें (फोटो न होने पर ऊपर &quot;नहीं है&quot; चुनकर भी आगे बढ़ सकते हैं)
                          </p>
                          <div className="mt-3 flex justify-center sm:justify-start gap-2.5">
                            <input
                              type="file"
                              id="photo-up"
                              className="hidden"
                              accept="image/*"
                              onChange={(e) => handlePhotoUpload(e, 'photoUrl')}
                            />
                            <button
                              type="button"
                              disabled={uploadingField === 'photoUrl'}
                              onClick={() => document.getElementById('photo-up')?.click()}
                              className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-sky-500 via-blue-500 to-pink-500 hover:from-sky-600 hover:to-pink-600 text-white border-2 border-white shadow-md text-xs sm:text-sm font-black flex items-center gap-2 cursor-pointer"
                            >
                              {uploadingField === 'photoUrl' ? (
                                <>
                                  <Loader2 className="w-4 h-4 animate-spin" />
                                  <span>Uploading...</span>
                                </>
                              ) : (
                                <>
                                  <Upload className="w-4 h-4" />
                                  <span>{kycUrls.photoUrl ? 'Change Photo' : 'Upload Photo'}</span>
                                </>
                              )}
                            </button>
                          </div>
                        </div>
                      </div>
                    ) : (
                      <SkippedInfoNotice
                        title="पासपोर्ट फोटो अभी नहीं है (Marked Not Available)"
                        onRestore={() => toggleAvailability('passportPhoto', true)}
                      />
                    )}
                  </div>

                  <div className="bg-gradient-to-br from-sky-50/95 via-white to-pink-50/90 p-5 sm:p-7 rounded-[24px] border-2 border-sky-200 shadow-[0_8px_22px_-8px_rgba(56,189,248,0.2),0_4px_0_0_rgba(191,219,254,0.45),inset_0_2px_4px_rgba(255,255,255,0.95)] space-y-5">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-pink-200/70 pb-3">
                      <span className="text-sm font-black uppercase tracking-wider text-slate-900 flex items-center gap-2">
                        <User className="w-5 h-5 text-sky-600" />
                        <span>व्यक्तिगत जानकारी (Basic Identity Details)</span>
                      </span>
                      <span className="text-[11px] font-black text-pink-800 bg-pink-100/90 border border-pink-200 px-3 py-1 rounded-full">
                        केवल नाम, मोबाइल और Gmail जरूरी है
                      </span>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                      <FormInput label="Full Name (पूरा नाम) *" name="fullName" placeholder="e.g. Rajesh Verma" autoComplete="name" form={form} />
                      <FormInput label="Father's Name (पिता का नाम)" name="fatherName" placeholder="e.g. Suresh Verma (Optional)" form={form} />
                      <FormInput label="Mother's Name (माता का नाम)" name="motherName" placeholder="e.g. Sunita Devi" form={form} />
                      <FormInput label="Date of Birth (जन्म तिथि)" name="dob" type="date" placeholder="YYYY-MM-DD" form={form} />
                      <FormSelect label="Gender (लिंग)" name="gender" options={['Male', 'Female', 'Other']} form={form} />
                      <FormInput label="Mobile Number (मोबाइल नंबर) *" name="phone" type="tel" autoComplete="tel" placeholder="+91 98xxx xxxxx" form={form} />
                      <FormInput label="Gmail / Email Address (ईमेल पता) *" name="email" type="email" autoComplete="username" placeholder="name@gmail.com" form={form} />
                      <div className="space-y-1.5">
                        <Label className="text-xs font-black uppercase tracking-wider text-slate-800 ml-1">
                          Highest Qualification (शिक्षा)
                        </Label>
                        <Select value={form.watch('highestQual')} onValueChange={(v) => form.setValue('highestQual', v)}>
                          <SelectTrigger className="input-3d-light h-14 text-base font-extrabold text-slate-900 rounded-2xl">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent className="bg-white text-slate-900 font-bold border-2 border-sky-200 rounded-2xl shadow-xl">
                            <SelectItem value="10th Pass" className="font-bold">10th Pass</SelectItem>
                            <SelectItem value="12th Pass" className="font-bold">12th Pass</SelectItem>
                            <SelectItem value="Graduate (B.A / B.Com / B.Sc)" className="font-bold">Graduate</SelectItem>
                            <SelectItem value="Post Graduate" className="font-bold">Post Graduate</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                    </div>
                  </div>

                  {/* AUTO ACCOUNT & PASSWORD SETUP BLOCK — No Separate Signup Needed! */}
                  {!authUser ? (
                    <div className="bg-gradient-to-br from-sky-100/75 via-pink-50/85 to-blue-50 p-5 sm:p-7 rounded-[24px] border-2 border-pink-200 space-y-4 shadow-[0_8px_22px_-8px_rgba(236,72,153,0.18),0_4px_0_0_rgba(147,197,253,0.4),inset_0_2px_4px_rgba(255,255,255,0.95)]">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="flex items-center gap-2.5">
                          <div className="h-10 w-10 rounded-xl bg-gradient-to-br from-sky-500 to-pink-500 text-white flex items-center justify-center shadow-sm shrink-0 border border-white">
                            <KeyRound className="w-5 h-5" />
                          </div>
                          <div>
                            <p className="text-sm font-black uppercase tracking-wider text-slate-900">
                              ऑटो अकाउंट और पासवर्ड सेटअप (Auto Account &amp; Password)
                            </p>
                            <p className="text-xs font-bold text-slate-600">
                              फॉर्म भरते ही आपका अकाउंट अपने-आप बन जाएगा और Mobile / Windows ब्राउज़र में सेव हो जाएगा (बार-बार पासवर्ड नहीं डालना पड़ेगा)
                            </p>
                          </div>
                        </div>
                        <Badge className="bg-gradient-to-r from-sky-600 to-pink-500 text-white border-none px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-wider">
                          <Lock className="w-3 h-3 mr-1 inline" /> Auto Save Enabled
                        </Badge>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-end">
                        <div className="md:col-span-7 space-y-1.5">
                          <Label className="text-xs font-black uppercase tracking-wider text-slate-800 ml-1">
                            Create Account Password (लॉगिन पासवर्ड बनाएं)
                          </Label>
                          <div className="relative">
                            <Input
                              {...form.register('accountPassword')}
                              type={showPassword ? 'text' : 'password'}
                              autoComplete="new-password"
                              placeholder="कम से कम 6 अक्षर (खाली छोड़ें तो मोबाइल नंबर पासवर्ड बनेगा)"
                              className="h-14 input-3d-light text-base font-extrabold tracking-wide rounded-2xl pl-4 pr-12"
                            />
                            <button
                              type="button"
                              onClick={() => setShowPassword((prev) => !prev)}
                              className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-900 p-1 cursor-pointer"
                              aria-label={showPassword ? 'Hide password' : 'Show password'}
                            >
                              {showPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                            </button>
                          </div>
                        </div>

                        <div className="md:col-span-5">
                          <button
                            type="button"
                            onClick={() => {
                              const digits = (form.getValues('phone') || '').replace(/\D/g, '');
                              if (digits.length < 6) {
                                toast({
                                  title: 'पहले मोबाइल नंबर लिखें',
                                  description: 'ऊपर 10 अंकों का मोबाइल नंबर लिखें, फिर इस बटन से उसे पासवर्ड बनाएं।',
                                  variant: 'destructive',
                                });
                                return;
                              }
                              form.setValue('accountPassword', digits, { shouldDirty: true });
                              setShowPassword(true);
                              toast({
                                title: 'मोबाइल नंबर पासवर्ड सेट हुआ!',
                                description: 'आपका मोबाइल नंबर ही आपका लॉगिन पासवर्ड बन गया है और ब्राउज़र में सेव होगा।',
                              });
                            }}
                            className="w-full h-14 px-4 rounded-2xl bg-white hover:bg-pink-50 border-2 border-pink-300 text-slate-900 font-black text-xs uppercase tracking-wider flex items-center justify-center gap-2 shadow-sm transition cursor-pointer"
                          >
                            <Smartphone className="w-4 h-4 text-pink-600 shrink-0" />
                            <span>मोबाइल नंबर को पासवर्ड बनाएं</span>
                          </button>
                        </div>
                      </div>

                      <p className="text-[11px] font-bold text-sky-950 bg-white/80 border border-sky-200 rounded-xl px-3.5 py-2">
                        टिप: ऊपर अपना Gmail और मोबाइल नंबर भरें। जो पासवर्ड आप यहाँ डालेंगे (या मोबाइल नंबर), वही आपका स्थायी लॉगिन पासवर्ड बन जाएगा और Mobile/Windows पर अपने-आप लॉगिन सेव रहेगा।
                      </p>
                    </div>
                  ) : (
                    <div className="bg-gradient-to-r from-sky-100/80 to-pink-100/80 border-2 border-sky-200 rounded-2xl px-5 py-3.5 flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5 text-slate-900">
                        <CheckCircle2 className="w-5 h-5 text-sky-600 shrink-0" />
                        <span className="text-xs sm:text-sm font-black">
                          Account Active: {authUser.email || autoCreatedInfo?.email || 'Verified User'}
                          {(liveCandidate?.candidateId || autoCreatedInfo?.candidateId) && (
                            <span className="ml-2 font-mono text-pink-700">
                              ({liveCandidate?.candidateId || autoCreatedInfo?.candidateId})
                            </span>
                          )}
                        </span>
                      </div>
                      <span className="text-[11px] font-bold text-sky-800">
                        Auto-Saved Session Active
                      </span>
                    </div>
                  )}

                  {/* COMPLETE ADDRESS & LOCATION BLOCK */}
                  <div className="bg-gradient-to-br from-sky-50/95 via-blue-50/75 to-pink-50/95 p-5 sm:p-7 rounded-[24px] border-2 border-sky-200 space-y-5 shadow-[0_8px_22px_-8px_rgba(56,189,248,0.2),0_4px_0_0_rgba(244,114,182,0.2),inset_0_2px_4px_rgba(255,255,255,0.95)]">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-2 text-sm font-black text-sky-950 uppercase tracking-wider">
                        <MapPin className="w-5 h-5 text-pink-600" />
                        <span>पूरा पता और लोकेशन (Complete Address &amp; Location)</span>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <AvailabilityTogglePill
                          hasItem={availability.fullAddress}
                          onChange={(val) => toggleAvailability('fullAddress', val)}
                        />
                        {availability.fullAddress && (
                          <button
                            type="button"
                            onClick={handleDetectLocation}
                            disabled={detectingLocation}
                            className="px-4 py-2 rounded-xl bg-gradient-to-r from-sky-500 to-pink-500 hover:from-sky-600 hover:to-pink-600 text-white border border-white text-xs font-black uppercase tracking-wider flex items-center gap-2 cursor-pointer shadow-sm"
                          >
                            {detectingLocation ? (
                              <Loader2 className="w-4 h-4 animate-spin" />
                            ) : (
                              <MapPin className="w-4 h-4" />
                            )}
                            <span>{detectingLocation ? 'Detecting...' : 'Detect Live GPS'}</span>
                          </button>
                        )}
                      </div>
                    </div>

                    {availability.fullAddress ? (
                      <>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                          <FormInput
                            label="Hometown / Where From (कहां से हैं)"
                            name="hometown"
                            placeholder="e.g. Patna, Bihar"
                            form={form}
                          />
                          <FormInput
                            label="Live Location / GPS (करंट लोकेशन)"
                            name="gps"
                            placeholder="Area name or click Detect Live GPS"
                            form={form}
                          />
                        </div>

                        <FormInput
                          label="House No. / Street / Mohalla (मकान नंबर / गली / पूरा पता)"
                          name="address"
                          placeholder="House No, Building, Street, Mohalla / Colony"
                          form={form}
                        />

                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
                          <FormInput label="Nearby Landmark (नजदीकी लैंडमार्क)" name="landmark" placeholder="Near School / Chowk" form={form} />
                          <FormInput label="Village / City / Town (गांव / शहर)" name="city" placeholder="City or Village Name" form={form} />
                          <FormInput label="District (जिला)" name="district" placeholder="District Name" form={form} />
                          <FormInput label="State (राज्य)" name="state" placeholder="e.g. Bihar, Maharashtra, UP" form={form} />
                          <FormInput label="PIN Code (6-Digit पिन कोड)" name="pincode" placeholder="e.g. 800001" form={form} />
                        </div>
                      </>
                    ) : (
                      <SkippedInfoNotice
                        title="पूरा पता / PIN अभी उपलब्ध नहीं है — आप फिर भी आगे बढ़ सकते हैं"
                        onRestore={() => toggleAvailability('fullAddress', true)}
                      />
                    )}
                  </div>

                  <div className="flex justify-end pt-2">
                    <button
                      type="submit"
                      disabled={creatingAccount}
                      className="px-10 py-4 rounded-2xl bg-gradient-to-r from-sky-500 via-blue-500 to-pink-500 hover:from-sky-600 hover:to-pink-600 text-white border-2 border-white shadow-[0_6px_0_0_rgba(59,130,246,0.35),0_12px_24px_rgba(236,72,153,0.25)] text-sm font-black uppercase tracking-widest flex items-center gap-2 cursor-pointer transition"
                    >
                      {creatingAccount ? (
                        <>
                          <Loader2 className="w-5 h-5 animate-spin" />
                          <span>Creating Account &amp; Saving...</span>
                        </>
                      ) : (
                        <>
                          <span>{!authUser ? 'Save Account & Continue' : 'Continue to Job Info'}</span>
                          <ChevronRight className="w-5 h-5" />
                        </>
                      )}
                    </button>
                  </div>
                </form>
              )}

              {/* STEP 2: JOB & HARDWARE INFO */}
              {currentStep === 2 && (
                <div className="space-y-6 animate-in slide-in-from-right-4 duration-300">
                  <div className="bg-gradient-to-br from-sky-50/95 via-blue-50/70 to-pink-50/95 p-6 rounded-[24px] border-2 border-sky-200 space-y-5 shadow-[0_8px_22px_-8px_rgba(56,189,248,0.2),0_4px_0_0_rgba(244,114,182,0.2),inset_0_2px_4px_rgba(255,255,255,0.95)]">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 text-sm font-black text-sky-950 uppercase tracking-wider">
                        <Bike className="w-5 h-5 text-sky-600" /> <span>Vehicle Details (गाड़ी की जानकारी)</span>
                      </div>
                      <AvailabilityTogglePill
                        hasItem={availability.vehicle}
                        onChange={(val) => toggleAvailability('vehicle', val)}
                      />
                    </div>
                    {availability.vehicle ? (
                      <div className="grid sm:grid-cols-3 gap-4">
                        <FormSelect
                          label="Vehicle Type (गाड़ी का प्रकार)"
                          name="vehicleType"
                          options={['Motorcycle / Bike', 'Scooter / Activa', 'Electric', 'Car', 'Auto / Tempo', 'Cycle', 'No Vehicle']}
                          form={form}
                        />
                        <FormInput label="Vehicle Model (मॉडल)" name="vehicleModel" placeholder="e.g. Hero Splendor" form={form} />
                        <FormInput label="Reg Number (गाड़ी नंबर)" name="vehicleReg" placeholder="MH 01 XX 0000" form={form} />
                      </div>
                    ) : (
                      <SkippedInfoNotice
                        title="गाड़ी / बाइक नहीं है — बिना गाड़ी के भी आपका फॉर्म आगे बढ़ेगा"
                        onRestore={() => toggleAvailability('vehicle', true)}
                      />
                    )}
                  </div>

                  <div className="bg-gradient-to-br from-sky-50/95 via-blue-50/70 to-pink-50/95 p-6 rounded-[24px] border-2 border-pink-200 space-y-5 shadow-[0_8px_22px_-8px_rgba(236,72,153,0.18),0_4px_0_0_rgba(191,219,254,0.45),inset_0_2px_4px_rgba(255,255,255,0.95)]">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 text-sm font-black text-sky-950 uppercase tracking-wider">
                        <Smartphone className="w-5 h-5 text-pink-600" /> <span>Mobile Device (मोबाइल जानकारी)</span>
                      </div>
                      <AvailabilityTogglePill
                        hasItem={availability.smartphone}
                        onChange={(val) => toggleAvailability('smartphone', val)}
                      />
                    </div>
                    {availability.smartphone ? (
                      <div className="grid sm:grid-cols-3 gap-4">
                        <FormInput label="Mobile Brand" name="mobileBrand" placeholder="e.g. Samsung" form={form} />
                        <FormInput label="Model Name" name="mobileModel" placeholder="e.g. Galaxy M34" form={form} />
                        <FormSelect label="RAM" name="mobileRam" options={['4 GB', '6 GB', '8 GB', '12 GB']} form={form} />
                      </div>
                    ) : (
                      <SkippedInfoNotice
                        title="अपना स्मार्टफोन अभी नहीं है — फिर भी आप आगे बढ़ सकते हैं"
                        onRestore={() => toggleAvailability('smartphone', true)}
                      />
                    )}
                  </div>

                  <div className="bg-gradient-to-br from-sky-50/95 via-blue-50/70 to-pink-50/95 p-6 rounded-[24px] border-2 border-sky-200 space-y-3 shadow-[0_8px_22px_-8px_rgba(56,189,248,0.2),inset_0_2px_4px_rgba(255,255,255,0.95)]">
                    <FormInput
                      label="Extra Skills / Additional Details (अन्य जानकारी / हुनर)"
                      name="extraSkills"
                      placeholder="e.g. Field Sales, Delivery, Computer Knowledge, Languages..."
                      form={form}
                    />
                  </div>

                  <div className="flex flex-col-reverse sm:flex-row justify-between gap-3 pt-2">
                    <button
                      type="button"
                      onClick={() => setCurrentStep(1)}
                      className="px-7 py-3.5 rounded-2xl bg-gradient-to-r from-sky-100 to-pink-100 hover:from-sky-200 hover:to-pink-200 border-2 border-sky-200 text-slate-900 text-xs font-black uppercase tracking-wider cursor-pointer"
                    >
                      ← Back
                    </button>
                    <button
                      type="button"
                      onClick={handleNext}
                      className="px-10 py-4 rounded-2xl bg-gradient-to-r from-sky-500 via-blue-500 to-pink-500 hover:from-sky-600 hover:to-pink-600 text-white border-2 border-white shadow-[0_6px_0_0_rgba(59,130,246,0.35),0_12px_24px_rgba(236,72,153,0.25)] text-sm font-black uppercase tracking-wider flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <span>Continue to KYC &amp; Documents</span> <ChevronRight className="w-5 h-5" />
                    </button>
                  </div>
                </div>
              )}

              {/* STEP 3: FULL DOCUMENTS & JOB PROOF */}
              {currentStep === 3 && (
                <div className="space-y-6 animate-in slide-in-from-right-4 duration-300">
                  <div className="bg-gradient-to-br from-sky-50/95 via-blue-50/70 to-pink-50/95 p-6 sm:p-7 rounded-[24px] border-2 border-sky-200 space-y-5 shadow-[0_8px_22px_-8px_rgba(56,189,248,0.2),0_4px_0_0_rgba(244,114,182,0.2),inset_0_2px_4px_rgba(255,255,255,0.95)]">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="text-sm font-black uppercase tracking-wider text-sky-950 flex items-center gap-2">
                        <FileText className="w-5 h-5 text-sky-600" />
                        <span>KYC &amp; Document Upload (आधार, पैन और सर्टिफिकेट)</span>
                      </div>
                      <span className="text-[11px] font-black text-pink-800 bg-pink-100/90 border border-pink-200 px-3 py-1 rounded-full">
                        कोई डॉक्यूमेंट न होने पर &quot;नहीं है&quot; चुनें — फॉर्म फिर भी सबमिट होगा
                      </span>
                    </div>

                    {/* Aadhaar Card Block */}
                    <div className="p-4 sm:p-5 rounded-2xl bg-gradient-to-br from-white via-sky-50/60 to-pink-50/70 border-2 border-sky-200 space-y-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs sm:text-sm font-black uppercase text-slate-900">
                          आधार कार्ड (Aadhaar Card)
                        </span>
                        <AvailabilityTogglePill
                          hasItem={availability.aadhaar}
                          onChange={(val) => toggleAvailability('aadhaar', val)}
                        />
                      </div>
                      {availability.aadhaar ? (
                        <div className="space-y-4">
                          <FormInput label="आधार कार्ड नंबर (12-Digit Aadhaar)" name="aadharNumber" placeholder="XXXX XXXX XXXX (Optional)" form={form} />
                          <div className="grid sm:grid-cols-2 gap-4">
                            <DocUp
                              label="आधार कार्ड फ्रंट (Aadhaar Front)"
                              field="aadharFrontUrl"
                              url={kycUrls.aadharFrontUrl}
                              uploading={uploadingField === 'aadharFrontUrl'}
                              onUp={handlePhotoUpload}
                            />
                            <DocUp
                              label="आधार कार्ड बैक (Aadhaar Back)"
                              field="aadharBackUrl"
                              url={kycUrls.aadharBackUrl}
                              uploading={uploadingField === 'aadharBackUrl'}
                              onUp={handlePhotoUpload}
                            />
                          </div>
                        </div>
                      ) : (
                        <SkippedInfoNotice
                          title="आधार कार्ड अभी उपलब्ध नहीं है — बिना आधार के भी आवेदन सबमिट होगा"
                          onRestore={() => toggleAvailability('aadhaar', true)}
                        />
                      )}
                    </div>

                    {/* PAN Card Block */}
                    <div className="p-4 sm:p-5 rounded-2xl bg-gradient-to-br from-white via-sky-50/60 to-pink-50/70 border-2 border-pink-200 space-y-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs sm:text-sm font-black uppercase text-slate-900">
                          पैन कार्ड (PAN Card)
                        </span>
                        <AvailabilityTogglePill
                          hasItem={availability.pan}
                          onChange={(val) => toggleAvailability('pan', val)}
                        />
                      </div>
                      {availability.pan ? (
                        <div className="grid sm:grid-cols-2 gap-4 items-start">
                          <FormInput label="पैन कार्ड नंबर (PAN Number)" name="panNumber" placeholder="ABCDE1234F (Optional)" form={form} />
                          <DocUp
                            label="पैन कार्ड फोटो (PAN Card)"
                            field="panUrl"
                            url={kycUrls.panUrl}
                            uploading={uploadingField === 'panUrl'}
                            onUp={handlePhotoUpload}
                          />
                        </div>
                      ) : (
                        <SkippedInfoNotice
                          title="पैन कार्ड अभी नहीं है — फिर भी आप आवेदन सबमिट कर सकते हैं"
                          onRestore={() => toggleAvailability('pan', true)}
                        />
                      )}
                    </div>

                    {/* Education / Skill Certificate Block */}
                    <div className="p-4 sm:p-5 rounded-2xl bg-gradient-to-br from-white via-sky-50/60 to-pink-50/70 border-2 border-sky-200 space-y-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs sm:text-sm font-black uppercase text-slate-900">
                          शिक्षा / स्किल सर्टिफिकेट (Education Certificate)
                        </span>
                        <AvailabilityTogglePill
                          hasItem={availability.certificate}
                          onChange={(val) => toggleAvailability('certificate', val)}
                        />
                      </div>
                      {availability.certificate ? (
                        <DocUp
                          label="शिक्षा / स्किल सर्टिफिकेट (Certificate)"
                          field="schoolCert"
                          url={kycUrls.schoolCert}
                          uploading={uploadingField === 'schoolCert'}
                          onUp={handlePhotoUpload}
                        />
                      ) : (
                        <SkippedInfoNotice
                          title="सर्टिफिकेट अभी नहीं है — बिना सर्टिफिकेट के भी Continue होगा"
                          onRestore={() => toggleAvailability('certificate', true)}
                        />
                      )}
                    </div>
                  </div>

                  <div className="bg-gradient-to-br from-sky-50/95 via-blue-50/70 to-pink-50/95 p-6 sm:p-7 rounded-[24px] border-2 border-pink-200 space-y-5 shadow-[0_8px_22px_-8px_rgba(236,72,153,0.18),0_4px_0_0_rgba(191,219,254,0.45),inset_0_2px_4px_rgba(255,255,255,0.95)]">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="text-sm font-black uppercase tracking-wider text-sky-950 flex items-center gap-2">
                        <Building2 className="w-5 h-5 text-pink-600" />
                        <span>जॉब प्रूफ और अनुभव (Work Experience &amp; Job Proof)</span>
                      </div>
                      <AvailabilityTogglePill
                        hasItem={availability.jobProof}
                        onChange={(val) => toggleAvailability('jobProof', val)}
                      />
                    </div>
                    {availability.jobProof ? (
                      <>
                        <div className="grid sm:grid-cols-3 gap-4">
                          <FormInput label="कंपनी का नाम (Company Name)" name="previousCompany" placeholder="e.g. Flipkart / Fresher" form={form} />
                          <FormInput label="अनुभव (Experience)" name="jobExperienceDuration" placeholder="e.g. 6 Months / 1 Year" form={form} />
                          <FormInput label="पिछला पद (Role / Designation)" name="previousJobRole" placeholder="e.g. Field Executive" form={form} />
                        </div>
                        <DocUp
                          label="जॉब प्रूफ अपलोड करें (Offer Letter / ID Card / Salary Slip)"
                          field="jobProofUrl"
                          url={kycUrls.jobProofUrl}
                          uploading={uploadingField === 'jobProofUrl'}
                          onUp={handlePhotoUpload}
                        />
                      </>
                    ) : (
                      <SkippedInfoNotice
                        title="कोई पिछला जॉब प्रूफ / अनुभव नहीं है (Fresher) — फिर भी सबमिट होगा"
                        onRestore={() => toggleAvailability('jobProof', true)}
                      />
                    )}
                  </div>

                  <div className="bg-gradient-to-r from-sky-100/80 via-blue-50 to-pink-100/80 p-5 rounded-2xl border-2 border-sky-200 flex items-start gap-3">
                    <Landmark className="w-6 h-6 text-pink-600 shrink-0 mt-0.5" />
                    <p className="text-xs sm:text-sm font-bold text-slate-900 leading-relaxed">
                      बैंक अकाउंट की जानकारी यहां नहीं देनी है — आवेदन और ट्रेनिंग पूरी होने के बाद आप अपने{' '}
                      <span className="underline font-black">Dashboard</span> में बैंक अकाउंट सुरक्षित जोड़ सकते हैं। जो डॉक्यूमेंट अभी नहीं हैं उन्हें बाद में भी जोड़ा जा सकता है।
                    </p>
                  </div>

                  <div className="flex flex-col-reverse sm:flex-row justify-between gap-3 pt-2">
                    <button
                      type="button"
                      onClick={() => setCurrentStep(2)}
                      className="px-7 py-3.5 rounded-2xl bg-gradient-to-r from-sky-100 to-pink-100 hover:from-sky-200 hover:to-pink-200 border-2 border-sky-200 text-slate-900 text-xs font-black uppercase tracking-wider cursor-pointer"
                    >
                      ← Back
                    </button>
                    <button
                      type="button"
                      disabled={isSubmitting}
                      onClick={handleNext}
                      className="px-8 sm:px-10 py-4 rounded-2xl bg-gradient-to-r from-sky-500 via-blue-500 to-pink-500 hover:from-sky-600 hover:to-pink-600 text-white border-2 border-white shadow-[0_6px_0_0_rgba(59,130,246,0.35),0_12px_24px_rgba(236,72,153,0.25)] text-sm font-black uppercase tracking-wider flex items-center justify-center gap-2 cursor-pointer"
                    >
                      {isSubmitting ? (
                        <>
                          <Loader2 className="w-5 h-5 animate-spin" />
                          <span>Submitting Application...</span>
                        </>
                      ) : (
                        <>
                          <CheckCircle2 className="w-5 h-5" />
                          <span>Submit Application for Approval</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              )}

              {/* STEP 4: SUCCESS CONFIRMATION WITH APPLICATION ID + ADMIN APPROVAL / TRAINING FEE */}
              {currentStep === 4 && (
                <div className="space-y-6 animate-in fade-in duration-300">
                  {/* Prominent Bright Success Banner with Copyable Application ID */}
                  <div className="box-3d-emerald rounded-[28px] p-6 sm:p-8 flex flex-col md:flex-row md:items-center justify-between gap-5">
                    <div className="flex items-start gap-4">
                      <div className="w-14 h-14 rounded-2xl bg-emerald-600 text-white flex items-center justify-center shadow-lg shrink-0 border-2 border-white">
                        <CheckCircle2 className="w-8 h-8" />
                      </div>
                      <div className="space-y-1">
                        <Badge className="bg-emerald-600 text-white border-none font-black uppercase text-[10px] tracking-widest">
                          APPLICATION SUBMITTED SUCCESSFULLY
                        </Badge>
                        <h3 className="text-xl sm:text-2xl font-black text-emerald-950">
                          आपका आवेदन सफलतापूर्वक जमा हो गया है!
                        </h3>
                        <p className="text-xs sm:text-sm font-bold text-slate-700">
                          नीचे दिया गया आपका Application ID सुरक्षित रखें।
                        </p>
                      </div>
                    </div>
                    <div className="bg-white rounded-2xl border-2 border-emerald-300 p-4 flex items-center justify-between gap-4 shadow-sm min-w-[260px]">
                      <div>
                        <p className="text-[10px] font-black uppercase tracking-wider text-slate-500">Application ID</p>
                        <p className="text-base sm:text-lg font-mono font-black text-emerald-700">
                          {activeApplicationId || workerId}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={copyApplicationId}
                        className="h-10 px-3.5 rounded-xl bg-emerald-100 hover:bg-emerald-200 text-emerald-800 font-black text-xs flex items-center gap-1.5"
                      >
                        {copiedAppId ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                        <span>{copiedAppId ? 'Copied' : 'Copy'}</span>
                      </button>
                    </div>
                  </div>

                  {adminRejected ? (
                    <div className="box-3d-rose rounded-[28px] p-8 text-center space-y-5">
                      <div className="w-16 h-16 mx-auto rounded-2xl bg-rose-600 text-white flex items-center justify-center shadow-lg">
                        <AlertCircle className="w-9 h-9" />
                      </div>
                      <div className="space-y-2">
                        <Badge className="bg-rose-600 text-white font-black uppercase text-[10px] tracking-widest">
                          DOCUMENTS REJECTED BY ADMIN
                        </Badge>
                        <h3 className="text-2xl font-black text-rose-950">आपके डॉक्यूमेंट रिजेक्ट हो गए हैं</h3>
                        <p className="text-sm font-bold text-slate-700 max-w-md mx-auto">
                          कृपया अपने आधार कार्ड, पैन कार्ड, सर्टिफिकेट और जॉब प्रूफ सही से दोबारा अपलोड करके सबमिट करें।
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={resetActiveApplication}
                        className="btn-3d-primary px-8 py-4 rounded-2xl text-white text-xs font-black uppercase tracking-widest"
                      >
                        Re-Upload Documents
                      </button>
                    </div>
                  ) : !adminApproved ? (
                    <div className="rounded-[28px] p-6 sm:p-10 text-center space-y-6 bg-gradient-to-br from-sky-100 via-blue-50 to-pink-100 border-2 border-sky-200/90 shadow-[0_14px_34px_-10px_rgba(56,189,248,0.28),0_7px_0_0_rgba(147,197,253,0.45),inset_0_2px_4px_rgba(255,255,255,0.95)]">
                      {(() => {
                        const remainingMs = Math.max(0, autoApproveRemainingMs ?? AUTO_APPROVAL_DELAY_MS);
                        const totalSec = Math.ceil(remainingMs / 1000);
                        const minsNum = Math.floor(totalSec / 60);
                        const secsNum = totalSec % 60;
                        const mins = String(minsNum).padStart(2, '0');
                        const secs = String(secsNum).padStart(2, '0');

                        const elapsedMs = Math.max(0, AUTO_APPROVAL_DELAY_MS - remainingMs);
                        const progressRatio = Math.min(1, Math.max(0, elapsedMs / AUTO_APPROVAL_DELAY_MS));
                        const progressPct = Math.round(progressRatio * 100);

                        const radius = 104;
                        const circumference = 2 * Math.PI * radius;
                        const dashOffset = circumference * (1 - progressRatio);

                        // Live sweeping hands: second hand ticks 6 deg clockwise every second; minute hand sweeps 360 deg over 30 mins
                        const elapsedTotalSec = Math.floor(elapsedMs / 1000);
                        const secondHandDeg = elapsedTotalSec * 6;
                        const minuteHandDeg = progressRatio * 360;

                        return (
                          <div className="flex flex-col items-center gap-4">
                            {/* BIG LIVE TICKING 3D CLOCK & CIRCULAR METER */}
                            <div className="relative w-64 h-64 sm:w-72 sm:h-72 mx-auto rounded-full bg-gradient-to-br from-white via-sky-50 to-pink-100 p-3 shadow-[0_14px_34px_-8px_rgba(56,189,248,0.35),0_8px_0_0_rgba(186,230,253,0.65),inset_0_2px_6px_rgba(255,255,255,0.95)] border-4 border-white flex items-center justify-center">
                              <svg
                                viewBox="0 0 240 240"
                                className="w-full h-full drop-shadow-sm"
                                role="img"
                                aria-label={`Auto approval live clock meter ${mins}:${secs} remaining`}
                              >
                                <defs>
                                  <linearGradient id="approvalMeterGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                                    <stop offset="0%" stopColor="#0284c7" />
                                    <stop offset="50%" stopColor="#6366f1" />
                                    <stop offset="100%" stopColor="#ec4899" />
                                  </linearGradient>
                                  <radialGradient id="clockFaceGrad" cx="50%" cy="35%" r="65%">
                                    <stop offset="0%" stopColor="#ffffff" />
                                    <stop offset="100%" stopColor="#f0f9ff" />
                                  </radialGradient>
                                </defs>

                                {/* Clock Face Background */}
                                <circle cx="120" cy="120" r="108" fill="url(#clockFaceGrad)" stroke="#bae6fd" strokeWidth="3" />

                                {/* Outer Meter Track */}
                                <circle
                                  cx="120"
                                  cy="120"
                                  r={radius}
                                  fill="none"
                                  stroke="#e0f2fe"
                                  strokeWidth="12"
                                />

                                {/* Live Filling Progress Meter Arc */}
                                <circle
                                  cx="120"
                                  cy="120"
                                  r={radius}
                                  fill="none"
                                  stroke="url(#approvalMeterGrad)"
                                  strokeWidth="12"
                                  strokeLinecap="round"
                                  strokeDasharray={circumference}
                                  strokeDashoffset={dashOffset}
                                  transform="rotate(-90 120 120)"
                                  style={{ transition: 'stroke-dashoffset 0.6s ease-out' }}
                                />

                                {/* 60 Minute/Second Dial Tick Marks */}
                                {Array.from({ length: 60 }).map((_, idx) => {
                                  const isMajor = idx % 5 === 0;
                                  const angle = idx * 6;
                                  return (
                                    <line
                                      key={idx}
                                      x1="120"
                                      y1={isMajor ? '24' : '27'}
                                      x2="120"
                                      y2={isMajor ? '35' : '32'}
                                      stroke={isMajor ? '#0284c7' : '#cbd5e1'}
                                      strokeWidth={isMajor ? '3' : '1.5'}
                                      strokeLinecap="round"
                                      transform={`rotate(${angle} 120 120)`}
                                    />
                                  );
                                })}

                                {/* Dial Numerals 12, 3, 6, 9 */}
                                <text x="120" y="51" textAnchor="middle" className="fill-slate-800 text-[15px] font-black">12</text>
                                <text x="193" y="125" textAnchor="middle" className="fill-slate-800 text-[15px] font-black">3</text>
                                <text x="120" y="199" textAnchor="middle" className="fill-slate-800 text-[15px] font-black">6</text>
                                <text x="47" y="125" textAnchor="middle" className="fill-slate-800 text-[15px] font-black">9</text>

                                {/* Progress Hand (30-min sweep) */}
                                <line
                                  x1="120"
                                  y1="120"
                                  x2="120"
                                  y2="62"
                                  stroke="#1e3a8a"
                                  strokeWidth="6"
                                  strokeLinecap="round"
                                  transform={`rotate(${minuteHandDeg} 120 120)`}
                                  style={{ transition: 'transform 0.6s ease-out' }}
                                />

                                {/* Live Running Second Hand */}
                                <g
                                  transform={`rotate(${secondHandDeg} 120 120)`}
                                  style={{ transition: 'transform 0.3s cubic-bezier(0.34, 1.56, 0.64, 1)' }}
                                >
                                  <line
                                    x1="120"
                                    y1="138"
                                    x2="120"
                                    y2="40"
                                    stroke="#ec4899"
                                    strokeWidth="3.2"
                                    strokeLinecap="round"
                                  />
                                  <circle cx="120" cy="40" r="3.5" fill="#ec4899" />
                                </g>

                                {/* Center Pivot Cap */}
                                <circle cx="120" cy="120" r="8" fill="#0f172a" stroke="#ffffff" strokeWidth="3" />
                              </svg>

                              {/* Bold Digital Countdown Meter Overlay */}
                              <div className="absolute bottom-7 left-1/2 -translate-x-1/2 bg-white/95 border-2 border-sky-300 rounded-2xl px-4 py-1.5 shadow-md">
                                <p className="text-xl sm:text-2xl font-mono font-black tracking-wider text-sky-700 tabular-nums leading-none">
                                  {mins}:{secs}
                                </p>
                              </div>
                            </div>

                            {/* Live Horizontal Meter Progress Readout */}
                            <div className="w-full max-w-md bg-white/90 rounded-2xl border-2 border-sky-200 p-4 shadow-sm space-y-2">
                              <div className="flex items-center justify-between text-xs font-black">
                                <span className="text-sky-800 uppercase tracking-wider">Auto-Approval Live Meter</span>
                                <span className="text-pink-600 font-mono tabular-nums">{progressPct}% Complete</span>
                              </div>
                              <div className="h-3.5 w-full rounded-full bg-sky-100 overflow-hidden border border-sky-200">
                                <div
                                  className="h-full rounded-full bg-gradient-to-r from-sky-500 via-blue-500 to-pink-500 transition-all duration-700"
                                  style={{ width: `${Math.max(4, progressPct)}%` }}
                                />
                              </div>
                            </div>
                          </div>
                        );
                      })()}
                      <div className="space-y-2">
                        <Badge className="bg-gradient-to-r from-sky-600 to-pink-500 text-white font-black uppercase text-[10px] tracking-widest border-none shadow-sm">
                          SENT TO ADMIN • WAITING FOR APPROVAL
                        </Badge>
                        <h3 className="text-2xl sm:text-3xl font-black text-slate-900">
                          एडमिन अप्रूवल का इंतजार है
                        </h3>
                        <p className="text-sm sm:text-base font-bold text-slate-700 mt-2 leading-relaxed max-w-xl mx-auto">
                          आपके डॉक्यूमेंट और जॉब प्रूफ एडमिन के पास भेज दिए गए हैं। यदि एडमिन पहले अप्रूव न भी करें, तो{' '}
                          <strong className="text-sky-700">30 मिनट बाद अपने आप अप्रूवल</strong> होकर ट्रेनिंग खुल जाएगी।
                        </p>
                        <div className="flex flex-wrap items-center justify-center gap-3 mt-4">
                          <div className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-white border-2 border-sky-200 text-xs sm:text-sm font-mono font-black text-sky-800 shadow-sm">
                            <span>Worker ID: {workerId}</span>
                          </div>
                          <div className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-white border-2 border-pink-200 text-xs sm:text-sm font-mono font-black text-pink-700 shadow-sm tabular-nums">
                            <Clock className="w-4 h-4" />
                            <span>
                              ऑटो-अप्रूवल:{' '}
                              {(() => {
                                const totalSec = Math.ceil((autoApproveRemainingMs ?? AUTO_APPROVAL_DELAY_MS) / 1000);
                                const mins = String(Math.floor(totalSec / 60)).padStart(2, '0');
                                const secs = String(totalSec % 60).padStart(2, '0');
                                return `${mins}:${secs}`;
                              })()}
                            </span>
                          </div>
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center justify-center gap-3 max-w-xl mx-auto">
                        <button
                          type="button"
                          onClick={handleCheckApproval}
                          disabled={checkingApproval}
                          className="btn-3d-primary flex-1 min-w-[220px] py-4 px-6 rounded-2xl text-white text-xs sm:text-sm font-black uppercase tracking-wider flex items-center justify-center gap-2"
                        >
                          {checkingApproval ? (
                            <Loader2 className="animate-spin w-5 h-5" />
                          ) : (
                            <>
                              <RefreshCw className="w-4 h-4" />
                              <span>Check Approval Status</span>
                            </>
                          )}
                        </button>
                        <Link
                          href="/candidate/training"
                          className="btn-3d-violet px-6 py-4 rounded-2xl text-white text-xs sm:text-sm font-black uppercase tracking-wider flex items-center justify-center gap-2"
                        >
                          <PlayCircle className="w-4 h-4" />
                          <span>Open Training Center</span>
                        </Link>
                      </div>
                      <button
                        type="button"
                        onClick={resetActiveApplication}
                        className="text-xs font-black text-orange-800 hover:underline uppercase"
                      >
                        Edit Submitted Documents
                      </button>
                    </div>
                  ) : (
                    <div className="space-y-6">
                      <div className="flex items-center justify-center gap-2 bg-emerald-100 border-2 border-emerald-300 px-5 py-3.5 rounded-2xl text-emerald-900 text-sm font-black uppercase">
                        <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
                        <span>Admin Approved! अब ट्रेनिंग फीस पेमेंट पूरा करें</span>
                      </div>

                      <div className="box-3d-sky rounded-[28px] p-7 sm:p-8 text-center space-y-3">
                        <Badge className="bg-gradient-to-r from-sky-600 to-indigo-600 text-white font-black uppercase text-[11px] tracking-widest px-4 py-1 rounded-full shadow-sm">
                          OFFICIAL TRAINING FEE CHECKOUT
                        </Badge>
                        <h3 className="text-5xl sm:text-6xl font-black text-slate-950 tracking-tight">
                          ₹{trainingFeeAmount.toLocaleString()}
                        </h3>
                        <p className="text-sm text-sky-950 font-extrabold max-w-xl mx-auto">
                          Admin द्वारा सेट किए गए सुरक्षित पेमेंट गेटवे (Cashfree / Razorpay / UPI) से पेमेंट करते ही सभी ट्रेनिंग मॉड्यूल तुरंत अनलॉक हो जाएंगे
                        </p>
                      </div>

                      <ProfessionalGatewayCheckout
                        amount={trainingFeeAmount}
                        title={`Training Fee • ${selectedJob?.title || 'Job Onboarding'}`}
                        gateways={activeLiveGateways}
                        selectedGatewayId={paymentMethod}
                        onSelectGateway={(id) => setPaymentMethod(id)}
                        fallbackUpiId={selectedJob?.upiId || livePaymentConfig?.upiId || ''}
                        fallbackQrUrl={livePaymentConfig?.upiQrUrl || ''}
                        fallbackMerchantName={livePaymentConfig?.upiMerchantName || 'JobConnect Pro AI'}
                        fallbackInstructions={livePaymentConfig?.paymentInstructions || ''}
                        utrValue={paymentUtr}
                        onUtrChange={setPaymentUtr}
                        onConfirmPayment={handlePayTrainingFee}
                        isSubmitting={isSubmitting}
                        customerName={form.getValues('fullName') || authUser?.displayName || ''}
                        customerEmail={form.getValues('email') || authUser?.email || ''}
                        customerPhone={form.getValues('phone') || ''}
                        getAuthToken={async () => (authUser ? authUser.getIdToken() : null)}
                        onToast={toast}
                      />
                    </div>
                  )}
                </div>
              )}

              {/* STEP 5: MANDATORY VIDEO TRAINING */}
              {currentStep === 5 && (
                <div className="space-y-6 animate-in slide-in-from-right-4 duration-300">
                  <div className="flex flex-wrap justify-between items-center gap-3 bg-emerald-50 border-2 border-emerald-300 px-5 py-4 rounded-2xl">
                    <div className="text-xs sm:text-sm font-black text-emerald-900 uppercase">
                      ✅ ट्रेनिंग फीस पेमेंट सफल • सभी ट्रेनिंग वीडियो थंबनेल के साथ अनलॉक हैं
                    </div>
                    <span className="text-xs font-black text-white bg-emerald-600 px-4 py-1.5 rounded-full shadow-sm">
                      {completedStep5Count} / {step5TrainingVideos.length} Done
                    </span>
                  </div>

                  <div
                    className={cn(
                      'grid gap-6',
                      step5TrainingVideos.length === 1
                        ? 'grid-cols-1 max-w-3xl mx-auto'
                        : 'grid-cols-1 md:grid-cols-2'
                    )}
                  >
                    {step5TrainingVideos.map((m, idx) => {
                      const isDone = watchedVideos.includes(m.id);
                      const isPlayingInline = inlinePlayingVideoId === m.id;
                      const ytId = extractYouTubeId(m.videoUrl);
                      const posterThumb = getCourseThumbnail(m);

                      return (
                        <div
                          key={m.id}
                          className={cn(
                            'rounded-[26px] border-2 overflow-hidden flex flex-col justify-between transition shadow-md',
                            isDone
                              ? 'bg-emerald-50/90 border-emerald-400'
                              : isPlayingInline
                                ? 'bg-white border-sky-500 shadow-xl'
                                : 'bg-white border-sky-200 hover:border-sky-400'
                          )}
                        >
                          {/* Video Thumbnail with Click-to-Play Overlay OR Active Inline Player */}
                          <div className="relative aspect-video w-full bg-slate-950 border-b-2 border-sky-200 overflow-hidden">
                            {isPlayingInline ? (
                              ytId ? (
                                <iframe
                                  src={`https://www.youtube.com/embed/${ytId}?autoplay=1&rel=0`}
                                  title={m.title}
                                  className="w-full h-full border-0"
                                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                                  allowFullScreen
                                />
                              ) : m.videoUrl ? (
                                <video
                                  src={m.videoUrl}
                                  poster={posterThumb || undefined}
                                  controls
                                  autoPlay
                                  playsInline
                                  onEnded={() => void handleVideoWatch(m.id)}
                                  className="w-full h-full object-contain bg-slate-950"
                                />
                              ) : (
                                <div className="w-full h-full bg-gradient-to-br from-sky-100 via-indigo-50 to-emerald-50 flex flex-col items-center justify-center p-6 text-center gap-3">
                                  <div className="w-14 h-14 rounded-full orb-3d-active flex items-center justify-center text-white">
                                    <Play className="w-7 h-7 fill-current ml-0.5" />
                                  </div>
                                  <p className="text-xs sm:text-sm font-bold text-slate-800 max-w-md leading-relaxed">
                                    {m.description}
                                  </p>
                                </div>
                              )
                            ) : (
                              <TrainingVideoThumbnail
                                title={m.title}
                                videoUrl={m.videoUrl}
                                thumbnailUrl={m.thumbnailUrl}
                                category={m.category}
                                durationLabel={m.durationLabel}
                                isCompleted={isDone}
                                badgeText={`#${idx + 1}`}
                                size={step5TrainingVideos.length === 1 ? 'lg' : 'md'}
                                onClick={() => setInlinePlayingVideoId(m.id)}
                              />
                            )}
                          </div>

                          {/* Card Body & Controls */}
                          <div className="p-5 flex-1 flex flex-col justify-between gap-4">
                            <div className="space-y-1.5">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <span className="px-2.5 py-0.5 rounded-lg bg-sky-100 text-sky-800 text-[10px] font-black uppercase">
                                  {m.category || `Video #${idx + 1}`}
                                </span>
                                {isDone ? (
                                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg bg-emerald-600 text-white text-[10px] font-black uppercase">
                                    <CheckCircle2 className="w-3 h-3" /> Watched ✓
                                  </span>
                                ) : isPlayingInline ? (
                                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg bg-indigo-600 text-white text-[10px] font-black uppercase animate-pulse">
                                    Playing Now
                                  </span>
                                ) : null}
                              </div>
                              <h3 className="text-base sm:text-lg font-black text-slate-950 uppercase leading-snug">
                                {m.title}
                              </h3>
                              <p className="text-xs sm:text-sm font-bold text-slate-600 line-clamp-2 leading-relaxed">
                                {m.description}
                              </p>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                              <button
                                type="button"
                                onClick={() => setInlinePlayingVideoId(m.id)}
                                className="btn-3d-primary h-11 px-4 rounded-xl text-white text-xs font-black uppercase flex items-center justify-center gap-1.5 cursor-pointer"
                              >
                                <Play className="w-4 h-4 fill-current" />
                                <span>{isPlayingInline ? 'Restart Video' : isDone ? 'Replay Video' : 'Play Video'}</span>
                              </button>

                              <button
                                type="button"
                                onClick={() => void handleVideoWatch(m.id)}
                                className={cn(
                                  'h-11 px-4 rounded-xl text-xs font-black uppercase flex items-center justify-center gap-1.5 cursor-pointer transition',
                                  isDone
                                    ? 'bg-emerald-600 text-white shadow-sm'
                                    : 'btn-3d-emerald text-white'
                                )}
                              >
                                <CheckSquare className="w-4 h-4" />
                                <span>{isDone ? 'Watched ✓' : 'Mark as Watched'}</span>
                              </button>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  <div
                    className={cn(
                      'bg-violet-50 p-6 rounded-2xl border-2 border-violet-200 space-y-4 transition',
                      !allStep5VideosWatched && 'opacity-50 pointer-events-none'
                    )}
                  >
                    <div className="flex flex-wrap justify-between items-center gap-2">
                      <Label className="text-violet-950 font-black text-sm uppercase">Training Declaration *</Label>
                      <div className="flex flex-wrap gap-2">
                        {['Done', 'Training Complete', 'ट्रेनिंग पूरा हो गया'].map((preset) => (
                          <button
                            key={preset}
                            type="button"
                            onClick={() => form.setValue('trainingDeclaration', preset, { shouldDirty: true })}
                            className="px-3 py-1.5 rounded-xl bg-white hover:bg-violet-100 border-2 border-violet-300 text-xs font-black text-violet-800 transition cursor-pointer"
                          >
                            {preset}
                          </button>
                        ))}
                      </div>
                    </div>
                    <Input
                      {...form.register('trainingDeclaration')}
                      placeholder="शॉर्ट में लिखें (जैसे: Done / Complete / पूरा हो गया)..."
                      className="input-3d-light h-14 text-base font-extrabold rounded-2xl"
                    />
                  </div>

                  <button
                    type="button"
                    onClick={finalizeEnrollment}
                    disabled={isSubmitting || !allStep5VideosWatched}
                    className="btn-3d-emerald w-full py-4 rounded-2xl text-white text-sm font-black uppercase tracking-widest flex items-center justify-center"
                  >
                    {isSubmitting ? <Loader2 className="animate-spin h-6 w-6" /> : 'Complete Training & Open Dashboard'}
                  </button>
                </div>
              )}

              {/* STEP 6: VERIFIED & AUTO-OPEN DASHBOARD */}
              {currentStep === 6 && (
                <div className="text-center space-y-6 animate-in zoom-in-95 duration-500 p-4 sm:p-8">
                  <div className="w-20 h-20 mx-auto rounded-3xl bg-gradient-to-br from-emerald-500 to-teal-600 text-white flex items-center justify-center shadow-xl border-2 border-white">
                    <BadgeCheck className="w-12 h-12" />
                  </div>
                  <div className="space-y-2">
                    <Badge className="bg-emerald-600 text-white border-none uppercase text-xs font-black tracking-widest px-4 py-1">
                      VERIFIED • TRAINING COMPLETED
                    </Badge>
                    <h2 className="text-3xl sm:text-4xl font-black text-slate-950">
                      बधाई हो! आपका अकाउंट वेरीफाई हो गया है
                    </h2>
                    <p className="text-sm sm:text-base font-bold text-slate-600">
                      आप कभी भी Training Center में जाकर सभी ट्रेनिंग वीडियो दोबारा (Replay) देख सकते हैं।
                    </p>
                  </div>
                  <div className="box-3d-emerald rounded-[28px] p-6 max-w-md mx-auto text-left space-y-3">
                    <div className="flex justify-between text-sm">
                      <span className="text-slate-600 font-bold">Partner Name:</span>
                      <span className="font-black text-slate-950 uppercase">
                        {form.getValues('fullName') || liveCandidate?.name || 'Verified Partner'}
                      </span>
                    </div>
                    <div className="flex justify-between text-sm">
                      <span className="text-slate-600 font-bold">Application ID:</span>
                      <span className="font-mono font-black text-emerald-700">{activeApplicationId || workerId}</span>
                    </div>
                    <div className="flex justify-between text-sm">
                      <span className="text-slate-600 font-bold">Worker ID:</span>
                      <span className="font-mono font-black text-sky-700">{workerId}</span>
                    </div>
                    <div className="flex justify-between text-sm">
                      <span className="text-slate-600 font-bold">Status:</span>
                      <span className="font-black text-emerald-700">Verified &amp; Active</span>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center justify-center gap-4 max-w-lg mx-auto">
                    <button
                      type="button"
                      onClick={() => router.push('/candidate/dashboard')}
                      className="btn-3d-primary flex-1 min-w-[200px] py-4 px-6 rounded-2xl text-white text-sm font-black uppercase tracking-wider"
                    >
                      Open My Dashboard
                    </button>
                    <button
                      type="button"
                      onClick={() => router.push('/candidate/training')}
                      className="btn-3d-violet flex-1 min-w-[200px] py-4 px-6 rounded-2xl text-white text-sm font-black uppercase tracking-wider"
                    >
                      Training Center
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}

function FormInput({ label, name, form, type = 'text', placeholder, autoComplete }: any) {
  const errorMessage = form?.formState?.errors?.[name]?.message;
  return (
    <div className="space-y-1.5">
      <Label className="text-xs font-black uppercase tracking-wider text-slate-800 ml-1">{label}</Label>
      <Input
        {...form.register(name)}
        type={type}
        autoComplete={autoComplete}
        placeholder={placeholder}
        className={cn(
          'h-14 input-3d-light text-base font-extrabold tracking-wide rounded-2xl px-4',
          errorMessage && 'ring-2 ring-rose-500'
        )}
      />
      {errorMessage ? (
        <p className="text-xs font-bold text-rose-600 ml-1">{String(errorMessage)}</p>
      ) : null}
    </div>
  );
}

function FormSelect({ label, name, options, form }: any) {
  return (
    <div className="space-y-1.5">
      <Label className="text-xs font-black uppercase tracking-wider text-slate-800 ml-1">{label}</Label>
      <Select value={form.watch(name)} onValueChange={(v) => form.setValue(name, v)}>
        <SelectTrigger className="input-3d-light h-14 text-base font-extrabold rounded-2xl px-4">
          <SelectValue />
        </SelectTrigger>
        <SelectContent className="bg-white text-slate-900 font-bold border-2 border-sky-200 rounded-2xl shadow-xl">
          {options.map((o: any) => (
            <SelectItem key={o} value={o} className="font-bold">
              {o}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}

function DocUp({ label, field, url, uploading, onUp }: any) {
  const inputRef = useRef<HTMLInputElement>(null);
  const isPdf = typeof url === 'string' && url.startsWith('data:application/pdf');
  return (
    <div
      onClick={() => !uploading && inputRef.current?.click()}
      className={cn(
        'p-5 rounded-2xl border-2 border-dashed flex flex-col items-center justify-center text-center gap-2.5 cursor-pointer transition relative overflow-hidden h-40 shadow-sm',
        url
          ? 'bg-emerald-50 border-emerald-400'
          : 'bg-gradient-to-br from-sky-50/80 via-white to-pink-50/80 border-sky-300 hover:border-pink-400 hover:bg-pink-50/60'
      )}
    >
      {url ? (
        <>
          {!isPdf && <Image src={url} alt={label} fill className="object-cover opacity-35" unoptimized />}
          <div className="w-11 h-11 rounded-2xl bg-emerald-600 text-white flex items-center justify-center relative z-10 shadow-md">
            <CheckCircle2 className="w-6 h-6" />
          </div>
          <p className="text-xs font-black text-emerald-950 uppercase relative z-10 px-2 bg-white/85 rounded-lg py-0.5">
            {isPdf ? 'PDF Uploaded ✓' : `${label} ✓`}
          </p>
        </>
      ) : uploading ? (
        <div className="flex flex-col items-center gap-2">
          <Loader2 className="w-8 h-8 animate-spin text-sky-600" />
          <p className="text-xs font-black text-sky-800 uppercase">Uploading...</p>
        </div>
      ) : (
        <>
          <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-sky-100 to-pink-100 text-sky-700 flex items-center justify-center border border-sky-200">
            <Upload className="w-6 h-6" />
          </div>
          <p className="text-xs font-black text-slate-800 uppercase px-2 leading-snug">{label}</p>
          <p className="text-[10px] font-bold text-pink-700">Click to Upload (JPG, PNG, PDF)</p>
        </>
      )}
      <input type="file" ref={inputRef} className="hidden" accept="image/*,.pdf" onChange={(e) => onUp(e, field)} />
    </div>
  );
}

function PayBtn({ icon: Icon, label, active = false, onClick }: any) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        'p-4 rounded-2xl border-2 flex flex-col items-center gap-1.5 transition font-black',
        active
          ? 'bg-sky-100 border-sky-500 text-sky-900 shadow-md'
          : 'bg-white border-slate-200 text-slate-600 hover:border-sky-300'
      )}
    >
      <Icon className="w-6 h-6" />
      <span className="text-xs uppercase">{label}</span>
    </button>
  );
}

function AvailabilityTogglePill({
  hasItem,
  onChange,
}: {
  hasItem: boolean;
  onChange: (value: boolean) => void;
}) {
  return (
    <div className="inline-flex items-center rounded-xl bg-gradient-to-r from-sky-100/90 to-pink-100/90 p-1 border border-sky-200 shadow-sm">
      <button
        type="button"
        onClick={() => onChange(true)}
        className={cn(
          'px-3 py-1 rounded-lg text-[11px] font-black uppercase transition cursor-pointer flex items-center gap-1',
          hasItem
            ? 'bg-gradient-to-r from-sky-500 to-pink-500 text-white shadow-sm'
            : 'text-slate-700 hover:text-slate-950'
        )}
      >
        <Check className="w-3.5 h-3.5" />
        <span>मेरे पास है</span>
      </button>
      <button
        type="button"
        onClick={() => onChange(false)}
        className={cn(
          'px-3 py-1 rounded-lg text-[11px] font-black uppercase transition cursor-pointer flex items-center gap-1',
          !hasItem
            ? 'bg-pink-600 text-white shadow-sm'
            : 'text-slate-700 hover:text-slate-950'
        )}
      >
        <X className="w-3.5 h-3.5" />
        <span>नहीं है</span>
      </button>
    </div>
  );
}

function SkippedInfoNotice({ title, onRestore }: { title: string; onRestore: () => void }) {
  return (
    <div className="p-4 rounded-2xl bg-gradient-to-r from-sky-50 to-pink-50 border-2 border-dashed border-pink-300 flex flex-wrap items-center justify-between gap-3">
      <div className="flex items-center gap-2.5 text-slate-900">
        <Info className="w-5 h-5 text-pink-600 shrink-0" />
        <p className="text-xs sm:text-sm font-black">{title}</p>
      </div>
      <button
        type="button"
        onClick={onRestore}
        className="px-3.5 py-1.5 rounded-xl bg-white hover:bg-pink-50 border-2 border-sky-200 text-sky-900 text-[11px] font-black uppercase cursor-pointer"
      >
        + अभी जोड़ना है
      </button>
    </div>
  );
}

export function ApplyFormClient() {
  return (
    <Suspense>
      <ApplyFormContent />
    </Suspense>
  );
}

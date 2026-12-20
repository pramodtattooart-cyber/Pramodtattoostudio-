import {
  Firestore,
  collection,
  doc,
  getDoc,
  setDoc,
  updateDoc,
  addDoc,
} from 'firebase/firestore';

export type GraphicStylePreset = 'classic_3d' | 'royal_crest' | 'crystal_prism';

export type MedalGraphicKey =
  | 'platinum_star'
  | 'gold_medal'
  | 'silver_medal'
  | 'bronze_medal'
  | 'rising_badge'
  | 'improvement_badge'
  | 'trophy_month'
  | 'trophy_week'
  | 'milestone_diamond'
  | 'quality_shield'
  | 'satisfaction_star'
  | 'consistent_flame'
  | 'rising_star'
  | 'platinum_crown'
  | 'zero_dup_seal'
  | 'best_rate_crown';

export type PerformanceTierKey =
  | 'platinum_star'
  | 'gold_medal'
  | 'silver_medal'
  | 'bronze_medal'
  | 'rising_performer'
  | 'improvement_required';

export interface PerformanceMedalTier {
  key: PerformanceTierKey;
  name: string;
  minScore: number;
  maxScore: number;
  starLevel: number; // 0 to 5
  graphicKey: MedalGraphicKey;
  accentHex: string;
  badgeClass: string;
  description: string;
}

export type SpecialAwardPeriodType = 'lifetime' | 'monthly' | 'weekly';

export interface SpecialAchievementConfig {
  key: string;
  title: string;
  description: string;
  category: 'ranking' | 'milestone' | 'quality' | 'consistency';
  graphicKey: MedalGraphicKey;
  enabled: boolean;
  requiresAdminApproval: boolean;
  periodType: SpecialAwardPeriodType;
  minVerifiedVendors: number;
  minScore?: number;
  minVerificationRate?: number; // percentage 0-100
  minSatisfactionRating?: number; // 1-5
  minActiveWeeks?: number; // active weeks with verified vendors
  requireZeroDuplicates?: boolean;
}

export interface AwardSystemConfig {
  graphicStyle: GraphicStylePreset;
  medalTiers: PerformanceMedalTier[];
  specialAchievements: SpecialAchievementConfig[];
  /** Strictly separated from wallet commission: never auto-pays money unless Admin separately enables & approves a reward. */
  separateRewardEnabled: boolean;
  separateRewardAmounts: Record<string, number>;
  updatedAt?: string;
  updatedBy?: string;
}

export type AwardStatus = 'Active' | 'Pending Review' | 'Revoked';

export interface AgentAwardRecord {
  id: string;
  candidateUid: string;
  candidateName: string;
  candidateId: string;
  awardKind: 'performance_medal' | 'special_achievement';
  awardKey: string;
  title: string;
  medalTierKey?: PerformanceTierKey | '';
  starLevel: number;
  graphicKey: MedalGraphicKey;
  periodKey: string;
  periodLabel: string;
  scoreAtAward: number;
  verifiedVendorsAtAward: number;
  verificationRateAtAward: number;
  reason: string;
  status: AwardStatus;
  source: 'verified_system' | 'admin_approved' | 'admin_manual';
  awardedAt: string;
  acknowledged?: boolean;
  acknowledgedAt?: string;
  reviewedBy?: string;
  reviewedAt?: string;
  revokedReason?: string;
  revokedBy?: string;
  revokedAt?: string;
  rewardPaid?: boolean;
  separateRewardAmount?: number;
}

export interface AwardAuditLog {
  id?: string;
  action: 'GRANTED' | 'APPROVED' | 'REJECTED' | 'REVOKED' | 'CONFIG_UPDATED' | 'BATCH_EVALUATED';
  awardId?: string;
  candidateUid?: string;
  candidateName?: string;
  awardTitle?: string;
  reason: string;
  actorUid: string;
  actorEmail: string;
  details?: string;
  createdAt: string;
}

export interface AgentPerformanceMetrics {
  candidateUid: string;
  candidateName: string;
  candidateId: string;
  referralId: string;
  kycVerified: boolean;
  trainingCompleted: boolean;
  totalVendors: number;
  verifiedVendors: number;
  rejectedVendors: number;
  pendingVendors: number;
  duplicateVendors: number;
  verificationRate: number; // 0-100
  avgSatisfactionRating: number; // 0-5 (0 if no ratings recorded)
  hasExplicitRatings: boolean;
  activeWeeksLast30Days: number;
  monthlyVerifiedVendors: number;
  weeklyVerifiedVendors: number;
  scoreBreakdown: {
    kycScore: number; // 0-20
    trainingScore: number; // 0-15
    verificationRateScore: number; // 0-30
    duplicateIntegrityScore: number; // 0-15
    consistencyScore: number; // 0-10
    satisfactionScore: number; // 0-10
  };
  performanceScore: number; // 0-100 genuine verified score
  currentTier: PerformanceMedalTier;
  starLevel: number;
}

export const DEFAULT_PERFORMANCE_TIERS: PerformanceMedalTier[] = [
  {
    key: 'platinum_star',
    name: 'Platinum Star',
    minScore: 95,
    maxScore: 100,
    starLevel: 5,
    graphicKey: 'platinum_star',
    accentHex: '#0EA5E9',
    badgeClass: 'bg-sky-100 text-sky-900 border-sky-300',
    description: 'Elite verified excellence with 95–100 verified performance score.',
  },
  {
    key: 'gold_medal',
    name: 'Gold Medal',
    minScore: 90,
    maxScore: 94,
    starLevel: 4,
    graphicKey: 'gold_medal',
    accentHex: '#D97706',
    badgeClass: 'bg-amber-100 text-amber-900 border-amber-300',
    description: 'Outstanding verified quality with 90–94 performance score.',
  },
  {
    key: 'silver_medal',
    name: 'Silver Medal',
    minScore: 80,
    maxScore: 89,
    starLevel: 3,
    graphicKey: 'silver_medal',
    accentHex: '#64748B',
    badgeClass: 'bg-slate-200 text-slate-900 border-slate-300',
    description: 'Strong verified vendor onboarding with 80–89 performance score.',
  },
  {
    key: 'bronze_medal',
    name: 'Bronze Medal',
    minScore: 70,
    maxScore: 79,
    starLevel: 2,
    graphicKey: 'bronze_medal',
    accentHex: '#B45309',
    badgeClass: 'bg-orange-100 text-orange-900 border-orange-300',
    description: 'Solid verified progress with 70–79 performance score.',
  },
  {
    key: 'rising_performer',
    name: 'Rising Performer',
    minScore: 60,
    maxScore: 69,
    starLevel: 1,
    graphicKey: 'rising_badge',
    accentHex: '#059669',
    badgeClass: 'bg-emerald-100 text-emerald-900 border-emerald-300',
    description: 'Growing verified contributor with 60–69 performance score.',
  },
  {
    key: 'improvement_required',
    name: 'Improvement Required',
    minScore: 0,
    maxScore: 59,
    starLevel: 0,
    graphicKey: 'improvement_badge',
    accentHex: '#E11D48',
    badgeClass: 'bg-rose-100 text-rose-900 border-rose-300',
    description: 'Below 60 score — complete KYC, training, and clean vendor verifications.',
  },
];

export const DEFAULT_SPECIAL_ACHIEVEMENTS: SpecialAchievementConfig[] = [
  {
    key: 'top_agent_month',
    title: 'Top Agent of the Month',
    description: 'Highest verified monthly performance score and verified vendor quality.',
    category: 'ranking',
    graphicKey: 'trophy_month',
    enabled: true,
    requiresAdminApproval: true,
    periodType: 'monthly',
    minVerifiedVendors: 5,
    minScore: 85,
  },
  {
    key: 'top_agent_week',
    title: 'Top Agent of the Week',
    description: 'Top weekly verified performer across all active JobConnect Pro agents.',
    category: 'ranking',
    graphicKey: 'trophy_week',
    enabled: true,
    requiresAdminApproval: true,
    periodType: 'weekly',
    minVerifiedVendors: 2,
    minScore: 75,
  },
  {
    key: 'verified_vendors_10',
    title: '10 Verified Vendors',
    description: 'Onboarded and verified 10 genuine vendors with quality compliance.',
    category: 'milestone',
    graphicKey: 'milestone_diamond',
    enabled: true,
    requiresAdminApproval: false,
    periodType: 'lifetime',
    minVerifiedVendors: 10,
    minVerificationRate: 70,
  },
  {
    key: 'verified_vendors_50',
    title: '50 Verified Vendors',
    description: 'Reached 50 verified vendors with sustained verification accuracy.',
    category: 'milestone',
    graphicKey: 'milestone_diamond',
    enabled: true,
    requiresAdminApproval: false,
    periodType: 'lifetime',
    minVerifiedVendors: 50,
    minVerificationRate: 75,
  },
  {
    key: 'verified_vendors_100',
    title: '100 Verified Vendors',
    description: 'Century milestone: 100 verified vendors onboarded on JobConnect Pro.',
    category: 'milestone',
    graphicKey: 'milestone_diamond',
    enabled: true,
    requiresAdminApproval: false,
    periodType: 'lifetime',
    minVerifiedVendors: 100,
    minVerificationRate: 80,
  },
  {
    key: 'verified_vendors_500',
    title: '500 Verified Vendors',
    description: 'Master builder milestone: 500 verified vendors with high approval integrity.',
    category: 'milestone',
    graphicKey: 'milestone_diamond',
    enabled: true,
    requiresAdminApproval: true,
    periodType: 'lifetime',
    minVerifiedVendors: 500,
    minVerificationRate: 80,
  },
  {
    key: 'verified_vendors_1000',
    title: '1000 Verified Vendors',
    description: 'Legendary network milestone: 1,000 verified vendors successfully activated.',
    category: 'milestone',
    graphicKey: 'platinum_crown',
    enabled: true,
    requiresAdminApproval: true,
    periodType: 'lifetime',
    minVerifiedVendors: 1000,
    minVerificationRate: 85,
  },
  {
    key: 'quality_champion',
    title: 'Quality Champion',
    description: 'Maintained 92%+ verification rate with zero duplicate submissions.',
    category: 'quality',
    graphicKey: 'quality_shield',
    enabled: true,
    requiresAdminApproval: false,
    periodType: 'monthly',
    minVerifiedVendors: 5,
    minVerificationRate: 92,
    requireZeroDuplicates: true,
  },
  {
    key: 'customer_satisfaction_champion',
    title: 'Customer Satisfaction Champion',
    description: 'Exceptional vendor feedback rating (4.5+/5) and top service quality.',
    category: 'quality',
    graphicKey: 'satisfaction_star',
    enabled: true,
    requiresAdminApproval: true,
    periodType: 'monthly',
    minVerifiedVendors: 5,
    minSatisfactionRating: 4.5,
  },
  {
    key: 'consistent_performer',
    title: 'Consistent Performer',
    description: 'Delivered verified vendor onboarding consistently across 3+ active weeks.',
    category: 'consistency',
    graphicKey: 'consistent_flame',
    enabled: true,
    requiresAdminApproval: false,
    periodType: 'monthly',
    minVerifiedVendors: 3,
    minActiveWeeks: 3,
  },
  {
    key: 'rising_star',
    title: 'Rising Star',
    description: 'Completed KYC & training and achieved 65+ verified performance score.',
    category: 'consistency',
    graphicKey: 'rising_star',
    enabled: true,
    requiresAdminApproval: false,
    periodType: 'lifetime',
    minVerifiedVendors: 3,
    minScore: 65,
  },
  {
    key: 'platinum_performer',
    title: 'Platinum Performer',
    description: 'Achieved elite Platinum Star score (95–100) with verified vendor quality.',
    category: 'quality',
    graphicKey: 'platinum_crown',
    enabled: true,
    requiresAdminApproval: false,
    periodType: 'monthly',
    minVerifiedVendors: 5,
    minScore: 95,
  },
  {
    key: 'zero_duplicate_award',
    title: 'Zero Duplicate Registration Award',
    description: '100% clean, unique vendor registrations with zero duplicate entries.',
    category: 'quality',
    graphicKey: 'zero_dup_seal',
    enabled: true,
    requiresAdminApproval: false,
    periodType: 'monthly',
    minVerifiedVendors: 5,
    requireZeroDuplicates: true,
  },
  {
    key: 'best_verification_rate',
    title: 'Best Verification Success Rate',
    description: 'Achieved 95%+ vendor verification approval success rate.',
    category: 'quality',
    graphicKey: 'best_rate_crown',
    enabled: true,
    requiresAdminApproval: false,
    periodType: 'monthly',
    minVerifiedVendors: 5,
    minVerificationRate: 95,
  },
];

export const DEFAULT_AWARD_CONFIG: AwardSystemConfig = {
  graphicStyle: 'classic_3d',
  medalTiers: DEFAULT_PERFORMANCE_TIERS,
  specialAchievements: DEFAULT_SPECIAL_ACHIEVEMENTS,
  separateRewardEnabled: false,
  separateRewardAmounts: {},
};

export function mergeAwardConfig(raw: any): AwardSystemConfig {
  if (!raw || typeof raw !== 'object') return DEFAULT_AWARD_CONFIG;

  const tiers: PerformanceMedalTier[] =
    Array.isArray(raw.medalTiers) && raw.medalTiers.length >= 6
      ? raw.medalTiers.map((t: any, idx: number) => {
          const fallback = DEFAULT_PERFORMANCE_TIERS[idx] || DEFAULT_PERFORMANCE_TIERS[5];
          return {
            key: t.key || fallback.key,
            name: String(t.name || fallback.name).slice(0, 80),
            minScore: Number.isFinite(Number(t.minScore)) ? Number(t.minScore) : fallback.minScore,
            maxScore: Number.isFinite(Number(t.maxScore)) ? Number(t.maxScore) : fallback.maxScore,
            starLevel: Number.isFinite(Number(t.starLevel))
              ? Math.max(0, Math.min(5, Number(t.starLevel)))
              : fallback.starLevel,
            graphicKey: t.graphicKey || fallback.graphicKey,
            accentHex: t.accentHex || fallback.accentHex,
            badgeClass: t.badgeClass || fallback.badgeClass,
            description: String(t.description || fallback.description).slice(0, 220),
          };
        })
      : DEFAULT_PERFORMANCE_TIERS;

  const rawByKey = new Map<string, any>();
  if (Array.isArray(raw.specialAchievements)) {
    raw.specialAchievements.forEach((item: any) => {
      if (item?.key) rawByKey.set(String(item.key), item);
    });
  }

  const achievements: SpecialAchievementConfig[] = DEFAULT_SPECIAL_ACHIEVEMENTS.map((def) => {
    const saved = rawByKey.get(def.key);
    if (!saved) return def;
    return {
      ...def,
      title: String(saved.title || def.title).slice(0, 100),
      description: String(saved.description || def.description).slice(0, 240),
      graphicKey: saved.graphicKey || def.graphicKey,
      enabled: saved.enabled !== false,
      requiresAdminApproval:
        typeof saved.requiresAdminApproval === 'boolean'
          ? saved.requiresAdminApproval
          : def.requiresAdminApproval,
      minVerifiedVendors: Number.isFinite(Number(saved.minVerifiedVendors))
        ? Math.max(1, Number(saved.minVerifiedVendors))
        : def.minVerifiedVendors,
      minScore:
        saved.minScore !== undefined && Number.isFinite(Number(saved.minScore))
          ? Number(saved.minScore)
          : def.minScore,
      minVerificationRate:
        saved.minVerificationRate !== undefined && Number.isFinite(Number(saved.minVerificationRate))
          ? Number(saved.minVerificationRate)
          : def.minVerificationRate,
      minSatisfactionRating:
        saved.minSatisfactionRating !== undefined &&
        Number.isFinite(Number(saved.minSatisfactionRating))
          ? Number(saved.minSatisfactionRating)
          : def.minSatisfactionRating,
      minActiveWeeks:
        saved.minActiveWeeks !== undefined && Number.isFinite(Number(saved.minActiveWeeks))
          ? Number(saved.minActiveWeeks)
          : def.minActiveWeeks,
      requireZeroDuplicates:
        typeof saved.requireZeroDuplicates === 'boolean'
          ? saved.requireZeroDuplicates
          : def.requireZeroDuplicates,
    };
  });

  const style: GraphicStylePreset =
    raw.graphicStyle === 'royal_crest' || raw.graphicStyle === 'crystal_prism'
      ? raw.graphicStyle
      : 'classic_3d';

  return {
    graphicStyle: style,
    medalTiers: tiers,
    specialAchievements: achievements,
    separateRewardEnabled: raw.separateRewardEnabled === true,
    separateRewardAmounts:
      raw.separateRewardAmounts && typeof raw.separateRewardAmounts === 'object'
        ? raw.separateRewardAmounts
        : {},
    updatedAt: raw.updatedAt,
    updatedBy: raw.updatedBy,
  };
}

export function parseAwardDateMs(value: any): number {
  if (!value) return 0;
  if (typeof value === 'number') return value;
  if (typeof value === 'string') {
    const ms = Date.parse(value);
    return Number.isFinite(ms) ? ms : 0;
  }
  if (typeof value?.toMillis === 'function') return value.toMillis();
  if (typeof value?.seconds === 'number') return value.seconds * 1000;
  return 0;
}

export function getMonthPeriodKey(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

export function getPreviousMonthPeriodKey(date = new Date()): string {
  const d = new Date(date.getFullYear(), date.getMonth() - 1, 1);
  return getMonthPeriodKey(d);
}

export function getMonthPeriodLabel(periodKey: string): string {
  if (periodKey === 'lifetime') return 'Lifetime Milestone';
  const weekMatch = /^(\d{4})-W(\d{2})$/.exec(periodKey);
  if (weekMatch) return `Week ${Number(weekMatch[2])}, ${weekMatch[1]}`;
  const monthMatch = /^(\d{4})-(\d{2})$/.exec(periodKey);
  if (monthMatch) {
    const d = new Date(Number(monthMatch[1]), Number(monthMatch[2]) - 1, 1);
    return d.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });
  }
  return periodKey;
}

export function getIsoWeekPeriodKey(date = new Date()): string {
  const tmp = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const dayNum = tmp.getUTCDay() || 7;
  tmp.setUTCDate(tmp.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(tmp.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil((((tmp.getTime() - yearStart.getTime()) / 86400000) + 1) / 7);
  return `${tmp.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
}

export function sanitizeIdSegment(input: string): string {
  return String(input || '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .slice(0, 48);
}

/** Deterministic ID prevents duplicate awards for the same agent + achievement + period. */
export function buildAwardDocId(uid: string, awardKey: string, periodKey: string): string {
  return `${sanitizeIdSegment(uid)}__${sanitizeIdSegment(awardKey)}__${sanitizeIdSegment(periodKey)}`;
}

export function isVerifiedVendorStatus(status: any): boolean {
  const s = String(status || '').trim().toUpperCase();
  return s === 'VERIFIED' || s === 'APPROVED' || s === 'ACTIVE';
}

export function isRejectedVendorStatus(status: any): boolean {
  const s = String(status || '').trim().toUpperCase();
  return s === 'REJECTED' || s === 'DUPLICATE' || s === 'FLAGGED';
}

export function resolvePerformanceTier(
  score: number,
  config: AwardSystemConfig = DEFAULT_AWARD_CONFIG
): PerformanceMedalTier {
  const clamped = Math.max(0, Math.min(100, Math.round(score)));
  const sorted = [...config.medalTiers].sort((a, b) => b.minScore - a.minScore);
  const match = sorted.find((t) => clamped >= t.minScore && clamped <= t.maxScore);
  if (match) return match;
  const fallbackByMin = sorted.find((t) => clamped >= t.minScore);
  return fallbackByMin || sorted[sorted.length - 1] || DEFAULT_PERFORMANCE_TIERS[5];
}

/**
 * Genuine verified performance calculation (0–100).
 * Never awards high medals purely on raw unverified registration quantity.
 */
export function computeAgentPerformanceMetrics(
  candidate: any,
  vendors: any[],
  config: AwardSystemConfig = DEFAULT_AWARD_CONFIG,
  now = new Date()
): AgentPerformanceMetrics {
  const candidateUid = String(candidate?.uid || candidate?.id || '');
  const candidateName = String(candidate?.name || candidate?.email?.split('@')[0] || 'Agent');
  const candidateId = String(candidate?.candidateId || `AGT-${candidateUid.slice(0, 6).toUpperCase()}`);
  const referralId = String(candidate?.referralId || candidateId);

  const kycVerified =
    candidate?.kycStatus === 'Verified' ||
    candidate?.applicationStatus === 'Verified' ||
    candidate?.status === 'ACTIVE';
  const trainingCompleted = Boolean(candidate?.trainingCompleted || Number(candidate?.trainingProgress || 0) >= 100);

  const list = Array.isArray(vendors) ? vendors : [];
  const totalVendors = list.length;
  let verifiedVendors = 0;
  let rejectedVendors = 0;
  let pendingVendors = 0;
  let duplicateVendors = 0;

  const seenPhones = new Set<string>();
  const seenShops = new Set<string>();
  const activeWeekKeys = new Set<string>();

  const nowMs = now.getTime();
  const thirtyDaysAgoMs = nowMs - 30 * 86400000;
  const currentMonthKey = getMonthPeriodKey(now);
  const currentWeekKey = getIsoWeekPeriodKey(now);

  let monthlyVerifiedVendors = 0;
  let weeklyVerifiedVendors = 0;
  let ratingSum = 0;
  let ratingCount = 0;

  for (const v of list) {
    const isVer = isVerifiedVendorStatus(v?.status);
    const isRej = isRejectedVendorStatus(v?.status);
    if (isVer) verifiedVendors += 1;
    else if (isRej) rejectedVendors += 1;
    else pendingVendors += 1;

    // Duplicate detection on normalized mobile or shop name
    const cleanPhone = String(v?.mobile || v?.phone || '').replace(/\D/g, '').slice(-10);
    const cleanShop = String(v?.shopName || v?.business_name || v?.name || '')
      .trim()
      .toLowerCase()
      .replace(/\s+/g, ' ');

    let isDup = Boolean(v?.isDuplicate || String(v?.status || '').toUpperCase() === 'DUPLICATE');
    if (cleanPhone.length >= 10) {
      if (seenPhones.has(cleanPhone)) isDup = true;
      seenPhones.add(cleanPhone);
    }
    if (cleanShop.length >= 3) {
      if (seenShops.has(cleanShop)) isDup = true;
      seenShops.add(cleanShop);
    }
    if (isDup) duplicateVendors += 1;

    const r = Number(v?.customerSatisfaction ?? v?.satisfactionRating ?? v?.rating ?? 0);
    if (Number.isFinite(r) && r > 0 && r <= 5) {
      ratingSum += r;
      ratingCount += 1;
    }

    const ms = parseAwardDateMs(v?.verifiedAt || v?.createdAt || v?.timestamp || v?.updatedAt);
    if (isVer && ms > 0) {
      const d = new Date(ms);
      if (getMonthPeriodKey(d) === currentMonthKey) monthlyVerifiedVendors += 1;
      if (getIsoWeekPeriodKey(d) === currentWeekKey) weeklyVerifiedVendors += 1;
      if (ms >= thirtyDaysAgoMs) {
        activeWeekKeys.add(getIsoWeekPeriodKey(d));
      }
    }
  }

  const verificationRate = totalVendors > 0 ? Math.round((verifiedVendors / totalVendors) * 100) : 0;
  const hasExplicitRatings = ratingCount > 0;
  const avgSatisfactionRating = hasExplicitRatings
    ? Number((ratingSum / ratingCount).toFixed(2))
    : 0;
  const activeWeeksLast30Days = activeWeekKeys.size;

  // Genuine multi-factor performance score (0-100)
  const kycScore = kycVerified ? 20 : 0;
  const trainingScore = trainingCompleted ? 15 : 0;

  // Verification quality (up to 30 pts)
  const verificationRateScore =
    verifiedVendors > 0 && totalVendors > 0 ? Math.round((verifiedVendors / totalVendors) * 30) : 0;

  // Duplicate-free integrity (up to 15 pts)
  const duplicateIntegrityScore =
    verifiedVendors > 0 && totalVendors > 0
      ? Math.max(0, Math.round(15 * (1 - duplicateVendors / totalVendors)))
      : 0;

  // Consistency across weeks (up to 10 pts)
  const consistencyScore =
    verifiedVendors > 0 ? Math.min(10, activeWeeksLast30Days * 3 + (verifiedVendors >= 3 ? 1 : 0)) : 0;

  // Satisfaction & clean execution (up to 10 pts)
  const satisfactionScore = hasExplicitRatings
    ? Math.min(10, Math.round((avgSatisfactionRating / 5) * 10))
    : verifiedVendors >= 3 && duplicateVendors === 0 && rejectedVendors === 0
      ? Math.min(10, Math.round((verificationRate / 100) * 10))
      : verifiedVendors > 0
        ? Math.min(7, Math.round((verificationRate / 100) * 7))
        : 0;

  let rawScore =
    kycScore +
    trainingScore +
    verificationRateScore +
    duplicateIntegrityScore +
    consistencyScore +
    satisfactionScore;

  // Anti-gaming & quality gates:
  // 1) Zero verified vendors cannot exceed 55 (Improvement Required)
  if (verifiedVendors === 0) {
    rawScore = Math.min(rawScore, 55);
  }
  // 2) Fewer than 3 verified vendors cannot exceed Silver (85) so single lucky entries don't hit Gold/Platinum
  else if (verifiedVendors < 3) {
    rawScore = Math.min(rawScore, 85);
  }
  // 3) Duplicate rate > 20% caps score at 74
  if (totalVendors > 0 && duplicateVendors / totalVendors > 0.2) {
    rawScore = Math.min(rawScore, 74);
  }

  const performanceScore = Math.max(0, Math.min(100, Math.round(rawScore)));
  const currentTier = resolvePerformanceTier(performanceScore, config);

  return {
    candidateUid,
    candidateName,
    candidateId,
    referralId,
    kycVerified,
    trainingCompleted,
    totalVendors,
    verifiedVendors,
    rejectedVendors,
    pendingVendors,
    duplicateVendors,
    verificationRate,
    avgSatisfactionRating,
    hasExplicitRatings,
    activeWeeksLast30Days,
    monthlyVerifiedVendors,
    weeklyVerifiedVendors,
    scoreBreakdown: {
      kycScore,
      trainingScore,
      verificationRateScore,
      duplicateIntegrityScore,
      consistencyScore,
      satisfactionScore,
    },
    performanceScore,
    currentTier,
    starLevel: currentTier.starLevel,
  };
}

export function getNextMedalProgress(
  score: number,
  config: AwardSystemConfig = DEFAULT_AWARD_CONFIG
): {
  currentTier: PerformanceMedalTier;
  nextTier: PerformanceMedalTier | null;
  pointsNeeded: number;
  progressPercent: number;
} {
  const sortedAsc = [...config.medalTiers].sort((a, b) => a.minScore - b.minScore);
  const currentTier = resolvePerformanceTier(score, config);
  const nextTier = sortedAsc.find((t) => t.minScore > currentTier.minScore) || null;

  if (!nextTier) {
    return {
      currentTier,
      nextTier: null,
      pointsNeeded: 0,
      progressPercent: 100,
    };
  }

  const span = Math.max(1, nextTier.minScore - currentTier.minScore);
  const gained = Math.max(0, score - currentTier.minScore);
  const progressPercent = Math.max(0, Math.min(99, Math.round((gained / span) * 100)));
  const pointsNeeded = Math.max(1, nextTier.minScore - score);

  return {
    currentTier,
    nextTier,
    pointsNeeded,
    progressPercent,
  };
}

export function getAchievementProgress(
  achievement: SpecialAchievementConfig,
  metrics: AgentPerformanceMetrics
): { eligible: boolean; progressPercent: number; progressText: string } {
  const vendorRatio = Math.min(1, metrics.verifiedVendors / Math.max(1, achievement.minVerifiedVendors));
  const rateReq = achievement.minVerificationRate ?? 0;
  const rateOk = rateReq === 0 || metrics.verificationRate >= rateReq;
  const scoreReq = achievement.minScore ?? 0;
  const scoreOk = scoreReq === 0 || metrics.performanceScore >= scoreReq;
  const dupOk = !achievement.requireZeroDuplicates || metrics.duplicateVendors === 0;
  const weeksReq = achievement.minActiveWeeks ?? 0;
  const weeksOk = weeksReq === 0 || metrics.activeWeeksLast30Days >= weeksReq;
  const satReq = achievement.minSatisfactionRating ?? 0;
  const satOk = satReq === 0 || (metrics.hasExplicitRatings && metrics.avgSatisfactionRating >= satReq);

  const vendorsOk = metrics.verifiedVendors >= achievement.minVerifiedVendors;
  const eligible = vendorsOk && rateOk && scoreOk && dupOk && weeksOk && satOk;

  if (achievement.category === 'milestone') {
    const pct = Math.min(100, Math.round(vendorRatio * 100));
    return {
      eligible,
      progressPercent: pct,
      progressText: `${Math.min(metrics.verifiedVendors, achievement.minVerifiedVendors)} / ${achievement.minVerifiedVendors} Verified Vendors`,
    };
  }

  const checks: number[] = [vendorRatio];
  if (rateReq > 0) checks.push(Math.min(1, metrics.verificationRate / rateReq));
  if (scoreReq > 0) checks.push(Math.min(1, metrics.performanceScore / scoreReq));
  if (weeksReq > 0) checks.push(Math.min(1, metrics.activeWeeksLast30Days / weeksReq));
  if (satReq > 0) {
    checks.push(metrics.hasExplicitRatings ? Math.min(1, metrics.avgSatisfactionRating / satReq) : 0);
  }
  if (achievement.requireZeroDuplicates) checks.push(metrics.duplicateVendors === 0 && metrics.verifiedVendors > 0 ? 1 : 0);

  const avgPct = Math.round((checks.reduce((s, n) => s + n, 0) / checks.length) * 100);

  if (eligible) {
    return { eligible: true, progressPercent: 100, progressText: 'Verified criteria met' };
  }

  if (!vendorsOk) {
    return {
      eligible: false,
      progressPercent: Math.min(95, avgPct),
      progressText: `Need ${achievement.minVerifiedVendors - metrics.verifiedVendors} more verified vendor(s)`,
    };
  }
  if (!dupOk) {
    return {
      eligible: false,
      progressPercent: Math.min(90, avgPct),
      progressText: `${metrics.duplicateVendors} duplicate entry detected`,
    };
  }
  if (!rateOk) {
    return {
      eligible: false,
      progressPercent: Math.min(95, avgPct),
      progressText: `Verification rate ${metrics.verificationRate}% / ${rateReq}%`,
    };
  }
  if (!scoreOk) {
    return {
      eligible: false,
      progressPercent: Math.min(95, avgPct),
      progressText: `Score ${metrics.performanceScore} / ${scoreReq}`,
    };
  }
  if (!weeksOk) {
    return {
      eligible: false,
      progressPercent: Math.min(95, avgPct),
      progressText: `${metrics.activeWeeksLast30Days} / ${weeksReq} active weeks`,
    };
  }
  return {
    eligible: false,
    progressPercent: Math.min(95, avgPct),
    progressText: metrics.hasExplicitRatings
      ? `Rating ${metrics.avgSatisfactionRating}/5 (Need ${satReq}+)`
      : `Awaiting verified vendor rating (${satReq}+)`,
  };
}

export function getNextAchievementTarget(
  metrics: AgentPerformanceMetrics,
  existingAwards: AgentAwardRecord[],
  config: AwardSystemConfig = DEFAULT_AWARD_CONFIG
): {
  achievement: SpecialAchievementConfig | null;
  progressPercent: number;
  progressText: string;
} {
  const earnedKeys = new Set(
    existingAwards
      .filter((a) => a.status === 'Active' && a.awardKind === 'special_achievement')
      .map((a) => a.awardKey)
  );

  const candidates = config.specialAchievements
    .filter((a) => a.enabled && !earnedKeys.has(a.key))
    .map((achievement) => ({
      achievement,
      ...getAchievementProgress(achievement, metrics),
    }))
    .sort((a, b) => b.progressPercent - a.progressPercent);

  if (candidates.length === 0) {
    return {
      achievement: null,
      progressPercent: 100,
      progressText: 'All active special achievements earned!',
    };
  }

  return {
    achievement: candidates[0].achievement,
    progressPercent: candidates[0].progressPercent,
    progressText: candidates[0].progressText,
  };
}

/**
 * Evaluates all verified performance medals & special awards for an agent.
 * Skips any award whose deterministic doc ID already exists (prevents duplicates & never re-awards revoked periods).
 */
export function buildEligibleNewAwards(
  metrics: AgentPerformanceMetrics,
  existingAwards: AgentAwardRecord[],
  config: AwardSystemConfig = DEFAULT_AWARD_CONFIG,
  options: {
    now?: Date;
    includeRankingAwards?: boolean;
    isTopOfMonth?: boolean;
    isTopOfWeek?: boolean;
    source?: 'verified_system' | 'admin_approved' | 'admin_manual';
  } = {}
): AgentAwardRecord[] {
  const now = options.now || new Date();
  const awardedAt = now.toISOString();
  const monthKey = getMonthPeriodKey(now);
  const weekKey = getIsoWeekPeriodKey(now);
  const existingIds = new Set(existingAwards.map((a) => a.id));
  const results: AgentAwardRecord[] = [];

  // 1. Performance Medal for current month (only for Bronze+ or Rising Performer >= 60 with >= 1 verified vendor)
  const tier = metrics.currentTier;
  if (tier.key !== 'improvement_required' && metrics.verifiedVendors >= 1) {
    const medalId = buildAwardDocId(metrics.candidateUid, `medal_${tier.key}`, monthKey);
    if (!existingIds.has(medalId)) {
      const rewardAmount = config.separateRewardEnabled
        ? Number(config.separateRewardAmounts?.[tier.key] || 0)
        : 0;
      results.push({
        id: medalId,
        candidateUid: metrics.candidateUid,
        candidateName: metrics.candidateName,
        candidateId: metrics.candidateId,
        awardKind: 'performance_medal',
        awardKey: `medal_${tier.key}`,
        title: `${tier.name}`,
        medalTierKey: tier.key,
        starLevel: tier.starLevel,
        graphicKey: tier.graphicKey,
        periodKey: monthKey,
        periodLabel: getMonthPeriodLabel(monthKey),
        scoreAtAward: metrics.performanceScore,
        verifiedVendorsAtAward: metrics.verifiedVendors,
        verificationRateAtAward: metrics.verificationRate,
        reason: `Congratulations! You have achieved the ${tier.name}. Your performance score is ${metrics.performanceScore}/100 with ${metrics.verifiedVendors} verified vendor(s) and ${metrics.verificationRate}% verification accuracy.`,
        status: 'Active',
        source: options.source || 'verified_system',
        awardedAt,
        acknowledged: false,
        rewardPaid: false,
        separateRewardAmount: rewardAmount,
      });
    }
  }

  // 2. Special Achievement Awards
  for (const ach of config.specialAchievements) {
    if (!ach.enabled) continue;

    // Ranking awards require explicit ranking verification
    if (ach.key === 'top_agent_month' && !options.isTopOfMonth) continue;
    if (ach.key === 'top_agent_week' && !options.isTopOfWeek) continue;

    const progress = getAchievementProgress(ach, metrics);
    if (!progress.eligible) continue;

    const periodKey =
      ach.periodType === 'monthly'
        ? monthKey
        : ach.periodType === 'weekly'
          ? weekKey
          : 'lifetime';

    const docId = buildAwardDocId(metrics.candidateUid, ach.key, periodKey);
    if (existingIds.has(docId)) continue;

    const needsReview = ach.requiresAdminApproval && options.source !== 'admin_approved' && options.source !== 'admin_manual';
    const rewardAmount = config.separateRewardEnabled
      ? Number(config.separateRewardAmounts?.[ach.key] || 0)
      : 0;

    results.push({
      id: docId,
      candidateUid: metrics.candidateUid,
      candidateName: metrics.candidateName,
      candidateId: metrics.candidateId,
      awardKind: 'special_achievement',
      awardKey: ach.key,
      title: ach.title,
      medalTierKey: '',
      starLevel: metrics.starLevel,
      graphicKey: ach.graphicKey,
      periodKey,
      periodLabel: getMonthPeriodLabel(periodKey),
      scoreAtAward: metrics.performanceScore,
      verifiedVendorsAtAward: metrics.verifiedVendors,
      verificationRateAtAward: metrics.verificationRate,
      reason: `Congratulations! You have earned "${ach.title}" (${getMonthPeriodLabel(periodKey)}). Verified score: ${metrics.performanceScore}/100 · ${metrics.verifiedVendors} Verified Vendors · ${metrics.verificationRate}% Accuracy.`,
      status: needsReview ? 'Pending Review' : 'Active',
      source: options.source || 'verified_system',
      awardedAt,
      acknowledged: false,
      rewardPaid: false,
      separateRewardAmount: rewardAmount,
    });
  }

  return results;
}

/**
 * Persists newly earned verified awards with deterministic duplicate protection.
 * Creates an in-app notification for each newly Active award.
 * Never touches walletBalance or commission ledgers.
 */
export async function persistVerifiedAwards(
  db: Firestore,
  newAwards: AgentAwardRecord[],
  options?: { actorUid?: string; actorEmail?: string; writeAuditLog?: boolean }
): Promise<AgentAwardRecord[]> {
  const created: AgentAwardRecord[] = [];

  for (const award of newAwards) {
    const awardRef = doc(db, 'agent_awards', award.id);
    const existingSnap = await getDoc(awardRef);
    if (existingSnap.exists()) continue; // strict duplicate prevention

    const payload: Record<string, any> = {
      id: award.id,
      candidateUid: award.candidateUid,
      candidateName: award.candidateName,
      candidateId: award.candidateId,
      awardKind: award.awardKind,
      awardKey: award.awardKey,
      title: award.title,
      medalTierKey: award.medalTierKey || '',
      starLevel: award.starLevel,
      graphicKey: award.graphicKey,
      periodKey: award.periodKey,
      periodLabel: award.periodLabel,
      scoreAtAward: award.scoreAtAward,
      verifiedVendorsAtAward: award.verifiedVendorsAtAward,
      verificationRateAtAward: award.verificationRateAtAward,
      reason: award.reason,
      status: award.status,
      source: award.source,
      awardedAt: award.awardedAt,
      acknowledged: false,
      rewardPaid: false,
      separateRewardAmount: Number(award.separateRewardAmount || 0),
    };

    await setDoc(awardRef, payload);
    created.push(award);

    // Create in-app notification when Active
    if (award.status === 'Active') {
      const notifId = `award_${award.id}`.slice(0, 128);
      await setDoc(
        doc(db, 'notifications', notifId),
        {
          userId: award.candidateUid,
          title: `New Award Earned: ${award.title}`,
          description: award.reason,
          type: 'award',
          awardId: award.id,
          medalName: award.title,
          unread: true,
          read: false,
          createdAt: award.awardedAt,
        },
        { merge: true }
      ).catch(() => {});
    }

    if (options?.writeAuditLog && options.actorUid) {
      await addDoc(collection(db, 'award_audit_logs'), {
        action: 'GRANTED',
        awardId: award.id,
        candidateUid: award.candidateUid,
        candidateName: award.candidateName,
        awardTitle: award.title,
        reason: award.reason,
        actorUid: options.actorUid,
        actorEmail: options.actorEmail || 'admin',
        details: `Period: ${award.periodLabel} · Score: ${award.scoreAtAward}/100 · Status: ${award.status}`,
        createdAt: new Date().toISOString(),
      }).catch(() => {});
    }
  }

  return created;
}

export async function acknowledgeAwardPopup(db: Firestore, awardId: string): Promise<void> {
  await updateDoc(doc(db, 'agent_awards', awardId), {
    acknowledged: true,
    acknowledgedAt: new Date().toISOString(),
  });
}

export async function approvePendingAward(
  db: Firestore,
  award: AgentAwardRecord,
  adminUid: string,
  adminEmail: string
): Promise<void> {
  const nowIso = new Date().toISOString();
  await updateDoc(doc(db, 'agent_awards', award.id), {
    status: 'Active',
    source: 'admin_approved',
    reviewedBy: adminEmail,
    reviewedAt: nowIso,
    acknowledged: false,
  });

  const notifId = `award_${award.id}`.slice(0, 128);
  await setDoc(
    doc(db, 'notifications', notifId),
    {
      userId: award.candidateUid,
      title: `Award Approved: ${award.title}`,
      description: award.reason,
      type: 'award',
      awardId: award.id,
      medalName: award.title,
      unread: true,
      read: false,
      createdAt: nowIso,
    },
    { merge: true }
  ).catch(() => {});

  await addDoc(collection(db, 'award_audit_logs'), {
    action: 'APPROVED',
    awardId: award.id,
    candidateUid: award.candidateUid,
    candidateName: award.candidateName,
    awardTitle: award.title,
    reason: `Admin approved special achievement "${award.title}" after verifying backend criteria.`,
    actorUid: adminUid,
    actorEmail: adminEmail,
    details: `Score at award: ${award.scoreAtAward}/100 · Period: ${award.periodLabel}`,
    createdAt: nowIso,
  });
}

export async function revokeAwardWithAudit(
  db: Firestore,
  award: AgentAwardRecord,
  mandatoryReason: string,
  adminUid: string,
  adminEmail: string
): Promise<void> {
  const cleanReason = mandatoryReason.trim();
  if (cleanReason.length < 5) {
    throw new Error('A mandatory revocation reason (at least 5 characters) is required.');
  }

  const nowIso = new Date().toISOString();
  await updateDoc(doc(db, 'agent_awards', award.id), {
    status: 'Revoked',
    revokedReason: cleanReason,
    revokedBy: adminEmail,
    revokedAt: nowIso,
    acknowledged: true,
  });

  await addDoc(collection(db, 'award_audit_logs'), {
    action: 'REVOKED',
    awardId: award.id,
    candidateUid: award.candidateUid,
    candidateName: award.candidateName,
    awardTitle: award.title,
    reason: cleanReason,
    actorUid: adminUid,
    actorEmail: adminEmail,
    details: `Revoked ${award.awardKind} (${award.periodLabel}) · Original Score: ${award.scoreAtAward}/100`,
    createdAt: nowIso,
  });

  const notifId = `revoke_${award.id}`.slice(0, 128);
  await setDoc(
    doc(db, 'notifications', notifId),
    {
      userId: award.candidateUid,
      title: `Award Review Update: ${award.title}`,
      description: `Admin updated the status of "${award.title}" (${award.periodLabel}) to Revoked. Reason: ${cleanReason}`,
      type: 'verification',
      awardId: award.id,
      unread: true,
      read: false,
      createdAt: nowIso,
    },
    { merge: true }
  ).catch(() => {});
}

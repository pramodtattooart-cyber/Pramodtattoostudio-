import {
  Firestore,
  collection,
  doc,
  setDoc,
  addDoc,
} from 'firebase/firestore';

export type PolicyAudience =
  | 'public'
  | 'candidate'
  | 'agent'
  | 'worker'
  | 'employer';

export type PolicyStatus = 'Draft' | 'Published' | 'Unpublished';

export interface LegalPolicyRecord {
  id: string;
  slug: string;
  title: string;
  hindiTitle?: string;
  category: 'core' | 'financial' | 'role' | 'compliance';
  summary: string;
  contentHtml: string;
  draftContentHtml?: string;
  status: PolicyStatus;
  version: number;
  effectiveDate: string; // YYYY-MM-DD
  lastUpdatedAt: string; // ISO
  publishedAt?: string; // ISO
  updatedBy?: string;
  audiences: PolicyAudience[];
  showInFooter: boolean;
  requireOnRegistration: boolean;
  requireOnPaidService: boolean;
  displayOrder: number;
  isBuiltIn?: boolean;
}

export interface PolicyVersionRecord {
  id?: string;
  policyId: string;
  version: number;
  title: string;
  contentHtml: string;
  effectiveDate: string;
  publishedAt: string;
  publishedBy: string;
  changeNote?: string;
}

export interface PolicyAcceptanceRecord {
  id?: string;
  userId: string;
  userEmail?: string;
  userName?: string;
  userRole: string;
  policyId: string;
  policySlug: string;
  policyTitle: string;
  policyVersion: number;
  context: 'registration' | 'paid_service' | 'dashboard_consent';
  acceptedAt: string;
}

export const BUILT_IN_POLICIES: LegalPolicyRecord[] = [
  {
    id: 'terms',
    slug: 'terms',
    title: 'Terms & Conditions',
    hindiTitle: 'नियम एवं शर्तें',
    category: 'core',
    summary: 'Master platform usage terms, account responsibilities, and compliance rules.',
    contentHtml:
      '<h2>1. Platform Acceptance</h2><p>By accessing or registering on Dukaango Job Hub / JobConnect Pro, you agree to provide accurate identity, contact, and KYC details.</p><h2>2. Authorized Use</h2><p>Users, candidates, agents, workers, and employers must use platform tools honestly without duplicate registrations, false vendor entries, or unauthorized scraping.</p><h2>3. Account Suspension</h2><p>Administrators reserve the right to suspend accounts involved in fraud, policy violations, or falsified verification submissions.</p>',
    status: 'Published',
    version: 1,
    effectiveDate: '2026-01-01',
    lastUpdatedAt: '2026-01-01T00:00:00.000Z',
    publishedAt: '2026-01-01T00:00:00.000Z',
    audiences: ['public', 'candidate', 'agent', 'worker', 'employer'],
    showInFooter: true,
    requireOnRegistration: true,
    requireOnPaidService: false,
    displayOrder: 1,
    isBuiltIn: true,
  },
  {
    id: 'privacy',
    slug: 'privacy',
    title: 'Privacy Policy',
    hindiTitle: 'प्राइवेसी पॉलिसी',
    category: 'core',
    summary: 'How user identity, KYC documents, and activity data are protected.',
    contentHtml:
      '<h2>1. Data Collected</h2><p>We collect only necessary profile information, mobile/email verification status, KYC documents, and bank/UPI payout details needed to operate your account.</p><h2>2. Security & Access Control</h2><p>All records are stored securely with strict role-based isolation. Private candidate, worker, and KYC data is never published publicly.</p><h2>3. User Rights</h2><p>You may review your profile and submit correction or support requests anytime via the Help Center.</p>',
    status: 'Published',
    version: 1,
    effectiveDate: '2026-01-01',
    lastUpdatedAt: '2026-01-01T00:00:00.000Z',
    publishedAt: '2026-01-01T00:00:00.000Z',
    audiences: ['public', 'candidate', 'agent', 'worker', 'employer'],
    showInFooter: true,
    requireOnRegistration: true,
    requireOnPaidService: false,
    displayOrder: 2,
    isBuiltIn: true,
  },
  {
    id: 'refund',
    slug: 'refund',
    title: 'Refund Policy',
    hindiTitle: 'रिफंड पॉलिसी',
    category: 'financial',
    summary: 'Eligibility, timeline, and verification rules for payment refunds.',
    contentHtml:
      '<h2>1. Eligible Refunds</h2><p>Duplicate payments or debited failed transactions with a valid UTR/Reference ID are eligible for refund verification.</p><h2>2. Processing Timeline</h2><p>Approved refunds are processed within 5–7 business days to the original payment source after Admin verification.</p><h2>3. Non-Refundable Services</h2><p>Completed training enrollments or already activated subscription periods are non-refundable unless approved by Administration.</p>',
    status: 'Published',
    version: 1,
    effectiveDate: '2026-01-01',
    lastUpdatedAt: '2026-01-01T00:00:00.000Z',
    publishedAt: '2026-01-01T00:00:00.000Z',
    audiences: ['public', 'candidate', 'agent', 'worker', 'employer'],
    showInFooter: true,
    requireOnRegistration: false,
    requireOnPaidService: true,
    displayOrder: 3,
    isBuiltIn: true,
  },
  {
    id: 'return',
    slug: 'return',
    title: 'Return Policy',
    hindiTitle: 'रिटर्न पॉलिसी',
    category: 'financial',
    summary: 'Return and replacement terms for any physical onboarding kits or partner materials.',
    contentHtml:
      '<h2>1. Scope of Returns</h2><p>Digital services, training portals, and ID card activations are non-returnable once delivered.</p><h2>2. Physical Materials</h2><p>If any damaged physical kit or badge is supplied by an authorized partner, report it within 48 hours via the Help Center with photo evidence.</p>',
    status: 'Published',
    version: 1,
    effectiveDate: '2026-01-01',
    lastUpdatedAt: '2026-01-01T00:00:00.000Z',
    publishedAt: '2026-01-01T00:00:00.000Z',
    audiences: ['public', 'candidate', 'agent', 'worker'],
    showInFooter: true,
    requireOnRegistration: false,
    requireOnPaidService: false,
    displayOrder: 4,
    isBuiltIn: true,
  },
  {
    id: 'cancellation',
    slug: 'cancellation',
    title: 'Cancellation Policy',
    hindiTitle: 'कैंसिलेशन पॉलिसी',
    category: 'financial',
    summary: 'Rules for cancelling job applications, training bookings, or active plans.',
    contentHtml:
      '<h2>1. Application Cancellation</h2><p>Candidates may request withdrawal of a pending job application before final onboarding approval.</p><h2>2. Plan & Booking Cancellation</h2><p>Subscription renewals may be cancelled before the next billing cycle. Active paid cycles remain valid until expiry.</p>',
    status: 'Published',
    version: 1,
    effectiveDate: '2026-01-01',
    lastUpdatedAt: '2026-01-01T00:00:00.000Z',
    publishedAt: '2026-01-01T00:00:00.000Z',
    audiences: ['public', 'candidate', 'agent', 'worker', 'employer'],
    showInFooter: true,
    requireOnRegistration: false,
    requireOnPaidService: true,
    displayOrder: 5,
    isBuiltIn: true,
  },
  {
    id: 'agent-commission',
    slug: 'agent-commission',
    title: 'Agent Commission Policy',
    hindiTitle: 'एजेंट कमीशन पॉलिसी',
    category: 'financial',
    summary: 'Verified vendor & referral commission calculation, approval, and anti-fraud rules.',
    contentHtml:
      '<h2>1. Verified Commission Eligibility</h2><p>Commissions are credited only for genuine, unique, and verified vendor or candidate referrals that satisfy all platform verification requirements.</p><h2>2. Duplicate & Fraud Prevention</h2><p>Duplicate phone numbers, fake business entries, or self-referrals are automatically disqualified and may result in commission hold or forfeiture.</p><h2>3. Separation from Medals</h2><p>Performance medals and trophies recognize verified excellence and remain strictly separate from wallet commission payouts unless separately configured by Admin.</p>',
    status: 'Published',
    version: 1,
    effectiveDate: '2026-01-01',
    lastUpdatedAt: '2026-01-01T00:00:00.000Z',
    publishedAt: '2026-01-01T00:00:00.000Z',
    audiences: ['public', 'agent', 'worker'],
    showInFooter: true,
    requireOnRegistration: false,
    requireOnPaidService: false,
    displayOrder: 6,
    isBuiltIn: true,
  },
  {
    id: 'training-fee',
    slug: 'training-fee',
    title: 'Training Fee Policy',
    hindiTitle: 'ट्रेनिंग फीस पॉलिसी',
    category: 'financial',
    summary: 'Transparent rules governing optional or role-specific training fee payments.',
    contentHtml:
      '<h2>1. Official Payment Channels Only</h2><p>Any applicable training or onboarding fee must be paid exclusively through the verified in-app payment checkout or official Admin UPI listed on the platform.</p><h2>2. Receipt & Verification</h2><p>Every payment generates a tracked transaction ledger entry and unlocks assigned training modules upon verification.</p>',
    status: 'Published',
    version: 1,
    effectiveDate: '2026-01-01',
    lastUpdatedAt: '2026-01-01T00:00:00.000Z',
    publishedAt: '2026-01-01T00:00:00.000Z',
    audiences: ['public', 'candidate', 'agent', 'worker'],
    showInFooter: true,
    requireOnRegistration: false,
    requireOnPaidService: true,
    displayOrder: 7,
    isBuiltIn: true,
  },
  {
    id: 'candidate',
    slug: 'candidate',
    title: 'Candidate Policy',
    hindiTitle: 'कैंडिडेट पॉलिसी',
    category: 'role',
    summary: 'Guidelines for job applicants covering profile accuracy, KYC, and interviews.',
    contentHtml:
      '<h2>1. Genuine Application Information</h2><p>Candidates must submit true personal, educational, experience, and KYC details during application.</p><h2>2. Verification & Training</h2><p>Completing profile verification and assigned training modules improves job placement eligibility and dashboard access.</p>',
    status: 'Published',
    version: 1,
    effectiveDate: '2026-01-01',
    lastUpdatedAt: '2026-01-01T00:00:00.000Z',
    publishedAt: '2026-01-01T00:00:00.000Z',
    audiences: ['public', 'candidate'],
    showInFooter: true,
    requireOnRegistration: false,
    requireOnPaidService: false,
    displayOrder: 8,
    isBuiltIn: true,
  },
  {
    id: 'employer',
    slug: 'employer',
    title: 'Employer Policy',
    hindiTitle: 'एम्प्लॉयर पॉलिसी',
    category: 'role',
    summary: 'Standards for partner employers posting job openings and reviewing applicants.',
    contentHtml:
      '<h2>1. Authentic Job Postings</h2><p>Employers must publish accurate job descriptions, transparent compensation ranges, and genuine work locations.</p><h2>2. Fair Hiring Conduct</h2><p>Candidate personal data accessed during hiring must be kept strictly confidential and used solely for recruitment evaluation.</p>',
    status: 'Published',
    version: 1,
    effectiveDate: '2026-01-01',
    lastUpdatedAt: '2026-01-01T00:00:00.000Z',
    publishedAt: '2026-01-01T00:00:00.000Z',
    audiences: ['public', 'employer'],
    showInFooter: true,
    requireOnRegistration: false,
    requireOnPaidService: false,
    displayOrder: 9,
    isBuiltIn: true,
  },
  {
    id: 'worker',
    slug: 'worker',
    title: 'Worker Policy',
    hindiTitle: 'वर्कर पॉलिसी',
    category: 'role',
    summary: 'Code of conduct, ID card usage, and field ethics for active workers and field agents.',
    contentHtml:
      '<h2>1. Professional Conduct</h2><p>Active workers and field agents must represent Dukaango Job Hub / JobConnect Pro respectfully when onboarding vendors or guiding candidates.</p><h2>2. Official ID Card Usage</h2><p>Digital Professional ID cards are issued exclusively to the named worker and may not be transferred or altered fraudulently.</p>',
    status: 'Published',
    version: 1,
    effectiveDate: '2026-01-01',
    lastUpdatedAt: '2026-01-01T00:00:00.000Z',
    publishedAt: '2026-01-01T00:00:00.000Z',
    audiences: ['public', 'worker', 'agent'],
    showInFooter: true,
    requireOnRegistration: false,
    requireOnPaidService: false,
    displayOrder: 10,
    isBuiltIn: true,
  },
  {
    id: 'payment-withdrawal',
    slug: 'payment-withdrawal',
    title: 'Payment & Withdrawal Policy',
    hindiTitle: 'पेमेंट एवं विड्रॉल पॉलिसी',
    category: 'financial',
    summary: 'Wallet balance rules, bank/UPI verification, minimum payout thresholds, and settlement times.',
    contentHtml:
      '<h2>1. Verified Bank / UPI Account</h2><p>Withdrawals require a verified bank account or UPI ID matching the registered agent/worker profile.</p><h2>2. Settlement Window</h2><p>Eligible withdrawal requests meeting the configured minimum payout limit are reviewed and settled by Admin within standard banking hours.</p>',
    status: 'Published',
    version: 1,
    effectiveDate: '2026-01-01',
    lastUpdatedAt: '2026-01-01T00:00:00.000Z',
    publishedAt: '2026-01-01T00:00:00.000Z',
    audiences: ['public', 'candidate', 'agent', 'worker'],
    showInFooter: true,
    requireOnRegistration: false,
    requireOnPaidService: false,
    displayOrder: 11,
    isBuiltIn: true,
  },
  {
    id: 'grievance',
    slug: 'grievance',
    title: 'Grievance Policy',
    hindiTitle: 'शिकायत निवारण पॉलिसी',
    category: 'compliance',
    summary: 'Official escalation and grievance redressal procedure for all platform users.',
    contentHtml:
      '<h2>1. Raising a Grievance</h2><p>Users may submit formal complaints regarding payments, verifications, account access, or conduct through the in-app Help Center or official support email.</p><h2>2. Resolution SLA</h2><p>All grievances are acknowledged within 24–48 business hours and tracked to documented resolution by the Grievance Officer.</p>',
    status: 'Published',
    version: 1,
    effectiveDate: '2026-01-01',
    lastUpdatedAt: '2026-01-01T00:00:00.000Z',
    publishedAt: '2026-01-01T00:00:00.000Z',
    audiences: ['public', 'candidate', 'agent', 'worker', 'employer'],
    showInFooter: true,
    requireOnRegistration: false,
    requireOnPaidService: false,
    displayOrder: 12,
    isBuiltIn: true,
  },
];

export function slugifyPolicyKey(input: string): string {
  return String(input || '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
}

/**
 * Safely sanitizes policy rich-text HTML: strips scripts, iframes, styles, and event handlers,
 * keeping only clean structural typography tags.
 */
export function sanitizePolicyHtml(rawHtml: string): string {
  if (!rawHtml) return '';
  let clean = String(rawHtml)
    .replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, '')
    .replace(/<style[\s\S]*?>[\s\S]*?<\/style>/gi, '')
    .replace(/<(iframe|object|embed|form|input|button|meta|link)[^>]*>[\s\S]*?<\/\1>/gi, '')
    .replace(/<(iframe|object|embed|form|input|button|meta|link)[^>]*\/?>/gi, '');

  // Strip event handlers & javascript: URIs
  clean = clean
    .replace(/\son[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/javascript\s*:/gi, '');

  // Only allow safe tags (strip attributes except clean href on <a>)
  const allowedTags = new Set([
    'h1',
    'h2',
    'h3',
    'h4',
    'p',
    'br',
    'strong',
    'b',
    'em',
    'i',
    'u',
    'ul',
    'ol',
    'li',
    'blockquote',
    'hr',
    'div',
    'span',
  ]);

  clean = clean.replace(/<\/?([a-zA-Z0-9]+)([^>]*)>/g, (match, tagName) => {
    const lower = String(tagName).toLowerCase();
    if (!allowedTags.has(lower)) return '';
    if (match.startsWith('</')) return `</${lower}>`;
    if (lower === 'br' || lower === 'hr') return `<${lower} />`;
    return `<${lower}>`;
  });

  return clean.trim();
}

export function htmlToPlainText(html: string): string {
  return String(html || '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|li|h1|h2|h3|h4|blockquote)>/gi, '\n\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&nbsp;/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function mergeLegalPolicies(firestoreDocs: any[] | null | undefined): LegalPolicyRecord[] {
  const byId = new Map<string, LegalPolicyRecord>();
  BUILT_IN_POLICIES.forEach((p) => byId.set(p.id, p));

  (firestoreDocs || []).forEach((raw: any) => {
    if (!raw) return;
    const id = String(raw.id || raw.slug || '').trim();
    if (!id) return;
    const base = byId.get(id);
    byId.set(id, {
      id,
      slug: String(raw.slug || base?.slug || id),
      title: String(raw.title || base?.title || id),
      hindiTitle: raw.hindiTitle ?? base?.hindiTitle ?? '',
      category: raw.category || base?.category || 'compliance',
      summary: String(raw.summary ?? base?.summary ?? ''),
      contentHtml: String(raw.contentHtml ?? base?.contentHtml ?? ''),
      draftContentHtml: raw.draftContentHtml !== undefined ? String(raw.draftContentHtml) : undefined,
      status:
        raw.status === 'Draft' || raw.status === 'Unpublished' || raw.status === 'Published'
          ? raw.status
          : base?.status || 'Draft',
      version: Number.isFinite(Number(raw.version)) ? Math.max(1, Number(raw.version)) : base?.version || 1,
      effectiveDate: String(raw.effectiveDate || base?.effectiveDate || '2026-01-01'),
      lastUpdatedAt: String(raw.lastUpdatedAt || raw.updatedAt || base?.lastUpdatedAt || new Date().toISOString()),
      publishedAt: raw.publishedAt || base?.publishedAt,
      updatedBy: raw.updatedBy || base?.updatedBy,
      audiences:
        Array.isArray(raw.audiences) && raw.audiences.length > 0
          ? raw.audiences
          : base?.audiences || ['public'],
      showInFooter: raw.showInFooter !== false,
      requireOnRegistration: Boolean(
        raw.requireOnRegistration ?? base?.requireOnRegistration ?? false
      ),
      requireOnPaidService: Boolean(
        raw.requireOnPaidService ?? base?.requireOnPaidService ?? false
      ),
      displayOrder: Number.isFinite(Number(raw.displayOrder))
        ? Number(raw.displayOrder)
        : base?.displayOrder ?? 99,
      isBuiltIn: Boolean(base?.isBuiltIn),
    });
  });

  return Array.from(byId.values()).sort((a, b) => a.displayOrder - b.displayOrder);
}

/**
 * Publishes a policy, archives an immutable version snapshot, and syncs legacy site_settings/policies
 * for terms/privacy/return so every existing route updates automatically.
 */
export async function publishLegalPolicy(
  db: Firestore,
  policy: LegalPolicyRecord,
  adminEmail: string,
  changeNote?: string
): Promise<LegalPolicyRecord> {
  const nowIso = new Date().toISOString();
  const safeHtml = sanitizePolicyHtml(policy.draftContentHtml ?? policy.contentHtml);
  const nextVersion = policy.publishedAt ? Number(policy.version || 1) + 1 : Math.max(1, Number(policy.version || 1));

  const publishedRecord: LegalPolicyRecord = {
    ...policy,
    contentHtml: safeHtml,
    draftContentHtml: safeHtml,
    status: 'Published',
    version: nextVersion,
    lastUpdatedAt: nowIso,
    publishedAt: nowIso,
    updatedBy: adminEmail,
  };

  await setDoc(doc(db, 'legal_policies', policy.id), publishedRecord, { merge: true });

  // Immutable version history snapshot
  const versionDocId = `v${nextVersion}_${Date.now()}`;
  const versionPayload: PolicyVersionRecord = {
    policyId: policy.id,
    version: nextVersion,
    title: publishedRecord.title,
    contentHtml: safeHtml,
    effectiveDate: publishedRecord.effectiveDate,
    publishedAt: nowIso,
    publishedBy: adminEmail,
    changeNote: (changeNote || `Published v${nextVersion}`).slice(0, 300),
  };
  await setDoc(doc(db, 'legal_policies', policy.id, 'versions', versionDocId), versionPayload);

  // Keep legacy site_settings/policies in sync for /terms, /privacy, /returns backward compatibility
  if (policy.id === 'terms' || policy.id === 'privacy' || policy.id === 'return' || policy.id === 'refund') {
    const fieldName =
      policy.id === 'terms' ? 'terms' : policy.id === 'privacy' ? 'privacy' : 'returns';
    await setDoc(
      doc(db, 'site_settings', 'policies'),
      {
        [fieldName]: htmlToPlainText(safeHtml),
        updatedAt: nowIso,
        updatedBy: adminEmail,
      },
      { merge: true }
    ).catch(() => {});
  }

  return publishedRecord;
}

export async function saveLegalPolicyDraft(
  db: Firestore,
  policy: LegalPolicyRecord,
  adminEmail: string
): Promise<LegalPolicyRecord> {
  const nowIso = new Date().toISOString();
  const safeDraft = sanitizePolicyHtml(policy.draftContentHtml ?? policy.contentHtml);
  const updated: LegalPolicyRecord = {
    ...policy,
    draftContentHtml: safeDraft,
    lastUpdatedAt: nowIso,
    updatedBy: adminEmail,
  };
  await setDoc(doc(db, 'legal_policies', policy.id), updated, { merge: true });
  return updated;
}

export async function unpublishLegalPolicy(
  db: Firestore,
  policy: LegalPolicyRecord,
  adminEmail: string
): Promise<LegalPolicyRecord> {
  const nowIso = new Date().toISOString();
  const updated: LegalPolicyRecord = {
    ...policy,
    status: 'Unpublished',
    lastUpdatedAt: nowIso,
    updatedBy: adminEmail,
  };
  await setDoc(doc(db, 'legal_policies', policy.id), updated, { merge: true });
  return updated;
}

/**
 * Records immutable user consent acceptance for one or more policies.
 */
export async function recordPolicyAcceptances(
  db: Firestore,
  params: {
    userId: string;
    userEmail?: string;
    userName?: string;
    userRole: string;
    policies: LegalPolicyRecord[];
    context: 'registration' | 'paid_service' | 'dashboard_consent';
  }
): Promise<void> {
  const acceptedAt = new Date().toISOString();
  for (const policy of params.policies) {
    await addDoc(collection(db, 'policy_acceptances'), {
      userId: params.userId,
      userEmail: params.userEmail || '',
      userName: params.userName || '',
      userRole: params.userRole || 'candidate',
      policyId: policy.id,
      policySlug: policy.slug,
      policyTitle: policy.title,
      policyVersion: Number(policy.version || 1),
      context: params.context,
      acceptedAt,
    });
  }
}

export function getPolicyPublicHref(policy: Pick<LegalPolicyRecord, 'id' | 'slug'>): string {
  if (policy.slug === 'terms') return '/terms';
  if (policy.slug === 'privacy') return '/privacy';
  if (policy.slug === 'return') return '/returns';
  return `/policies/${policy.slug}`;
}

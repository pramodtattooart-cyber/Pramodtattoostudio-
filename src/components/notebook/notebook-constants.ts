import type { NotebookClientStatus, VerificationState } from '@/types/notebook';

export interface StatusVisualConfig {
  value: NotebookClientStatus;
  label: string;
  hindiLabel: string;
  badgeClass: string;
  dotClass: string;
  showTick?: boolean;
}

export const CLIENT_STATUS_CONFIG: Record<NotebookClientStatus, StatusVisualConfig> = {
  NEW: {
    value: 'NEW',
    label: 'NEW',
    hindiLabel: 'नया क्लाइंट',
    badgeClass: 'bg-slate-600 text-white border-slate-700 shadow-sm',
    dotClass: 'bg-slate-400',
  },
  INTERESTED: {
    value: 'INTERESTED',
    label: 'INTERESTED',
    hindiLabel: 'रुचि है',
    badgeClass: 'bg-blue-600 text-white border-blue-700 shadow-sm',
    dotClass: 'bg-blue-400',
  },
  PROCESSING: {
    value: 'PROCESSING',
    label: 'PROCESSING',
    hindiLabel: 'प्रोसेसिंग',
    badgeClass: 'bg-amber-400 text-slate-950 border-amber-500 shadow-sm',
    dotClass: 'bg-amber-400',
  },
  ACTIVE: {
    value: 'ACTIVE',
    label: 'ACTIVE',
    hindiLabel: 'एक्टिव',
    badgeClass: 'bg-emerald-600 text-white border-emerald-700 shadow-sm',
    dotClass: 'bg-emerald-400',
    showTick: true,
  },
  NOT_INTERESTED: {
    value: 'NOT_INTERESTED',
    label: 'NOT INTERESTED',
    hindiLabel: 'रुचि नहीं',
    badgeClass: 'bg-red-500 text-white border-red-600 shadow-sm',
    dotClass: 'bg-red-400',
  },
  FOLLOW_UP: {
    value: 'FOLLOW_UP',
    label: 'FOLLOW-UP',
    hindiLabel: 'फॉलो-अप',
    badgeClass: 'bg-purple-600 text-white border-purple-700 shadow-sm',
    dotClass: 'bg-purple-400',
  },
  ON_HOLD: {
    value: 'ON_HOLD',
    label: 'ON HOLD',
    hindiLabel: 'होल्ड पर',
    badgeClass: 'bg-orange-500 text-white border-orange-600 shadow-sm',
    dotClass: 'bg-orange-400',
  },
  REJECTED: {
    value: 'REJECTED',
    label: 'REJECTED',
    hindiLabel: 'रिजेक्टेड',
    badgeClass: 'bg-red-900 text-white border-red-950 shadow-sm',
    dotClass: 'bg-red-800',
  },
};

export const ALL_CLIENT_STATUSES: NotebookClientStatus[] = [
  'NEW',
  'INTERESTED',
  'PROCESSING',
  'ACTIVE',
  'NOT_INTERESTED',
  'FOLLOW_UP',
  'ON_HOLD',
  'REJECTED',
];

export const VERIFICATION_CONFIG: Record<
  VerificationState,
  { label: string; hindiLabel: string; badgeClass: string }
> = {
  PENDING: {
    label: 'Pending',
    hindiLabel: 'पेंडिंग',
    badgeClass: 'bg-amber-100 text-amber-900 border-amber-300 dark:bg-amber-950/60 dark:text-amber-200 dark:border-amber-700',
  },
  VERIFIED: {
    label: 'Verified',
    hindiLabel: 'वेरिफाइड',
    badgeClass: 'bg-emerald-100 text-emerald-900 border-emerald-300 dark:bg-emerald-950/60 dark:text-emerald-200 dark:border-emerald-700',
  },
  REJECTED: {
    label: 'Rejected',
    hindiLabel: 'रिजेक्टेड',
    badgeClass: 'bg-rose-100 text-rose-900 border-rose-300 dark:bg-rose-950/60 dark:text-rose-200 dark:border-rose-700',
  },
  CORRECTION_REQUIRED: {
    label: 'Correction Required',
    hindiLabel: 'सुधार ज़रूरी',
    badgeClass: 'bg-orange-100 text-orange-900 border-orange-300 dark:bg-orange-950/60 dark:text-orange-200 dark:border-orange-700',
  },
};

export const BUSINESS_CATEGORIES = [
  'Retail & Kirana Store',
  'Electronics & Mobile Shop',
  'Garments & Fashion',
  'Restaurant, Cafe & Food',
  'Medical & Pharmacy',
  'Hardware & Building Materials',
  'Salon, Spa & Beauty',
  'Education & Coaching',
  'Real Estate & Property',
  'Automotive & Workshop',
  'Wholesale & Distribution',
  'IT, Software & Services',
  'Jewellery & Gold',
  'Travel & Logistics',
  'Other Business',
];

export const BUSINESS_TYPES = [
  'Proprietorship',
  'Partnership',
  'Private Limited (Pvt Ltd)',
  'LLP',
  'Local Shop / Retail',
  'Wholesaler / Distributor',
  'Service Provider',
  'Freelancer / Home Business',
];

export const CONTACT_SOURCES = [
  'Field Visit (Direct)',
  'Phone Call',
  'WhatsApp Inquiry',
  'Dukaango Website',
  'Client Referral',
  'Social Media (FB/Instagram)',
  'Walk-in / Event',
  'Other',
];

export function normalizeMobile(mobile: string): string {
  const digits = String(mobile || '').replace(/\D/g, '');
  if (digits.length > 10 && digits.startsWith('91')) {
    return digits.slice(-10);
  }
  return digits.slice(-10);
}

export function getTodayIsoDate(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function formatTimestamp(ts: any): string {
  if (!ts) return 'Just now';
  try {
    const d = ts?.toDate ? ts.toDate() : new Date(ts);
    if (Number.isNaN(d.getTime())) return '—';
    return d.toLocaleString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '—';
  }
}

export function formatShortDate(dateStr?: string): string {
  if (!dateStr) return '—';
  try {
    const parts = dateStr.split('-');
    if (parts.length === 3) {
      const d = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
      return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
    }
    return dateStr;
  } catch {
    return dateStr;
  }
}

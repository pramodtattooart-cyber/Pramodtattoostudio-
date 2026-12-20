'use client';

import { useMemo } from 'react';
import Link from 'next/link';
import { doc } from 'firebase/firestore';
import { useDoc, useFirestore } from '@/firebase';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  FileText,
  ShieldCheck,
  RotateCcw,
  ArrowLeft,
  Clock,
  Headphones,
  Loader2,
  CheckCircle2,
} from 'lucide-react';
import { format } from 'date-fns';
import { LegalPolicyRecord } from '@/lib/legal-policies';
import { RichPolicyRenderer } from '@/components/legal/RichPolicyRenderer';

export interface LivePolicyDoc {
  terms?: string;
  privacy?: string;
  returns?: string;
  helpFaq?: string;
  updatedAt?: string;
  updatedBy?: string;
}

type PolicyType = 'terms' | 'privacy' | 'returns';

const POLICY_META: Record<
  PolicyType,
  {
    legalId: string;
    title: string;
    hindiTitle: string;
    subtitle: string;
    badge: string;
    accentBg: string;
    iconBg: string;
    boxClass: string;
    defaultText: string;
  }
> = {
  terms: {
    legalId: 'terms',
    title: 'Terms & Conditions',
    hindiTitle: 'नियम एवं शर्तें',
    subtitle: 'Official Platform Agreement, User Conduct & Payout Terms',
    badge: 'LIVE LEGAL POLICY',
    accentBg: 'from-sky-100 via-blue-50 to-indigo-100',
    iconBg: 'from-sky-500 to-indigo-600',
    boxClass: 'box-3d-sky',
    defaultText:
      '1. Platform Usage\nBy registering on JobConnect Pro AI / Dukaango, users, agents, and vendors agree to provide accurate identity and KYC information.\n\n2. Recruitment & Training\nAll field agents and candidates must complete KYC verification and assigned training modules before payout activation.\n\n3. Commission & Payouts\nCommissions are credited upon verified vendor onboarding or task approval and paid according to platform withdrawal rules set by the Administrator.',
  },
  privacy: {
    legalId: 'privacy',
    title: 'Privacy Policy',
    hindiTitle: 'प्राइवेसी पॉलिसी',
    subtitle: 'Data Protection, KYC Security & Cloud Storage Standards',
    badge: 'DATA PROTECTION LIVE',
    accentBg: 'from-emerald-100 via-teal-50 to-sky-100',
    iconBg: 'from-emerald-500 to-teal-600',
    boxClass: 'box-3d-emerald',
    defaultText:
      '1. Data Collection\nWe collect only essential profile, contact, and KYC verification details required for recruitment, vendor onboarding, and payouts.\n\n2. Secure Cloud Storage\nAll documents and records are stored securely on Google Cloud / Firebase with strict role-based access control. Private KYC documents are never made public.\n\n3. User Control\nYou can view and update your own profile information anytime through your dashboard or request assistance via the Help Center.',
  },
  returns: {
    legalId: 'return',
    title: 'Return & Refund Policy',
    hindiTitle: 'रिटर्न एवं रिफंड पॉलिसी',
    subtitle: 'Training Fee, Subscription & Dispute Resolution Protocol',
    badge: 'REFUND PROTOCOL LIVE',
    accentBg: 'from-orange-100 via-amber-50 to-rose-100',
    iconBg: 'from-orange-500 to-rose-600',
    boxClass: 'box-3d-orange',
    defaultText:
      '1. Payment Verification\nAll payments made via official platform gateways or verified UPI IDs are recorded in your live transaction ledger.\n\n2. Refund Eligibility\nDuplicate payments or failed transactions with a valid UTR/Reference ID are reviewed within 3–5 business days through our Help Center.\n\n3. Dispute Support\nTo raise a payment or refund inquiry, submit a ticket in the Help Center with your Transaction ID.',
  },
};

function renderSafePolicyBlocks(rawText: string) {
  const cleaned = rawText
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|li|h1|h2|h3|h4)>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .trim();

  const lines = cleaned
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0);

  return lines.map((line, index) => {
    const isHeading =
      /^\d+\.\s+/.test(line) ||
      (line.length <= 70 && line.endsWith(':')) ||
      /^#{1,3}\s+/.test(line);

    if (isHeading) {
      return (
        <h3
          key={index}
          className="text-lg sm:text-xl font-black text-slate-950 pt-4 first:pt-0 tracking-tight flex items-center gap-2"
        >
          <span className="h-2.5 w-2.5 rounded-full bg-sky-500 shrink-0" />
          <span>{line.replace(/^#{1,3}\s+/, '')}</span>
        </h3>
      );
    }

    const isBullet = /^[-•*]\s+/.test(line);
    if (isBullet) {
      return (
        <div key={index} className="flex items-start gap-3 pl-2 text-slate-800 font-semibold text-base leading-relaxed">
          <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0 mt-1.5" />
          <span>{line.replace(/^[-•*]\s+/, '')}</span>
        </div>
      );
    }

    return (
      <p key={index} className="text-slate-700 font-semibold text-base sm:text-[17px] leading-relaxed">
        {line}
      </p>
    );
  });
}

export function PolicyDocumentView({ type }: { type: PolicyType }) {
  const db = useFirestore();
  const meta = POLICY_META[type];

  const legalDocRef = useMemo(
    () => (db ? doc(db, 'legal_policies', meta.legalId) : null),
    [db, meta.legalId]
  );
  const { data: liveLegalDoc, loading: legalLoading } = useDoc<LegalPolicyRecord>(legalDocRef);

  const policyRef = useMemo(() => (db ? doc(db, 'site_settings', 'policies') : null), [db]);
  const { data: livePolicies, loading: legacyLoading } = useDoc<LivePolicyDoc>(policyRef);

  const loading = legalLoading && legacyLoading;
  const Icon = type === 'terms' ? FileText : type === 'privacy' ? ShieldCheck : RotateCcw;
  const hasPublishedLegal = Boolean(liveLegalDoc && liveLegalDoc.status === 'Published' && liveLegalDoc.contentHtml);
  const liveContent = (livePolicies?.[type] || '').trim();
  const displayContent = liveContent || meta.defaultText;
  const isCustomPublished = hasPublishedLegal || Boolean(liveContent);

  const formattedUpdated = useMemo(() => {
    const rawDate = hasPublishedLegal ? liveLegalDoc?.lastUpdatedAt : livePolicies?.updatedAt;
    if (!rawDate) return null;
    const dt = new Date(rawDate);
    if (Number.isNaN(dt.getTime())) return null;
    return format(dt, 'dd MMM yyyy • hh:mm a');
  }, [hasPublishedLegal, liveLegalDoc?.lastUpdatedAt, livePolicies?.updatedAt]);

  return (
    <div className="min-h-[85vh] w-full px-4 sm:px-6 lg:px-8 py-8 sm:py-12 max-w-5xl mx-auto space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Button
          asChild
          variant="outline"
          className="h-11 px-5 rounded-2xl border-2 border-sky-200 bg-white hover:bg-sky-50 text-sky-900 font-black uppercase text-xs tracking-wider shadow-sm"
        >
          <Link href="/">
            <ArrowLeft className="h-4 w-4 mr-2" /> Back to Home
          </Link>
        </Button>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/terms"
            className={`px-3.5 py-2 rounded-xl text-xs font-black uppercase border-2 transition ${
              type === 'terms'
                ? 'bg-sky-600 text-white border-sky-600 shadow-md'
                : 'bg-white text-slate-700 border-slate-200 hover:border-sky-300'
            }`}
          >
            Terms
          </Link>
          <Link
            href="/privacy"
            className={`px-3.5 py-2 rounded-xl text-xs font-black uppercase border-2 transition ${
              type === 'privacy'
                ? 'bg-emerald-600 text-white border-emerald-600 shadow-md'
                : 'bg-white text-slate-700 border-slate-200 hover:border-emerald-300'
            }`}
          >
            Privacy
          </Link>
          <Link
            href="/returns"
            className={`px-3.5 py-2 rounded-xl text-xs font-black uppercase border-2 transition ${
              type === 'returns'
                ? 'bg-orange-500 text-white border-orange-500 shadow-md'
                : 'bg-white text-slate-700 border-slate-200 hover:border-orange-300'
            }`}
          >
            Returns
          </Link>
          <Link
            href="/policies"
            className="px-3.5 py-2 rounded-xl text-xs font-black uppercase border-2 bg-indigo-50 text-indigo-800 border-indigo-200 hover:bg-indigo-100"
          >
            All Policies
          </Link>
          <Link
            href="/help-center"
            className="px-3.5 py-2 rounded-xl text-xs font-black uppercase border-2 bg-violet-50 text-violet-800 border-violet-200 hover:bg-violet-100 flex items-center gap-1.5"
          >
            <Headphones className="h-3.5 w-3.5" /> Help Center
          </Link>
        </div>
      </div>

      <Card className={`${meta.boxClass} rounded-[36px] overflow-hidden border-2 bg-white`}>
        <CardHeader className={`bg-gradient-to-br ${meta.accentBg} p-8 sm:p-12 border-b-2 border-white text-center space-y-4`}>
          <div
            className={`h-16 w-16 sm:h-20 sm:w-20 rounded-3xl bg-gradient-to-br ${meta.iconBg} border-4 border-white text-white flex items-center justify-center mx-auto shadow-xl`}
          >
            <Icon className="h-8 w-8 sm:h-10 sm:w-10" />
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2">
            <Badge className="bg-white/90 text-slate-900 border border-slate-200 px-4 py-1 rounded-full font-black text-[10px] uppercase tracking-widest shadow-sm">
              {meta.badge}
            </Badge>
            {hasPublishedLegal && (
              <Badge className="bg-indigo-600 text-white border-none px-3.5 py-1 rounded-full font-black text-[10px] uppercase tracking-wider">
                v{liveLegalDoc?.version} • Effective {liveLegalDoc?.effectiveDate}
              </Badge>
            )}
            {isCustomPublished && (
              <Badge className="bg-emerald-600 text-white border-none px-3.5 py-1 rounded-full font-black text-[10px] uppercase tracking-wider">
                Published by Admin
              </Badge>
            )}
          </div>
          <div className="space-y-1">
            <CardTitle className="text-3xl sm:text-5xl font-black text-slate-950 uppercase tracking-tight">
              {hasPublishedLegal ? liveLegalDoc?.title : meta.title}
            </CardTitle>
            <p className="text-base sm:text-lg font-black text-sky-800">
              {hasPublishedLegal && liveLegalDoc?.hindiTitle ? liveLegalDoc.hindiTitle : meta.hindiTitle}
            </p>
            <p className="text-xs sm:text-sm font-bold text-slate-600 max-w-2xl mx-auto pt-1">
              {hasPublishedLegal && liveLegalDoc?.summary ? liveLegalDoc.summary : meta.subtitle}
            </p>
          </div>
          {formattedUpdated && (
            <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-white/90 border border-sky-200 text-xs font-extrabold text-slate-700 mx-auto">
              <Clock className="h-3.5 w-3.5 text-sky-600" />
              <span>Last Updated Live: {formattedUpdated}</span>
            </div>
          )}
        </CardHeader>

        <CardContent className="p-6 sm:p-10 lg:p-12 bg-white">
          {loading ? (
            <div className="py-16 flex flex-col items-center justify-center gap-4">
              <Loader2 className="h-10 w-10 animate-spin text-sky-600" />
              <p className="text-xs font-black uppercase tracking-widest text-slate-500">
                Loading Live Policy from Cloud...
              </p>
            </div>
          ) : hasPublishedLegal && liveLegalDoc ? (
            <RichPolicyRenderer html={liveLegalDoc.contentHtml} />
          ) : (
            <div className="space-y-4">{renderSafePolicyBlocks(displayContent)}</div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { collection, query, where } from 'firebase/firestore';
import { useCollection, useFirestore } from '@/firebase';
import {
  LegalPolicyRecord,
  mergeLegalPolicies,
  getPolicyPublicHref,
} from '@/lib/legal-policies';
import { RichPolicyRenderer } from '@/components/legal/RichPolicyRenderer';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { ShieldCheck, ExternalLink, Eye, AlertCircle } from 'lucide-react';

interface PolicyConsentCheckboxesProps {
  context: 'registration' | 'paid_service';
  onChange: (state: { allAccepted: boolean; acceptedPolicies: LegalPolicyRecord[] }) => void;
  showError?: boolean;
}

/**
 * Mandatory policy consent checkboxes:
 * - Separate checkbox for every applicable published policy
 * - NEVER pre-checked by default
 * - Blocks form submission until every required box is explicitly checked
 */
export function PolicyConsentCheckboxes({
  context,
  onChange,
  showError = false,
}: PolicyConsentCheckboxesProps) {
  const db = useFirestore();
  const policiesQuery = useMemo(
    () => (db ? query(collection(db, 'legal_policies'), where('status', '==', 'Published')) : null),
    [db]
  );
  const { data: firestorePolicies } = useCollection<any>(policiesQuery);

  const requiredPolicies = useMemo(() => {
    const merged = mergeLegalPolicies(firestorePolicies || []).filter(
      (p) => p.status === 'Published'
    );
    return merged.filter((p) =>
      context === 'registration' ? p.requireOnRegistration : p.requireOnPaidService
    );
  }, [firestorePolicies, context]);

  // Map of policyId -> boolean (ALWAYS starts false, NEVER pre-checked)
  const [checkedMap, setCheckedMap] = useState<Record<string, boolean>>({});
  const [previewPolicy, setPreviewPolicy] = useState<LegalPolicyRecord | null>(null);

  const allAccepted = useMemo(() => {
    if (requiredPolicies.length === 0) return true;
    return requiredPolicies.every((p) => checkedMap[p.id] === true);
  }, [requiredPolicies, checkedMap]);

  useEffect(() => {
    const acceptedPolicies = requiredPolicies.filter((p) => checkedMap[p.id] === true);
    onChange({ allAccepted, acceptedPolicies });
  }, [allAccepted, requiredPolicies, checkedMap, onChange]);

  const togglePolicy = (policyId: string) => {
    setCheckedMap((prev) => ({
      ...prev,
      [policyId]: !prev[policyId],
    }));
  };

  if (requiredPolicies.length === 0) return null;

  return (
    <div className="rounded-2xl border-2 border-indigo-200 dark:border-indigo-800/70 bg-indigo-50/50 dark:bg-indigo-950/30 p-4 space-y-3">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-2">
          <ShieldCheck className="h-4 w-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
          <p className="text-xs font-black uppercase tracking-wider text-indigo-900 dark:text-indigo-200">
            {context === 'registration'
              ? 'Mandatory Legal Policy Consent (अनिवार्य सहमति)'
              : 'Paid Service Policy Consent (भुगतान से पहले सहमति)'}
          </p>
        </div>
        <span className="text-[10px] font-black uppercase text-slate-500">
          {requiredPolicies.filter((p) => checkedMap[p.id]).length}/{requiredPolicies.length} Accepted
        </span>
      </div>

      <div className="space-y-2.5">
        {requiredPolicies.map((policy) => {
          const isChecked = checkedMap[policy.id] === true;
          const checkboxId = `policy-consent-${context}-${policy.id}`;
          return (
            <div
              key={policy.id}
              className={`flex items-start gap-3 p-3 rounded-xl border transition-all ${
                isChecked
                  ? 'bg-emerald-50/80 dark:bg-emerald-950/40 border-emerald-300 dark:border-emerald-700'
                  : showError
                    ? 'bg-rose-50/80 dark:bg-rose-950/30 border-rose-300 dark:border-rose-700'
                    : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700'
              }`}
            >
              <input
                id={checkboxId}
                type="checkbox"
                checked={isChecked}
                onChange={() => togglePolicy(policy.id)}
                className="mt-0.5 h-5 w-5 rounded border-2 border-indigo-400 text-indigo-600 focus:ring-indigo-500 cursor-pointer shrink-0 accent-indigo-600"
              />
              <div className="flex-1 min-w-0 space-y-1">
                <label
                  htmlFor={checkboxId}
                  className="block text-xs sm:text-sm font-bold text-slate-800 dark:text-slate-100 leading-snug cursor-pointer select-none"
                >
                  I have read and agree to the{' '}
                  <span className="font-black text-indigo-700 dark:text-indigo-300">
                    {policy.title}
                  </span>
                  {policy.hindiTitle ? (
                    <span className="text-slate-500 font-semibold"> ({policy.hindiTitle})</span>
                  ) : null}{' '}
                  <span className="inline-block text-[10px] font-black px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 ml-1">
                    v{policy.version}
                  </span>
                </label>
                <div className="flex flex-wrap items-center gap-3 text-[11px] font-bold">
                  <button
                    type="button"
                    onClick={() => setPreviewPolicy(policy)}
                    className="inline-flex items-center gap-1 text-indigo-700 dark:text-indigo-300 hover:underline cursor-pointer"
                  >
                    <Eye className="h-3.5 w-3.5" /> Read Policy Here
                  </button>
                  <Link
                    href={getPolicyPublicHref(policy)}
                    target="_blank"
                    className="inline-flex items-center gap-1 text-slate-600 dark:text-slate-400 hover:text-indigo-700 hover:underline"
                  >
                    <ExternalLink className="h-3 w-3" /> Open Full Page
                  </Link>
                  <span className="text-slate-400">Effective: {policy.effectiveDate}</span>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {showError && !allAccepted && (
        <div className="flex items-center gap-2 text-xs font-extrabold text-rose-700 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 rounded-xl px-3 py-2">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>कृपया आगे बढ़ने से पहले सभी आवश्यक पॉलिसी चेकबॉक्स पर टिक करें।</span>
        </div>
      )}

      {/* Policy Preview Modal */}
      <Dialog open={Boolean(previewPolicy)} onOpenChange={(open) => !open && setPreviewPolicy(null)}>
        <DialogContent className="max-w-2xl max-h-[82vh] overflow-y-auto rounded-3xl">
          {previewPolicy && (
            <>
              <DialogHeader className="space-y-2">
                <div className="flex items-center gap-2 flex-wrap">
                  <Badge className="bg-indigo-600 text-white text-[10px] font-black uppercase">
                    Version {previewPolicy.version}
                  </Badge>
                  <Badge variant="outline" className="text-[10px] font-bold">
                    Effective: {previewPolicy.effectiveDate}
                  </Badge>
                </div>
                <DialogTitle className="text-xl font-black text-slate-950 dark:text-white">
                  {previewPolicy.title}
                </DialogTitle>
                {previewPolicy.hindiTitle && (
                  <DialogDescription className="text-sm font-bold text-indigo-700 dark:text-indigo-300">
                    {previewPolicy.hindiTitle}
                  </DialogDescription>
                )}
              </DialogHeader>
              <div className="py-3 border-y border-slate-200 dark:border-slate-800">
                <RichPolicyRenderer html={previewPolicy.contentHtml} />
              </div>
              <div className="flex items-center justify-between gap-2 pt-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setPreviewPolicy(null)}
                  className="rounded-xl font-bold"
                >
                  Close
                </Button>
                <Button
                  type="button"
                  onClick={() => {
                    setCheckedMap((prev) => ({ ...prev, [previewPolicy.id]: true }));
                    setPreviewPolicy(null);
                  }}
                  className="rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-black"
                >
                  I Agree &amp; Tick Checkbox
                </Button>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

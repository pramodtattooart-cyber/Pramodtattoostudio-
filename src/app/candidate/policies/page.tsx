'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { collection, query, where } from 'firebase/firestore';
import { useCollection, useFirestore, useUser } from '@/firebase';
import { useVendorAuth } from '@/hooks/useVendorAuth';
import {
  LegalPolicyRecord,
  PolicyAcceptanceRecord,
  mergeLegalPolicies,
  recordPolicyAcceptances,
  getPolicyPublicHref,
} from '@/lib/legal-policies';
import { RichPolicyRenderer } from '@/components/legal/RichPolicyRenderer';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { useToast } from '@/hooks/use-toast';
import {
  Scale,
  CheckCircle2,
  ExternalLink,
  Eye,
  Clock,
  ShieldCheck,
  Loader2,
  Calendar,
} from 'lucide-react';
import { format } from 'date-fns';

export default function CandidatePoliciesPage() {
  const db = useFirestore();
  const { user } = useUser();
  const { currentUser } = useVendorAuth();
  const { toast } = useToast();

  const policiesQuery = useMemo(
    () => (db ? query(collection(db, 'legal_policies'), where('status', '==', 'Published')) : null),
    [db]
  );
  const { data: firestorePolicies, loading } = useCollection<any>(policiesQuery);

  const myAcceptancesQuery = useMemo(
    () =>
      db && user
        ? query(collection(db, 'policy_acceptances'), where('userId', '==', user.uid))
        : null,
    [db, user]
  );
  const { data: myAcceptances } = useCollection<PolicyAcceptanceRecord>(myAcceptancesQuery);

  const [viewingPolicy, setViewingPolicy] = useState<LegalPolicyRecord | null>(null);
  const [confirmChecked, setConfirmChecked] = useState(false);
  const [savingConsent, setSavingConsent] = useState(false);

  const publishedPolicies = useMemo(
    () =>
      mergeLegalPolicies(firestorePolicies || []).filter(
        (p) =>
          p.status === 'Published' &&
          p.audiences.some((a) => ['public', 'candidate', 'agent', 'worker', 'employer'].includes(a))
      ),
    [firestorePolicies]
  );

  const acceptedVersionByPolicy = useMemo(() => {
    const map = new Map<string, PolicyAcceptanceRecord>();
    (myAcceptances || []).forEach((rec) => {
      const prev = map.get(rec.policyId);
      if (!prev || Number(rec.policyVersion) >= Number(prev.policyVersion)) {
        map.set(rec.policyId, rec);
      }
    });
    return map;
  }, [myAcceptances]);

  const sortedMyAcceptances = useMemo(() => {
    return [...(myAcceptances || [])].sort(
      (a, b) => Date.parse(b.acceptedAt || '') - Date.parse(a.acceptedAt || '')
    );
  }, [myAcceptances]);

  const handleAcceptPolicy = async () => {
    if (!db || !user || !viewingPolicy || !confirmChecked) return;
    setSavingConsent(true);
    try {
      await recordPolicyAcceptances(db, {
        userId: user.uid,
        userEmail: user.email || currentUser?.email || '',
        userName: currentUser?.ownerName || user.displayName || '',
        userRole: currentUser?.role || 'agent',
        policies: [viewingPolicy],
        context: 'dashboard_consent',
      });
      toast({
        title: `Accepted ${viewingPolicy.title} (v${viewingPolicy.version})`,
        description: 'Your immutable acceptance timestamp has been saved.',
      });
      setViewingPolicy(null);
      setConfirmChecked(false);
    } catch (err: any) {
      toast({
        title: 'Could Not Save Consent',
        description: err?.message || 'Please try again.',
        variant: 'destructive',
      });
    } finally {
      setSavingConsent(false);
    }
  };

  return (
    <div className="space-y-8 pb-16 max-w-6xl mx-auto">
      <header className="box-3d-sky rounded-[32px] p-6 sm:p-8 space-y-2">
        <div className="flex items-center gap-2 flex-wrap">
          <Badge className="bg-indigo-600 text-white border-none px-3.5 py-1 rounded-full font-black text-[10px] uppercase tracking-widest">
            Live Platform Compliance
          </Badge>
          <Badge className="bg-emerald-600 text-white border-none px-3 py-1 rounded-full font-black text-[10px] uppercase">
            {publishedPolicies.length} Active Policies
          </Badge>
        </div>
        <h1 className="text-2xl sm:text-4xl font-black text-slate-950 uppercase tracking-tight flex items-center gap-3">
          <Scale className="h-8 w-8 text-indigo-600 shrink-0" />
          Legal &amp; Platform Policies
        </h1>
        <p className="text-xs sm:text-sm font-bold text-slate-600">
          Review the latest published policies for Candidates, Agents, Workers, Commissions, Training Fees, Payouts &amp; Grievances, along with your immutable consent history.
        </p>
      </header>

      {/* ACTIVE PUBLISHED POLICIES */}
      {loading ? (
        <div className="py-12 flex justify-center">
          <Loader2 className="h-9 w-9 animate-spin text-indigo-600" />
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {publishedPolicies.map((policy) => {
            const accepted = acceptedVersionByPolicy.get(policy.id);
            const isUpToDate = accepted && Number(accepted.policyVersion) >= Number(policy.version);
            return (
              <Card
                key={policy.id}
                className="rounded-[26px] border-2 border-sky-200/80 bg-white shadow-sm hover:shadow-md transition-all flex flex-col justify-between"
              >
                <CardHeader className="p-5 pb-3 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <Badge variant="outline" className="font-mono text-[10px] font-black">
                      v{policy.version}
                    </Badge>
                    {isUpToDate ? (
                      <Badge className="bg-emerald-100 text-emerald-800 border-none text-[10px] font-black uppercase">
                        <CheckCircle2 className="h-3 w-3 mr-1 inline" /> Accepted v{accepted.policyVersion}
                      </Badge>
                    ) : accepted ? (
                      <Badge className="bg-amber-100 text-amber-800 border-none text-[10px] font-black uppercase">
                        Updated (Prev v{accepted.policyVersion})
                      </Badge>
                    ) : (
                      <Badge className="bg-sky-100 text-sky-800 border-none text-[10px] font-black uppercase">
                        Published
                      </Badge>
                    )}
                  </div>
                  <CardTitle className="text-base font-black text-slate-950 leading-snug">
                    {policy.title}
                  </CardTitle>
                  {policy.hindiTitle && (
                    <p className="text-xs font-bold text-indigo-700">{policy.hindiTitle}</p>
                  )}
                  <CardDescription className="text-xs font-semibold text-slate-600 line-clamp-2">
                    {policy.summary}
                  </CardDescription>
                </CardHeader>
                <CardContent className="p-5 pt-2 space-y-3">
                  <p className="text-[11px] font-bold text-slate-500 flex items-center gap-1.5">
                    <Calendar className="h-3.5 w-3.5 text-sky-600" />
                    Effective: {policy.effectiveDate}
                  </p>
                  <div className="flex items-center gap-2">
                    <Button
                      type="button"
                      size="sm"
                      onClick={() => {
                        setConfirmChecked(false);
                        setViewingPolicy(policy);
                      }}
                      className="flex-1 h-9 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-black uppercase text-[10px]"
                    >
                      <Eye className="h-3.5 w-3.5 mr-1" /> Read Policy
                    </Button>
                    <Button
                      asChild
                      size="sm"
                      variant="outline"
                      className="h-9 px-3 rounded-xl border-2 border-slate-200 text-slate-700"
                    >
                      <Link href={getPolicyPublicHref(policy)} target="_blank" aria-label={`Open ${policy.title}`}>
                        <ExternalLink className="h-3.5 w-3.5" />
                      </Link>
                    </Button>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {/* MY IMMUTABLE ACCEPTANCE HISTORY */}
      <Card className="rounded-[28px] border-2 border-emerald-200 bg-white shadow-sm">
        <CardHeader className="p-6 border-b border-slate-100">
          <CardTitle className="text-lg font-black uppercase text-slate-950 flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-emerald-600" />
            My Accepted Policy History ({sortedMyAcceptances.length})
          </CardTitle>
          <CardDescription className="text-xs font-bold text-slate-600">
            Previously accepted policy versions and timestamps are permanently preserved for your protection.
          </CardDescription>
        </CardHeader>
        <CardContent className="p-5">
          {sortedMyAcceptances.length === 0 ? (
            <p className="text-xs font-bold text-slate-500 py-4 text-center">
              No policy acceptances recorded on your account yet. Click any policy above to read and accept.
            </p>
          ) : (
            <div className="space-y-2.5">
              {sortedMyAcceptances.map((rec, idx) => {
                const dt = new Date(rec.acceptedAt);
                const when = Number.isNaN(dt.getTime())
                  ? rec.acceptedAt
                  : format(dt, 'dd MMM yyyy • hh:mm a');
                return (
                  <div
                    key={rec.id || idx}
                    className="flex flex-wrap items-center justify-between gap-2 p-3.5 rounded-2xl bg-emerald-50/50 border border-emerald-200"
                  >
                    <div className="flex items-center gap-2.5">
                      <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                      <div>
                        <p className="text-xs font-black text-slate-900">
                          {rec.policyTitle}{' '}
                          <span className="font-mono text-indigo-700">v{rec.policyVersion}</span>
                        </p>
                        <p className="text-[10px] font-bold text-slate-500 uppercase">
                          Context: {rec.context} • Role: {rec.userRole}
                        </p>
                      </div>
                    </div>
                    <span className="text-[11px] font-bold text-slate-600 inline-flex items-center gap-1">
                      <Clock className="h-3.5 w-3.5 text-emerald-600" /> {when}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      {/* POLICY READER & EXPLICIT CONSENT MODAL */}
      <Dialog
        open={Boolean(viewingPolicy)}
        onOpenChange={(open) => {
          if (!open) {
            setViewingPolicy(null);
            setConfirmChecked(false);
          }
        }}
      >
        <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto rounded-3xl">
          {viewingPolicy && (
            <>
              <DialogHeader className="space-y-2">
                <div className="flex items-center gap-2 flex-wrap">
                  <Badge className="bg-indigo-600 text-white text-[10px] font-black uppercase">
                    Version {viewingPolicy.version}
                  </Badge>
                  <Badge variant="outline" className="text-[10px] font-bold">
                    Effective: {viewingPolicy.effectiveDate}
                  </Badge>
                </div>
                <DialogTitle className="text-xl font-black text-slate-950">
                  {viewingPolicy.title}
                </DialogTitle>
                {viewingPolicy.hindiTitle && (
                  <DialogDescription className="text-sm font-bold text-indigo-700">
                    {viewingPolicy.hindiTitle}
                  </DialogDescription>
                )}
              </DialogHeader>

              <div className="py-4 border-y border-slate-200">
                <RichPolicyRenderer html={viewingPolicy.contentHtml} />
              </div>

              {user && (
                <div className="space-y-3 pt-2">
                  <label className="flex items-start gap-3 p-3 rounded-2xl bg-indigo-50/70 border border-indigo-200 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={confirmChecked}
                      onChange={(e) => setConfirmChecked(e.target.checked)}
                      className="mt-0.5 h-5 w-5 rounded accent-indigo-600 cursor-pointer"
                    />
                    <span className="text-xs font-bold text-slate-800">
                      I confirm that I have read and accept <strong>{viewingPolicy.title}</strong> (Version {viewingPolicy.version}).
                    </span>
                  </label>
                  <div className="flex justify-end gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => setViewingPolicy(null)}
                      className="rounded-xl"
                    >
                      Close
                    </Button>
                    <Button
                      type="button"
                      disabled={!confirmChecked || savingConsent}
                      onClick={handleAcceptPolicy}
                      className="rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-black uppercase text-xs"
                    >
                      {savingConsent ? <Loader2 className="h-4 w-4 animate-spin mr-1.5" /> : null}
                      Record Acceptance
                    </Button>
                  </div>
                </div>
              )}
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

'use client';

import { useMemo, useState } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import { collection, doc, limit, orderBy, query, where } from 'firebase/firestore';
import { useCollection, useDoc, useFirestore } from '@/firebase';
import {
  BUILT_IN_POLICIES,
  LegalPolicyRecord,
  PolicyVersionRecord,
  mergeLegalPolicies,
  getPolicyPublicHref,
} from '@/lib/legal-policies';
import { RichPolicyRenderer } from '@/components/legal/RichPolicyRenderer';
import { BrandLogo } from '@/components/BrandLogo';
import { InstallAppButton } from '@/components/pwa/InstallAppButton';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  ArrowLeft,
  Calendar,
  Clock,
  Scale,
  History,
  Loader2,
  AlertCircle,
} from 'lucide-react';
import { format } from 'date-fns';

export default function DynamicPolicyPage() {
  const params = useParams();
  const slug = String(params?.slug || '').trim().toLowerCase();
  const db = useFirestore();

  const policyRef = useMemo(
    () => (db && slug ? doc(db, 'legal_policies', slug) : null),
    [db, slug]
  );
  const { data: liveDoc, loading } = useDoc<LegalPolicyRecord>(policyRef);

  const allPublishedQuery = useMemo(
    () => (db ? query(collection(db, 'legal_policies'), where('status', '==', 'Published')) : null),
    [db]
  );
  const { data: allLiveDocs } = useCollection<any>(allPublishedQuery);

  const versionsQuery = useMemo(
    () =>
      db && slug
        ? query(
            collection(db, 'legal_policies', slug, 'versions'),
            orderBy('version', 'desc'),
            limit(15)
          )
        : null,
    [db, slug]
  );
  const { data: archivedVersions } = useCollection<PolicyVersionRecord>(versionsQuery);

  const [selectedArchiveVersion, setSelectedArchiveVersion] = useState<PolicyVersionRecord | null>(
    null
  );

  const publishedList = useMemo(
    () => mergeLegalPolicies(allLiveDocs || []).filter((p) => p.status === 'Published'),
    [allLiveDocs]
  );

  const activePolicy = useMemo<LegalPolicyRecord | null>(() => {
    if (liveDoc) {
      if (liveDoc.status !== 'Published') return null;
      return liveDoc;
    }
    const builtIn = BUILT_IN_POLICIES.find((p) => p.id === slug || p.slug === slug);
    return builtIn || null;
  }, [liveDoc, slug]);

  const displayedHtml = selectedArchiveVersion
    ? selectedArchiveVersion.contentHtml
    : activePolicy?.contentHtml || '';

  const formattedUpdated = useMemo(() => {
    const iso = selectedArchiveVersion?.publishedAt || activePolicy?.lastUpdatedAt;
    if (!iso) return '';
    const dt = new Date(iso);
    if (Number.isNaN(dt.getTime())) return iso;
    return format(dt, 'dd MMM yyyy • hh:mm a');
  }, [selectedArchiveVersion, activePolicy]);

  return (
    <div className="min-h-[85vh] w-full max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 flex-wrap">
          <Link href="/" aria-label="Dukaango Job Hub Home">
            <BrandLogo variant="compact" />
          </Link>
          <Button
            asChild
            variant="outline"
            className="h-10 rounded-xl border-2 border-sky-200 bg-white font-black uppercase text-xs"
          >
            <Link href="/policies">
              <ArrowLeft className="h-4 w-4 mr-1.5" /> All Policies
            </Link>
          </Button>
        </div>
        <InstallAppButton compact />
      </div>

      {/* Quick Policy Navigation Strip */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-hide">
        {publishedList.map((p) => {
          const isCurrent = p.slug === slug || p.id === slug;
          return (
            <Link
              key={p.id}
              href={getPolicyPublicHref(p)}
              className={`px-3 py-1.5 rounded-xl text-[11px] font-black uppercase whitespace-nowrap border-2 transition ${
                isCurrent
                  ? 'bg-indigo-600 text-white border-indigo-600 shadow-sm'
                  : 'bg-white text-slate-700 border-slate-200 hover:border-indigo-300'
              }`}
            >
              {p.title}
            </Link>
          );
        })}
      </div>

      {loading ? (
        <Card className="rounded-[32px] p-16 text-center space-y-3 bg-white border-2 border-sky-200">
          <Loader2 className="h-10 w-10 animate-spin text-indigo-600 mx-auto" />
          <p className="text-xs font-black uppercase tracking-widest text-slate-500">
            Loading Official Policy...
          </p>
        </Card>
      ) : !activePolicy ? (
        <Card className="rounded-[32px] p-12 text-center space-y-4 bg-white border-2 border-amber-200">
          <AlertCircle className="h-12 w-12 text-amber-600 mx-auto" />
          <h1 className="text-2xl font-black uppercase text-slate-950">Policy Unavailable</h1>
          <p className="text-sm font-bold text-slate-600 max-w-md mx-auto">
            This policy is currently unpublished or does not exist. Browse all active platform policies below.
          </p>
          <Button asChild className="rounded-2xl bg-indigo-600 hover:bg-indigo-700 text-white font-black uppercase text-xs">
            <Link href="/policies">Browse Active Policies</Link>
          </Button>
        </Card>
      ) : (
        <Card className="box-3d-sky rounded-[36px] overflow-hidden border-2 bg-white">
          <CardHeader className="bg-gradient-to-br from-indigo-50 via-sky-50 to-emerald-50 p-7 sm:p-11 border-b-2 border-white text-center space-y-4">
            <div className="h-16 w-16 rounded-3xl bg-gradient-to-br from-indigo-600 to-sky-600 border-4 border-white text-white flex items-center justify-center mx-auto shadow-xl">
              <Scale className="h-8 w-8" />
            </div>
            <div className="flex flex-wrap items-center justify-center gap-2">
              <Badge className="bg-emerald-600 text-white border-none px-3.5 py-1 rounded-full font-black text-[10px] uppercase">
                {selectedArchiveVersion
                  ? `Archived Version v${selectedArchiveVersion.version}`
                  : `Live Published v${activePolicy.version}`}
              </Badge>
              <Badge variant="outline" className="bg-white/90 text-slate-800 px-3 py-1 rounded-full font-black text-[10px] uppercase">
                <Calendar className="h-3 w-3 mr-1 inline" />
                Effective: {selectedArchiveVersion?.effectiveDate || activePolicy.effectiveDate}
              </Badge>
            </div>
            <div className="space-y-1">
              <CardTitle className="text-3xl sm:text-4xl font-black text-slate-950 uppercase tracking-tight">
                {activePolicy.title}
              </CardTitle>
              {activePolicy.hindiTitle && (
                <p className="text-base sm:text-lg font-black text-indigo-800">
                  {activePolicy.hindiTitle}
                </p>
              )}
              {activePolicy.summary && (
                <p className="text-xs sm:text-sm font-bold text-slate-600 max-w-2xl mx-auto pt-1">
                  {activePolicy.summary}
                </p>
              )}
            </div>
            {formattedUpdated && (
              <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-white/90 border border-sky-200 text-xs font-extrabold text-slate-700 mx-auto">
                <Clock className="h-3.5 w-3.5 text-indigo-600" />
                <span>Last Updated: {formattedUpdated}</span>
              </div>
            )}
          </CardHeader>

          <CardContent className="p-6 sm:p-10 lg:p-12 bg-white space-y-8">
            <RichPolicyRenderer html={displayedHtml} />

            {/* Version Switcher if archived versions exist */}
            {archivedVersions && archivedVersions.length > 0 && (
              <div className="pt-6 border-t-2 border-slate-100 space-y-3">
                <p className="text-xs font-black uppercase tracking-wider text-slate-700 flex items-center gap-2">
                  <History className="h-4 w-4 text-indigo-600" /> Policy Version History
                </p>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => setSelectedArchiveVersion(null)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-black border-2 cursor-pointer transition ${
                      !selectedArchiveVersion
                        ? 'bg-indigo-600 text-white border-indigo-600'
                        : 'bg-white text-slate-700 border-slate-200 hover:border-indigo-300'
                    }`}
                  >
                    Latest (v{activePolicy.version})
                  </button>
                  {archivedVersions.map((ver) => {
                    const isSelected = selectedArchiveVersion?.version === ver.version;
                    return (
                      <button
                        key={ver.id || `v-${ver.version}`}
                        type="button"
                        onClick={() => setSelectedArchiveVersion(ver)}
                        className={`px-3 py-1.5 rounded-xl text-xs font-bold border-2 cursor-pointer transition ${
                          isSelected
                            ? 'bg-slate-900 text-white border-slate-900'
                            : 'bg-slate-50 text-slate-700 border-slate-200 hover:border-slate-400'
                        }`}
                      >
                        v{ver.version} ({ver.effectiveDate})
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  );
}

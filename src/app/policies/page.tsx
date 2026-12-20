'use client';

import { useMemo } from 'react';
import Link from 'next/link';
import { collection, query, where } from 'firebase/firestore';
import { useCollection, useFirestore } from '@/firebase';
import { mergeLegalPolicies, getPolicyPublicHref } from '@/lib/legal-policies';
import { BrandLogo } from '@/components/BrandLogo';
import { InstallAppButton } from '@/components/pwa/InstallAppButton';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Scale, ArrowLeft, ChevronRight, Calendar, FileText, Loader2 } from 'lucide-react';

export default function PublicPoliciesDirectoryPage() {
  const db = useFirestore();
  const policiesQuery = useMemo(
    () => (db ? query(collection(db, 'legal_policies'), where('status', '==', 'Published')) : null),
    [db]
  );
  const { data: firestorePolicies, loading } = useCollection<any>(policiesQuery);

  const publishedPolicies = useMemo(
    () =>
      mergeLegalPolicies(firestorePolicies || []).filter(
        (p) => p.status === 'Published' && p.audiences.includes('public')
      ),
    [firestorePolicies]
  );

  return (
    <div className="min-h-[85vh] w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12 space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Link href="/" aria-label="Dukaango Job Hub Home">
            <BrandLogo variant="compact" />
          </Link>
          <Button
            asChild
            variant="outline"
            className="h-10 rounded-xl border-2 border-sky-200 bg-white font-black uppercase text-xs"
          >
            <Link href="/">
              <ArrowLeft className="h-4 w-4 mr-1.5" /> Home
            </Link>
          </Button>
        </div>
        <InstallAppButton compact />
      </div>

      <Card className="box-3d-sky rounded-[34px] overflow-hidden border-2 bg-white">
        <CardHeader className="bg-gradient-to-br from-indigo-50 via-sky-50 to-emerald-50 p-7 sm:p-10 text-center space-y-3 border-b border-sky-100">
          <div className="h-16 w-16 rounded-3xl bg-gradient-to-br from-indigo-600 to-sky-600 text-white flex items-center justify-center mx-auto shadow-lg border-4 border-white">
            <Scale className="h-8 w-8" />
          </div>
          <Badge className="mx-auto bg-indigo-600 text-white border-none px-4 py-1 rounded-full font-black text-[10px] uppercase tracking-widest">
            Official Legal &amp; Compliance Hub
          </Badge>
          <CardTitle className="text-3xl sm:text-4xl font-black text-slate-950 uppercase tracking-tight">
            Dukaango Job Hub — Legal Policies
          </CardTitle>
          <p className="text-xs sm:text-sm font-bold text-slate-600 max-w-2xl mx-auto">
            All official platform terms, privacy standards, payout rules, refund terms, and role policies are published live directly by Administration.
          </p>
        </CardHeader>

        <CardContent className="p-5 sm:p-8">
          {loading ? (
            <div className="py-16 flex flex-col items-center gap-3">
              <Loader2 className="h-9 w-9 animate-spin text-indigo-600" />
              <p className="text-xs font-black uppercase tracking-widest text-slate-500">
                Loading Published Policies...
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {publishedPolicies.map((policy) => (
                <Link
                  key={policy.id}
                  href={getPolicyPublicHref(policy)}
                  className="group p-5 rounded-2xl border-2 border-slate-200 hover:border-indigo-400 bg-white hover:bg-indigo-50/40 shadow-sm hover:shadow-md transition-all flex flex-col justify-between gap-4"
                >
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="h-9 w-9 rounded-xl bg-indigo-100 text-indigo-700 flex items-center justify-center shrink-0">
                        <FileText className="h-4.5 w-4.5" />
                      </span>
                      <div className="flex items-center gap-1.5">
                        <Badge variant="outline" className="text-[10px] font-black uppercase">
                          v{policy.version}
                        </Badge>
                        <Badge className="bg-emerald-100 text-emerald-800 border-none text-[10px] font-black uppercase">
                          {policy.category}
                        </Badge>
                      </div>
                    </div>
                    <div>
                      <h2 className="text-base font-black text-slate-950 group-hover:text-indigo-700 transition-colors">
                        {policy.title}
                      </h2>
                      {policy.hindiTitle && (
                        <p className="text-xs font-bold text-indigo-700">{policy.hindiTitle}</p>
                      )}
                    </div>
                    <p className="text-xs font-semibold text-slate-600 line-clamp-2 leading-relaxed">
                      {policy.summary}
                    </p>
                  </div>

                  <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-[11px] font-bold text-slate-500">
                    <span className="inline-flex items-center gap-1">
                      <Calendar className="h-3.5 w-3.5 text-sky-600" />
                      Eff: {policy.effectiveDate}
                    </span>
                    <span className="inline-flex items-center gap-0.5 text-indigo-700 font-black uppercase">
                      Read <ChevronRight className="h-3.5 w-3.5 group-hover:translate-x-0.5 transition-transform" />
                    </span>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

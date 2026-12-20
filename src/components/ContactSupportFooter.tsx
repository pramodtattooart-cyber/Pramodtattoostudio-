'use client';

import Link from 'next/link';
import { useMemo } from 'react';
import { PhoneCall, Mail, FileText, ShieldCheck, Headphones, Scale } from 'lucide-react';
import { collection, doc, query, where } from 'firebase/firestore';
import { useCollection, useDoc, useFirestore } from '@/firebase';
import { mergeLegalPolicies, getPolicyPublicHref } from '@/lib/legal-policies';

export interface SiteSupportConfig {
  supportPhone?: string;
  supportEmail?: string;
  supportHours?: string;
  updatedAt?: string;
}

export function ContactSupportStrip({ compact = false }: { compact?: boolean }) {
  const db = useFirestore();
  const settingsRef = useMemo(
    () => (db ? doc(db, 'site_settings', 'contact_support') : null),
    [db]
  );
  const { data: supportConfig } = useDoc<SiteSupportConfig>(settingsRef);

  const policiesQuery = useMemo(
    () => (db ? query(collection(db, 'legal_policies'), where('status', '==', 'Published')) : null),
    [db]
  );
  const { data: livePolicies } = useCollection<any>(policiesQuery);

  const footerPolicies = useMemo(
    () =>
      mergeLegalPolicies(livePolicies || []).filter(
        (p) => p.status === 'Published' && p.showInFooter !== false
      ),
    [livePolicies]
  );

  const phone = (supportConfig?.supportPhone || '').trim();
  const email = (supportConfig?.supportEmail || '').trim();
  const hours = (supportConfig?.supportHours || '').trim();
  const telHref = phone ? `tel:${phone.replace(/[^\d+]/g, '')}` : '';

  return (
    <div
      className={`w-full rounded-[26px] border-2 border-sky-200/90 dark:border-sky-800/70 bg-gradient-to-r from-[#eef7ff] via-[#f4f8ff] to-[#eefbf5] dark:from-[#0c1a30] dark:via-[#0f1d35] dark:to-[#0a2320] shadow-[0_6px_0_0_rgba(147,197,253,0.45),0_14px_26px_-10px_rgba(37,99,235,0.16)] dark:shadow-[0_6px_0_0_#020617,0_14px_26px_-10px_rgba(0,0,0,0.55)] ${
        compact ? 'p-4 sm:p-5' : 'p-5 sm:p-6'
      }`}
    >
      <div className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-sky-200/70 dark:border-slate-700/70 pb-3">
          <div className="flex items-center gap-2.5">
            <span className="h-9 w-9 rounded-xl bg-sky-100 dark:bg-sky-900/60 border border-sky-200 dark:border-sky-700 text-sky-700 dark:text-sky-300 flex items-center justify-center shadow-sm shrink-0">
              <Headphones className="h-4.5 w-4.5 stroke-[2.5]" />
            </span>
            <div>
              <p className="text-xs sm:text-sm font-black uppercase tracking-wider text-slate-900 dark:text-white leading-tight">
                Contact &amp; Support Desk
              </p>
              <p className="text-[11px] font-bold text-slate-600 dark:text-slate-300">
                {hours || 'Direct Help Desk, Policy & Account Support'}
              </p>
            </div>
          </div>
          <Link
            href="/help-center"
            className="text-[11px] font-black uppercase tracking-wider text-sky-700 dark:text-sky-300 hover:underline whitespace-nowrap"
          >
            Help Center →
          </Link>
        </div>

        {/* Horizontal on desktop, clean stacked grid on mobile */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {/* 1. Help / Support Phone */}
          {phone ? (
            <a
              href={telHref}
              className="group flex items-center gap-3 p-3 rounded-2xl bg-white/90 dark:bg-slate-900/80 border border-emerald-200 dark:border-emerald-800/70 shadow-sm hover:shadow-md hover:-translate-y-0.5 transition-all min-w-0"
            >
              <span className="h-10 w-10 rounded-xl bg-emerald-100 dark:bg-emerald-950 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 flex items-center justify-center shrink-0">
                <PhoneCall className="h-5 w-5 stroke-[2.5]" />
              </span>
              <div className="min-w-0">
                <p className="text-[10px] font-black uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
                  Help / Support Phone
                </p>
                <p className="text-xs sm:text-sm font-black text-slate-900 dark:text-white truncate">
                  {phone}
                </p>
              </div>
            </a>
          ) : (
            <Link
              href="/help-center"
              className="group flex items-center gap-3 p-3 rounded-2xl bg-white/90 dark:bg-slate-900/80 border border-emerald-200 dark:border-emerald-800/70 shadow-sm hover:shadow-md hover:-translate-y-0.5 transition-all min-w-0"
            >
              <span className="h-10 w-10 rounded-xl bg-emerald-100 dark:bg-emerald-950 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 flex items-center justify-center shrink-0">
                <PhoneCall className="h-5 w-5 stroke-[2.5]" />
              </span>
              <div className="min-w-0">
                <p className="text-[10px] font-black uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
                  Help / Support Phone
                </p>
                <p className="text-xs font-extrabold text-slate-700 dark:text-slate-200 truncate">
                  Contact via Support Desk
                </p>
              </div>
            </Link>
          )}

          {/* 2. Support Email */}
          {email ? (
            <a
              href={`mailto:${email}`}
              className="group flex items-center gap-3 p-3 rounded-2xl bg-white/90 dark:bg-slate-900/80 border border-sky-200 dark:border-sky-800/70 shadow-sm hover:shadow-md hover:-translate-y-0.5 transition-all min-w-0"
            >
              <span className="h-10 w-10 rounded-xl bg-sky-100 dark:bg-sky-950 border border-sky-200 dark:border-sky-800 text-sky-700 dark:text-sky-300 flex items-center justify-center shrink-0">
                <Mail className="h-5 w-5 stroke-[2.5]" />
              </span>
              <div className="min-w-0">
                <p className="text-[10px] font-black uppercase tracking-wider text-sky-700 dark:text-sky-300">
                  Support Email
                </p>
                <p className="text-xs sm:text-sm font-black text-slate-900 dark:text-white truncate">
                  {email}
                </p>
              </div>
            </a>
          ) : (
            <Link
              href="/help-center"
              className="group flex items-center gap-3 p-3 rounded-2xl bg-white/90 dark:bg-slate-900/80 border border-sky-200 dark:border-sky-800/70 shadow-sm hover:shadow-md hover:-translate-y-0.5 transition-all min-w-0"
            >
              <span className="h-10 w-10 rounded-xl bg-sky-100 dark:bg-sky-950 border border-sky-200 dark:border-sky-800 text-sky-700 dark:text-sky-300 flex items-center justify-center shrink-0">
                <Mail className="h-5 w-5 stroke-[2.5]" />
              </span>
              <div className="min-w-0">
                <p className="text-[10px] font-black uppercase tracking-wider text-sky-700 dark:text-sky-300">
                  Support Email
                </p>
                <p className="text-xs font-extrabold text-slate-700 dark:text-slate-200 truncate">
                  Open Support Ticket
                </p>
              </div>
            </Link>
          )}

          {/* 3. Terms & Conditions */}
          <Link
            href="/terms"
            className="group flex items-center gap-3 p-3 rounded-2xl bg-white/90 dark:bg-slate-900/80 border border-purple-200 dark:border-purple-800/70 shadow-sm hover:shadow-md hover:-translate-y-0.5 transition-all min-w-0"
          >
            <span className="h-10 w-10 rounded-xl bg-purple-100 dark:bg-purple-950 border border-purple-200 dark:border-purple-800 text-purple-700 dark:text-purple-300 flex items-center justify-center shrink-0">
              <FileText className="h-5 w-5 stroke-[2.5]" />
            </span>
            <div className="min-w-0">
              <p className="text-[10px] font-black uppercase tracking-wider text-purple-700 dark:text-purple-300">
                Legal Policy
              </p>
              <p className="text-xs sm:text-sm font-black text-slate-900 dark:text-white truncate">
                Terms &amp; Conditions
              </p>
            </div>
          </Link>

          {/* 4. Privacy Policy */}
          <div className="group flex items-center gap-3 p-3 rounded-2xl bg-white/90 dark:bg-slate-900/80 border border-orange-200 dark:border-orange-800/70 shadow-sm hover:shadow-md hover:-translate-y-0.5 transition-all min-w-0">
            <Link
              href="/privacy"
              aria-label="Privacy Policy"
              className="h-10 w-10 rounded-xl bg-orange-100 dark:bg-orange-950 border border-orange-200 dark:border-orange-800 text-orange-700 dark:text-orange-300 flex items-center justify-center shrink-0"
            >
              <ShieldCheck className="h-5 w-5 stroke-[2.5]" />
            </Link>
            <div className="min-w-0 flex-1">
              <Link href="/privacy" className="block">
                <p className="text-[10px] font-black uppercase tracking-wider text-orange-700 dark:text-orange-300">
                  Data Safety
                </p>
              </Link>
              <div className="flex items-center gap-2 min-w-0">
                <Link
                  href="/privacy"
                  className="text-xs sm:text-sm font-black text-slate-900 dark:text-white truncate hover:underline"
                >
                  Privacy Policy
                </Link>
                <Link
                  href="/admin-login"
                  aria-label="Admin Portal"
                  title="Admin"
                  className="inline-flex items-center justify-center p-1 -m-1 rounded-full shrink-0 focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  <span className="block h-2.5 w-2.5 rounded-full bg-blue-600 hover:bg-blue-700 hover:scale-125 transition-transform shadow-sm shadow-blue-500/40" />
                </Link>
              </div>
            </div>
          </div>
        </div>

        {/* Dynamic Auto-Synced Legal & Policy Footer Links (Public Website & All Dashboards) */}
        {footerPolicies.length > 0 && (
          <div className="pt-3 border-t border-sky-200/70 dark:border-slate-700/70 space-y-2">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <p className="text-[10px] font-black uppercase tracking-widest text-slate-600 dark:text-slate-400 inline-flex items-center gap-1.5">
                <Scale className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" />
                Official Legal &amp; Platform Policies
              </p>
              <Link
                href="/policies"
                className="text-[10px] font-black uppercase tracking-wider text-indigo-700 dark:text-indigo-300 hover:underline"
              >
                View All Policies →
              </Link>
            </div>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
              {footerPolicies.map((policy) => (
                <Link
                  key={policy.id}
                  href={getPolicyPublicHref(policy)}
                  className="text-[11px] font-bold text-slate-700 dark:text-slate-300 hover:text-indigo-700 dark:hover:text-indigo-300 hover:underline transition-colors"
                >
                  {policy.title}
                </Link>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

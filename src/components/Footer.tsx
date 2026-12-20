'use client';

import Link from 'next/link';
import { Copyright, Diamond } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Separator } from './ui/separator';
import { ContactSupportStrip } from '@/components/ContactSupportFooter';

export function Footer() {
  const [isClient, setIsClient] = useState(false);
  const [currentYear, setCurrentYear] = useState<number | null>(null);

  useEffect(() => {
    setIsClient(true);
    setCurrentYear(new Date().getFullYear());
  }, []);

  if (!isClient || currentYear === null) return null;

  return (
    <footer className="bg-white dark:bg-[#091124] text-slate-600 dark:text-slate-400 py-10 border-t-2 border-slate-200 dark:border-slate-800 mt-auto">
      <div className="container mx-auto px-4 space-y-8">
        {/* Highlighted Contact & Legal Support Strip */}
        <ContactSupportStrip />

        <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-6">
          <div className="flex items-center gap-3">
            <div className="bg-sky-100 dark:bg-sky-900/50 p-2.5 rounded-xl border border-sky-200 dark:border-sky-800">
              <Diamond className="h-5 w-5 text-sky-700 dark:text-sky-300 rotate-45" />
            </div>
            <div>
              <h4 className="font-black text-slate-900 dark:text-white uppercase tracking-tighter text-sm">
                Dukaango Business Partner Portal
              </h4>
              <p className="text-[10px] font-bold uppercase text-slate-500 dark:text-slate-400">
                Agent, Vendor &amp; Activation Management Platform
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-6 text-[11px] font-black uppercase tracking-widest">
            <Link href="/" className="hover:text-sky-600 dark:hover:text-sky-400 transition-colors">
              Home
            </Link>
            <Link href="/apply" className="hover:text-sky-600 dark:hover:text-sky-400 transition-colors">
              Apply Jobs
            </Link>
            <Link href="/terms" className="hover:text-sky-600 dark:hover:text-sky-400 transition-colors">
              Terms
            </Link>
            <span className="inline-flex items-center gap-2">
              <Link href="/privacy" className="hover:text-sky-600 dark:hover:text-sky-400 transition-colors">
                Privacy
              </Link>
              <Link
                href="/admin-login"
                aria-label="Admin Portal"
                title="Admin"
                className="inline-flex items-center justify-center p-1 -m-1 rounded-full focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                <span className="block h-2.5 w-2.5 rounded-full bg-blue-600 hover:bg-blue-700 hover:scale-125 transition-transform shadow-sm shadow-blue-500/40" />
              </Link>
            </span>
          </div>
        </div>

        <Separator />

        <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="text-[10px] font-bold uppercase tracking-widest text-slate-500 dark:text-slate-400">
            <Copyright className="inline h-3 w-3 mr-1" />
            <span>{currentYear} Dukaango Business Partner Portal. All rights reserved.</span>
          </div>
          <div className="text-[10px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-[0.2em]">
            dukaango.com
          </div>
        </div>
      </div>
    </footer>
  );
}

'use client';

import React from 'react';
import Link from 'next/link';
import { RefreshCw, ShieldCheck, WifiOff, Home } from 'lucide-react';
import { Button } from '@/components/ui/button';

export default function OfflinePage() {
  return (
    <div className="min-h-[100dvh] w-full bg-gradient-to-br from-slate-950 via-indigo-950 to-slate-900 text-white flex items-center justify-center p-4 sm:p-6">
      <div className="max-w-md w-full rounded-[32px] border border-white/15 bg-white/10 backdrop-blur-xl p-8 text-center space-y-6 shadow-2xl">
        <div className="relative mx-auto w-24 h-24">
          <img
            src="/pwa-192x192.png"
            alt="JobConnect Pro"
            referrerPolicy="no-referrer"
            className="w-24 h-24 rounded-3xl shadow-xl border-2 border-white/25 object-cover"
          />
          <span className="absolute -bottom-2 -right-2 w-10 h-10 rounded-2xl bg-amber-500 text-slate-950 flex items-center justify-center shadow-lg border-2 border-slate-900">
            <WifiOff className="w-5 h-5" />
          </span>
        </div>

        <div className="space-y-2">
          <p className="text-[11px] font-black uppercase tracking-[0.25em] text-amber-300">
            Offline Mode
          </p>
          <h1 className="text-2xl sm:text-3xl font-black tracking-tight">
            No Internet Connection
          </h1>
          <p className="text-sm font-medium text-slate-300 leading-relaxed">
            JobConnect Pro needs an active connection to load live dashboards, applications, and verified commission updates.
          </p>
        </div>

        <div className="rounded-2xl bg-emerald-500/15 border border-emerald-400/30 p-3.5 text-left flex items-start gap-2.5 text-xs font-semibold text-emerald-100">
          <ShieldCheck className="w-4 h-4 text-emerald-300 shrink-0 mt-0.5" />
          <span>
            For your security, private candidate, worker, and admin account data is never exposed offline.
          </span>
        </div>

        <div className="flex flex-col sm:flex-row gap-3 pt-1">
          <Button
            type="button"
            onClick={() => window.location.reload()}
            className="flex-1 h-12 rounded-2xl bg-gradient-to-r from-sky-500 to-indigo-600 hover:from-sky-600 hover:to-indigo-700 text-white font-black text-xs uppercase tracking-wider shadow-lg"
          >
            <RefreshCw className="w-4 h-4 mr-2" /> Retry Connection
          </Button>
          <Button
            asChild
            variant="outline"
            className="h-12 rounded-2xl border-white/25 bg-white/10 hover:bg-white/20 text-white font-black text-xs uppercase tracking-wider"
          >
            <Link href="/">
              <Home className="w-4 h-4 mr-2" /> Home
            </Link>
          </Button>
        </div>
      </div>
    </div>
  );
}

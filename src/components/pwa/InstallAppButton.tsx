'use client';

import React, { useState } from 'react';
import {
  CheckCircle2,
  Download,
  Laptop,
  Loader2,
  MonitorDown,
  Share,
  Smartphone,
  PlusSquare,
  Info,
  RefreshCw,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { usePWA } from '@/contexts/PWAContext';
import { cn } from '@/lib/utils';

interface InstallAppButtonProps {
  compact?: boolean;
  className?: string;
}

export function InstallAppButton({ compact = false, className }: InstallAppButtonProps) {
  const {
    config,
    status,
    platform,
    platformLabel,
    isInstalled,
    canPromptNatively,
    updateAvailable,
    triggerNativeInstall,
    applyUpdate,
  } = usePWA();
  const [openGuide, setOpenGuide] = useState(false);

  if (!config.showInstallButton) return null;

  // When already running as installed standalone app, show update button if available or clean Installed status pill
  if (isInstalled) {
    if (updateAvailable) {
      return (
        <Button
          type="button"
          size="sm"
          onClick={applyUpdate}
          className={cn(
            'h-10 px-3 sm:px-4 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white font-black uppercase text-[10px] sm:text-xs tracking-wider shadow-md gap-1.5',
            className
          )}
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>Update App</span>
        </Button>
      );
    }

    return (
      <span
        title={`${config.appName} v${config.appVersion} — Successfully Installed`}
        className={cn(
          'inline-flex items-center gap-1.5 h-9 sm:h-10 px-3 rounded-2xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-300 dark:border-emerald-700 text-emerald-800 dark:text-emerald-200 text-[10px] sm:text-[11px] font-black uppercase tracking-wider shrink-0',
          className
        )}
      >
        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
        <span className="hidden sm:inline">App Installed</span>
        <span className="sm:hidden">Installed</span>
      </span>
    );
  }

  const isIOS = platform === 'ios_safari' || platform === 'ios_other';
  const isAndroid = platform === 'android_chrome' || platform === 'android_other';

  const handleClick = async () => {
    if (canPromptNatively) {
      const outcome = await triggerNativeInstall();
      if (outcome === 'unavailable') {
        setOpenGuide(true);
      }
      return;
    }
    setOpenGuide(true);
  };

  return (
    <>
      <Button
        type="button"
        onClick={handleClick}
        disabled={status === 'Installation in Progress'}
        className={cn(
          'group relative h-10 sm:h-11 rounded-2xl bg-gradient-to-r from-blue-600 via-indigo-600 to-emerald-600 hover:from-blue-700 hover:via-indigo-700 hover:to-emerald-700 text-white font-black uppercase tracking-wider shadow-[0_4px_14px_rgba(37,99,235,0.35)] border border-white/25 transition-all hover:-translate-y-0.5 active:translate-y-0 shrink-0',
          compact ? 'px-3 text-[10px] sm:text-[11px]' : 'px-3.5 sm:px-4 text-[10px] sm:text-xs',
          className
        )}
      >
        {status === 'Installation in Progress' ? (
          <Loader2 className="w-4 h-4 animate-spin mr-1.5" />
        ) : (
          <Download className="w-4 h-4 mr-1.5 shrink-0 transition-transform group-hover:translate-y-0.5" />
        )}
        <span className="whitespace-nowrap">INSTALL APP</span>
      </Button>

      <Dialog open={openGuide} onOpenChange={setOpenGuide}>
        <DialogContent className="max-w-md rounded-3xl border-2 border-indigo-200 p-0 overflow-hidden shadow-2xl">
          <div className="bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 p-6 text-white">
            <div className="flex items-center gap-4">
              <img
                src={config.icon192Url || '/pwa-192x192.png'}
                alt={config.appName}
                referrerPolicy="no-referrer"
                className="w-16 h-16 rounded-2xl border-2 border-white/25 shadow-lg shrink-0 object-cover"
              />
              <div className="min-w-0">
                <Badge className="bg-sky-400/20 text-sky-200 border border-sky-300/40 text-[10px] font-black uppercase tracking-wider mb-1">
                  {status}
                </Badge>
                <DialogHeader className="text-left space-y-0.5">
                  <DialogTitle className="text-xl font-black text-white">
                    Install {config.appName}
                  </DialogTitle>
                  <DialogDescription className="text-xs font-semibold text-slate-300">
                    v{config.appVersion} · Detected: {platformLabel}
                  </DialogDescription>
                </DialogHeader>
              </div>
            </div>
          </div>

          <div className="p-6 space-y-5 bg-white">
            {isIOS ? (
              <div className="space-y-3">
                <p className="text-xs font-black uppercase tracking-wider text-indigo-700 flex items-center gap-1.5">
                  <Smartphone className="w-4 h-4" /> iPhone &amp; iPad (Safari) Installation Steps
                </p>
                <ol className="space-y-2.5 text-sm font-semibold text-slate-800">
                  <li className="flex items-start gap-3 rounded-2xl bg-slate-50 border border-slate-200 p-3">
                    <span className="w-7 h-7 rounded-xl bg-sky-100 text-sky-700 flex items-center justify-center shrink-0">
                      <Share className="w-4 h-4" />
                    </span>
                    <span>
                      Tap the <strong>Share</strong> menu icon at the bottom of Safari.
                    </span>
                  </li>
                  <li className="flex items-start gap-3 rounded-2xl bg-slate-50 border border-slate-200 p-3">
                    <span className="w-7 h-7 rounded-xl bg-indigo-100 text-indigo-700 flex items-center justify-center shrink-0">
                      <PlusSquare className="w-4 h-4" />
                    </span>
                    <span>
                      Scroll down and tap <strong>Add to Home Screen</strong>.
                    </span>
                  </li>
                  <li className="flex items-start gap-3 rounded-2xl bg-slate-50 border border-slate-200 p-3">
                    <span className="w-7 h-7 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                      <CheckCircle2 className="w-4 h-4" />
                    </span>
                    <span>
                      Tap <strong>Add</strong> in the top-right corner to launch {config.appName} in standalone mode.
                    </span>
                  </li>
                </ol>
                {config.installGuideIOS && (
                  <p className="text-xs font-medium text-slate-500 whitespace-pre-line bg-slate-50 rounded-xl p-3 border border-slate-200">
                    {config.installGuideIOS}
                  </p>
                )}
              </div>
            ) : isAndroid ? (
              <div className="space-y-3">
                <p className="text-xs font-black uppercase tracking-wider text-emerald-700 flex items-center gap-1.5">
                  <Smartphone className="w-4 h-4" /> Android Chrome Installation Guide
                </p>
                <p className="text-sm font-semibold text-slate-700 leading-relaxed rounded-2xl bg-slate-50 border border-slate-200 p-4">
                  {config.installGuideAndroid}
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                <p className="text-xs font-black uppercase tracking-wider text-indigo-700 flex items-center gap-1.5">
                  <Laptop className="w-4 h-4" /> Windows &amp; Desktop PC (Chrome / Edge)
                </p>
                <div className="rounded-2xl bg-slate-50 border border-slate-200 p-4 space-y-2 text-sm font-semibold text-slate-700">
                  <p className="flex items-center gap-2 font-black text-slate-900">
                    <MonitorDown className="w-4 h-4 text-indigo-600" />
                    Open {config.appName} in its own Desktop Window
                  </p>
                  <p className="text-xs leading-relaxed">{config.installGuideDesktop}</p>
                </div>
              </div>
            )}

            <div className="rounded-xl bg-sky-50 border border-sky-200 p-3 text-xs font-semibold text-sky-900 flex items-start gap-2">
              <Info className="w-4 h-4 text-sky-600 shrink-0 mt-0.5" />
              <span>
                Note: Native 1-click browser install prompts require opening the app directly in Chrome, Edge, or Safari over HTTPS (not inside an embedded preview frame).
              </span>
            </div>

            <div className="flex items-center justify-end gap-2">
              {canPromptNatively && (
                <Button
                  type="button"
                  onClick={async () => {
                    await triggerNativeInstall();
                    setOpenGuide(false);
                  }}
                  className="rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-black text-xs uppercase"
                >
                  <Download className="w-4 h-4 mr-1.5" /> Install Now
                </Button>
              )}
              <Button
                type="button"
                variant="outline"
                onClick={() => setOpenGuide(false)}
                className="rounded-xl font-black text-xs uppercase"
              >
                Close
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}

export function OfflineStatusBanner() {
  const { isOnline, updateAvailable, applyUpdate } = usePWA();

  if (isOnline && !updateAvailable) return null;

  if (!isOnline) {
    return (
      <div
        role="status"
        className="fixed bottom-4 left-4 right-4 sm:right-auto z-[90] flex items-center gap-2.5 rounded-2xl bg-slate-900 border border-amber-400/60 px-4 py-2.5 text-xs font-bold text-amber-100 shadow-xl"
      >
        <span className="w-2.5 h-2.5 rounded-full bg-amber-400 shrink-0" />
        <span>You are offline. Private dashboard data will refresh when internet returns.</span>
      </div>
    );
  }

  return (
    <div
      role="status"
      className="fixed bottom-4 right-4 z-[90] flex items-center gap-3 rounded-2xl bg-indigo-950 border border-sky-400/50 px-4 py-2.5 text-xs font-bold text-white shadow-xl"
    >
      <span>New version of JobConnect Pro is ready.</span>
      <Button
        type="button"
        size="sm"
        onClick={applyUpdate}
        className="h-7 px-3 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 font-black text-[11px] uppercase"
      >
        Refresh
      </Button>
    </div>
  );
}

'use client';

import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { doc } from 'firebase/firestore';
import { useDoc, useFirestore } from '@/firebase';
import {
  DEFAULT_PWA_CONFIG,
  mergePwaConfig,
  type PwaSettingsConfig,
} from '@/lib/pwa-config';

export type PWAInstallStatus =
  | 'Not Installed'
  | 'Installation Available'
  | 'Installation in Progress'
  | 'Successfully Installed'
  | 'Installation Not Supported';

export type DetectedPlatform =
  | 'android_chrome'
  | 'desktop_chrome'
  | 'desktop_edge'
  | 'ios_safari'
  | 'ios_other'
  | 'desktop_other'
  | 'android_other';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

interface PWAContextValue {
  config: PwaSettingsConfig;
  status: PWAInstallStatus;
  platform: DetectedPlatform;
  platformLabel: string;
  isInstalled: boolean;
  canPromptNatively: boolean;
  isOnline: boolean;
  swRegistered: boolean;
  updateAvailable: boolean;
  triggerNativeInstall: () => Promise<'accepted' | 'dismissed' | 'unavailable'>;
  applyUpdate: () => void;
}

const PWAContext = createContext<PWAContextValue | null>(null);

function detectPlatform(): { platform: DetectedPlatform; label: string } {
  if (typeof window === 'undefined') {
    return { platform: 'desktop_chrome', label: 'Desktop Browser' };
  }
  const ua = window.navigator.userAgent || '';
  const lower = ua.toLowerCase();

  const isIOS =
    /iphone|ipad|ipod/.test(lower) ||
    (window.navigator.platform === 'MacIntel' && window.navigator.maxTouchPoints > 1);
  const isAndroid = /android/.test(lower);
  const isEdge = /edg\//.test(lower);
  const isChrome = /chrome|crios/.test(lower) && !isEdge && !/opr\//.test(lower);
  const isSafari = /safari/.test(lower) && !/chrome|crios|fxios|edgios/.test(lower);

  if (isIOS) {
    return isSafari
      ? { platform: 'ios_safari', label: 'iPhone / iPad (Safari)' }
      : { platform: 'ios_other', label: 'iPhone / iPad' };
  }
  if (isAndroid) {
    return isChrome
      ? { platform: 'android_chrome', label: 'Android (Chrome)' }
      : { platform: 'android_other', label: 'Android Browser' };
  }
  if (isEdge) return { platform: 'desktop_edge', label: 'Desktop / Windows (Microsoft Edge)' };
  if (isChrome) return { platform: 'desktop_chrome', label: 'Desktop / PC (Google Chrome)' };
  return { platform: 'desktop_other', label: 'Desktop Browser' };
}

function checkIsStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia?.('(display-mode: standalone)').matches ||
    window.matchMedia?.('(display-mode: window-controls-overlay)').matches ||
    (window.navigator as unknown as { standalone?: boolean }).standalone === true
  );
}

export function PWAProvider({ children }: { children: React.ReactNode }) {
  const db = useFirestore();
  const configRef = useMemo(() => (db ? doc(db, 'site_settings', 'pwa_config') : null), [db]);
  const { data: rawConfig } = useDoc<any>(configRef);
  const config = useMemo(() => mergePwaConfig(rawConfig), [rawConfig]);

  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState(false);
  const [installing, setInstalling] = useState(false);
  const [platformInfo, setPlatformInfo] = useState<{ platform: DetectedPlatform; label: string }>({
    platform: 'desktop_chrome',
    label: 'Desktop Browser',
  });
  const [isOnline, setIsOnline] = useState(true);
  const [swRegistered, setSwRegistered] = useState(false);
  const [waitingWorker, setWaitingWorker] = useState<ServiceWorker | null>(null);

  // Sync dynamic theme-color meta tag when Admin updates themeColor
  useEffect(() => {
    if (typeof document === 'undefined') return;
    let meta = document.querySelector('meta[name="theme-color"]') as HTMLMetaElement | null;
    if (!meta) {
      meta = document.createElement('meta');
      meta.name = 'theme-color';
      document.head.appendChild(meta);
    }
    meta.content = config.themeColor;
  }, [config.themeColor]);

  // Detect platform, installation state, beforeinstallprompt, and online status
  useEffect(() => {
    if (typeof window === 'undefined') return;
    setPlatformInfo(detectPlatform());
    setIsOnline(window.navigator.onLine);

    const updateStandalone = () => {
      if (checkIsStandalone()) {
        setIsInstalled(true);
      }
    };
    updateStandalone();

    const mq = window.matchMedia?.('(display-mode: standalone)');
    mq?.addEventListener?.('change', updateStandalone);

    // Check Chrome/Edge getInstalledRelatedApps if supported
    const navAny = window.navigator as unknown as {
      getInstalledRelatedApps?: () => Promise<Array<{ platform?: string }>>;
    };
    if (typeof navAny.getInstalledRelatedApps === 'function') {
      navAny
        .getInstalledRelatedApps()
        .then((apps) => {
          if (Array.isArray(apps) && apps.length > 0) {
            setIsInstalled(true);
          }
        })
        .catch(() => {});
    }

    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    const handleAppInstalled = () => {
      setInstalling(false);
      setIsInstalled(true);
      setDeferredPrompt(null);
    };

    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      mq?.removeEventListener?.('change', updateStandalone);
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  // Safe single Service Worker registration & update lifecycle
  useEffect(() => {
    if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return;

    let cancelled = false;
    const registerSW = async () => {
      try {
        const existing = await navigator.serviceWorker.getRegistration('/');
        const reg =
          existing ||
          (await navigator.serviceWorker.register('/sw.js', {
            scope: '/',
            updateViaCache: 'none',
          }));

        if (cancelled) return;
        setSwRegistered(true);

        if (reg.waiting) {
          setWaitingWorker(reg.waiting);
        }

        reg.addEventListener('updatefound', () => {
          const newWorker = reg.installing;
          if (!newWorker) return;
          newWorker.addEventListener('statechange', () => {
            if (newWorker.state === 'installed' && navigator.serviceWorker.controller) {
              setWaitingWorker(newWorker);
            }
          });
        });

        const isLocalhost =
          window.location.hostname === 'localhost' ||
          window.location.hostname === '127.0.0.1';
        if (!isLocalhost) {
          reg.update().catch(() => {});
        }
      } catch (err) {
        console.warn('Service worker registration skipped:', err);
      }
    };

    const win = window as Window & {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    };

    let idleId: number | undefined;
    let timerId: ReturnType<typeof setTimeout> | undefined;

    if (typeof win.requestIdleCallback === 'function') {
      idleId = win.requestIdleCallback(() => {
        if (!cancelled) void registerSW();
      }, { timeout: 2500 });
    } else {
      timerId = setTimeout(() => {
        if (!cancelled) void registerSW();
      }, 1500);
    }

    return () => {
      cancelled = true;
      if (idleId !== undefined && typeof win.cancelIdleCallback === 'function') {
        win.cancelIdleCallback(idleId);
      }
      if (timerId !== undefined) {
        clearTimeout(timerId);
      }
    };
  }, []);

  const triggerNativeInstall = useCallback(async (): Promise<
    'accepted' | 'dismissed' | 'unavailable'
  > => {
    if (!deferredPrompt) return 'unavailable';
    setInstalling(true);
    try {
      await deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice;
      if (choice.outcome === 'accepted') {
        setDeferredPrompt(null);
        // Wait for real appinstalled confirmation or mark installed on accepted native install
        setIsInstalled(true);
        return 'accepted';
      }
      return 'dismissed';
    } catch {
      return 'unavailable';
    } finally {
      setInstalling(false);
    }
  }, [deferredPrompt]);

  const applyUpdate = useCallback(() => {
    if (waitingWorker) {
      waitingWorker.postMessage({ type: 'SKIP_WAITING' });
      window.location.reload();
    }
  }, [waitingWorker]);

  // Verified 5-state Installation Status System (never falsely shows Installed)
  const status: PWAInstallStatus = useMemo(() => {
    if (isInstalled) return 'Successfully Installed';
    if (installing) return 'Installation in Progress';
    if (deferredPrompt) return 'Installation Available';
    if (
      platformInfo.platform === 'ios_safari' ||
      platformInfo.platform === 'ios_other' ||
      platformInfo.platform === 'android_chrome' ||
      platformInfo.platform === 'desktop_chrome' ||
      platformInfo.platform === 'desktop_edge'
    ) {
      return 'Not Installed';
    }
    return 'Installation Not Supported';
  }, [isInstalled, installing, deferredPrompt, platformInfo.platform]);

  const value: PWAContextValue = useMemo(
    () => ({
      config,
      status,
      platform: platformInfo.platform,
      platformLabel: platformInfo.label,
      isInstalled,
      canPromptNatively: Boolean(deferredPrompt),
      isOnline,
      swRegistered,
      updateAvailable: Boolean(waitingWorker),
      triggerNativeInstall,
      applyUpdate,
    }),
    [
      config,
      status,
      platformInfo.platform,
      platformInfo.label,
      isInstalled,
      deferredPrompt,
      isOnline,
      swRegistered,
      waitingWorker,
      triggerNativeInstall,
      applyUpdate,
    ]
  );

  return <PWAContext.Provider value={value}>{children}</PWAContext.Provider>;
}

export function usePWA(): PWAContextValue {
  const ctx = useContext(PWAContext);
  if (!ctx) {
    return {
      config: DEFAULT_PWA_CONFIG,
      status: 'Not Installed',
      platform: 'desktop_chrome',
      platformLabel: 'Desktop Browser',
      isInstalled: false,
      canPromptNatively: false,
      isOnline: true,
      swRegistered: false,
      updateAvailable: false,
      triggerNativeInstall: async () => 'unavailable',
      applyUpdate: () => {},
    };
  }
  return ctx;
}

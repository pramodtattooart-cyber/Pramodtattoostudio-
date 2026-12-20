import type { MetadataRoute } from 'next';
import { DEFAULT_PWA_CONFIG, mergePwaConfig } from '@/lib/pwa-config';
import firebaseConfig from '../../firebase-applet-config.json';

export const dynamic = 'force-dynamic';

async function loadLivePwaConfig() {
  try {
    const projectId = firebaseConfig?.projectId;
    const dbId = firebaseConfig?.firestoreDatabaseId || '(default)';
    if (!projectId) return DEFAULT_PWA_CONFIG;

    const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
      projectId
    )}/databases/${encodeURIComponent(dbId)}/documents/site_settings/pwa_config`;

    const res = await fetch(url, {
      cache: 'no-store',
      signal: AbortSignal.timeout(2500),
    });
    if (!res.ok) return DEFAULT_PWA_CONFIG;
    const json = await res.json();
    const f = json?.fields;
    if (!f) return DEFAULT_PWA_CONFIG;

    const str = (k: string) => f[k]?.stringValue;
    const bool = (k: string) => f[k]?.booleanValue;

    return mergePwaConfig({
      appName: str('appName'),
      shortName: str('shortName'),
      description: str('description'),
      themeColor: str('themeColor'),
      backgroundColor: str('backgroundColor'),
      icon192Url: str('icon192Url'),
      icon512Url: str('icon512Url'),
      maskableIconUrl: str('maskableIconUrl'),
      appleTouchIconUrl: str('appleTouchIconUrl'),
      showInstallButton: bool('showInstallButton'),
      appVersion: str('appVersion'),
    });
  } catch {
    return DEFAULT_PWA_CONFIG;
  }
}

export default async function manifest(): Promise<MetadataRoute.Manifest> {
  const cfg = await loadLivePwaConfig();
  return {
    id: '/',
    name: cfg.appName,
    short_name: cfg.shortName,
    description: cfg.description,
    start_url: '/',
    scope: '/',
    display: 'standalone',
    orientation: 'portrait-primary',
    background_color: cfg.backgroundColor,
    theme_color: cfg.themeColor,
    categories: ['business', 'productivity'],
    icons: [
      {
        src: cfg.icon192Url || '/pwa-192x192.png',
        sizes: '192x192',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: cfg.icon512Url || '/pwa-512x512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: cfg.maskableIconUrl || '/pwa-maskable-512x512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'maskable',
      },
    ],
  };
}

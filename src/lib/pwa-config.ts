export interface PwaSettingsConfig {
  appName: string;
  shortName: string;
  description: string;
  themeColor: string;
  backgroundColor: string;
  icon192Url: string;
  icon512Url: string;
  maskableIconUrl: string;
  appleTouchIconUrl: string;
  showInstallButton: boolean;
  appVersion: string;
  installGuideAndroid: string;
  installGuideDesktop: string;
  installGuideIOS: string;
  updatedAt?: string;
  updatedBy?: string;
}

export const DEFAULT_PWA_CONFIG: PwaSettingsConfig = {
  appName: 'JobConnect Pro',
  shortName: 'JobConnect',
  description:
    'Apply directly to verified jobs, manage your Agent ID, track vendor referrals, and monitor performance on JobConnect Pro.',
  themeColor: '#1d4ed8',
  backgroundColor: '#0f172a',
  icon192Url: '/pwa-192x192.png',
  icon512Url: '/pwa-512x512.png',
  maskableIconUrl: '/pwa-maskable-512x512.png',
  appleTouchIconUrl: '/apple-touch-icon.png',
  showInstallButton: true,
  appVersion: '2.4.0',
  installGuideAndroid:
    'Tap the browser menu (⋮) in Chrome on Android and select "Install app" or "Add to Home screen", then confirm Install.',
  installGuideDesktop:
    'Click the Install icon in the Chrome or Microsoft Edge address bar (or browser menu → Apps → Install JobConnect Pro) to open it as a desktop app.',
  installGuideIOS:
    '1. Tap the Share button (square with up arrow) at the bottom of Safari.\n2. Scroll down and tap "Add to Home Screen".\n3. Tap "Add" in the top-right corner to install JobConnect Pro.',
};

export function mergePwaConfig(raw: any): PwaSettingsConfig {
  if (!raw || typeof raw !== 'object') return DEFAULT_PWA_CONFIG;
  const rawShort = String(raw.shortName || DEFAULT_PWA_CONFIG.shortName).trim();
  return {
    appName: String(raw.appName || DEFAULT_PWA_CONFIG.appName).trim().slice(0, 60),
    shortName: (rawShort || DEFAULT_PWA_CONFIG.shortName).slice(0, 12),
    description: String(raw.description || DEFAULT_PWA_CONFIG.description).trim().slice(0, 260),
    themeColor: /^#[0-9a-fA-F]{6}$/.test(String(raw.themeColor || ''))
      ? String(raw.themeColor)
      : DEFAULT_PWA_CONFIG.themeColor,
    backgroundColor: /^#[0-9a-fA-F]{6}$/.test(String(raw.backgroundColor || ''))
      ? String(raw.backgroundColor)
      : DEFAULT_PWA_CONFIG.backgroundColor,
    icon192Url: String(raw.icon192Url || DEFAULT_PWA_CONFIG.icon192Url).trim(),
    icon512Url: String(raw.icon512Url || DEFAULT_PWA_CONFIG.icon512Url).trim(),
    maskableIconUrl: String(raw.maskableIconUrl || DEFAULT_PWA_CONFIG.maskableIconUrl).trim(),
    appleTouchIconUrl: String(raw.appleTouchIconUrl || DEFAULT_PWA_CONFIG.appleTouchIconUrl).trim(),
    showInstallButton: raw.showInstallButton !== false,
    appVersion: String(raw.appVersion || DEFAULT_PWA_CONFIG.appVersion).trim().slice(0, 24),
    installGuideAndroid: String(
      raw.installGuideAndroid || DEFAULT_PWA_CONFIG.installGuideAndroid
    ).trim(),
    installGuideDesktop: String(
      raw.installGuideDesktop || DEFAULT_PWA_CONFIG.installGuideDesktop
    ).trim(),
    installGuideIOS: String(raw.installGuideIOS || DEFAULT_PWA_CONFIG.installGuideIOS).trim(),
    updatedAt: raw.updatedAt,
    updatedBy: raw.updatedBy,
  };
}

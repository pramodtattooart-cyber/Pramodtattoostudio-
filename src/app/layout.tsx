
import type { ReactNode } from 'react';
import type { Metadata, Viewport } from 'next';
import { Inter, Poppins } from 'next/font/google';
import './globals.css';
import { Toaster } from "@/components/ui/toaster";
import { FirebaseClientProvider } from '@/firebase';
import { AuthProvider } from '@/contexts/AuthContext';
import { ThemeProvider } from '@/contexts/ThemeContext';
import { PWAProvider } from '@/contexts/PWAContext';
import { OfflineStatusBanner } from '@/components/pwa/InstallAppButton';
import { DashboardShell } from '@/components/DashboardShell';

const inter = Inter({ subsets: ['latin'], variable: '--font-sans' });
const poppins = Poppins({
  subsets: ['latin'],
  weight: ['400', '600', '700', '900'],
  variable: '--font-headline',
});

export const metadata: Metadata = {
  title: 'Dukaango Job Hub – JobConnect Pro Portal',
  description: 'Apply directly to verified jobs, view official job posters, and manage your Agent ID & referral earnings on Dukaango Job Hub / JobConnect Pro.',
  manifest: '/manifest.webmanifest',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'default',
    title: 'JobConnect',
  },
  icons: {
    icon: [
      { url: '/icon.svg', type: 'image/svg+xml' },
      { url: '/pwa-192x192.png', sizes: '192x192', type: 'image/png' },
      { url: '/pwa-512x512.png', sizes: '512x512', type: 'image/png' },
    ],
    apple: [{ url: '/apple-touch-icon.png', sizes: '180x180', type: 'image/png' }],
  },
  openGraph: {
    type: 'website',
    siteName: 'Dukaango Job Hub – JobConnect Pro',
    title: 'Dukaango Job Hub – JobConnect Pro Portal',
    description: 'Apply directly to verified jobs, view official job posters, and manage your Agent ID & referral earnings on Dukaango Job Hub / JobConnect Pro.',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Dukaango Job Hub – JobConnect Pro Portal',
    description: 'Apply directly to verified jobs, view official job posters, and manage your Agent ID & referral earnings on Dukaango Job Hub / JobConnect Pro.',
  },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: '#1d4ed8',
};

export const dynamic = 'force-dynamic';

/**
 * Root Layout (Server Component)
 * 
 * Handles the base HTML structure and font variables.
 * Client-side logic is moved to DashboardShell to prevent hydration errors.
 */
export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={`${inter.variable} ${poppins.variable}`} suppressHydrationWarning>
      <body className="bg-slate-50 dark:bg-[#060b16] text-slate-900 dark:text-slate-100 min-h-[100dvh] w-full overflow-x-hidden antialiased transition-colors duration-300" suppressHydrationWarning>
        <ThemeProvider>
          <FirebaseClientProvider>
            <AuthProvider>
              <PWAProvider>
                <OfflineStatusBanner />
                <DashboardShell>
                  {children}
                </DashboardShell>
                <Toaster />
              </PWAProvider>
            </AuthProvider>
          </FirebaseClientProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}

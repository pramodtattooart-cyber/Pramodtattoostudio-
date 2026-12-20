import { headers } from 'next/headers';

/**
 * Resolves the absolute public origin (https://...) for OpenGraph og:url & og:image tags
 * in Next.js Server Components.
 */
export async function resolveServerOrigin(): Promise<string> {
  try {
    const h = await headers();
    const forwardedHost = h.get('x-forwarded-host') || h.get('host');
    const forwardedProto = h.get('x-forwarded-proto') || 'https';
    if (forwardedHost) {
      const cleanHost = forwardedHost.split(',')[0].trim();
      const cleanProto = forwardedProto.split(',')[0].trim();
      const proto = cleanHost.startsWith('localhost') || cleanHost.startsWith('127.0.0.1') ? 'http' : cleanProto;
      return `${proto}://${cleanHost}`;
    }
  } catch {
    // Fallback to env below
  }

  const envUrl = (process.env.APP_URL || process.env.NEXT_PUBLIC_APP_URL || '').trim().replace(/\/+$/, '');
  if (envUrl) return envUrl;

  return 'https://jobconnectpro.app';
}

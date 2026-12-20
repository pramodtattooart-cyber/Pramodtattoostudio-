import { initializeApp, getApps } from 'firebase/app';
import { getFirestore } from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';

const BRIDGE_APP_NAME = 'external-referral-bridge';

export function getBridgeFirestore() {
  const existing = getApps().find((app) => app.name === BRIDGE_APP_NAME);
  const app = existing ?? initializeApp(firebaseConfig, BRIDGE_APP_NAME);
  return firebaseConfig.firestoreDatabaseId && firebaseConfig.firestoreDatabaseId !== '(default)'
    ? getFirestore(app, firebaseConfig.firestoreDatabaseId)
    : getFirestore(app);
}

/**
 * Builds strict CORS headers for external website webhook & referral lookup calls.
 * Never allows credentials and only reflects valid http(s) origins (no wildcard `*`).
 */
export function buildExternalCorsHeaders(request: Request): Record<string, string> {
  const headers: Record<string, string> = {
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization, x-webhook-secret, x-api-key',
    'Vary': 'Origin',
  };

  const origin = request.headers.get('origin');
  if (origin) {
    try {
      const parsed = new URL(origin);
      const isHttps = parsed.protocol === 'https:';
      const isLocalDev =
        parsed.protocol === 'http:' &&
        (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1');
      if (isHttps || isLocalDev) {
        headers['Access-Control-Allow-Origin'] = parsed.origin;
      }
    } catch {
      // Ignore malformed Origin header
    }
  }

  return headers;
}

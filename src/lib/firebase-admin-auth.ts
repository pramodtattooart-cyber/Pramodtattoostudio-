import crypto from 'node:crypto';
import firebaseConfig from '../../firebase-applet-config.json';

const FIREBASE_CERTS_URL =
  'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';

export interface DecodedFirebaseIdToken {
  uid: string;
  sub: string;
  aud: string;
  iss: string;
  exp: number;
  iat: number;
  auth_time?: number;
  email?: string;
  email_verified?: boolean;
  admin?: boolean;
  role?: string;
  [key: string]: unknown;
}

interface CertCache {
  certs: Record<string, string>;
  expiresAtMs: number;
}

let certCache: CertCache | null = null;

function createAuthError(code: string, message: string): Error & { code: string } {
  const err = new Error(message) as Error & { code: string };
  err.code = code;
  return err;
}

function decodeBase64UrlJson<T>(segment: string): T {
  const normalized = segment.replace(/-/g, '+').replace(/_/g, '/');
  const padded = normalized + '='.repeat((4 - (normalized.length % 4)) % 4);
  const raw = Buffer.from(padded, 'base64').toString('utf8');
  return JSON.parse(raw) as T;
}

function decodeBase64UrlBuffer(segment: string): Buffer {
  const normalized = segment.replace(/-/g, '+').replace(/_/g, '/');
  const padded = normalized + '='.repeat((4 - (normalized.length % 4)) % 4);
  return Buffer.from(padded, 'base64');
}

async function fetchPublicCerts(forceRefresh = false): Promise<Record<string, string>> {
  if (!forceRefresh && certCache && Date.now() < certCache.expiresAtMs) {
    return certCache.certs;
  }

  const res = await fetch(FIREBASE_CERTS_URL, {
    method: 'GET',
    signal: AbortSignal.timeout(7000),
    cache: 'no-store',
  });

  if (!res.ok) {
    throw createAuthError('auth/internal-error', `Failed to fetch Firebase public keys (${res.status})`);
  }

  const certs = (await res.json()) as Record<string, string>;
  const cacheControl = res.headers.get('cache-control') || '';
  const maxAgeMatch = cacheControl.match(/max-age=(\d+)/i);
  const maxAgeSec = maxAgeMatch ? Math.max(60, Number(maxAgeMatch[1])) : 3600;

  certCache = {
    certs,
    expiresAtMs: Date.now() + maxAgeSec * 1000,
  };

  return certs;
}

function getExpectedProjectId(): string {
  return (process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || firebaseConfig.projectId || '').trim();
}

/**
 * Cryptographically verifies a Firebase Auth ID token using Google's official X.509
 * public certificates and Node's native crypto module (zero external SDK bloat).
 */
export async function verifyFirebaseIdToken(idToken: string): Promise<DecodedFirebaseIdToken> {
  if (!idToken || typeof idToken !== 'string') {
    throw createAuthError('auth/argument-error', 'ID token must be a non-empty string.');
  }

  const parts = idToken.split('.');
  if (parts.length !== 3) {
    throw createAuthError('auth/argument-error', 'Malformed Firebase ID token.');
  }

  const [headerPart, payloadPart, signaturePart] = parts;

  let header: { alg?: string; kid?: string };
  let payload: Record<string, any>;
  try {
    header = decodeBase64UrlJson<{ alg?: string; kid?: string }>(headerPart);
    payload = decodeBase64UrlJson<Record<string, any>>(payloadPart);
  } catch {
    throw createAuthError('auth/argument-error', 'Unable to decode Firebase ID token.');
  }

  if (header.alg !== 'RS256' || !header.kid || typeof header.kid !== 'string') {
    throw createAuthError('auth/argument-error', 'Unsupported Firebase ID token header.');
  }

  const projectId = getExpectedProjectId();
  if (!projectId) {
    throw createAuthError('auth/internal-error', 'Firebase projectId is not configured.');
  }

  const now = Math.floor(Date.now() / 1000);
  if (typeof payload.exp !== 'number' || payload.exp <= now) {
    throw createAuthError('auth/id-token-expired', 'Firebase ID token has expired.');
  }
  if (typeof payload.iat !== 'number' || payload.iat > now + 300) {
    throw createAuthError('auth/argument-error', 'Firebase ID token issued-at time is invalid.');
  }
  if (payload.auth_time !== undefined && (typeof payload.auth_time !== 'number' || payload.auth_time > now + 300)) {
    throw createAuthError('auth/argument-error', 'Firebase ID token auth_time is invalid.');
  }
  if (payload.aud !== projectId) {
    throw createAuthError('auth/argument-error', 'Firebase ID token audience mismatch.');
  }
  if (payload.iss !== `https://securetoken.google.com/${projectId}`) {
    throw createAuthError('auth/argument-error', 'Firebase ID token issuer mismatch.');
  }
  if (typeof payload.sub !== 'string' || payload.sub.length === 0 || payload.sub.length > 128) {
    throw createAuthError('auth/argument-error', 'Firebase ID token subject is invalid.');
  }

  let certs = await fetchPublicCerts(false);
  let certPem = certs[header.kid];
  if (!certPem) {
    certs = await fetchPublicCerts(true);
    certPem = certs[header.kid];
  }
  if (!certPem) {
    throw createAuthError('auth/argument-error', 'Firebase ID token signed by unknown key.');
  }

  const verifier = crypto.createVerify('RSA-SHA256');
  verifier.update(`${headerPart}.${payloadPart}`);
  verifier.end();

  const signatureBuf = decodeBase64UrlBuffer(signaturePart);
  const valid = verifier.verify(certPem, signatureBuf);
  if (!valid) {
    throw createAuthError('auth/argument-error', 'Invalid Firebase ID token signature.');
  }

  return {
    ...payload,
    uid: payload.sub,
  } as DecodedFirebaseIdToken;
}

export const getPrimaryAdmin = () => ({ projectId: getExpectedProjectId() });

export const primaryAuth = () => ({
  verifyIdToken: verifyFirebaseIdToken,
});

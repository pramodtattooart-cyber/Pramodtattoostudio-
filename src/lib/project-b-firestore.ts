import crypto from 'node:crypto';

interface SecondaryCredentials {
  projectId: string;
  clientEmail: string;
  privateKey: string;
}

interface CachedToken {
  cacheKey: string;
  accessToken: string;
  expiresAtMs: number;
}

let cachedToken: CachedToken | null = null;

function normalizePrivateKey(raw?: string): string | null {
  if (!raw) return null;
  let cleaned = raw.trim();
  if (
    (cleaned.startsWith('"') && cleaned.endsWith('"')) ||
    (cleaned.startsWith("'") && cleaned.endsWith("'"))
  ) {
    cleaned = cleaned.slice(1, -1).trim();
  }

  cleaned = cleaned.replace(/\\n/g, '\n').replace(/\r\n/g, '\n');

  if (!cleaned.includes('-----BEGIN') && cleaned.length > 32) {
    try {
      const decoded = Buffer.from(cleaned, 'base64').toString('utf8').trim();
      if (decoded.includes('-----BEGIN') && decoded.includes('-----END')) {
        cleaned = decoded.replace(/\r\n/g, '\n');
      }
    } catch {
      // Ignore base64 decode errors and validate below
    }
  }

  if (cleaned.includes('-----BEGIN') && cleaned.includes('-----END')) {
    return cleaned;
  }

  return null;
}

export function getSecondaryCredentials(): SecondaryCredentials | null {
  const projectId = process.env.SECOND_FIREBASE_PROJECT_ID?.trim();
  const clientEmail = process.env.SECOND_FIREBASE_CLIENT_EMAIL?.trim();
  const privateKey = normalizePrivateKey(process.env.SECOND_FIREBASE_PRIVATE_KEY);

  if (!projectId || !clientEmail || !privateKey) {
    return null;
  }

  return { projectId, clientEmail, privateKey };
}

function base64UrlEncode(input: Buffer | string): string {
  return Buffer.from(input)
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
}

async function getAccessToken(creds: SecondaryCredentials): Promise<string> {
  const cacheKey = `${creds.projectId}:${creds.clientEmail}`;
  if (cachedToken && cachedToken.cacheKey === cacheKey && Date.now() < cachedToken.expiresAtMs - 60_000) {
    return cachedToken.accessToken;
  }

  const now = Math.floor(Date.now() / 1000);
  const header = base64UrlEncode(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const payload = base64UrlEncode(
    JSON.stringify({
      iss: creds.clientEmail,
      scope: 'https://www.googleapis.com/auth/datastore',
      aud: 'https://oauth2.googleapis.com/token',
      exp: now + 3600,
      iat: now,
    })
  );

  const signingInput = `${header}.${payload}`;
  const signer = crypto.createSign('RSA-SHA256');
  signer.update(signingInput);
  const signature = base64UrlEncode(signer.sign(creds.privateKey));
  const assertion = `${signingInput}.${signature}`;

  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion,
    }).toString(),
    signal: AbortSignal.timeout(8000),
    cache: 'no-store',
  });

  if (!res.ok) {
    const txt = await res.text().catch(() => '');
    throw new Error(`OAuth2 token request failed (${res.status}): ${txt.slice(0, 200)}`);
  }

  const data = (await res.json()) as { access_token: string; expires_in?: number };
  cachedToken = {
    cacheKey,
    accessToken: data.access_token,
    expiresAtMs: Date.now() + (Number(data.expires_in) || 3600) * 1000,
  };
  return data.access_token;
}

function decodeFirestoreValue(val: any): any {
  if (!val || typeof val !== 'object') return undefined;
  if ('nullValue' in val) return null;
  if ('stringValue' in val) return val.stringValue;
  if ('booleanValue' in val) return Boolean(val.booleanValue);
  if ('integerValue' in val) return Number(val.integerValue);
  if ('doubleValue' in val) return Number(val.doubleValue);
  if ('timestampValue' in val) return val.timestampValue;
  if ('referenceValue' in val) return val.referenceValue;
  if ('geoPointValue' in val) return val.geoPointValue;
  if ('bytesValue' in val) return val.bytesValue;
  if ('arrayValue' in val) {
    const vals = Array.isArray(val.arrayValue?.values) ? val.arrayValue.values : [];
    return vals.map(decodeFirestoreValue);
  }
  if ('mapValue' in val) {
    return decodeFirestoreFields(val.mapValue?.fields || {});
  }
  return undefined;
}

function decodeFirestoreFields(fields: Record<string, any> = {}): Record<string, any> {
  const out: Record<string, any> = {};
  for (const [k, v] of Object.entries(fields)) {
    out[k] = decodeFirestoreValue(v);
  }
  return out;
}

function encodeFirestoreValue(val: unknown): Record<string, any> {
  if (val === null || val === undefined) return { nullValue: null };
  if (typeof val === 'string') return { stringValue: val };
  if (typeof val === 'boolean') return { booleanValue: val };
  if (typeof val === 'number') {
    return Number.isInteger(val) ? { integerValue: String(val) } : { doubleValue: val };
  }
  if (Array.isArray(val)) {
    return { arrayValue: { values: val.map((item) => encodeFirestoreValue(item)) } };
  }
  return { stringValue: String(val) };
}

export interface ProjectBDocSnapshot {
  id: string;
  exists: boolean;
  data: () => Record<string, any>;
}

export interface ProjectBQuerySnapshot {
  empty: boolean;
  docs: ProjectBDocSnapshot[];
  forEach: (cb: (docSnap: ProjectBDocSnapshot) => void) => void;
}

export function createProjectBFirestoreClient() {
  const creds = getSecondaryCredentials();
  if (!creds) {
    throw new Error('Secondary Firebase Project B credentials are not configured.');
  }

  const baseUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    creds.projectId
  )}/databases/(default)/documents`;

  return {
    collection(collectionName: string) {
      const safeCol = encodeURIComponent(collectionName);
      return {
        doc(docId: string) {
          return {
            async get(): Promise<ProjectBDocSnapshot> {
              const token = await getAccessToken(creds);
              const res = await fetch(`${baseUrl}/${safeCol}/${encodeURIComponent(docId)}`, {
                method: 'GET',
                headers: { Authorization: `Bearer ${token}` },
                signal: AbortSignal.timeout(8000),
                cache: 'no-store',
              });

              if (res.status === 404) {
                return { id: docId, exists: false, data: () => ({}) };
              }
              if (!res.ok) {
                throw new Error(`Firestore REST get failed (${res.status})`);
              }
              const json = await res.json();
              const decoded = decodeFirestoreFields(json.fields || {});
              return { id: docId, exists: true, data: () => decoded };
            },
          };
        },
        where(field: string, op: '==' | 'in', value: string | string[]) {
          let limitCount = 50;
          const queryBuilder = {
            limit(n: number) {
              limitCount = n;
              return queryBuilder;
            },
            async get(): Promise<ProjectBQuerySnapshot> {
              const token = await getAccessToken(creds);
              const structuredQuery: Record<string, any> = {
                from: [{ collectionId: collectionName }],
                where: {
                  fieldFilter: {
                    field: { fieldPath: field },
                    op: op === 'in' ? 'IN' : 'EQUAL',
                    value:
                      op === 'in'
                        ? encodeFirestoreValue(Array.isArray(value) ? value : [value])
                        : encodeFirestoreValue(value),
                  },
                },
                limit: limitCount,
              };

              const res = await fetch(`${baseUrl}:runQuery`, {
                method: 'POST',
                headers: {
                  Authorization: `Bearer ${token}`,
                  'Content-Type': 'application/json',
                },
                body: JSON.stringify({ structuredQuery }),
                signal: AbortSignal.timeout(8000),
                cache: 'no-store',
              });

              if (!res.ok) {
                throw new Error(`Firestore REST query failed (${res.status})`);
              }

              const rows = (await res.json()) as Array<{ document?: { name: string; fields?: Record<string, any> } }>;
              const docs: ProjectBDocSnapshot[] = [];
              for (const row of rows) {
                if (!row.document?.name) continue;
                const id = row.document.name.split('/').pop() || '';
                const decoded = decodeFirestoreFields(row.document.fields || {});
                docs.push({
                  id,
                  exists: true,
                  data: () => decoded,
                });
              }

              return {
                empty: docs.length === 0,
                docs,
                forEach(cb) {
                  docs.forEach(cb);
                },
              };
            },
          };
          return queryBuilder;
        },
      };
    },
  };
}

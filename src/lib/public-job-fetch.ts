import firebaseConfig from '../../firebase-applet-config.json';

export interface PublicJobRecord {
  id: string;
  shortCode: string;
  title: string;
  companyName: string;
  location: string;
  jobType: string;
  salaryMin: number;
  salaryMax: number;
  salaryPeriod: string;
  earningsType: string;
  description: string;
  responsibilities: string;
  qualification: string;
  experience: string;
  vacancies: number;
  workingHours: string;
  trainingFee: number;
  status: string;
  posterUrl: string;
  bannerUrl: string;
  photoUrl: string;
  logoUrl: string;
  createdAt: string;
}

function parseFirestoreValue(val: any): any {
  if (!val || typeof val !== 'object') return undefined;
  if ('stringValue' in val) return val.stringValue;
  if ('integerValue' in val) return Number(val.integerValue);
  if ('doubleValue' in val) return Number(val.doubleValue);
  if ('booleanValue' in val) return Boolean(val.booleanValue);
  if ('timestampValue' in val) return val.timestampValue;
  if ('nullValue' in val) return null;
  if ('arrayValue' in val) {
    return Array.isArray(val.arrayValue?.values)
      ? val.arrayValue.values.map(parseFirestoreValue)
      : [];
  }
  if ('mapValue' in val) {
    const out: Record<string, any> = {};
    const fields = val.mapValue?.fields || {};
    for (const [k, v] of Object.entries(fields)) {
      out[k] = parseFirestoreValue(v);
    }
    return out;
  }
  return undefined;
}

function mapFirestoreDoc(docJson: any, fallbackId = ''): PublicJobRecord | null {
  if (!docJson || !docJson.fields) return null;
  const f = docJson.fields;
  const rawName = String(docJson.name || '');
  const docId = rawName.includes('/') ? rawName.split('/').pop() || fallbackId : fallbackId;

  const getStr = (key: string, fallback = '') => {
    const parsed = parseFirestoreValue(f[key]);
    return typeof parsed === 'string' ? parsed : fallback;
  };
  const getNum = (key: string, fallback = 0) => {
    const parsed = parseFirestoreValue(f[key]);
    const n = Number(parsed);
    return Number.isFinite(n) ? n : fallback;
  };

  const photoUrls = parseFirestoreValue(f.photoUrls);
  const firstArrayPhoto = Array.isArray(photoUrls) && typeof photoUrls[0] === 'string' ? photoUrls[0] : '';

  return {
    id: docId || getStr('id', fallbackId),
    shortCode: getStr('shortCode', docId || fallbackId),
    title: getStr('title', 'Job Opportunity'),
    companyName: getStr('companyName', 'JobConnect Pro Partner'),
    location: getStr('location', 'Pan India'),
    jobType: getStr('jobType', 'Full Time'),
    salaryMin: getNum('salaryMin', 0),
    salaryMax: getNum('salaryMax', 0),
    salaryPeriod: getStr('salaryPeriod', 'Monthly'),
    earningsType: getStr('earningsType', 'Fixed + Incentive'),
    description: getStr('description', ''),
    responsibilities: getStr('responsibilities', ''),
    qualification: getStr('qualification', '10th / 12th / Any'),
    experience: getStr('experience', 'Fresher / Experienced'),
    vacancies: getNum('vacancies', 10),
    workingHours: getStr('workingHours', 'Flexible'),
    trainingFee: getNum('trainingFee', 0),
    status: getStr('status', 'Published'),
    posterUrl: getStr('posterUrl', '') || getStr('photoUrl', '') || firstArrayPhoto,
    bannerUrl: getStr('bannerUrl', ''),
    photoUrl: getStr('photoUrl', '') || getStr('posterUrl', '') || firstArrayPhoto,
    logoUrl: getStr('logoUrl', ''),
    createdAt: getStr('createdAt', ''),
  };
}

/**
 * Fetches a public job posting by document ID or shortCode via Firestore REST API.
 * Because `jobs` has `allow read: if true` in firestore.rules, this works reliably
 * in Next.js Server Components (`generateMetadata`) and API routes with zero IAM setup.
 */
export async function fetchPublicJobByCode(rawCode: string): Promise<PublicJobRecord | null> {
  const code = String(rawCode || '').trim();
  if (!code || !/^[a-zA-Z0-9_-]{1,128}$/.test(code)) {
    return null;
  }

  const projectId = firebaseConfig.projectId;
  const databaseId = firebaseConfig.firestoreDatabaseId || '(default)';
  const apiKey = firebaseConfig.apiKey;
  const baseApi = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    projectId
  )}/databases/${encodeURIComponent(databaseId)}/documents`;

  // 1. Direct lookup by document ID
  try {
    const directRes = await fetch(
      `${baseApi}/jobs/${encodeURIComponent(code)}?key=${encodeURIComponent(apiKey)}`,
      { next: { revalidate: 60 } }
    );
    if (directRes.ok) {
      const json = await directRes.json();
      const mapped = mapFirestoreDoc(json, code);
      if (mapped) return mapped;
    }
  } catch {
    // Fall through to shortCode query
  }

  // 2. Fallback lookup by shortCode (case-insensitive uppercase match)
  try {
    const queryRes = await fetch(`${baseApi}:runQuery?key=${encodeURIComponent(apiKey)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        structuredQuery: {
          from: [{ collectionId: 'jobs' }],
          where: {
            fieldFilter: {
              field: { fieldPath: 'shortCode' },
              op: 'EQUAL',
              value: { stringValue: code.toUpperCase() },
            },
          },
          limit: 1,
        },
      }),
      next: { revalidate: 60 },
    });

    if (queryRes.ok) {
      const rows = await queryRes.json();
      if (Array.isArray(rows)) {
        for (const row of rows) {
          if (row?.document) {
            const mapped = mapFirestoreDoc(row.document, code);
            if (mapped) return mapped;
          }
        }
      }
    }
  } catch {
    // Ignore transient errors
  }

  return null;
}

/**
 * Fetches the newest Published job via Firestore REST API for default/general
 * /apply/form metadata and fallback poster generation.
 */
export async function fetchLatestPublicJob(): Promise<PublicJobRecord | null> {
  const projectId = firebaseConfig.projectId;
  const databaseId = firebaseConfig.firestoreDatabaseId || '(default)';
  const apiKey = firebaseConfig.apiKey;
  const baseApi = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    projectId
  )}/databases/${encodeURIComponent(databaseId)}/documents`;

  try {
    const queryRes = await fetch(`${baseApi}:runQuery?key=${encodeURIComponent(apiKey)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        structuredQuery: {
          from: [{ collectionId: 'jobs' }],
          where: {
            fieldFilter: {
              field: { fieldPath: 'status' },
              op: 'EQUAL',
              value: { stringValue: 'Published' },
            },
          },
          limit: 5,
        },
      }),
      next: { revalidate: 60 },
    });

    if (queryRes.ok) {
      const rows = await queryRes.json();
      if (Array.isArray(rows)) {
        const mapped = rows
          .map((row) => (row?.document ? mapFirestoreDoc(row.document) : null))
          .filter((item): item is PublicJobRecord => Boolean(item));
        if (mapped.length > 0) {
          mapped.sort((a, b) => Date.parse(b.createdAt || '') - Date.parse(a.createdAt || ''));
          return mapped[0];
        }
      }
    }
  } catch {
    // Ignore transient errors
  }

  return null;
}

export function buildJobSocialDescription(job: PublicJobRecord): string {
  const parts: string[] = [];
  if (job.companyName) parts.push(job.companyName);
  if (job.salaryMin > 0 || job.salaryMax > 0) {
    const minStr = job.salaryMin > 0 ? `₹${job.salaryMin.toLocaleString('en-IN')}` : '';
    const maxStr = job.salaryMax > 0 ? `₹${job.salaryMax.toLocaleString('en-IN')}` : '';
    const range = minStr && maxStr ? `${minStr}–${maxStr}` : maxStr || minStr;
    parts.push(`Salary: ${range}/${job.salaryPeriod || 'Month'}`);
  }
  if (job.location) parts.push(`Location: ${job.location}`);
  if (job.jobType) parts.push(job.jobType);
  const summary = parts.join(' • ');
  const desc = job.description ? job.description.replace(/\s+/g, ' ').trim() : '';
  const combined = desc
    ? `${summary} — ${desc} Apply Now directly!`
    : `${summary} — Direct Apply Now, no signup wall required!`;
  return combined.length > 165 ? `${combined.slice(0, 162)}...` : combined;
}

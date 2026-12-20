import { NextResponse } from 'next/server';
import { z } from 'zod';
import { verifyServerRequestAuth } from '@/lib/server-auth';
import { isSecondaryConfigured, secondaryFirestore } from '@/lib/firebase-admin';

const DUKAANGO_PROFILE_SOURCE_URL = 'https://dukaango.com/vendor-dashboard/profile';
const REFER_ID_PATTERN = /^[A-Za-z0-9_-]{4,40}$/;

const syncRequestSchema = z.object({
  agentId: z.string().trim().max(80).optional(),
  vendorProfileId: z.string().trim().max(100).optional(),
  currentReferId: z.string().trim().max(40).optional(),
  mode: z.enum(['auto', 'manual']).optional().default('manual'),
});

function isAllowedDukaangoUrl(rawUrl: string): URL | null {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') return null;
    const host = parsed.hostname.toLowerCase();
    if (host === 'dukaango.com' || host.endsWith('.dukaango.com')) {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

function normalizeReferId(val: unknown): string {
  if (typeof val !== 'string') return '';
  const cleaned = val.trim().toUpperCase();
  return REFER_ID_PATTERN.test(cleaned) ? cleaned : '';
}

function extractReferIdFromPayload(payload: any): {
  referId: string;
  vendorProfileId: string;
  referralStatus: string;
  ambiguous: boolean;
} {
  const candidates: Array<{ referId: string; vendorProfileId: string; referralStatus: string }> = [];

  const inspectRecord = (rec: any) => {
    if (!rec || typeof rec !== 'object') return;
    const rawRef =
      rec.referId ??
      rec.referralId ??
      rec.refer_id ??
      rec.referral_id ??
      rec.referralCode ??
      rec.referral_code ??
      rec.refCode;
    const referId = normalizeReferId(rawRef);
    if (!referId) return;
    candidates.push({
      referId,
      vendorProfileId: String(rec.vendorProfileId || rec.vendor_id || rec.profileId || rec.id || ''),
      referralStatus: String(rec.referralStatus || rec.status || 'Verified'),
    });
  };

  if (Array.isArray(payload)) {
    payload.forEach(inspectRecord);
  } else if (payload && typeof payload === 'object') {
    inspectRecord(payload);
    inspectRecord(payload.data);
    inspectRecord(payload.profile);
    inspectRecord(payload.vendor);
    if (Array.isArray(payload.records)) payload.records.forEach(inspectRecord);
    if (Array.isArray(payload.data)) payload.data.forEach(inspectRecord);
  }

  const distinctReferIds = new Set(candidates.map((c) => c.referId));
  if (distinctReferIds.size > 1) {
    return { referId: '', vendorProfileId: '', referralStatus: 'Pending', ambiguous: true };
  }
  if (candidates.length === 0) {
    return { referId: '', vendorProfileId: '', referralStatus: 'Pending', ambiguous: false };
  }
  return { ...candidates[0], ambiguous: false };
}

async function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function fetchFromDukaangoApiWithRetry(
  baseUrl: URL,
  apiKey: string,
  params: Record<string, string>
): Promise<{
  ok: boolean;
  attempts: number;
  status?: number;
  payload?: any;
  error?: string;
}> {
  const target = new URL(baseUrl.toString());
  Object.entries(params).forEach(([key, val]) => {
    if (val) target.searchParams.set(key, val);
  });

  const delays = [300, 750, 1500];
  let lastError = 'External Dukaango API request failed.';
  let lastStatus = 502;

  for (let attempt = 1; attempt <= delays.length; attempt++) {
    try {
      const response = await fetch(target.toString(), {
        method: 'GET',
        headers: {
          Accept: 'application/json',
          Authorization: `Bearer ${apiKey}`,
          'x-api-key': apiKey,
        },
        signal: AbortSignal.timeout(7000),
        cache: 'no-store',
      });

      lastStatus = response.status;

      if (response.ok) {
        const json = await response.json().catch(() => null);
        return { ok: true, attempts: attempt, status: response.status, payload: json };
      }

      // Do not retry 4xx client/auth errors except 429 rate limit
      if (response.status >= 400 && response.status < 500 && response.status !== 429) {
        return {
          ok: false,
          attempts: attempt,
          status: response.status,
          error:
            response.status === 404
              ? 'No matching agent/vendor profile found on Dukaango.'
              : `Dukaango API returned HTTP ${response.status}.`,
        };
      }

      lastError = `Dukaango API returned HTTP ${response.status}.`;
    } catch (err: any) {
      lastError = err?.name === 'TimeoutError' ? 'Dukaango API request timed out.' : 'Unable to reach Dukaango API.';
    }

    if (attempt < delays.length) {
      await sleep(delays[attempt - 1]);
    }
  }

  return { ok: false, attempts: delays.length, status: lastStatus, error: lastError };
}

/**
 * POST /api/referrals/sync-refer-id
 * Secure server-side Refer ID synchronization endpoint for agents.
 * Matches strictly by verified UID / Agent ID / Vendor Profile ID / verified Email (never by name).
 */
export async function POST(request: Request) {
  const auth = await verifyServerRequestAuth(request);
  if (!auth.ok) {
    return NextResponse.json(
      { success: false, syncStatus: 'Failed', error: auth.error },
      { status: auth.status }
    );
  }

  const rawBody = await request.json().catch(() => ({}));
  const parsedBody = syncRequestSchema.safeParse(rawBody);
  if (!parsedBody.success) {
    return NextResponse.json(
      { success: false, syncStatus: 'Failed', error: 'Invalid sync request parameters.' },
      { status: 400 }
    );
  }

  const { agentId, vendorProfileId, mode } = parsedBody.data;
  const verifiedUid = auth.uid;
  const verifiedEmail = (auth.email || '').trim().toLowerCase();
  const syncedAt = new Date().toISOString();

  // 1) Try configured external Dukaango HTTPS API first
  const rawApiBase = (process.env.DUKAANGO_API_BASE_URL || '').trim();
  const apiKey = (process.env.DUKAANGO_API_KEY || '').trim();

  if (rawApiBase) {
    const validatedUrl = isAllowedDukaangoUrl(rawApiBase);
    if (!validatedUrl) {
      return NextResponse.json(
        {
          success: false,
          configured: true,
          syncStatus: 'Failed',
          error: 'DUKAANGO_API_BASE_URL must be a valid HTTPS URL under dukaango.com.',
          sourceUrl: DUKAANGO_PROFILE_SOURCE_URL,
          syncedAt,
        },
        { status: 500 }
      );
    }

    if (!apiKey) {
      return NextResponse.json(
        {
          success: false,
          configured: false,
          syncStatus: 'Pending',
          error: 'Server environment variable DUKAANGO_API_KEY is required to authenticate with Dukaango.',
          sourceUrl: DUKAANGO_PROFILE_SOURCE_URL,
          syncedAt,
        },
        { status: 503 }
      );
    }

    const result = await fetchFromDukaangoApiWithRetry(validatedUrl, apiKey, {
      uid: verifiedUid,
      agentId: agentId || '',
      vendorProfileId: vendorProfileId || '',
      email: verifiedEmail,
    });

    if (!result.ok) {
      return NextResponse.json(
        {
          success: false,
          configured: true,
          syncStatus: 'Failed',
          attempts: result.attempts,
          mode,
          error: result.error,
          sourceUrl: DUKAANGO_PROFILE_SOURCE_URL,
          syncedAt,
        },
        { status: result.status && result.status >= 400 && result.status < 600 ? result.status : 502 }
      );
    }

    const extracted = extractReferIdFromPayload(result.payload);
    if (extracted.ambiguous) {
      return NextResponse.json(
        {
          success: false,
          configured: true,
          syncStatus: 'Failed',
          code: 'MAPPING_AMBIGUOUS',
          attempts: result.attempts,
          error: 'Multiple conflicting Refer IDs matched your account on Dukaango. Contact Admin to resolve the mapping.',
          sourceUrl: DUKAANGO_PROFILE_SOURCE_URL,
          syncedAt,
        },
        { status: 409 }
      );
    }

    if (!extracted.referId) {
      return NextResponse.json({
        success: true,
        configured: true,
        found: false,
        syncStatus: 'Pending',
        attempts: result.attempts,
        mode,
        message: 'Connected to Dukaango, but no Refer ID is assigned to your vendor profile yet.',
        sourceUrl: DUKAANGO_PROFILE_SOURCE_URL,
        syncedAt,
      });
    }

    return NextResponse.json({
      success: true,
      configured: true,
      found: true,
      syncStatus: 'Success',
      syncMethod: 'dukaango_https_api',
      attempts: result.attempts,
      mode,
      referId: extracted.referId,
      vendorProfileId: extracted.vendorProfileId || vendorProfileId || '',
      referralStatus: extracted.referralStatus,
      sourceUrl: DUKAANGO_PROFILE_SOURCE_URL,
      syncedAt,
    });
  }

  // 2) Fallback: Query configured Secondary Firebase Project B by verified unique identifiers ONLY
  if (isSecondaryConfigured()) {
    try {
      const secondaryDb = secondaryFirestore();
      const collections = ['vendor_profiles', 'vendors', 'profiles', 'users'];
      const lookups: Array<{ field: string; value: string }> = [
        { field: 'uid', value: verifiedUid },
        { field: 'userId', value: verifiedUid },
        ...(agentId
          ? [
              { field: 'agentId', value: agentId },
              { field: 'candidateId', value: agentId },
            ]
          : []),
        ...(vendorProfileId
          ? [
              { field: 'vendorProfileId', value: vendorProfileId },
              { field: 'vendorId', value: vendorProfileId },
            ]
          : []),
        ...(verifiedEmail ? [{ field: 'email', value: verifiedEmail }] : []),
      ];

      const matchedRecords: any[] = [];
      for (const colName of collections) {
        for (const lookup of lookups) {
          try {
            const snap = await secondaryDb
              .collection(colName)
              .where(lookup.field, '==', lookup.value)
              .limit(5)
              .get();
            snap.forEach((docSnap) => {
              matchedRecords.push({ id: docSnap.id, ...docSnap.data() });
            });
          } catch {
            // Skip collections/indexes not present in Project B
          }
        }
      }

      const extracted = extractReferIdFromPayload(matchedRecords);
      if (extracted.ambiguous) {
        return NextResponse.json(
          {
            success: false,
            configured: true,
            syncStatus: 'Failed',
            code: 'MAPPING_AMBIGUOUS',
            error: 'Multiple conflicting Refer IDs found for your profile. Please contact Admin.',
            sourceUrl: DUKAANGO_PROFILE_SOURCE_URL,
            syncedAt,
          },
          { status: 409 }
        );
      }

      if (!extracted.referId) {
        return NextResponse.json({
          success: true,
          configured: true,
          found: false,
          syncStatus: 'Pending',
          syncMethod: 'project_b_sync',
          mode,
          message: 'Project B is connected, but no external Refer ID matched your verified account identifiers yet.',
          sourceUrl: DUKAANGO_PROFILE_SOURCE_URL,
          syncedAt,
        });
      }

      return NextResponse.json({
        success: true,
        configured: true,
        found: true,
        syncStatus: 'Success',
        syncMethod: 'project_b_sync',
        attempts: 1,
        mode,
        referId: extracted.referId,
        vendorProfileId: extracted.vendorProfileId || vendorProfileId || '',
        referralStatus: extracted.referralStatus,
        sourceUrl: DUKAANGO_PROFILE_SOURCE_URL,
        syncedAt,
      });
    } catch (error) {
      console.error('Project B Refer ID sync error:', error);
      return NextResponse.json(
        {
          success: false,
          configured: true,
          syncStatus: 'Failed',
          error: 'Could not read Refer ID from external database right now. Please retry.',
          sourceUrl: DUKAANGO_PROFILE_SOURCE_URL,
          syncedAt,
        },
        { status: 502 }
      );
    }
  }

  // 3) Neither external API nor Project B is configured yet — return clear setup status without crashing
  return NextResponse.json({
    success: true,
    configured: false,
    found: false,
    syncStatus: 'Pending',
    mode,
    sourceUrl: DUKAANGO_PROFILE_SOURCE_URL,
    syncedAt,
    message:
      'External Dukaango Refer ID API is ready for credentials. Configure DUKAANGO_API_BASE_URL + DUKAANGO_API_KEY (or Project B credentials) on the server, or push updates via POST /api/referrals/refer-id-webhook.',
  });
}

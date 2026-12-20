import { NextResponse } from 'next/server';
import crypto from 'crypto';
import { z } from 'zod';

const DUKAANGO_PROFILE_SOURCE_URL = 'https://dukaango.com/vendor-dashboard/profile';

const webhookPayloadSchema = z
  .object({
    agentUid: z.string().trim().min(4).max(128).optional(),
    agentId: z.string().trim().min(3).max(80).optional(),
    vendorProfileId: z.string().trim().min(2).max(100).optional(),
    email: z.string().trim().email().max(160).optional(),
    referId: z
      .string()
      .trim()
      .regex(/^[A-Za-z0-9_-]{4,40}$/, 'Refer ID must be 4-40 alphanumeric, dash, or underscore characters.'),
    referralStatus: z.enum(['Verified', 'Active', 'Pending', 'Inactive']).optional().default('Verified'),
    sourceUrl: z.string().trim().url().optional(),
  })
  .refine((data) => Boolean(data.agentUid || data.agentId || data.vendorProfileId || data.email), {
    message: 'At least one unique identifier (agentUid, agentId, vendorProfileId, or email) is required.',
  });

function timingSafeSecretMatch(provided: string, expected: string): boolean {
  const providedBuf = Buffer.from(provided);
  const expectedBuf = Buffer.from(expected);
  if (providedBuf.length !== expectedBuf.length) {
    return false;
  }
  return crypto.timingSafeEqual(providedBuf, expectedBuf);
}

/**
 * POST /api/referrals/refer-id-webhook
 * Authenticated webhook receiver for Dukaango (https://dukaango.com/vendor-dashboard/profile)
 * to validate and acknowledge Refer ID updates using a shared webhook secret.
 */
export async function POST(request: Request) {
  const configuredSecret = (
    process.env.DUKAANGO_REFER_SYNC_SECRET ||
    process.env.REFERRAL_WEBHOOK_SECRET ||
    ''
  ).trim();

  if (!configuredSecret) {
    return NextResponse.json(
      {
        success: false,
        error: 'Webhook secret is not configured on this server (set DUKAANGO_REFER_SYNC_SECRET).',
      },
      { status: 503 }
    );
  }

  const providedSecret = (
    request.headers.get('x-webhook-secret') ||
    request.headers.get('x-dukaango-secret') ||
    ''
  ).trim();

  if (!providedSecret || !timingSafeSecretMatch(providedSecret, configuredSecret)) {
    return NextResponse.json(
      { success: false, error: 'Unauthorized webhook request.' },
      { status: 401 }
    );
  }

  const rawBody = await request.json().catch(() => null);
  const parsed = webhookPayloadSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      {
        success: false,
        error: parsed.error.issues[0]?.message || 'Invalid webhook payload.',
      },
      { status: 400 }
    );
  }

  const normalizedReferId = parsed.data.referId.toUpperCase();
  const receivedAt = new Date().toISOString();

  return NextResponse.json({
    success: true,
    syncStatus: 'Success',
    receivedAt,
    sourceUrl: parsed.data.sourceUrl || DUKAANGO_PROFILE_SOURCE_URL,
    mapping: {
      agentUid: parsed.data.agentUid || null,
      agentId: parsed.data.agentId || null,
      vendorProfileId: parsed.data.vendorProfileId || null,
      email: parsed.data.email ? parsed.data.email.toLowerCase() : null,
      referId: normalizedReferId,
      referralStatus: parsed.data.referralStatus,
    },
  });
}

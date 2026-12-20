import { NextResponse } from 'next/server';
import crypto from 'node:crypto';
import { z } from 'zod';
import { doc, getDoc, increment, setDoc, updateDoc, writeBatch } from 'firebase/firestore';
import { buildExternalCorsHeaders, getBridgeFirestore } from '@/lib/firestore-bridge';

const SAFE_ID_REGEX = /^[a-zA-Z0-9_-]{1,128}$/;
const REFERRAL_ID_REGEX = /^[a-zA-Z0-9_-]{3,64}$/;

const trackReferralSchema = z.object({
  referral_id: z
    .string()
    .trim()
    .min(3, 'referral_id must be at least 3 characters')
    .max(64, 'referral_id must be at most 64 characters')
    .regex(REFERRAL_ID_REGEX, 'referral_id may only contain letters, numbers, hyphens, and underscores'),
  vendor_id: z
    .string()
    .trim()
    .min(1, 'vendor_id is required')
    .max(128, 'vendor_id must be at most 128 characters')
    .regex(SAFE_ID_REGEX, 'vendor_id may only contain letters, numbers, hyphens, and underscores'),
  vendor_name: z.string().trim().min(1, 'vendor_name is required').max(160),
  business_name: z.string().trim().min(1, 'business_name is required').max(200),
  phone: z.string().trim().min(1, 'phone is required').max(32),
  status: z.enum(['joined', 'verified']),
  timestamp: z
    .string()
    .trim()
    .min(8, 'timestamp must be a valid ISO date string')
    .max(64)
    .refine((val) => Number.isFinite(Date.parse(val)), 'timestamp must be a valid ISO date string'),
  has_subscription: z.boolean().optional(),
  hasSubscription: z.boolean().optional(),
  subscription_status: z.enum(['subscribed', 'without_subscription', 'expired', 'trial']).optional(),
  subscriptionStatus: z.enum(['subscribed', 'without_subscription', 'expired', 'trial']).optional(),
  subscription_plan: z.string().trim().max(120).optional(),
  subscriptionPlan: z.string().trim().max(120).optional(),
  plan_name: z.string().trim().max(120).optional(),
  planName: z.string().trim().max(120).optional(),
  subscription_amount: z.coerce.number().finite().min(0).max(1000000).optional(),
  subscriptionAmount: z.coerce.number().finite().min(0).max(1000000).optional(),
});

function timingSafeEqualStr(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function buildTrackSignature(secret: string, workerId: string, vendorId: string): string {
  return crypto
    .createHash('sha256')
    .update(`${secret}:${workerId}:${vendorId}`, 'utf8')
    .digest('hex')
    .toUpperCase();
}

function isPermissionError(err: unknown): boolean {
  const code = (err as { code?: string })?.code;
  const msg = err instanceof Error ? err.message : '';
  return code === 'permission-denied' || msg.includes('PERMISSION_DENIED') || msg.includes('permission-denied');
}

function isNotFoundError(err: unknown): boolean {
  const code = (err as { code?: string })?.code;
  const msg = err instanceof Error ? err.message : '';
  return code === 'not-found' || msg.includes('NOT_FOUND') || msg.includes('No document to update');
}

export async function OPTIONS(request: Request) {
  return new NextResponse(null, {
    status: 204,
    headers: buildExternalCorsHeaders(request),
  });
}

/**
 * POST /api/track-referral
 * Secure external referral tracking webhook for Dukaango.
 * Authenticates callers via `x-api-key` against DUKAANGO_WEBHOOK_SECRET (and Firestore webhook bridge),
 * stores/updates `workers/{workerId}/referred_vendors/{vendor_id}`, and atomically maintains
 * `total_joined` and `total_verified` counters on `workers/{workerId}` without duplicate counting.
 */
export async function POST(request: Request) {
  const corsHeaders = buildExternalCorsHeaders(request);

  try {
    const authHeader = request.headers.get('authorization')?.trim() || '';
    const bearerSecret = authHeader.toLowerCase().startsWith('bearer ')
      ? authHeader.slice(7).trim()
      : '';
    const apiKey =
      request.headers.get('x-api-key')?.trim() ||
      request.headers.get('x-webhook-secret')?.trim() ||
      request.headers.get('x-dukaango-secret')?.trim() ||
      bearerSecret ||
      '';
    if (!apiKey || apiKey.length < 12) {
      return NextResponse.json(
        { success: false, error: 'Missing or invalid x-api-key header.' },
        { status: 401, headers: corsHeaders }
      );
    }

    const envSecret = process.env.DUKAANGO_WEBHOOK_SECRET?.trim() || '';
    if (envSecret && !timingSafeEqualStr(apiKey, envSecret)) {
      return NextResponse.json(
        { success: false, error: 'Unauthorized: invalid x-api-key.' },
        { status: 401, headers: corsHeaders }
      );
    }

    let rawBody: unknown;
    try {
      rawBody = await request.json();
    } catch {
      return NextResponse.json(
        { success: false, error: 'Invalid JSON request body.' },
        { status: 400, headers: corsHeaders }
      );
    }

    if (!rawBody || typeof rawBody !== 'object' || Array.isArray(rawBody)) {
      return NextResponse.json(
        { success: false, error: 'Request body must be a JSON object.' },
        { status: 400, headers: corsHeaders }
      );
    }

    const rawObj = rawBody as Record<string, any>;
    const rawStatusStr = String(rawObj.status ?? 'joined').trim().toLowerCase();
    const normalizedTrackStatus: 'joined' | 'verified' =
      rawStatusStr === 'verified' || rawStatusStr === 'approved' || rawStatusStr === 'active'
        ? 'verified'
        : 'joined';
    const rawTs = rawObj.timestamp ?? rawObj.createdAt ?? rawObj.joinedAt;
    const safeTimestamp =
      typeof rawTs === 'string' && Number.isFinite(Date.parse(rawTs))
        ? rawTs
        : new Date().toISOString();
    const vendorNameResolved = String(
      rawObj.vendor_name ?? rawObj.vendorName ?? rawObj.ownerName ?? rawObj.owner_name ?? rawObj.name ?? rawObj.business_name ?? rawObj.shopName ?? ''
    ).trim();
    const businessNameResolved = String(
      rawObj.business_name ?? rawObj.businessName ?? rawObj.shopName ?? rawObj.shop_name ?? rawObj.storeName ?? vendorNameResolved
    ).trim();
    const phoneResolved =
      String(rawObj.phone ?? rawObj.mobile ?? rawObj.contactNumber ?? rawObj.contact_number ?? '').trim() || 'N/A';

    const normalizedRaw = {
      ...rawObj,
      referral_id: String(
        rawObj.referral_id ??
          rawObj.referralId ??
          rawObj.refer_id ??
          rawObj.referId ??
          rawObj.refCode ??
          rawObj.referralCode ??
          rawObj.referredByCode ??
          ''
      ).trim(),
      vendor_id: String(
        rawObj.vendor_id ?? rawObj.vendorId ?? rawObj.externalVendorId ?? rawObj.external_vendor_id ?? rawObj.id ?? ''
      ).trim(),
      vendor_name: vendorNameResolved,
      business_name: businessNameResolved,
      phone: phoneResolved,
      status: normalizedTrackStatus,
      timestamp: safeTimestamp,
    };

    const parsed = trackReferralSchema.safeParse(normalizedRaw);
    if (!parsed.success) {
      return NextResponse.json(
        {
          success: false,
          error: 'Invalid referral payload.',
          issues: parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`),
        },
        { status: 400, headers: corsHeaders }
      );
    }

    const payload = parsed.data;
    const normalizedIsoTimestamp = new Date(Date.parse(payload.timestamp)).toISOString();
    const nowIso = new Date().toISOString();
    const db = getBridgeFirestore();

    // 1. Resolve matching worker via referral_codes lookup registry (uppercase first, then exact case)
    const upperCode = payload.referral_id.toUpperCase();
    let matchedReferralId = upperCode;
    let refSnap = await getDoc(doc(db, 'referral_codes', upperCode));
    if (!refSnap.exists() && payload.referral_id !== upperCode) {
      matchedReferralId = payload.referral_id;
      refSnap = await getDoc(doc(db, 'referral_codes', payload.referral_id));
    }

    if (!refSnap.exists() || refSnap.data()?.active === false) {
      return NextResponse.json(
        { success: false, error: `Worker not found for referral_id "${payload.referral_id}".` },
        { status: 404, headers: corsHeaders }
      );
    }

    const refData = refSnap.data();
    const workerId = String(refData.candidateUid || refData.workerId || '').trim();
    const workerName = String(refData.candidateName || '').trim().slice(0, 160);
    const workerCandidateId = String(refData.candidateId || '').trim().slice(0, 64);

    if (!workerId || !SAFE_ID_REGEX.test(workerId)) {
      return NextResponse.json(
        { success: false, error: 'Referral code is not linked to a valid worker account.' },
        { status: 404, headers: corsHeaders }
      );
    }

    const resolvedPlan = (
      payload.subscriptionPlan ||
      payload.subscription_plan ||
      payload.planName ||
      payload.plan_name ||
      ''
    ).trim();
    const resolvedAmount = Number(payload.subscriptionAmount ?? payload.subscription_amount ?? 0) || 0;
    const rawSubStatus = payload.subscriptionStatus || payload.subscription_status;
    const resolvedHasSub =
      typeof payload.hasSubscription === 'boolean'
        ? payload.hasSubscription
        : typeof payload.has_subscription === 'boolean'
        ? payload.has_subscription
        : rawSubStatus
        ? rawSubStatus === 'subscribed' || rawSubStatus === 'trial'
        : resolvedAmount > 0 || Boolean(resolvedPlan && !['free', 'none', 'no subscription', 'without subscription'].includes(resolvedPlan.toLowerCase()));
    const resolvedSubStatus =
      rawSubStatus || (resolvedHasSub ? 'subscribed' : 'without_subscription');
    const finalPlanLabel = resolvedPlan || (resolvedHasSub ? 'Paid Subscription' : 'Free / No Subscription');

    const syncSignature = buildTrackSignature(apiKey, workerId, payload.vendor_id);
    const workerRef = doc(db, 'workers', workerId);
    const vendorRef = doc(db, 'workers', workerId, 'referred_vendors', payload.vendor_id);
    const vendorDocId = `EXT_TRK_${payload.vendor_id}`.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
    const vendorSyncSig = crypto
      .createHash('sha256')
      .update(`${apiKey}:${vendorDocId}`, 'utf8')
      .digest('hex')
      .toUpperCase();

    // 2. Attempt A: Brand-new vendor record + atomic counter increment on workers/{workerId}
    try {
      const createBatch = writeBatch(db);
      createBatch.set(vendorRef, {
        vendor_id: payload.vendor_id,
        workerId,
        referral_id: matchedReferralId,
        vendor_name: payload.vendor_name,
        business_name: payload.business_name,
        phone: payload.phone,
        status: payload.status,
        hasSubscription: resolvedHasSub,
        subscriptionStatus: resolvedSubStatus,
        subscriptionPlan: finalPlanLabel,
        subscriptionAmount: resolvedAmount,
        timestamp: normalizedIsoTimestamp,
        joinedAt: normalizedIsoTimestamp,
        ...(payload.status === 'verified' ? { verifiedAt: normalizedIsoTimestamp } : {}),
        updatedAt: nowIso,
        syncSignature,
      });

      createBatch.set(
        workerRef,
        {
          workerId,
          uid: workerId,
          referral_id: matchedReferralId,
          ...(workerCandidateId ? { candidateId: workerCandidateId } : {}),
          ...(workerName ? { name: workerName } : {}),
          total_joined: increment(1),
          total_verified: increment(payload.status === 'verified' ? 1 : 0),
          lastVendorId: payload.vendor_id,
          syncSignature,
          updatedAt: nowIso,
        },
        { merge: true }
      );

      await createBatch.commit();

      // Best-effort mirror to main `vendors` collection so full vendor views & Admin Referrals stay in sync
      try {
        await setDoc(doc(db, 'vendors', vendorDocId), {
          id: vendorDocId,
          name: payload.business_name || payload.vendor_name,
          shopName: payload.business_name || payload.vendor_name,
          ownerName: payload.vendor_name,
          mobile: payload.phone,
          email: '',
          category: 'Dukaango Partner Vendor',
          address: '',
          city: '',
          state: '',
          pincode: '',
          fullFormattedAddress: '',
          sourceWebsite: 'Dukaango Platform',
          externalVendorId: payload.vendor_id,
          planName: finalPlanLabel,
          hasSubscription: resolvedHasSub,
          subscriptionStatus: resolvedSubStatus,
          subscriptionPlan: finalPlanLabel,
          subscriptionAmount: resolvedAmount,
          status: payload.status === 'verified' ? 'Verified' : 'Pending',
          commission: 250,
          candidateUid: workerId,
          referredByCode: matchedReferralId,
          referredByWorkerId: workerCandidateId || matchedReferralId,
          referredByName: workerName || 'Partner',
          syncedFromExternal: true,
          syncSignature: vendorSyncSig,
          createdAt: normalizedIsoTimestamp,
          updatedAt: nowIso,
        }, { merge: true });
      } catch {
        // Non-blocking mirror: primary workers/{workerId}/referred_vendors sync already succeeded
      }

      return NextResponse.json(
        {
          success: true,
          message: 'Referral synced',
          hasSubscription: resolvedHasSub,
          subscriptionStatus: resolvedSubStatus,
          subscriptionPlan: finalPlanLabel,
        },
        { status: 200, headers: corsHeaders }
      );
    } catch (createErr) {
      if (!isPermissionError(createErr)) {
        throw createErr;
      }
      // Permission denied here means either:
      // (a) vendor_id already exists (duplicate joined OR upgrade joined -> verified), OR
      // (b) x-api-key does not match the saved Firestore Webhook Bridge secret.
      // Fall through to Attempt B/C so valid existing-vendor updates succeed cleanly while
      // invalid secrets still fail cleanly with 403.
    }

    // 3. Attempt B: Existing vendor transitioning from 'joined' -> 'verified' (increment total_verified only)
    if (payload.status === 'verified') {
      try {
        const verifyBatch = writeBatch(db);
        verifyBatch.update(vendorRef, {
          vendor_name: payload.vendor_name,
          business_name: payload.business_name,
          phone: payload.phone,
          status: 'verified',
          hasSubscription: resolvedHasSub,
          subscriptionStatus: resolvedSubStatus,
          subscriptionPlan: finalPlanLabel,
          subscriptionAmount: resolvedAmount,
          timestamp: normalizedIsoTimestamp,
          verifiedAt: normalizedIsoTimestamp,
          updatedAt: nowIso,
          syncSignature,
        });
        verifyBatch.update(workerRef, {
          total_verified: increment(1),
          lastVendorId: payload.vendor_id,
          syncSignature,
          updatedAt: nowIso,
        });

        await verifyBatch.commit();

        try {
          await setDoc(doc(db, 'vendors', vendorDocId), {
            id: vendorDocId,
            name: payload.business_name || payload.vendor_name,
            shopName: payload.business_name || payload.vendor_name,
            ownerName: payload.vendor_name,
            mobile: payload.phone,
            planName: finalPlanLabel,
            hasSubscription: resolvedHasSub,
            subscriptionStatus: resolvedSubStatus,
            subscriptionPlan: finalPlanLabel,
            subscriptionAmount: resolvedAmount,
            status: 'Verified',
            candidateUid: workerId,
            referredByCode: matchedReferralId,
            syncedFromExternal: true,
            syncSignature: vendorSyncSig,
            updatedAt: nowIso,
          }, { merge: true });
        } catch {
          // Non-blocking mirror
        }

        return NextResponse.json(
          {
            success: true,
            message: 'Referral synced',
            hasSubscription: resolvedHasSub,
            subscriptionStatus: resolvedSubStatus,
            subscriptionPlan: finalPlanLabel,
          },
          { status: 200, headers: corsHeaders }
        );
      } catch (verifyErr) {
        if (!isPermissionError(verifyErr) && !isNotFoundError(verifyErr)) {
          throw verifyErr;
        }
        // Vendor may already be 'verified' — fall through to idempotent detail refresh (Attempt C)
      }
    }

    // 4. Attempt C: Idempotent detail & subscription update for duplicate 'joined' or 'verified' (NO counter change)
    try {
      await updateDoc(vendorRef, {
        vendor_name: payload.vendor_name,
        business_name: payload.business_name,
        phone: payload.phone,
        hasSubscription: resolvedHasSub,
        subscriptionStatus: resolvedSubStatus,
        subscriptionPlan: finalPlanLabel,
        subscriptionAmount: resolvedAmount,
        timestamp: normalizedIsoTimestamp,
        updatedAt: nowIso,
        syncSignature,
      });

      try {
        await setDoc(doc(db, 'vendors', vendorDocId), {
          id: vendorDocId,
          name: payload.business_name || payload.vendor_name,
          shopName: payload.business_name || payload.vendor_name,
          ownerName: payload.vendor_name,
          mobile: payload.phone,
          planName: finalPlanLabel,
          hasSubscription: resolvedHasSub,
          subscriptionStatus: resolvedSubStatus,
          subscriptionPlan: finalPlanLabel,
          subscriptionAmount: resolvedAmount,
          candidateUid: workerId,
          referredByCode: matchedReferralId,
          syncedFromExternal: true,
          syncSignature: vendorSyncSig,
          updatedAt: nowIso,
        }, { merge: true });
      } catch {
        // Non-blocking mirror
      }

      return NextResponse.json(
        {
          success: true,
          message: 'Referral synced',
          hasSubscription: resolvedHasSub,
          subscriptionStatus: resolvedSubStatus,
          subscriptionPlan: finalPlanLabel,
        },
        { status: 200, headers: corsHeaders }
      );
    } catch (idempotentErr) {
      if (isPermissionError(idempotentErr) || isNotFoundError(idempotentErr)) {
        return NextResponse.json(
          {
            success: false,
            error:
              'Webhook authorization failed. Ensure x-api-key matches DUKAANGO_WEBHOOK_SECRET and the enabled secret saved in Admin > Website Referral Bridge.',
          },
          { status: 403, headers: corsHeaders }
        );
      }
      throw idempotentErr;
    }
  } catch (error) {
    console.error('Track referral webhook error:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to process referral tracking webhook.' },
      { status: 500, headers: corsHeaders }
    );
  }
}

import { NextResponse } from 'next/server';
import crypto from 'crypto';
import { z } from 'zod';
import { doc, getDoc, increment, setDoc, updateDoc, writeBatch } from 'firebase/firestore';
import { getBridgeFirestore, buildExternalCorsHeaders } from '@/lib/firestore-bridge';

const CODE_REGEX = /^[A-Za-z0-9_-]{3,64}$/;

const FREE_PLAN_NAMES = new Set([
  '',
  'free',
  'none',
  'no plan',
  'no subscription',
  'without subscription',
  'free plan',
  'free tier',
  'n/a',
  'na',
]);

function parseOptionalBool(val: unknown): boolean | undefined {
  if (typeof val === 'boolean') return val;
  if (typeof val === 'number') return val === 1 ? true : val === 0 ? false : undefined;
  if (typeof val === 'string') {
    const s = val.trim().toLowerCase();
    if (['true', '1', 'yes', 'subscribed', 'paid', 'active', 'with_subscription'].includes(s)) return true;
    if (['false', '0', 'no', 'free', 'none', 'unsubscribed', 'without_subscription'].includes(s)) return false;
  }
  return undefined;
}

function normalizeSubscriptionInput(rawBody: Record<string, any>): {
  hasSubscription: boolean;
  subscriptionStatus: 'subscribed' | 'without_subscription' | 'expired' | 'trial';
  subscriptionPlan: string;
  subscriptionAmount: number;
  subscriptionExpiry: string;
} {
  const rawPlan = String(
    rawBody.subscriptionPlan ??
      rawBody.planName ??
      rawBody.plan ??
      rawBody.packageName ??
      rawBody.subscription?.planName ??
      ''
  )
    .trim()
    .slice(0, 120);

  const rawAmount = Number(
    rawBody.subscriptionAmount ??
      rawBody.planAmount ??
      rawBody.subscriptionPrice ??
      rawBody.amount ??
      rawBody.subscription?.amount ??
      0
  );
  const subscriptionAmount = Number.isFinite(rawAmount) && rawAmount >= 0 && rawAmount <= 1000000 ? rawAmount : 0;

  const rawExpiry = String(
    rawBody.subscriptionExpiry ??
      rawBody.expiryDate ??
      rawBody.subscription?.expiry ??
      ''
  )
    .trim()
    .slice(0, 64);

  const rawStatusStr = String(
    rawBody.subscriptionStatus ??
      rawBody.subscription_status ??
      rawBody.subscription?.status ??
      ''
  )
    .trim()
    .toLowerCase();

  const explicitBool =
    parseOptionalBool(rawBody.hasSubscription) ??
    parseOptionalBool(rawBody.has_subscription) ??
    parseOptionalBool(rawBody.isSubscribed) ??
    parseOptionalBool(rawBody.subscribed) ??
    parseOptionalBool(rawBody.subscriptionTaken) ??
    parseOptionalBool(rawBody.isPaid) ??
    parseOptionalBool(rawBody.subscription?.active);

  let hasSubscription = false;
  if (typeof explicitBool === 'boolean') {
    hasSubscription = explicitBool;
  } else if (['subscribed', 'active', 'paid', 'trial', 'with_subscription'].includes(rawStatusStr)) {
    hasSubscription = true;
  } else if (['without_subscription', 'free', 'none', 'unsubscribed', 'expired'].includes(rawStatusStr)) {
    hasSubscription = false;
  } else if (subscriptionAmount > 0) {
    hasSubscription = true;
  } else if (rawPlan && !FREE_PLAN_NAMES.has(rawPlan.toLowerCase())) {
    hasSubscription = true;
  }

  let subscriptionStatus: 'subscribed' | 'without_subscription' | 'expired' | 'trial' = hasSubscription
    ? 'subscribed'
    : 'without_subscription';
  if (rawStatusStr === 'expired') subscriptionStatus = 'expired';
  else if (rawStatusStr === 'trial') subscriptionStatus = 'trial';
  else if (['subscribed', 'active', 'paid', 'with_subscription'].includes(rawStatusStr) || hasSubscription) {
    subscriptionStatus = 'subscribed';
  }

  return {
    hasSubscription,
    subscriptionStatus,
    subscriptionPlan: rawPlan || (hasSubscription ? 'Paid Subscription' : 'Free / No Subscription'),
    subscriptionAmount,
    subscriptionExpiry: rawExpiry,
  };
}

function sanitizeSafeHttpUrl(raw?: string): string {
  if (!raw) return '';
  const trimmed = raw.trim();
  if (!trimmed) return '';
  try {
    const withProto = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
    const parsed = new URL(withProto);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.href.slice(0, 500);
    }
    return '';
  } catch {
    return '';
  }
}

function timingSafeMatch(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

const syncPayloadSchema = z.object({
  referralId: z.string().trim().min(3).max(64),
  vendorName: z.string().trim().max(120).optional().default(''),
  shopName: z.string().trim().max(150).optional().default(''),
  mobile: z.string().trim().max(30).optional().default(''),
  email: z.string().trim().max(150).optional().default(''),
  category: z.string().trim().max(80).optional().default('External Vendor'),
  address: z.string().trim().max(300).optional().default(''),
  landmark: z.string().trim().max(150).optional().default(''),
  city: z.string().trim().max(100).optional().default(''),
  district: z.string().trim().max(100).optional().default(''),
  state: z.string().trim().max(100).optional().default(''),
  pincode: z.string().trim().max(20).optional().default(''),
  gps: z.string().trim().max(120).optional().default(''),
  website: z.string().trim().max(300).optional().default(''),
  photoUrl: z.string().trim().max(500).optional().default(''),
  gstNumber: z.string().trim().max(40).optional().default(''),
  panNumber: z.string().trim().max(25).optional().default(''),
  externalVendorId: z.string().trim().max(100).optional().default(''),
  planName: z.string().trim().max(120).optional().default(''),
  hasSubscription: z.boolean().optional().default(false),
  subscriptionStatus: z
    .enum(['subscribed', 'without_subscription', 'expired', 'trial'])
    .optional()
    .default('without_subscription'),
  subscriptionPlan: z.string().trim().max(120).optional().default(''),
  subscriptionAmount: z.coerce.number().finite().min(0).max(1000000).optional().default(0),
  subscriptionExpiry: z.string().trim().max(64).optional().default(''),
  notes: z.string().trim().max(500).optional().default(''),
  status: z.enum(['Pending', 'Verified', 'Active', 'Rejected']).optional().default('Verified'),
  commission: z.coerce.number().finite().min(0).max(100000).optional().default(250),
});

export async function OPTIONS(request: Request) {
  return new NextResponse(null, {
    status: 204,
    headers: buildExternalCorsHeaders(request),
  });
}

export async function POST(request: Request) {
  const corsHeaders = buildExternalCorsHeaders(request);

  try {
    let rawBody: Record<string, any>;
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

    const headerSecret =
      request.headers.get('x-webhook-secret')?.trim() ||
      request.headers.get('x-api-key')?.trim() ||
      request.headers.get('x-dukaango-secret')?.trim() ||
      '';
    const authHeader = request.headers.get('authorization')?.trim() || '';
    const bearerSecret = authHeader.toLowerCase().startsWith('bearer ')
      ? authHeader.slice(7).trim()
      : '';
    const bodySecret = typeof rawBody.secret === 'string' ? rawBody.secret.trim() : '';
    const providedSecret = headerSecret || bearerSecret || bodySecret;

    if (!providedSecret || providedSecret.length < 12) {
      return NextResponse.json(
        {
          success: false,
          error: 'Missing or invalid webhook secret. Pass x-webhook-secret header from Admin > Website Referral Bridge.',
        },
        { status: 401, headers: corsHeaders }
      );
    }

    const envSecret = process.env.REFERRAL_WEBHOOK_SECRET?.trim();
    if (envSecret && !timingSafeMatch(providedSecret, envSecret)) {
      return NextResponse.json(
        { success: false, error: 'Unauthorized webhook secret.' },
        { status: 403, headers: corsHeaders }
      );
    }

    const rawReferralOrVendorId = String(
      rawBody.referralId ??
        rawBody.referral_id ??
        rawBody.referId ??
        rawBody.refer_id ??
        rawBody.refCode ??
        rawBody.ref_code ??
        rawBody.referralCode ??
        rawBody.referral_code ??
        rawBody.agentId ??
        rawBody.agent_id ??
        rawBody.agentVendorId ??
        rawBody.myVendorId ??
        rawBody.referredBy ??
        rawBody.referred_by ??
        rawBody.referredByCode ??
        rawBody.referred_by_code ??
        rawBody.vendorRefId ??
        rawBody.vendor_ref_id ??
        ''
    ).trim();

    const subNorm = normalizeSubscriptionInput(rawBody);

    const rawStatusNorm = String(rawBody.status ?? rawBody.vendorStatus ?? rawBody.vendor_status ?? '')
      .trim()
      .toLowerCase();
    const normalizedStatusValue: 'Pending' | 'Verified' | 'Active' | 'Rejected' =
      rawStatusNorm === 'pending' || rawStatusNorm === 'joined'
        ? 'Pending'
        : rawStatusNorm === 'active'
        ? 'Active'
        : rawStatusNorm === 'rejected'
        ? 'Rejected'
        : 'Verified';

    const normalizedInput = {
      referralId: rawReferralOrVendorId,
      vendorName: String(
        rawBody.vendorName ??
          rawBody.vendor_name ??
          rawBody.ownerName ??
          rawBody.owner_name ??
          rawBody.fullName ??
          rawBody.full_name ??
          rawBody.name ??
          ''
      ).trim(),
      shopName: String(
        rawBody.shopName ??
          rawBody.shop_name ??
          rawBody.businessName ??
          rawBody.business_name ??
          rawBody.storeName ??
          rawBody.store_name ??
          ''
      ).trim(),
      mobile: String(
        rawBody.mobile ??
          rawBody.phone ??
          rawBody.phoneNumber ??
          rawBody.phone_number ??
          rawBody.contactNumber ??
          rawBody.contact_number ??
          ''
      ).trim(),
      email: String(rawBody.email ?? rawBody.vendorEmail ?? rawBody.vendor_email ?? '').trim(),
      category:
        String(rawBody.category ?? rawBody.businessType ?? rawBody.business_type ?? 'External Vendor').trim() ||
        'External Vendor',
      address: String(rawBody.address ?? rawBody.fullAddress ?? rawBody.full_address ?? '').trim(),
      landmark: String(rawBody.landmark ?? '').trim(),
      city: String(rawBody.city ?? rawBody.town ?? '').trim(),
      district: String(rawBody.district ?? '').trim(),
      state: String(rawBody.state ?? '').trim(),
      pincode: String(rawBody.pincode ?? rawBody.pinCode ?? rawBody.zip ?? '').trim(),
      gps: String(rawBody.gps ?? rawBody.location ?? '').trim(),
      website: String(
        rawBody.website ?? rawBody.sourceWebsite ?? rawBody.source_website ?? request.headers.get('origin') ?? ''
      ).trim(),
      photoUrl: String(rawBody.photoUrl ?? rawBody.photo_url ?? rawBody.logoUrl ?? rawBody.logo_url ?? rawBody.avatar ?? '').trim(),
      gstNumber: String(rawBody.gstNumber ?? rawBody.gst_number ?? rawBody.gst ?? '').trim().toUpperCase(),
      panNumber: String(rawBody.panNumber ?? rawBody.pan_number ?? rawBody.pan ?? '').trim().toUpperCase(),
      externalVendorId: String(
        rawBody.externalVendorId ?? rawBody.external_vendor_id ?? rawBody.vendorId ?? rawBody.vendor_id ?? rawBody.id ?? ''
      ).trim(),
      planName: subNorm.subscriptionPlan,
      hasSubscription: subNorm.hasSubscription,
      subscriptionStatus: subNorm.subscriptionStatus,
      subscriptionPlan: subNorm.subscriptionPlan,
      subscriptionAmount: subNorm.subscriptionAmount,
      subscriptionExpiry: subNorm.subscriptionExpiry,
      notes: String(rawBody.notes ?? rawBody.remarks ?? '').trim(),
      status: normalizedStatusValue,
      commission: rawBody.commission ?? rawBody.rewardAmount ?? 250,
    };

    const parsed = syncPayloadSchema.safeParse(normalizedInput);
    if (!parsed.success) {
      return NextResponse.json(
        {
          success: false,
          error: 'Validation failed. Please check referralId and vendor fields.',
          issues: parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`),
        },
        { status: 400, headers: corsHeaders }
      );
    }

    const data = parsed.data;
    if (!CODE_REGEX.test(data.referralId)) {
      return NextResponse.json(
        { success: false, error: 'Invalid Referral/Vendor ID format.' },
        { status: 400, headers: corsHeaders }
      );
    }

    if (!data.vendorName && !data.shopName) {
      return NextResponse.json(
        { success: false, error: 'Either vendorName or shopName is required.' },
        { status: 400, headers: corsHeaders }
      );
    }

    const db = getBridgeFirestore();

    // Look up uppercase code first, then exact case (supports REF-..., JC-..., SUP-..., and UID/Vendor ID)
    const upperCode = data.referralId.toUpperCase();
    let matchedCode = upperCode;
    let refSnap = await getDoc(doc(db, 'referral_codes', upperCode));
    if (!refSnap.exists() && data.referralId !== upperCode) {
      matchedCode = data.referralId;
      refSnap = await getDoc(doc(db, 'referral_codes', data.referralId));
    }

    if (!refSnap.exists() || refSnap.data()?.active === false) {
      return NextResponse.json(
        {
          success: false,
          error: `Referral/Vendor ID "${data.referralId}" was not found. Ensure the agent has logged in so their ID is registered.`,
        },
        { status: 404, headers: corsHeaders }
      );
    }

    const refData = refSnap.data();
    const candidateUid = String(refData.candidateUid || '').trim();
    const candidateName = String(refData.candidateName || 'Partner').trim();
    const candidateId = String(refData.candidateId || matchedCode).trim();

    if (!candidateUid) {
      return NextResponse.json(
        { success: false, error: 'Referral ID is not linked to an active agent account.' },
        { status: 404, headers: corsHeaders }
      );
    }

    // Use deterministic ID when externalVendorId is passed so later subscription upgrades update the same vendor cleanly
    const cleanExternalId = data.externalVendorId
      ? data.externalVendorId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 100)
      : '';
    const vendorDocId = cleanExternalId
      ? `EXT_${cleanExternalId}`
      : `EXT_${Date.now()}_${crypto.randomBytes(6).toString('hex')}`;

    const syncSignature = crypto
      .createHash('sha256')
      .update(`${providedSecret}:${vendorDocId}`, 'utf8')
      .digest('hex')
      .toUpperCase();

    const safeWebsite = sanitizeSafeHttpUrl(data.website);
    const safePhoto = sanitizeSafeHttpUrl(data.photoUrl);
    const fullFormattedAddress = [
      data.address,
      data.landmark ? `Near ${data.landmark}` : '',
      data.city,
      data.district,
      data.state,
      data.pincode ? `PIN - ${data.pincode}` : '',
    ]
      .filter(Boolean)
      .join(', ');

    const nowIso = new Date().toISOString();

    const vendorRefDoc = doc(db, 'vendors', vendorDocId);
    let existingCreatedAt = '';
    if (cleanExternalId) {
      const existingSnap = await getDoc(vendorRefDoc).catch(() => null);
      if (existingSnap?.exists() && typeof existingSnap.data()?.createdAt === 'string') {
        existingCreatedAt = existingSnap.data().createdAt;
      }
    }

    const vendorPayload = {
      id: vendorDocId,
      name: data.shopName || data.vendorName,
      shopName: data.shopName || data.vendorName,
      ownerName: data.vendorName || data.shopName,
      mobile: data.mobile,
      email: data.email,
      category: data.category,
      address: data.address,
      landmark: data.landmark,
      city: data.city,
      district: data.district,
      state: data.state,
      pincode: data.pincode,
      fullFormattedAddress,
      gps: data.gps,
      photoUrl: safePhoto,
      gstNumber: data.gstNumber,
      panNumber: data.panNumber,
      sourceWebsite:
        safeWebsite ||
        (data.website ? data.website.replace(/[^a-zA-Z0-9._:/-]/g, '').slice(0, 120) : 'External Website'),
      externalVendorId: data.externalVendorId || vendorDocId,
      planName: data.subscriptionPlan,
      hasSubscription: data.hasSubscription,
      subscriptionStatus: data.subscriptionStatus,
      subscriptionPlan: data.subscriptionPlan,
      subscriptionAmount: data.subscriptionAmount,
      ...(data.subscriptionExpiry ? { subscriptionExpiry: data.subscriptionExpiry } : {}),
      notes: data.notes,
      status: data.status,
      commission: data.commission,
      candidateUid,
      referredByCode: matchedCode,
      referredByWorkerId: candidateId,
      referredByName: candidateName,
      syncedFromExternal: true,
      syncSignature,
      createdAt: existingCreatedAt || nowIso,
      updatedAt: nowIso,
    };

    await setDoc(vendorRefDoc, vendorPayload, { merge: true });

    // Also mirror into workers/{candidateUid}/referred_vendors so the matched Agent's Dashboard
    // live metric cards (Total Vendors Joined / Verified) and Referred Vendors List update immediately.
    const cleanWorkerId = candidateUid.replace(/[^a-zA-Z0-9_-]/g, '');
    const cleanVendorId = (data.externalVendorId || vendorDocId)
      .replace(/[^a-zA-Z0-9_-]/g, '_')
      .slice(0, 120);
    if (cleanWorkerId && cleanVendorId) {
      const trackSig = crypto
        .createHash('sha256')
        .update(`${providedSecret}:${cleanWorkerId}:${cleanVendorId}`, 'utf8')
        .digest('hex')
        .toUpperCase();
      const normalizedStatus: 'joined' | 'verified' =
        data.status === 'Verified' || data.status === 'Active' ? 'verified' : 'joined';

      const workerRef = doc(db, 'workers', cleanWorkerId);
      const referredVendorRef = doc(db, 'workers', cleanWorkerId, 'referred_vendors', cleanVendorId);

      const safeVendorName = (vendorPayload.ownerName || vendorPayload.shopName || 'Vendor').slice(0, 160);
      const safeBusinessName = (vendorPayload.shopName || vendorPayload.ownerName || 'Shop').slice(0, 200);
      const safePhone = (vendorPayload.mobile || 'N/A').slice(0, 32);

      let syncedToWorker = false;
      try {
        const workerBatch = writeBatch(db);
        workerBatch.set(referredVendorRef, {
          vendor_id: cleanVendorId,
          workerId: cleanWorkerId,
          referral_id: matchedCode,
          vendor_name: safeVendorName,
          business_name: safeBusinessName,
          phone: safePhone,
          status: normalizedStatus,
          hasSubscription: data.hasSubscription,
          subscriptionStatus: data.subscriptionStatus,
          subscriptionPlan: data.subscriptionPlan,
          subscriptionAmount: data.subscriptionAmount,
          timestamp: nowIso,
          joinedAt: nowIso,
          ...(normalizedStatus === 'verified' ? { verifiedAt: nowIso } : {}),
          updatedAt: nowIso,
          syncSignature: trackSig,
        });

        workerBatch.set(
          workerRef,
          {
            workerId: cleanWorkerId,
            uid: cleanWorkerId,
            referral_id: matchedCode,
            ...(candidateId ? { candidateId: candidateId.slice(0, 64) } : {}),
            ...(candidateName ? { name: candidateName.slice(0, 160) } : {}),
            total_joined: increment(1),
            total_verified: increment(normalizedStatus === 'verified' ? 1 : 0),
            lastVendorId: cleanVendorId,
            syncSignature: trackSig,
            updatedAt: nowIso,
          },
          { merge: true }
        );

        await workerBatch.commit();
        syncedToWorker = true;
      } catch {
        // Vendor already exists in referred_vendors — try upgrading joined -> verified if applicable
      }

      if (!syncedToWorker && normalizedStatus === 'verified') {
        try {
          const verifyBatch = writeBatch(db);
          verifyBatch.update(referredVendorRef, {
            vendor_name: safeVendorName,
            business_name: safeBusinessName,
            phone: safePhone,
            status: 'verified',
            hasSubscription: data.hasSubscription,
            subscriptionStatus: data.subscriptionStatus,
            subscriptionPlan: data.subscriptionPlan,
            subscriptionAmount: data.subscriptionAmount,
            timestamp: nowIso,
            verifiedAt: nowIso,
            updatedAt: nowIso,
            syncSignature: trackSig,
          });
          verifyBatch.update(workerRef, {
            total_verified: increment(1),
            lastVendorId: cleanVendorId,
            syncSignature: trackSig,
            updatedAt: nowIso,
          });
          await verifyBatch.commit();
          syncedToWorker = true;
        } catch {
          // Vendor may already be verified — fall through to idempotent detail/subscription refresh
        }
      }

      if (!syncedToWorker) {
        try {
          await updateDoc(referredVendorRef, {
            vendor_name: safeVendorName,
            business_name: safeBusinessName,
            phone: safePhone,
            hasSubscription: data.hasSubscription,
            subscriptionStatus: data.subscriptionStatus,
            subscriptionPlan: data.subscriptionPlan,
            subscriptionAmount: data.subscriptionAmount,
            timestamp: nowIso,
            updatedAt: nowIso,
            syncSignature: trackSig,
          });
        } catch {
          // Non-blocking fallback
        }
      }
    }

    return NextResponse.json(
      {
        success: true,
        vendorId: vendorDocId,
        referralId: matchedCode,
        referredBy: candidateName,
        shopName: vendorPayload.shopName,
        ownerName: vendorPayload.ownerName,
        status: vendorPayload.status,
        hasSubscription: vendorPayload.hasSubscription,
        subscriptionStatus: vendorPayload.subscriptionStatus,
        subscriptionPlan: vendorPayload.subscriptionPlan,
        subscriptionAmount: vendorPayload.subscriptionAmount,
        syncedAt: nowIso,
      },
      { status: 201, headers: corsHeaders }
    );
  } catch (error: any) {
    console.error('External vendor referral sync error:', error);
    if (error?.code === 'permission-denied') {
      return NextResponse.json(
        {
          success: false,
          error:
            'Webhook authorization rejected. Verify the Webhook Secret matches Admin > Website Referral Bridge and that External Sync is enabled.',
        },
        { status: 403, headers: corsHeaders }
      );
    }
    return NextResponse.json(
      { success: false, error: 'Failed to sync external vendor referral.' },
      { status: 500, headers: corsHeaders }
    );
  }
}

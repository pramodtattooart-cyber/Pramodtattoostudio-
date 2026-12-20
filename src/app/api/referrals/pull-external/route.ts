import { NextResponse } from 'next/server';
import { isSecondaryConfigured, primaryAuth, secondaryFirestore } from '@/lib/firebase-admin';

/**
 * Authenticated pull endpoint for fetching matching vendors from a configured
 * Secondary Firebase Project (Project B) using the logged-in agent's IDs.
 * Note: Uses primaryAuth().verifyIdToken() (requires no IAM role) to verify caller.
 */
export async function POST(request: Request) {
  try {
    const authHeader = request.headers.get('authorization') || '';
    if (!authHeader.startsWith('Bearer ')) {
      return NextResponse.json({ success: false, error: 'Authentication required.' }, { status: 401 });
    }

    const idToken = authHeader.slice(7).trim();
    if (!idToken) {
      return NextResponse.json({ success: false, error: 'Invalid auth token.' }, { status: 401 });
    }

    const decoded = await primaryAuth().verifyIdToken(idToken);
    const body = await request.json().catch(() => ({}));
    const rawCodes: string[] = Array.isArray(body?.codes)
      ? body.codes.filter((c: unknown) => typeof c === 'string' && c.trim().length >= 3).slice(0, 6)
      : [];

    const lookupSet = new Set<string>(
      [decoded.uid, ...rawCodes].flatMap((c) => {
        const trimmed = String(c).trim();
        return trimmed ? [trimmed, trimmed.toUpperCase()] : [];
      })
    );

    if (!isSecondaryConfigured()) {
      return NextResponse.json({
        success: true,
        projectBConnected: false,
        vendors: [],
        message:
          'External database pull is not configured yet. Connect your external website via Admin > Website Referral Bridge (POST /api/referrals/vendor-sync).',
      });
    }

    const secondaryDb = secondaryFirestore();
    const collectionsToCheck = ['vendors', 'shops', 'users'];
    const refFields = ['referralId', 'referredBy', 'referredByCode', 'referredByWorkerId', 'vendorId', 'agentId'];
    const codeList = Array.from(lookupSet).slice(0, 10);

    const foundMap = new Map<string, Record<string, any>>();

    for (const colName of collectionsToCheck) {
      for (const fieldName of refFields) {
        try {
          const snap = await secondaryDb
            .collection(colName)
            .where(fieldName, 'in', codeList)
            .limit(50)
            .get();

          snap.forEach((docSnap) => {
            const d = docSnap.data();
            const key = `${colName}_${docSnap.id}`;
            if (!foundMap.has(key)) {
              foundMap.set(key, {
                externalVendorId: docSnap.id,
                shopName: d.shopName || d.businessName || d.storeName || d.name || 'External Vendor',
                ownerName: d.ownerName || d.vendorName || d.fullName || d.name || '',
                mobile: d.mobile || d.phone || d.contactNumber || '',
                email: d.email || '',
                category: d.category || d.businessType || 'External Vendor',
                address: d.address || d.fullAddress || '',
                city: d.city || d.town || '',
                district: d.district || '',
                state: d.state || '',
                pincode: d.pincode || d.zip || '',
                gps: d.gps || d.location || '',
                photoUrl: d.photoUrl || d.logoUrl || d.avatar || '',
                gstNumber: d.gstNumber || d.gst || '',
                panNumber: d.panNumber || d.pan || '',
                planName: d.planName || d.plan || '',
                sourceWebsite: d.website || d.sourceWebsite || process.env.SECOND_FIREBASE_PROJECT_ID || 'External Website',
                referredByCode: String(d[fieldName] || '').trim(),
                status: d.status || 'Verified',
                commission: Number(d.commission || 250),
                createdAt: d.createdAt || new Date().toISOString(),
              });
            }
          });
        } catch {
          // Ignore collections/fields that do not exist in Project B
        }
      }
    }

    return NextResponse.json({
      success: true,
      projectBConnected: true,
      vendors: Array.from(foundMap.values()),
    });
  } catch (error: any) {
    console.error('External pull sync error:', error);
    if (error?.code === 'auth/id-token-expired' || error?.code === 'auth/argument-error') {
      return NextResponse.json({ success: false, error: 'Session expired. Please sign in again.' }, { status: 401 });
    }
    return NextResponse.json(
      { success: false, error: 'Could not pull external vendors right now.' },
      { status: 500 }
    );
  }
}

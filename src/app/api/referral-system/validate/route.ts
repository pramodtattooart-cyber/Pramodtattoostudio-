import { NextResponse } from 'next/server';
import { z } from 'zod';
import { doc, getDoc } from 'firebase/firestore';
import { verifyServerRequestAuth } from '@/lib/server-auth';
import { getBridgeFirestore } from '@/lib/firestore-bridge';

const validateSchema = z.object({
  referralCode: z.string().trim().min(3).max(64),
  candidateUid: z.string().trim().max(128).optional(),
});

export async function POST(request: Request) {
  try {
    const auth = await verifyServerRequestAuth(request);
    if (!auth.ok) {
      return NextResponse.json({ valid: false, error: auth.error }, { status: auth.status });
    }

    const rawBody = await request.json().catch(() => null);
    const parsed = validateSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { valid: false, error: 'Invalid referral code format.' },
        { status: 400 }
      );
    }

    const cleanCode = parsed.data.referralCode.toUpperCase().replace(/[^A-Z0-9_-]/g, '');
    if (cleanCode.length < 3) {
      return NextResponse.json(
        { valid: false, error: 'Referral ID must be at least 3 characters.' },
        { status: 400 }
      );
    }

    const db = getBridgeFirestore();
    const configSnap = await getDoc(doc(db, 'site_settings', 'referral_commission_config')).catch(() => null);
    if (configSnap?.exists() && configSnap.data()?.enabled === false) {
      return NextResponse.json(
        { valid: false, error: 'Referral system is currently disabled by Admin.' },
        { status: 403 }
      );
    }

    const codeSnap = await getDoc(doc(db, 'referral_codes', cleanCode));
    if (!codeSnap.exists() || codeSnap.data()?.active === false) {
      return NextResponse.json(
        { valid: false, error: 'Referral ID not found or inactive.' },
        { status: 404 }
      );
    }

    const codeData = codeSnap.data();
    const referrerUid = String(codeData.candidateUid || '');
    const targetUid = parsed.data.candidateUid || auth.uid;

    if (!referrerUid || referrerUid === auth.uid || referrerUid === targetUid) {
      return NextResponse.json(
        { valid: false, error: 'Self-referral is strictly prohibited.' },
        { status: 400 }
      );
    }

    const commissionAmount =
      configSnap?.exists() && typeof configSnap.data()?.commissionAmount === 'number'
        ? configSnap.data()?.commissionAmount
        : 200;

    return NextResponse.json({
      valid: true,
      referralId: codeData.referralId || cleanCode,
      referrerUid,
      referrerName: codeData.candidateName || 'Verified Partner',
      commissionAmount,
    });
  } catch (error) {
    console.error('Server referral validate error:', error);
    return NextResponse.json(
      { valid: false, error: 'Server error while validating referral.' },
      { status: 500 }
    );
  }
}

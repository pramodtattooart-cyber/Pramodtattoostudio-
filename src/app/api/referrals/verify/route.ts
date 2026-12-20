import { NextResponse } from 'next/server';
import { doc, getDoc } from 'firebase/firestore';
import { getBridgeFirestore, buildExternalCorsHeaders } from '@/lib/firestore-bridge';

const CODE_REGEX = /^[A-Za-z0-9_-]{3,64}$/;

export async function OPTIONS(request: Request) {
  return new NextResponse(null, {
    status: 204,
    headers: buildExternalCorsHeaders(request),
  });
}

export async function GET(request: Request) {
  const corsHeaders = buildExternalCorsHeaders(request);

  try {
    const { searchParams } = new URL(request.url);
    const rawCode = (
      searchParams.get('code') ||
      searchParams.get('referralId') ||
      searchParams.get('vendorId') ||
      searchParams.get('ref') ||
      ''
    ).trim();

    if (!rawCode || !CODE_REGEX.test(rawCode)) {
      return NextResponse.json(
        { valid: false, error: 'Please provide a valid Referral or Vendor ID.' },
        { status: 400, headers: corsHeaders }
      );
    }

    const db = getBridgeFirestore();
    const upper = rawCode.toUpperCase();
    let snap = await getDoc(doc(db, 'referral_codes', upper));
    if (!snap.exists() && rawCode !== upper) {
      snap = await getDoc(doc(db, 'referral_codes', rawCode));
    }

    if (!snap.exists() || snap.data()?.active === false) {
      return NextResponse.json(
        { valid: false, error: 'Referral/Vendor ID not found.' },
        { status: 404, headers: corsHeaders }
      );
    }

    const data = snap.data();
    return NextResponse.json(
      {
        valid: true,
        referralId: data.referralId || upper,
        candidateId: data.candidateId || upper,
        agentName: data.candidateName || 'Verified Partner',
      },
      { status: 200, headers: corsHeaders }
    );
  } catch (error) {
    console.error('Referral verify error:', error);
    return NextResponse.json(
      { valid: false, error: 'Could not verify Referral ID right now.' },
      { status: 500, headers: corsHeaders }
    );
  }
}

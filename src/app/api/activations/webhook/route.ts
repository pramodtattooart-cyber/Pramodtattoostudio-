
import { NextResponse } from 'next/server';
import { initializeFirebase } from '@/firebase';
import { collection, query, where, getDocs, updateDoc, doc, increment, addDoc } from 'firebase/firestore';

/**
 * @fileOverview Secure Master Webhook for Integration Data Sync.
 * 
 * This API is called by external authorized Job Portals to confirm 
 * task completion and activate candidate nodes inside Dukaango.
 * 
 * Endpoint: POST /api/activations/webhook
 * Security: Verified via API Secret Key Node
 */

export async function POST(request: Request) {
  try {
    const { campaignId, candidateId, secret } = await request.json();
    const { firestore } = initializeFirebase();

    if (!campaignId || !candidateId || !secret) {
      return NextResponse.json({ error: 'Incomplete Payload Nodes' }, { status: 400 });
    }

    // 1. Verify Authentication Signal (API Secret)
    const campaignSnap = await getDocs(query(collection(firestore, 'campaigns'), where('apiSecret', '==', secret)));
    if (campaignSnap.empty) {
        return NextResponse.json({ error: 'Security Node Breach: Invalid Secret' }, { status: 403 });
    }
    const campaignData = campaignSnap.docs[0].data();

    // 2. Find Candidate Node by ID
    const candSnap = await getDocs(query(collection(firestore, 'candidates'), where('candidateId', '==', candidateId)));
    if (candSnap.empty) {
        return NextResponse.json({ error: 'Target Candidate Node Not Found' }, { status: 404 });
    }
    const candidateUid = candSnap.docs[0].id;
    const payout = campaignData.payoutAmount || 0;

    // 3. Log Real-time Activation Entry
    const timestamp = new Date().toISOString();
    await addDoc(collection(firestore, 'activations'), {
        campaignId,
        campaignTitle: campaignData.title,
        candidateUid,
        candidateId,
        status: 'Verified',
        payoutAmount: payout,
        submittedAt: timestamp,
        verifiedVia: 'MASTER_API_BRIDGE'
    });

    // 4. Synchronize Wallet & Unlock Authorized Access
    const candidateRef = doc(firestore, 'candidates', candidateUid);
    await updateDoc(candidateRef, {
      walletBalance: increment(payout),
      totalEarnings: increment(payout),
      kycStatus: 'Verified', // Master Unlock Signal
      lastSignalReceived: timestamp,
      activationSource: 'Integrated Portal'
    });

    return NextResponse.json({ 
      success: true, 
      message: 'Node synchronized successfully. Portal access authorized.',
      status: 'Verified',
      payout: payout
    });

  } catch (error: any) {
    console.error('Master Webhook Fault:', error);
    return NextResponse.json({ error: 'Signal Interruption', details: error.message }, { status: 500 });
  }
}

import { NextResponse } from 'next/server';
import { z } from 'zod';
import { verifyServerRequestAuth } from '@/lib/server-auth';

const cashfreeOrderSchema = z.object({
  amount: z.coerce.number().finite().min(1).max(500000),
  customerName: z.string().trim().min(1).max(120),
  customerEmail: z.string().trim().email().max(160),
  customerPhone: z.string().trim().min(8).max(20),
  orderNote: z.string().trim().max(200).optional().default('Training Fee Payment'),
  mode: z.enum(['live', 'test', 'sandbox', 'production']).optional().default('live'),
});

/**
 * POST /api/payments/cashfree-session
 * Creates a real Cashfree PG v3 Order & payment_session_id using server-side
 * CASHFREE_APP_ID and CASHFREE_SECRET_KEY environment variables.
 */
export async function POST(request: Request) {
  const auth = await verifyServerRequestAuth(request);
  if (!auth.ok) {
    return NextResponse.json({ success: false, error: auth.error }, { status: auth.status });
  }

  const appId = process.env.CASHFREE_APP_ID?.trim() || '';
  const secretKey = process.env.CASHFREE_SECRET_KEY?.trim() || '';
  if (!appId || !secretKey) {
    return NextResponse.json(
      {
        success: false,
        configured: false,
        error:
          'Cashfree server API credentials (CASHFREE_APP_ID & CASHFREE_SECRET_KEY) are not configured in server environment. Use the Cashfree Payment Link configured in Admin > Payment Gateways.',
      },
      { status: 503 }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ success: false, error: 'Invalid JSON request body.' }, { status: 400 });
  }

  const parsed = cashfreeOrderSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        success: false,
        error: 'Invalid payment order details.',
        issues: parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`),
      },
      { status: 400 }
    );
  }

  const data = parsed.data;
  const cleanPhone = data.customerPhone.replace(/[^\d]/g, '').slice(-10) || '9999999999';
  const envMode = (process.env.CASHFREE_ENV || data.mode || 'live').toLowerCase();
  const isSandbox = envMode === 'test' || envMode === 'sandbox';
  const endpoint = isSandbox
    ? 'https://sandbox.cashfree.com/pg/orders'
    : 'https://api.cashfree.com/pg/orders';

  const orderId = `DKG_${Date.now()}_${auth.uid.slice(0, 6).replace(/[^a-zA-Z0-9]/g, '')}`;

  try {
    const cfRes = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-version': '2023-08-01',
        'x-client-id': appId,
        'x-client-secret': secretKey,
      },
      body: JSON.stringify({
        order_id: orderId,
        order_amount: Number(data.amount.toFixed(2)),
        order_currency: 'INR',
        order_note: data.orderNote,
        customer_details: {
          customer_id: auth.uid.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 48),
          customer_name: data.customerName,
          customer_email: data.customerEmail,
          customer_phone: cleanPhone,
        },
      }),
      signal: AbortSignal.timeout(12000),
    });

    const cfJson = (await cfRes.json().catch(() => ({}))) as Record<string, any>;
    if (!cfRes.ok || !cfJson?.payment_session_id) {
      return NextResponse.json(
        {
          success: false,
          configured: true,
          error: cfJson?.message || 'Cashfree order creation failed. Please verify Cashfree credentials.',
        },
        { status: 502 }
      );
    }

    return NextResponse.json({
      success: true,
      configured: true,
      orderId,
      paymentSessionId: cfJson.payment_session_id,
      environment: isSandbox ? 'sandbox' : 'production',
    });
  } catch (err) {
    console.error('Cashfree session creation error:', err);
    return NextResponse.json(
      { success: false, configured: true, error: 'Could not reach Cashfree Payment Gateway.' },
      { status: 502 }
    );
  }
}

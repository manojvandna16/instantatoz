import { NextResponse } from 'next/server';
import { verifyAdmin } from '@/lib/verify-admin';

export const runtime = 'nodejs';

export async function GET() {
  const claims = await verifyAdmin();
  if (!claims) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const keyId = (process.env.RAZORPAY_KEY_ID || '').trim();
  const keySecret = (process.env.RAZORPAY_KEY_SECRET || '').trim();

  if (!keyId || !keySecret) {
    return NextResponse.json(
      { success: false, error: 'Razorpay keys not configured' },
      { status: 503 }
    );
  }

  try {
    const credentials = Buffer.from(`${keyId}:${keySecret}`).toString('base64');
    const rzpRes = await fetch('https://api.razorpay.com/v1/orders?count=1', {
      method: 'GET',
      headers: {
        Authorization: `Basic ${credentials}`,
      },
      cache: 'no-store',
    });

    const mode = keyId.startsWith('rzp_live_') ? 'LIVE' : 'TEST';
    if (!rzpRes.ok) {
      return NextResponse.json(
        { success: false, mode, error: `Razorpay auth check returned HTTP ${rzpRes.status}` },
        { status: 502 }
      );
    }

    return NextResponse.json({ success: true, status: 'operational', mode }, { status: 200 });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || 'Razorpay connectivity check failed' },
      { status: 502 }
    );
  }
}

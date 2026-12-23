import { NextRequest, NextResponse } from 'next/server';
import crypto from 'crypto';
import { FieldValue } from 'firebase-admin/firestore';
import { adminDb, verifyIdToken } from '@/lib/firebase-admin';

async function requireUser(request: NextRequest) {
  const authHeader = request.headers.get('authorization');
  if (!authHeader?.startsWith('Bearer ')) return null;
  try {
    return await verifyIdToken(authHeader.slice('Bearer '.length));
  } catch {
    return null;
  }
}

export async function POST(request: NextRequest) {
  try {
    const user = await requireUser(request);
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await request.json();
    const {
      razorpay_payment_id,
      razorpay_order_id,
      razorpay_signature,
      description,
      jobId,
    } = body;

    if (!razorpay_payment_id || !razorpay_order_id || !razorpay_signature) {
      return NextResponse.json(
        { error: 'Missing required payment verification fields' },
        { status: 400 }
      );
    }

    const keyId = process.env.RAZORPAY_KEY_ID;
    const keySecret = process.env.RAZORPAY_KEY_SECRET;
    if (!keyId || !keySecret) {
      return NextResponse.json({ error: 'Payment gateway keys are not configured' }, { status: 500 });
    }

    const bodyStr = `${razorpay_order_id}|${razorpay_payment_id}`;
    const expectedSignature = crypto
      .createHmac('sha256', keySecret)
      .update(bodyStr)
      .digest('hex');

    const sigA = Buffer.from(expectedSignature, 'utf8');
    const sigB = Buffer.from(String(razorpay_signature || ''), 'utf8');
    if (sigA.length !== sigB.length || !crypto.timingSafeEqual(sigA, sigB)) {
      console.error('[Razorpay] Signature mismatch — possible fraud attempt');
      return NextResponse.json(
        { error: 'Payment verification failed. Invalid signature.' },
        { status: 400 }
      );
    }

    // Fetch authoritative payment amount & status directly from Razorpay
    const authHeader = 'Basic ' + Buffer.from(`${keyId}:${keySecret}`).toString('base64');
    const rpRes = await fetch(
      `https://api.razorpay.com/v1/payments/${encodeURIComponent(String(razorpay_payment_id))}`,
      { method: 'GET', headers: { Authorization: authHeader } }
    );
    const rpPayment = await rpRes.json().catch(() => ({}));
    if (!rpRes.ok || !rpPayment?.id) {
      return NextResponse.json(
        { error: rpPayment?.error?.description || 'Unable to verify payment with Razorpay.' },
        { status: 400 }
      );
    }
    if (rpPayment.order_id && String(rpPayment.order_id) !== String(razorpay_order_id)) {
      return NextResponse.json({ error: 'Order ID does not match payment.' }, { status: 400 });
    }
    const rpStatus = String(rpPayment.status || '').toLowerCase();
    if (!['captured', 'authorized'].includes(rpStatus)) {
      return NextResponse.json(
        { error: `Payment is not captured (status: ${rpPayment.status || 'unknown'}).` },
        { status: 400 }
      );
    }

    const grossAmount = Math.round((Number(rpPayment.amount) || 0)) / 100;
    const db = adminDb();
    if (jobId) {
      const jobSnap = await db.collection('jobs').doc(String(jobId)).get();
      if (!jobSnap.exists) {
        return NextResponse.json({ error: 'Associated booking not found.' }, { status: 404 });
      }
      const jobData = jobSnap.data()!;
      if (jobData.customerId !== user.uid) {
        return NextResponse.json({ error: 'Forbidden: booking belongs to another user.' }, { status: 403 });
      }
      if (grossAmount + 1 < (Number(jobData.totalAmount) || 0)) {
        return NextResponse.json({ error: 'Paid amount does not match booking total.' }, { status: 400 });
      }
    }

    const paymentRef = db.collection('payments').doc(String(razorpay_payment_id));
    const existingPayment = await paymentRef.get();
    if (
      existingPayment.exists &&
      jobId &&
      existingPayment.data()?.jobId &&
      existingPayment.data()?.jobId !== String(jobId)
    ) {
      return NextResponse.json({ error: 'Payment is already bound to another booking.' }, { status: 409 });
    }

    if (!existingPayment.exists) {
      let commissionPercent = 10;
      try {
        const [configSnap, commSnap] = await Promise.all([
          db.collection('platformConfig').doc('main').get(),
          db.collection('commission_config').doc('current').get(),
        ]);
        if (commSnap.exists && typeof commSnap.data()?.defaultRate === 'number') {
          commissionPercent = commSnap.data()!.defaultRate;
        }
        if (configSnap.exists && typeof configSnap.data()?.commission === 'number') {
          const cTime = commSnap.data()?.updatedAt?.toMillis?.() ?? 0;
          const pTime = Date.parse(String(configSnap.data()?.updatedAt || '')) || 0;
          if (!commSnap.exists || pTime >= cTime) {
            commissionPercent = configSnap.data()!.commission;
          }
        }
      } catch {
        // Fallback to default 10%
      }

      const platformCommission = Math.round(((grossAmount * commissionPercent) / 100) * 100) / 100;
      const workerPayable = Math.round(Math.max(0, grossAmount - platformCommission) * 100) / 100;

      await paymentRef.set({
        jobId: jobId || null,
        customerId: user.uid,
        customerPhone: user.phone_number || '',
        description: description || 'Instantatoz Service Payment',
        grossAmount,
        platformCommission,
        workerPayable,
        gatewayName: 'RAZORPAY',
        gatewayTransactionId: razorpay_payment_id,
        razorpayOrderId: razorpay_order_id,
        status: 'CAPTURED',
        source: 'website',
        verifiedAt: FieldValue.serverTimestamp(),
        createdAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
      });
    }

    return NextResponse.json({
      success: true,
      payment_id: razorpay_payment_id,
      order_id: razorpay_order_id,
      message: 'Payment verified successfully',
    });
  } catch (error) {
    console.error('[Razorpay] Verify payment error:', error);
    return NextResponse.json(
      { error: 'Payment verification failed' },
      { status: 500 }
    );
  }
}

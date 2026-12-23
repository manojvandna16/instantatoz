import crypto from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import { adminDb } from '@/lib/firebase-admin';
import {
  activateJobAfterPayment,
  roundRupees,
  safeCompareSignature,
  syncRefundOutcomeFromWebhook,
} from '@/lib/razorpay-server';

export const runtime = 'nodejs';

export async function POST(req: NextRequest) {
  try {
    const webhookSecret = (process.env.RAZORPAY_WEBHOOK_SECRET || '').trim();
    if (!webhookSecret) {
      console.error('[Razorpay Webhook] RAZORPAY_WEBHOOK_SECRET is not configured');
      return NextResponse.json({ error: 'Webhook secret not configured' }, { status: 500 });
    }

    const providedSignature = req.headers.get('x-razorpay-signature') || '';
    if (!providedSignature) {
      return NextResponse.json({ error: 'Missing x-razorpay-signature header' }, { status: 400 });
    }

    const rawBody = await req.text();
    const expectedSignature = crypto
      .createHmac('sha256', webhookSecret)
      .update(rawBody)
      .digest('hex');

    if (!safeCompareSignature(expectedSignature, providedSignature)) {
      console.warn('[Razorpay Webhook] Invalid signature rejected');
      return NextResponse.json({ error: 'Invalid webhook signature' }, { status: 400 });
    }

    const eventPayload = JSON.parse(rawBody);
    const eventName = String(eventPayload?.event || '');
    const db = adminDb();

    if (eventName === 'payment.captured') {
      const paymentEntity = eventPayload?.payload?.payment?.entity;
      const paymentId = String(paymentEntity?.id || '').trim();
      const orderId = String(paymentEntity?.order_id || '').trim();
      const paidRupees = roundRupees((Number(paymentEntity?.amount) || 0) / 100);

      if (!paymentId || !orderId) {
        return NextResponse.json({ received: true, ignored: 'Missing payment or order ID' });
      }

      const jobQuerySnap = await db
        .collection('jobs')
        .where('razorpayOrderId', '==', orderId)
        .limit(1)
        .get();

      if (jobQuerySnap.empty) {
        return NextResponse.json({ received: true, unmatchedOrderId: orderId });
      }

      const jobDoc = jobQuerySnap.docs[0];
      const result = await activateJobAfterPayment({
        db,
        jobId: jobDoc.id,
        orderId,
        paymentId,
        paidRupees,
      });

      return NextResponse.json({
        received: true,
        event: eventName,
        jobId: jobDoc.id,
        ...result,
      });
    }

    if (eventName === 'refund.processed' || eventName === 'refund.failed') {
      const refundEntity = eventPayload?.payload?.refund?.entity;
      const razorpayRefundId = String(refundEntity?.id || '').trim();
      const paymentId = String(refundEntity?.payment_id || '').trim();
      const amountPaise = Number(refundEntity?.amount) || 0;
      const rzpStatus = String(refundEntity?.status || (eventName === 'refund.processed' ? 'processed' : 'failed'));
      const outcome = eventName === 'refund.processed' ? 'PROCESSED' : 'FAILED';
      const failureReason =
        eventName === 'refund.failed'
          ? String(
              refundEntity?.error_description ||
                refundEntity?.failure_reason ||
                'Razorpay refund failed'
            )
          : null;

      const syncRes = await syncRefundOutcomeFromWebhook({
        db,
        razorpayRefundId,
        paymentId,
        amountPaise,
        rzpStatus,
        outcome,
        failureReason,
      });

      return NextResponse.json({
        received: true,
        event: eventName,
        ...syncRes,
      });
    }

    return NextResponse.json({ received: true, ignored: eventName });
  } catch (err: unknown) {
    console.error('[Razorpay Webhook] Handler error:', err);
    const message = err instanceof Error ? err.message : 'Webhook processing failed';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

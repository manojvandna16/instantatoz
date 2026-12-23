import { NextResponse } from 'next/server';
import { adminDb } from '@/lib/firebase-admin';
import { FieldValue } from 'firebase-admin/firestore';
import { verifyAdmin } from '@/lib/verify-admin';

function getRzpCredentials() {
  const keyId = (process.env.RAZORPAY_KEY_ID || process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID || '').trim();
  const keySecret = (process.env.RAZORPAY_KEY_SECRET || '').trim();
  return { keyId, keySecret };
}

function getMs(val: any): number {
  if (!val) return 0;
  if (typeof val?.toMillis === 'function') return val.toMillis();
  if (typeof val?.seconds === 'number') return val.seconds * 1000;
  const parsed = Date.parse(String(val));
  return Number.isNaN(parsed) ? 0 : parsed;
}

// GET: List refunds
export async function GET() {
  const claims = await verifyAdmin();
  if (!claims) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  try {
    const db = adminDb();
    const snap = await db.collection('refunds').orderBy('initiatedAt', 'desc').limit(100).get();

    const refunds = snap.docs
      .map(d => {
        const data = d.data();
        const ts = data.initiatedAt || data.createdAt;
        return {
          id: d.id,
          razorpayRefundId: data.razorpayRefundId || null,
          paymentId: data.paymentId,
          jobId: data.jobId || null,
          customerId: data.customerId || null,
          customerName: data.customerName || 'Customer',
          workerId: data.workerId || null,
          workerName: data.workerName || '—',
          originalAmount: data.originalAmount || 0,
          refundAmount: data.refundAmount || 0,
          reason: data.reason || '',
          status: data.status || 'PENDING',
          razorpayStatus: data.razorpayStatus || 'unknown',
          initiatedBy: data.initiatedBy || 'system',
          initiatedAt: ts?.toDate?.()?.toISOString() ?? null,
          processedAt: data.processedAt?.toDate?.()?.toISOString() ?? null,
          failureReason: data.failureReason || null,
          _ms: getMs(ts),
        };
      })
      .sort((a, b) => b._ms - a._ms)
      .slice(0, 200)
      .map(({ _ms, ...rest }) => rest);

    return NextResponse.json({ success: true, data: refunds });
  } catch (error: any) {
    console.error('[Refunds API] GET error:', error.message);
    return NextResponse.json({ error: 'Failed to load refunds' }, { status: 500 });
  }
}

// POST: Initiate a Razorpay refund
export async function POST(request: Request) {
  const claims = await verifyAdmin();
  if (!claims) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const role = claims.role;
  if (role !== 'SUPER_ADMIN' && role !== 'FINANCE_ADMIN') {
    return NextResponse.json({ error: 'Forbidden: Insufficient permissions' }, { status: 403 });
  }

  try {
    const body = await request.json();
    const { paymentId, refundAmount, reason, existingRefundId } = body;

    if (!paymentId || !refundAmount || !reason) {
      return NextResponse.json({ error: 'paymentId, refundAmount, and reason are required' }, { status: 400 });
    }

    const parsedRefund = Number(refundAmount);
    if (isNaN(parsedRefund) || parsedRefund <= 0) {
      return NextResponse.json({ error: 'Invalid refund amount' }, { status: 400 });
    }

    const db = adminDb();
    const paymentSnap = await db.collection('payments').doc(paymentId).get();
    const paymentData = paymentSnap.exists ? paymentSnap.data() : null;

    const serverOriginalAmount =
      typeof paymentData?.grossAmount === 'number' && paymentData.grossAmount > 0
        ? paymentData.grossAmount
        : Number(body.originalAmount || parsedRefund);

    const jobId = body.jobId || paymentData?.jobId || null;
    const customerId = body.customerId || paymentData?.customerId || null;
    const customerName = body.customerName || paymentData?.customerName || 'Unknown';
    const workerId = body.workerId || paymentData?.workerId || null;
    const workerName = body.workerName || paymentData?.workerName || 'Unknown';

    if (parsedRefund > serverOriginalAmount) {
      return NextResponse.json({ error: `Refund amount cannot exceed original payment amount (₹${serverOriginalAmount})` }, { status: 400 });
    }

    // Check previous refunds for this payment (excluding the queued doc if retrying/processing it)
    const prevRefundsSnap = await db.collection('refunds')
      .where('paymentId', '==', paymentId)
      .get();

    const alreadyRefunded = prevRefundsSnap.docs
      .filter(d => d.id !== existingRefundId)
      .map(d => d.data())
      .filter(d => ['PROCESSING', 'PROCESSED'].includes(d.status))
      .reduce((sum, d) => sum + (d.refundAmount || 0), 0);
    const remainingRefundable = serverOriginalAmount - alreadyRefunded;

    if (parsedRefund > remainingRefundable) {
      return NextResponse.json({
        error: `Refund amount (₹${parsedRefund}) exceeds remaining refundable amount (₹${remainingRefundable})`
      }, { status: 400 });
    }

    const isMockPayment = paymentId.startsWith('mock_') || paymentId.startsWith('pay_simulated');
    const { keyId, keySecret } = getRzpCredentials();
    if (!isMockPayment && (!keyId || !keySecret)) {
      return NextResponse.json({
        error: 'Razorpay gateway keys are not configured on the Admin server.'
      }, { status: 503 });
    }

    // Initiate Razorpay refund
    let razorpayRefundId: string | null = null;
    let rzpStatus = 'unknown';
    let refundDocStatus = 'PENDING';

    if (!isMockPayment && keyId && keySecret) {
      const credentials = Buffer.from(`${keyId}:${keySecret}`).toString('base64');
      const rzpRes = await fetch(`https://api.razorpay.com/v1/payments/${paymentId}/refund`, {
        method: 'POST',
        headers: {
          'Authorization': `Basic ${credentials}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          amount: Math.round(parsedRefund * 100), // paise
          notes: { reason, initiatedBy: claims.email || claims.uid },
        }),
        cache: 'no-store',
      });

      const rzpData = await rzpRes.json();

      if (!rzpRes.ok) {
        const errMsg = rzpData?.error?.description || 'Razorpay refund failed';
        if (existingRefundId) {
          await db.collection('refunds').doc(existingRefundId).update({
            status: 'FAILED',
            failureReason: errMsg,
            updatedAt: FieldValue.serverTimestamp(),
          }).catch(() => {});
        }
        return NextResponse.json({ error: errMsg }, { status: 422 });
      }

      razorpayRefundId = rzpData.id;
      rzpStatus = rzpData.status;
      refundDocStatus = rzpData.status === 'processed' ? 'PROCESSED' : 'PROCESSING';
    } else {
      // Mock payment — record manual refund without gateway
      refundDocStatus = 'PROCESSED';
      rzpStatus = 'manual';
    }

    // Save or update refund record in Firestore
    let refundDocId = existingRefundId || '';
    if (existingRefundId) {
      await db.collection('refunds').doc(existingRefundId).update({
        razorpayRefundId,
        refundAmount: parsedRefund,
        reason,
        status: refundDocStatus,
        razorpayStatus: rzpStatus,
        processedBy: claims.email || claims.uid,
        processedAt: refundDocStatus === 'PROCESSED' ? FieldValue.serverTimestamp() : null,
        failureReason: null,
        updatedAt: FieldValue.serverTimestamp(),
      });
    } else {
      const refundRef = await db.collection('refunds').add({
        razorpayRefundId,
        paymentId,
        jobId,
        customerId,
        customerName,
        workerId,
        workerName,
        originalAmount: serverOriginalAmount,
        refundAmount: parsedRefund,
        reason,
        status: refundDocStatus,
        razorpayStatus: rzpStatus,
        initiatedBy: claims.email || claims.uid,
        initiatedAt: FieldValue.serverTimestamp(),
        processedAt: refundDocStatus === 'PROCESSED' ? FieldValue.serverTimestamp() : null,
        failureReason: null,
      });
      refundDocId = refundRef.id;
    }

    // Update payment record status (and linked job if full refund)
    const totalRefunded = alreadyRefunded + parsedRefund;
    const isFullRefund = totalRefunded >= serverOriginalAmount;
    try {
      if (paymentSnap.exists) {
        await db.collection('payments').doc(paymentId).update({
          status: isFullRefund ? 'REFUNDED' : 'PARTIALLY_REFUNDED',
          refundAmount: FieldValue.increment(parsedRefund),
          updatedAt: FieldValue.serverTimestamp(),
        });
      }
      if (isFullRefund && jobId) {
        const jobRef = db.collection('jobs').doc(jobId);
        const [jobSnap, assignSnap] = await Promise.all([
          jobRef.get(),
          db.collection('job_assignments').where('jobId', '==', jobId).get(),
        ]);
        const jData = jobSnap.exists ? jobSnap.data() || {} : {};
        await jobRef.update({
          status: 'REFUNDED',
          paymentStatus: 'REFUNDED',
          updatedAt: FieldValue.serverTimestamp(),
        });

        const wIds = new Set<string>();
        if (jData.workerIdAssigned) wIds.add(String(jData.workerIdAssigned));
        if (Array.isArray(jData.assignedWorkerIds)) {
          jData.assignedWorkerIds.forEach((id: string) => id && wIds.add(String(id)));
        }
        assignSnap.docs.forEach((d) => {
          if (d.data()?.workerId) wIds.add(String(d.data().workerId));
        });

        await Promise.all([
          ...assignSnap.docs
            .filter((d) => !['COMPLETED', 'CANCELLED'].includes(d.data()?.status))
            .map((d) =>
              d.ref.update({
                status: 'CANCELLED',
                refundStatus: 'REFUNDED',
                cancelledAt: FieldValue.serverTimestamp(),
              }).catch(() => null)
            ),
          ...Array.from(wIds).map(async (wId) => {
            const wSnap = await db.collection('workers').doc(wId).get().catch(() => null);
            if (!wSnap?.exists) return;
            const nextSt = wSnap.data()?.isOnline ? 'ONLINE' : 'OFFLINE';
            await wSnap.ref.update({ activeJobId: null, status: nextSt }).catch(() => null);
          }),
        ]);
      }
    } catch (e) {
      console.warn('[Refunds API] Could not update payment/job status:', e);
    }

    // Notify customer if customerId available
    if (customerId) {
      try {
        await db.collection('notifications').add({
          title: 'Refund Initiated 💸',
          body: `Your refund of ₹${parsedRefund} has been processed (${razorpayRefundId || 'Reference saved'}). It reflects in 3-5 business days.`,
          type: 'PAYMENT_RECEIVED',
          userId: customerId,
          userType: 'customer',
          read: false,
          data: { jobId, paymentId, refundId: refundDocId },
          createdAt: FieldValue.serverTimestamp(),
        });
      } catch {
        // Non-critical
      }
    }

    // Audit log
    await db.collection('audit_logs').add({
      adminId: claims.uid,
      adminRole: claims.role ?? 'ADMIN',
      action: 'REFUND_INITIATED',
      targetId: paymentId,
      newValue: { refundId: refundDocId, amount: parsedRefund, reason },
      timestamp: FieldValue.serverTimestamp(),
    });

    return NextResponse.json({ success: true, id: refundDocId, razorpayRefundId, status: refundDocStatus });
  } catch (error: any) {
    console.error('[Refunds API] POST error:', error.message);
    return NextResponse.json({ error: 'Failed to process refund' }, { status: 500 });
  }
}

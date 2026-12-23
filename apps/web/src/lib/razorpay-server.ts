import crypto from 'crypto';
import { FieldValue, type Firestore } from 'firebase-admin/firestore';
import { dispatchJobGeoNotifications } from '@/lib/geo-server';
import { parseLatLng } from '@/lib/geo-utils';
import { sendPushNotification } from '@/lib/notifications';

export function safeCompareSignature(expectedHex: string, providedHex: string): boolean {
  try {
    const a = Buffer.from(String(expectedHex || '').trim(), 'utf8');
    const b = Buffer.from(String(providedHex || '').trim(), 'utf8');
    return a.length > 0 && a.length === b.length && crypto.timingSafeEqual(a, b);
  } catch {
    return false;
  }
}

export function roundRupees(val: number): number {
  const num = Number(val);
  if (!Number.isFinite(num)) return 0;
  return Math.round(num * 100) / 100;
}

export function calculateCommissionSplit(grossAmount: number, commissionRate: number) {
  const gross = roundRupees(Math.max(0, grossAmount));
  const rate = Math.max(0, Math.min(1, Number(commissionRate) || 0));
  const commissionAmount = roundRupees(gross * rate);
  const netWorkerAmount = roundRupees(Math.max(0, gross - commissionAmount));
  return { grossAmount: gross, commissionAmount, netWorkerAmount };
}

function getConfigUpdatedAtMs(val: any): number {
  if (!val) return 0;
  if (typeof val?.toMillis === 'function') return val.toMillis();
  if (typeof val?.seconds === 'number') return val.seconds * 1000;
  const parsed = Date.parse(String(val));
  return Number.isNaN(parsed) ? 0 : parsed;
}

export async function getCommissionRate(db: Firestore): Promise<number> {
  try {
    const [platformSnap, commSnap] = await Promise.all([
      db.collection('platformConfig').doc('main').get(),
      db.collection('commission_config').doc('current').get(),
    ]);
    const candidates: Array<{ pct: number; updatedAtMs: number }> = [];
    if (commSnap.exists) {
      const cData = commSnap.data() || {};
      const pct = Number(cData.defaultRate ?? cData.commission);
      if (Number.isFinite(pct) && pct >= 0 && pct <= 100) {
        candidates.push({ pct, updatedAtMs: getConfigUpdatedAtMs(cData.updatedAt) });
      }
    }
    if (platformSnap.exists) {
      const pData = platformSnap.data() || {};
      const pct = Number(pData.commission);
      if (Number.isFinite(pct) && pct >= 0 && pct <= 100) {
        candidates.push({ pct, updatedAtMs: getConfigUpdatedAtMs(pData.updatedAt) });
      }
    }
    if (candidates.length > 0) {
      candidates.sort((a, b) => b.updatedAtMs - a.updatedAtMs);
      return candidates[0].pct / 100;
    }
  } catch {
    // default fallback
  }
  return 0.1;
}

export async function verifyRazorpayPaymentOnGateway(params: {
  orderId: string;
  paymentId: string;
  signature: string;
  expectedMinimumRupees?: number;
}) {
  const keyId = process.env.RAZORPAY_KEY_ID;
  const keySecret = process.env.RAZORPAY_KEY_SECRET;
  if (!keyId || !keySecret) {
    throw new Error('Payment configuration missing on server.');
  }

  const orderId = String(params.orderId || '').trim();
  const paymentId = String(params.paymentId || '').trim();
  const signature = String(params.signature || '').trim();
  if (!orderId || !paymentId || !signature) {
    throw new Error('Missing required Razorpay verification fields.');
  }

  const expectedSig = crypto
    .createHmac('sha256', keySecret)
    .update(`${orderId}|${paymentId}`)
    .digest('hex');

  if (!safeCompareSignature(expectedSig, signature)) {
    throw new Error('Payment verification failed (Invalid signature).');
  }

  const authHeader = 'Basic ' + Buffer.from(`${keyId}:${keySecret}`).toString('base64');
  const rpRes = await fetch(`https://api.razorpay.com/v1/payments/${encodeURIComponent(paymentId)}`, {
    method: 'GET',
    headers: { Authorization: authHeader },
  });
  const rpData = await rpRes.json().catch(() => ({}));
  if (!rpRes.ok || !rpData?.id) {
    throw new Error(rpData?.error?.description || 'Unable to verify payment status with Razorpay.');
  }
  if (rpData.order_id && String(rpData.order_id) !== orderId) {
    throw new Error('Razorpay payment does not belong to this order.');
  }
  const rpStatus = String(rpData.status || '').toLowerCase();
  if (!['captured', 'authorized'].includes(rpStatus)) {
    throw new Error(`Payment is not completed (status: ${rpData.status || 'unknown'}).`);
  }

  const paidRupees = roundRupees((Number(rpData.amount) || 0) / 100);
  if (
    typeof params.expectedMinimumRupees === 'number' &&
    params.expectedMinimumRupees > 0 &&
    paidRupees + 1 < params.expectedMinimumRupees
  ) {
    throw new Error(`Paid amount (₹${paidRupees}) is less than booking total (₹${params.expectedMinimumRupees}).`);
  }

  return { paidRupees, rpStatus, orderId, paymentId };
}

export async function dispatchNewJobAlerts(params: {
  db: Firestore;
  jobId: string;
  jobInfo: Record<string, any>;
}) {
  const { db, jobId, jobInfo } = params;
  const jobRef = db.collection('jobs').doc(jobId);
  const schedTag =
    jobInfo?.scheduleLabel ||
    (jobInfo?.scheduleType === 'SCHEDULED' ? '📅 Scheduled' : '⚡ Instant');

  if (jobInfo?.targetWorkerId) {
    await sendPushNotification(
      jobInfo.targetWorkerId,
      'New Paid Booking Request!',
      `${jobInfo.customerName || 'Customer'} booked you for ${jobInfo.category} (${schedTag}).`,
      { type: 'NEW_JOB', jobId, category: jobInfo.category, link: '/become-a-worker/dashboard' }
    );
  } else if (jobInfo?.category) {
    const jobCoords = parseLatLng(jobInfo.location || jobInfo);
    const dispatchRes = await dispatchJobGeoNotifications({
      db,
      jobId,
      category: jobInfo.category,
      district: jobInfo.location?.district || '',
      scheduleType: jobInfo.scheduleType,
      scheduleLabel: schedTag,
      latitude: jobCoords?.lat ?? null,
      longitude: jobCoords?.lng ?? null,
      excludeWorkerIds: jobInfo.customerId ? [jobInfo.customerId] : [],
    });
    await jobRef.update({
      dispatchWave: dispatchRes.wave,
      dispatchTier: dispatchRes.tierLabel,
      dispatchedWorkerIds: dispatchRes.notifiedWorkerIds,
      lastDispatchedAt: FieldValue.serverTimestamp(),
    });
  }

  if (jobInfo?.customerId) {
    await sendPushNotification(
      jobInfo.customerId,
      'Payment Confirmed & Searching Workers 🔍',
      `Payment of ₹${jobInfo.totalAmount || 0} received for ${jobInfo.category || 'your booking'}. Nearby workers are being alerted.`,
      { type: 'PAYMENT_RECEIVED', jobId, link: `/jobs/${jobId}` }
    );
  }
}

/**
 * Idempotently activates a PAYMENT_PENDING booking once Razorpay payment succeeds,
 * creates the corresponding payments/{paymentId} record, and triggers worker dispatch alerts
 * exactly once (never duplicates notifications when both webhook and client verification fire).
 */
export async function activateJobAfterPayment(params: {
  db: Firestore;
  jobId: string;
  orderId: string;
  paymentId: string;
  paidRupees?: number;
  expectedCustomerId?: string;
}): Promise<{ activatedNow: boolean; alreadyHandled: boolean }> {
  const { db, jobId, orderId, paymentId, paidRupees = 0, expectedCustomerId } = params;
  const commissionRate = await getCommissionRate(db);
  const jobRef = db.collection('jobs').doc(String(jobId));
  const secretsRef = jobRef.collection('private').doc('secrets');
  const paymentRef = db.collection('payments').doc(String(paymentId));

  let activatedNow = false;
  let alreadyHandled = false;

  await db.runTransaction(async (transaction) => {
    const [jobSnap, secretsSnap, existingPaymentSnap] = await Promise.all([
      transaction.get(jobRef),
      transaction.get(secretsRef),
      transaction.get(paymentRef),
    ]);
    if (!jobSnap.exists) throw new Error('Job not found');

    const jobData = jobSnap.data()!;
    if (expectedCustomerId && jobData.customerId !== expectedCustomerId) {
      throw new Error('Forbidden: not job owner');
    }
    if (orderId && jobData.razorpayOrderId && jobData.razorpayOrderId !== orderId) {
      throw new Error('Order ID mismatch');
    }
    if (
      existingPaymentSnap.exists &&
      existingPaymentSnap.data()?.jobId &&
      existingPaymentSnap.data()?.jobId !== String(jobId)
    ) {
      throw new Error('This payment ID is already linked to another booking.');
    }

    const userRef = jobData.customerId ? db.collection('users').doc(String(jobData.customerId)) : null;
    const userSnap = userRef ? await transaction.get(userRef) : null;

    if (jobData.status !== 'PAYMENT_PENDING') {
      alreadyHandled = true;
      // Ensure payment document exists even if status transitioned earlier without it
      if (!existingPaymentSnap.exists && ['FINDING_WORKERS', 'SEARCHING', 'WORKER_ASSIGNED', 'FULLY_ASSIGNED', 'WORKER_ARRIVED', 'IN_PROGRESS', 'COMPLETED'].includes(jobData.status)) {
        const split = calculateCommissionSplit(paidRupees || Number(jobData.totalAmount) || 0, commissionRate);
        const now = FieldValue.serverTimestamp();
        const secretsPhone = secretsSnap.exists ? secretsSnap.data()?.customerPhone : '';
        const userPhone = userSnap?.exists ? userSnap.data()?.phone : '';
        transaction.set(paymentRef, {
          jobId: String(jobId),
          jobNumber: jobData.jobNumber || '',
          customerId: jobData.customerId || '',
          customerName: jobData.customerName || '',
          customerPhone: String(secretsPhone || jobData.customerPhone || userPhone || ''),
          category: jobData.category || '',
          address: jobData.address || '',
          hourlyRate: jobData.hourlyRate || 0,
          estimatedHours: jobData.estimatedHours || 0,
          requiredWorkers: jobData.requiredWorkers || 1,
          grossAmount: split.grossAmount,
          platformCommission: split.commissionAmount,
          workerPayable: split.netWorkerAmount,
          commissionRatePercent: roundRupees(commissionRate * 100),
          gatewayName: 'RAZORPAY',
          gatewayTransactionId: String(paymentId),
          razorpayOrderId: String(orderId || jobData.razorpayOrderId || ''),
          status: 'CAPTURED',
          createdAt: now,
          updatedAt: now,
        });
      }
      return;
    }

    const now = FieldValue.serverTimestamp();
    const secretsData = secretsSnap.exists ? secretsSnap.data() || {} : {};
    const customerPhone = String(
      secretsData.customerPhone ||
        jobData.customerPhone ||
        (userSnap?.exists ? userSnap.data()?.phone : '') ||
        ''
    );

    if (!secretsSnap.exists) {
      transaction.set(secretsRef, {
        otp: jobData.otp || String(Math.floor(1000 + Math.random() * 9000)),
        endOtp: jobData.endOtp || String(Math.floor(1000 + Math.random() * 9000)),
        customerPhone,
        customerId: jobData.customerId || '',
        createdAt: now,
        updatedAt: now,
      });
    }

    transaction.update(jobRef, {
      status: 'FINDING_WORKERS',
      paymentStatus: 'PAID_TO_PLATFORM',
      paymentId: String(paymentId),
      commissionRatePercent: roundRupees(commissionRate * 100),
      updatedAt: now,
    });

    const split = calculateCommissionSplit(paidRupees || Number(jobData.totalAmount) || 0, commissionRate);

    transaction.set(
      paymentRef,
      {
        jobId: String(jobId),
        jobNumber: jobData.jobNumber || '',
        customerId: jobData.customerId || '',
        customerName: jobData.customerName || '',
        customerPhone,
        category: jobData.category || '',
        address: jobData.address || '',
        hourlyRate: jobData.hourlyRate || 0,
        estimatedHours: jobData.estimatedHours || 0,
        requiredWorkers: jobData.requiredWorkers || 1,
        grossAmount: split.grossAmount,
        platformCommission: split.commissionAmount,
        workerPayable: split.netWorkerAmount,
        commissionRatePercent: roundRupees(commissionRate * 100),
        gatewayName: 'RAZORPAY',
        gatewayTransactionId: String(paymentId),
        razorpayOrderId: String(orderId || jobData.razorpayOrderId || ''),
        status: 'CAPTURED',
        createdAt: existingPaymentSnap.exists ? existingPaymentSnap.data()?.createdAt || now : now,
        updatedAt: now,
      },
      { merge: true }
    );

    activatedNow = true;
  });

  if (activatedNow) {
    const jobDoc = await jobRef.get();
    if (jobDoc.exists) {
      await dispatchNewJobAlerts({ db, jobId: String(jobId), jobInfo: jobDoc.data()! });
    }
  }

  return { activatedNow, alreadyHandled };
}

export async function syncRefundOutcomeFromWebhook(params: {
  db: Firestore;
  razorpayRefundId: string;
  paymentId: string;
  amountPaise?: number;
  rzpStatus: string;
  outcome: 'PROCESSED' | 'FAILED';
  failureReason?: string | null;
}) {
  const { db, razorpayRefundId, paymentId, amountPaise = 0, rzpStatus, outcome, failureReason } = params;
  const now = FieldValue.serverTimestamp();
  const refundRupees = roundRupees(Number(amountPaise) / 100);

  let matchedDocs: FirebaseFirestore.QueryDocumentSnapshot[] = [];
  if (razorpayRefundId) {
    const byRzpId = await db
      .collection('refunds')
      .where('razorpayRefundId', '==', razorpayRefundId)
      .limit(5)
      .get();
    matchedDocs = byRzpId.docs;
  }

  if (matchedDocs.length === 0 && paymentId) {
    const byPayment = await db
      .collection('refunds')
      .where('paymentId', '==', paymentId)
      .where('status', 'in', ['PENDING', 'PROCESSING'])
      .limit(5)
      .get();
    matchedDocs = byPayment.docs;
  }

  const jobIdsToSync = new Set<string>();
  for (const rDoc of matchedDocs) {
    const rData = rDoc.data();
    if (rData.jobId) jobIdsToSync.add(String(rData.jobId));

    await rDoc.ref.update({
      razorpayRefundId: razorpayRefundId || rData.razorpayRefundId || null,
      status: outcome,
      razorpayStatus: rzpStatus,
      ...(outcome === 'PROCESSED'
        ? { processedAt: now, failureReason: null }
        : { failureReason: failureReason || 'Refund failed at Razorpay gateway' }),
      updatedAt: now,
    });
  }

  if (paymentId) {
    const paymentRef = db.collection('payments').doc(paymentId);
    const paySnap = await paymentRef.get();
    if (paySnap.exists) {
      const pData = paySnap.data() || {};
      if (pData.jobId) jobIdsToSync.add(String(pData.jobId));
      const grossAmount = Number(pData.grossAmount ?? pData.amount ?? 0);

      if (outcome === 'PROCESSED') {
        const appliedRefundAmt = refundRupees > 0 ? refundRupees : Number(pData.refundAmount ?? grossAmount);
        const nextStatus =
          grossAmount > 0 && appliedRefundAmt + 1 < grossAmount
            ? 'PARTIALLY_REFUNDED'
            : 'REFUNDED';

        await paymentRef.update({
          status: nextStatus,
          refundAmount: Math.max(Number(pData.refundAmount || 0), appliedRefundAmt),
          amountRefunded: Math.max(Number(pData.amountRefunded || 0), appliedRefundAmt),
          razorpayStatus: rzpStatus,
          updatedAt: now,
        });

        for (const jId of jobIdsToSync) {
          const jRef = db.collection('jobs').doc(jId);
          const jSnap = await jRef.get();
          if (jSnap.exists) {
            const jStatus = String(jSnap.data()?.status || '');
            await jRef.update({
              paymentStatus: nextStatus === 'REFUNDED' ? 'REFUNDED' : 'PARTIALLY_REFUNDED',
              ...(nextStatus === 'REFUNDED' && jStatus !== 'COMPLETED' ? { status: 'REFUNDED' } : {}),
              updatedAt: now,
            });
          }
        }
      } else {
        await paymentRef.update({
          razorpayRefundFailure: failureReason || 'Refund failed at Razorpay',
          updatedAt: now,
        });
      }
    }
  }

  return { updatedRefundDocs: matchedDocs.length };
}

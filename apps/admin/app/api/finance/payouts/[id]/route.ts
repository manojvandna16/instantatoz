import { NextResponse } from 'next/server';
import { adminDb } from '@/lib/firebase-admin';
import { FieldValue } from 'firebase-admin/firestore';
import { verifyAdmin } from '@/lib/verify-admin';
import { dispatchToDevices, type StoredDeviceTarget } from '@/lib/push';

const VALID_TRANSITIONS: Record<string, string[]> = {
  PENDING: ['APPROVED', 'PROCESSING', 'PAID', 'FAILED'],
  APPROVED: ['PROCESSING', 'PAID', 'FAILED'],
  PROCESSING: ['PAID', 'FAILED'],
  PAID: [],
  FAILED: ['PENDING'],
};

async function notifyWorkerPayout(
  workerId: string,
  payoutId: string,
  newStatus: string,
  amount: number,
  payoutReference?: string | null,
  notes?: string | null
) {
  if (!workerId) return;
  const msgs: Record<string, { title: string; body: string }> = {
    APPROVED: {
      title: 'Withdrawal Approved ✅',
      body: `Your withdrawal request of ₹${amount} has been approved by Admin and will be transferred shortly.`,
    },
    PROCESSING: {
      title: 'Payout Processing 💸',
      body: `Transfer of ₹${amount} to your UPI/Bank is currently being processed.`,
    },
    PAID: {
      title: `₹${amount} Sent to Your Account 🎉`,
      body: payoutReference
        ? `Your payout of ₹${amount} has been transferred (Ref/UTR: ${payoutReference}).`
        : `Your payout of ₹${amount} has been transferred by Admin.`,
    },
    FAILED: {
      title: 'Withdrawal Request Returned',
      body: notes
        ? `Withdrawal of ₹${amount} was not completed: ${notes}. Balance has been restored to your wallet.`
        : `Withdrawal of ₹${amount} could not be processed. The balance is back in your withdrawable wallet.`,
    },
  };
  const msg = msgs[newStatus];
  if (!msg) return;

  const db = adminDb();
  await db.collection('notifications').add({
    title: msg.title,
    body: msg.body,
    type: newStatus === 'PAID' ? 'PAYMENT_RECEIVED' : 'SYSTEM',
    userId: workerId,
    userType: 'worker',
    read: false,
    data: { payoutId, status: newStatus, payoutReference: payoutReference || null },
    createdAt: FieldValue.serverTimestamp(),
  });

  try {
    const [wDev, uDev] = await Promise.all([
      db.collection('workers').doc(workerId).collection('devices').get(),
      db.collection('users').doc(workerId).collection('devices').get(),
    ]);
    const targets: StoredDeviceTarget[] = [];
    [wDev, uDev].forEach((snap) => {
      snap.docs.forEach((d) => {
        const item = d.data();
        if (item.fcmToken || item.webPushSubscription) {
          targets.push({
            docRef: d.ref,
            fcmToken: item.fcmToken || null,
            webPushSubscription: item.webPushSubscription || null,
          });
        }
      });
    });
    if (targets.length > 0) {
      await dispatchToDevices(targets, {
        title: msg.title,
        body: msg.body,
        link: '/become-a-worker/dashboard',
        data: { type: newStatus === 'PAID' ? 'PAYMENT_RECEIVED' : 'SYSTEM', payoutId, status: newStatus },
      });
    }
  } catch (err) {
    console.warn('[Payouts PATCH] Push notify skipped:', err);
  }
}

// PATCH: Update payout status
export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const claims = await verifyAdmin();
  if (!claims) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const role = claims.role;
  if (role !== 'SUPER_ADMIN' && role !== 'FINANCE_ADMIN') {
    return NextResponse.json({ error: 'Forbidden: Insufficient permissions' }, { status: 403 });
  }

  const { id } = await params;
  const body = await request.json();
  const { newStatus, payoutReference, notes } = body;

  if (!newStatus) return NextResponse.json({ error: 'newStatus is required' }, { status: 400 });

  try {
    const db = adminDb();
    const ref = db.collection('payouts').doc(id);
    const doc = await ref.get();

    if (!doc.exists) return NextResponse.json({ error: 'Payout not found' }, { status: 404 });

    const current = doc.data()!;
    const currentStatus = current.payoutStatus;
    const allowed = VALID_TRANSITIONS[currentStatus] || [];

    if (!allowed.includes(newStatus)) {
      return NextResponse.json({
        error: `Cannot transition from ${currentStatus} to ${newStatus}`
      }, { status: 400 });
    }

    const update: Record<string, any> = {
      payoutStatus: newStatus,
      updatedAt: FieldValue.serverTimestamp(),
      approvedBy: claims.email || claims.uid,
    };

    if (newStatus === 'PAID') {
      update.paidAt = FieldValue.serverTimestamp();
    }
    if (payoutReference) update.payoutReference = payoutReference;
    if (notes) update.notes = notes;

    await ref.update(update);

    await notifyWorkerPayout(
      current.workerId,
      id,
      newStatus,
      Number(current.workerPayable ?? current.grossAmount ?? 0),
      payoutReference,
      notes
    );

    // Audit log
    await db.collection('audit_logs').add({
      adminId: claims.uid,
      adminRole: claims.role ?? 'ADMIN',
      action: `PAYOUT_${newStatus}`,
      targetId: id,
      oldValue: { status: currentStatus },
      newValue: { status: newStatus },
      timestamp: FieldValue.serverTimestamp(),
    });

    return NextResponse.json({ success: true });
  } catch (error: any) {
    console.error('[Payouts PATCH] Error:', error.message);
    return NextResponse.json({ error: 'Failed to update payout status' }, { status: 500 });
  }
}

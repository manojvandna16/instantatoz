import { NextResponse } from 'next/server';
import { adminDb } from '@/lib/firebase-admin';
import { FieldValue } from 'firebase-admin/firestore';
import { verifyAdmin } from '@/lib/verify-admin';

// GET: List payouts
export async function GET(request: Request) {
  const claims = await verifyAdmin();
  if (!claims) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const { searchParams } = new URL(request.url);
  const status = searchParams.get('status');
  const limitParam = parseInt(searchParams.get('limit') || '100', 10);
  const limit = Number.isFinite(limitParam) && limitParam > 0 ? Math.min(limitParam, 500) : 100;

  try {
    const db = adminDb();
    const baseRef = db.collection('payouts');
    const snap =
      status && status !== 'ALL'
        ? await baseRef.where('payoutStatus', '==', status).orderBy('createdAt', 'desc').limit(limit).get()
        : await baseRef.orderBy('createdAt', 'desc').limit(limit).get();

    const payouts = snap.docs
      .map((d) => {
        const data = d.data();
        const createdMs = data.createdAt?.toDate?.()?.getTime?.() ?? (data.createdAt?.seconds ? data.createdAt.seconds * 1000 : 0);
        return {
          id: d.id,
          workerId: data.workerId,
          workerName: data.workerName,
          workerPhone: data.workerPhone || null,
          jobId: data.jobId || null,
          paymentId: data.paymentId || null,
          grossAmount: data.grossAmount || 0,
          platformCommission: data.platformCommission || 0,
          workerPayable: data.workerPayable ?? data.netAmount ?? data.grossAmount ?? 0,
          payoutStatus: data.payoutStatus || 'PENDING',
          payoutMethod: data.payoutMethod || 'MANUAL',
          payoutDestination: data.payoutDestination || data.upiId || null,
          upiId: data.upiId || null,
          bankDetails: data.bankDetails || null,
          payoutReference: data.payoutReference || null,
          notes: data.notes || null,
          createdAt: data.createdAt?.toDate?.()?.toISOString() ?? null,
          paidAt: data.paidAt?.toDate?.()?.toISOString() ?? null,
          approvedBy: data.approvedBy || null,
          _createdMs: createdMs,
        };
      })
      .sort((a, b) => b._createdMs - a._createdMs)
      .slice(0, limit)
      .map(({ _createdMs, ...rest }) => rest);

    return NextResponse.json({ success: true, data: payouts });
  } catch (error: any) {
    console.error('[Payouts API] GET error:', error.message);
    return NextResponse.json({ error: 'Failed to load payouts' }, { status: 500 });
  }
}

// POST: Create a payout record from a payment
export async function POST(request: Request) {
  const claims = await verifyAdmin();
  if (!claims) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const role = claims.role;
  if (role !== 'SUPER_ADMIN' && role !== 'FINANCE_ADMIN') {
    return NextResponse.json({ error: 'Forbidden: Insufficient permissions' }, { status: 403 });
  }

  try {
    const body = await request.json();
    const { paymentId, workerId, workerName, jobId, grossAmount, platformCommission, workerPayable } = body;

    if (!paymentId || !workerId || !workerPayable) {
      return NextResponse.json({ error: 'Missing required fields' }, { status: 400 });
    }

    const db = adminDb();

    // Check for duplicate payout for same payment
    const existingSnap = await db.collection('payouts').where('paymentId', '==', paymentId).get();
    const successfulPayout = existingSnap.docs.find(d => ['PAID', 'PROCESSING', 'APPROVED'].includes(d.data().payoutStatus));
    if (successfulPayout) {
      return NextResponse.json({ error: 'A payout already exists for this payment. Cannot create duplicate.' }, { status: 409 });
    }

    const payoutRef = await db.collection('payouts').add({
      paymentId,
      workerId,
      workerName: workerName || 'Unknown',
      jobId: jobId || null,
      grossAmount: grossAmount || 0,
      platformCommission: platformCommission || 0,
      workerPayable,
      payoutStatus: 'PENDING',
      payoutMethod: 'MANUAL',
      payoutReference: null,
      createdAt: FieldValue.serverTimestamp(),
      paidAt: null,
      approvedBy: null,
      notes: `Created by ${claims.email || claims.uid}`,
    });

    return NextResponse.json({ success: true, id: payoutRef.id });
  } catch (error: any) {
    console.error('[Payouts API] POST error:', error.message);
    return NextResponse.json({ error: 'Failed to create payout' }, { status: 500 });
  }
}

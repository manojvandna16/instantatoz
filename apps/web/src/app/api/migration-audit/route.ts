import { NextRequest, NextResponse } from 'next/server';
import { adminDb, verifyIdToken } from '@/lib/firebase-admin';

export async function GET(request: NextRequest) {
  try {
    const authHeader = request.headers.get('authorization');
    if (!authHeader?.startsWith('Bearer ')) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    const decoded = await verifyIdToken(authHeader.slice('Bearer '.length));
    if (decoded.admin !== true) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const db = adminDb();
    const paymentsSnap = await db.collection('payments').get();
    const payoutsSnap = await db.collection('payouts').get();
    const jobsSnap = await db.collection('jobs').get();

    const payouts = payoutsSnap.docs.map(d => ({ id: d.id, ...d.data() }));
    const jobs = new Map(jobsSnap.docs.map(d => [d.id, { id: d.id, ...d.data() }]));

    let totalPayments = paymentsSnap.docs.length;
    let mappableToEarning = 0;
    let alreadyPayoutRecorded = 0;
    let unmappable = 0;
    
    for (const doc of paymentsSnap.docs) {
      const payment: any = { id: doc.id, ...doc.data() };
      const job: any = jobs.get(payment.jobId);
      
      const existingPayout = payouts.find((p: any) => p.paymentId === payment.id);
      
      const payStatus = String(payment.status || '').toUpperCase();
      const hasWorker = Boolean(
        job && (job.workerIdAssigned || (Array.isArray(job.assignedWorkerIds) && job.assignedWorkerIds.length > 0))
      );
      if (payStatus === 'SUCCESS' || payStatus === 'CAPTURED' || payStatus === 'PARTIALLY_REFUNDED') {
        if (job && job.status === 'COMPLETED' && hasWorker) {
          mappableToEarning++;
          if (existingPayout) alreadyPayoutRecorded++;
        } else {
          unmappable++;
        }
      } else {
        unmappable++;
      }
    }

    return NextResponse.json({
      totalPayments,
      mappableToEarning,
      alreadyPayoutRecorded,
      unmappable,
      totalPayouts: payouts.length,
      pendingPayouts: payouts.filter((p: any) => p.payoutStatus === 'PENDING').length,
      paidPayouts: payouts.filter((p: any) => p.payoutStatus === 'PAID').length
    });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

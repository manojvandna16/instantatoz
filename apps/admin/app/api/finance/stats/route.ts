import { NextResponse } from 'next/server';
import { adminDb } from '@/lib/firebase-admin';
import { verifyAdmin } from '@/lib/verify-admin';

function isMock(data: any) {
  const id = data?.id || data?.paymentId || '';
  return id.startsWith('mock_') || id.startsWith('pay_simulated');
}

// GET: Aggregated finance stats for analytics + dashboard
export async function GET(request: Request) {
  const claims = await verifyAdmin();
  if (!claims) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const { searchParams } = new URL(request.url);
  const from = searchParams.get('from'); // ISO string
  const to = searchParams.get('to');     // ISO string

  try {
    const db = adminDb();

    const fromDate = from ? new Date(from) : null;
    const toDate = to ? new Date(to) : null;
    toDate?.setHours(23, 59, 59, 999);

    let paymentsQuery: FirebaseFirestore.Query = db.collection('payments');
    let jobsQuery: FirebaseFirestore.Query = db.collection('jobs');
    if (fromDate) {
      paymentsQuery = paymentsQuery.where('createdAt', '>=', fromDate);
      jobsQuery = jobsQuery.where('createdAt', '>=', fromDate);
    }
    if (toDate) {
      paymentsQuery = paymentsQuery.where('createdAt', '<=', toDate);
      jobsQuery = jobsQuery.where('createdAt', '<=', toDate);
    }

    const [
      paymentsSnap,
      jobsSnap,
      pendingPayoutsSnap,
      totalUsersCount,
      totalWorkersCount,
      verifiedWorkersCount,
      activeJobsCount,
      completedJobsAllCount,
      cancelledJobsAllCount,
      refundedJobsAllCount,
      disputedJobsAllCount,
      inProgressJobsAllCount,
      findingJobsAllCount,
      assignedJobsAllCount,
    ] = await Promise.all([
      paymentsQuery.orderBy('createdAt', 'desc').limit(1000).get(),
      jobsQuery.orderBy('createdAt', 'desc').limit(1000).get(),
      db.collection('payouts').where('payoutStatus', '==', 'PENDING').limit(500).get(),
      db.collection('users').count().get(),
      db.collection('workers').count().get(),
      db.collection('workers').where('verificationStatus', 'in', ['ACTIVE', 'APPROVED', 'VERIFIED']).count().get(),
      db.collection('jobs').where('status', 'in', ['FINDING_WORKERS', 'SEARCHING', 'BROADCASTING', 'ACCEPTED', 'WORKER_ASSIGNED', 'FULLY_ASSIGNED', 'WORKER_ARRIVING', 'WORKER_ARRIVED', 'OTP_VERIFIED', 'IN_PROGRESS', 'NEEDS_RESOLUTION']).count().get(),
      db.collection('jobs').where('status', '==', 'COMPLETED').count().get(),
      db.collection('jobs').where('status', '==', 'CANCELLED').count().get(),
      db.collection('jobs').where('status', '==', 'REFUNDED').count().get(),
      db.collection('jobs').where('status', '==', 'DISPUTED').count().get(),
      db.collection('jobs').where('status', 'in', ['IN_PROGRESS', 'OTP_VERIFIED']).count().get(),
      db.collection('jobs').where('status', 'in', ['FINDING_WORKERS', 'SEARCHING', 'BROADCASTING', 'CREATED']).count().get(),
      db.collection('jobs').where('status', 'in', ['WORKER_ASSIGNED', 'FULLY_ASSIGNED', 'WORKER_ARRIVING', 'WORKER_ARRIVED', 'ACCEPTED', 'NEEDS_RESOLUTION']).count().get(),
    ]);

    function inRange(ts: any): boolean {
      if (!fromDate && !toDate) return true;
      const d = ts?.toDate?.() ?? (ts?.seconds ? new Date(ts.seconds * 1000) : null);
      if (!d) return false;
      if (fromDate && d < fromDate) return false;
      if (toDate && d > toDate) return false;
      return true;
    }

    // Payments — filter out mocks
    const allPayments = paymentsSnap.docs.map(d => ({ id: d.id, ...d.data() })) as any[];
    const realPayments = allPayments.filter(p => !isMock(p));
    const rangePayments = realPayments.filter(p => inRange(p.createdAt));

    const revenuePayments = rangePayments.filter((p: any) => ['CAPTURED', 'PARTIALLY_REFUNDED'].includes(p.status));
    const refundedPayments = rangePayments.filter((p: any) => ['REFUNDED', 'PARTIALLY_REFUNDED'].includes(p.status));

    const netPaymentAmounts = (p: any) => {
      const gross = Number(p.grossAmount || 0);
      const refunded = p.status === 'PARTIALLY_REFUNDED' ? Number(p.refundAmount || p.amountRefunded || 0) : 0;
      const netGross = Math.max(0, gross - refunded);
      const ratio = gross > 0 ? netGross / gross : 0;
      return {
        gross: netGross,
        commission: Math.round(Number(p.platformCommission || 0) * ratio * 100) / 100,
        workerPayable: Math.round(Number(p.workerPayable || 0) * ratio * 100) / 100,
        fee: Number(p.gatewayFee || 0),
      };
    };

    const totalRevenue = Math.round(revenuePayments.reduce((s: number, p: any) => s + netPaymentAmounts(p).gross, 0) * 100) / 100;
    const totalCommission = Math.round(revenuePayments.reduce((s: number, p: any) => s + netPaymentAmounts(p).commission, 0) * 100) / 100;
    const totalWorkerEarnings = Math.round(revenuePayments.reduce((s: number, p: any) => s + netPaymentAmounts(p).workerPayable, 0) * 100) / 100;
    const totalRefundAmount = refundedPayments.reduce((s: number, p: any) => s + Number(p.refundAmount || p.amountRefunded || p.grossAmount || 0), 0);
    const totalGatewayFees = revenuePayments.reduce((s: number, p: any) => s + Number(p.gatewayFee || 0), 0);

    // Jobs
    const allJobs = jobsSnap.docs.map(d => ({ id: d.id, ...d.data() })) as any[];
    const rangeJobs = allJobs.filter(j => inRange(j.createdAt));
    const completedJobs = rangeJobs.filter((j: any) => j.status === 'COMPLETED').length;
    const cancelledJobs = rangeJobs.filter((j: any) => j.status === 'CANCELLED').length;
    const activeJobs = activeJobsCount.data().count;

    // Workers & Users (via server count aggregations)
    const verifiedWorkers = verifiedWorkersCount.data().count;

    // Payouts
    const realPayouts = pendingPayoutsSnap.docs.map(d => ({ id: d.id, ...d.data() } as any)).filter(p => !isMock(p));
    const pendingPayouts = realPayouts;
    const pendingPayoutAmount = pendingPayouts.reduce((s: number, p: any) => s + Number(p.workerPayable ?? p.grossAmount ?? 0), 0);

    // Time-series revenue (honors range if filtered, otherwise last 30d)
    const last30 = realPayments
      .filter(p => {
        if (!['CAPTURED', 'PARTIALLY_REFUNDED'].includes((p as any).status)) return false;
        if (fromDate || toDate) return inRange(p.createdAt);
        const d = p.createdAt?.toDate?.() ?? (p.createdAt?.seconds ? new Date(p.createdAt.seconds * 1000) : null);
        if (!d) return false;
        const cutoff = new Date(); cutoff.setDate(cutoff.getDate() - 30);
        return d >= cutoff;
      })
      .map((p: any) => {
        const d = p.createdAt?.toDate?.() ?? new Date(p.createdAt?.seconds * 1000);
        const n = netPaymentAmounts(p);
        return { date: d.toISOString().split('T')[0], revenue: n.gross, commission: n.commission };
      });

    // Group by date
    const revenueByDay = last30.reduce((acc: Record<string, { revenue: number; commission: number }>, item) => {
      if (!acc[item.date]) acc[item.date] = { revenue: 0, commission: 0 };
      acc[item.date].revenue += item.revenue;
      acc[item.date].commission += item.commission;
      return acc;
    }, {});

    const revenueTimeSeries = Object.entries(revenueByDay)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([date, vals]) => ({ date, ...vals }));

    const findingCount = findingJobsAllCount.data().count;
    const assignedCount = assignedJobsAllCount.data().count;
    const inProgressCount = inProgressJobsAllCount.data().count;
    const jobStatusCounts = {
      COMPLETED: completedJobsAllCount.data().count,
      CANCELLED: cancelledJobsAllCount.data().count,
      REFUNDED: refundedJobsAllCount.data().count,
      DISPUTED: disputedJobsAllCount.data().count,
      IN_PROGRESS: inProgressCount,
      FINDING_WORKERS: findingCount,
      WORKER_ASSIGNED: assignedCount,
      BROADCASTING: findingCount,
      ACCEPTED: assignedCount,
    };

    return NextResponse.json({
      success: true,
      data: {
        // Finance
        totalRevenue,
        totalCommission,
        totalWorkerEarnings,
        totalRefundAmount,
        totalGatewayFees,
        netPlatformRevenue: totalCommission - totalGatewayFees,
        // Counts
        totalPayments: rangePayments.length,
        capturedPayments: revenuePayments.length,
        failedPayments: rangePayments.filter((p: any) => p.status === 'FAILED').length,
        refundedCount: refundedPayments.length,
        // Jobs
        totalJobs: rangeJobs.length,
        completedJobs,
        cancelledJobs,
        activeJobs,
        completionRate: rangeJobs.length > 0 ? Math.round((completedJobs / rangeJobs.length) * 100) : 0,
        // Users & Workers
        totalUsers: totalUsersCount.data().count,
        totalWorkers: totalWorkersCount.data().count,
        verifiedWorkers,
        // Payouts
        pendingPayouts: pendingPayouts.length,
        pendingPayoutAmount,
        // Charts
        revenueTimeSeries,
        jobStatusCounts,
      }
    });
  } catch (error: any) {
    console.error('[Finance Stats API] Error:', error.message);
    return NextResponse.json({ error: 'Failed to load finance statistics' }, { status: 500 });
  }
}

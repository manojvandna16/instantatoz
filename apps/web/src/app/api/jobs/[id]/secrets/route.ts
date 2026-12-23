import { NextRequest, NextResponse } from 'next/server';
import { adminDb, verifyIdToken } from '@/lib/firebase-admin';

/**
 * Authenticated job secrets endpoint.
 * - otp & endOtp: returned ONLY to job's customerId or an Admin.
 * - customerPhone: returned ONLY to job's customerId, assigned workers, or an Admin.
 */
export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const authHeader = req.headers.get('authorization');
    if (!authHeader?.startsWith('Bearer ')) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const decoded = await verifyIdToken(authHeader.slice('Bearer '.length));
    const uid = decoded.uid;
    const isAdmin = decoded.admin === true;

    const { id: jobId } = await params;
    if (!jobId) {
      return NextResponse.json({ error: 'Job ID is required' }, { status: 400 });
    }

    const db = adminDb();
    const jobRef = db.collection('jobs').doc(jobId);
    const [jobSnap, secretsSnap] = await Promise.all([
      jobRef.get(),
      jobRef.collection('private').doc('secrets').get(),
    ]);

    if (!jobSnap.exists) {
      return NextResponse.json({ error: 'Job not found' }, { status: 404 });
    }

    const jobData = jobSnap.data() || {};
    const secretsData = secretsSnap.exists ? secretsSnap.data() || {} : {};

    const isCustomer = jobData.customerId === uid;
    const assignedList: string[] = Array.isArray(jobData.assignedWorkerIds)
      ? jobData.assignedWorkerIds.map(String)
      : [];
    const isAssignedWorker =
      jobData.workerIdAssigned === uid || assignedList.includes(uid);

    if (!isAdmin && !isCustomer && !isAssignedWorker) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const otp =
      isCustomer || isAdmin
        ? (secretsData.otp ?? jobData.otp ?? null)
        : null;
    const endOtp =
      isCustomer || isAdmin
        ? (secretsData.endOtp ?? jobData.endOtp ?? null)
        : null;
    const customerPhone =
      isCustomer || isAssignedWorker || isAdmin
        ? (secretsData.customerPhone ?? jobData.customerPhone ?? null)
        : null;

    return NextResponse.json({
      success: true,
      otp,
      endOtp,
      customerPhone,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Failed to load job secrets';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

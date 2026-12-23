import { NextResponse } from 'next/server';
import { FieldValue } from 'firebase-admin/firestore';
import { adminDb as db } from '@/lib/firebase-admin';
import { verifyAdmin } from '@/lib/verify-admin';
import { dispatchToDevices, type StoredDeviceTarget } from '@/lib/push';

const STATUS_MAP: Record<string, string> = {
  ACTIVE: 'ACTIVE',
  APPROVED: 'ACTIVE',
  REJECTED: 'REJECTED',
  NEEDS_MORE_INFO: 'NEEDS_MORE_INFO',
  MORE_INFO_REQUIRED: 'NEEDS_MORE_INFO',
  SUSPENDED: 'SUSPENDED',
  PENDING: 'PENDING',
};

const ACTION_MAP: Record<string, string> = {
  ACTIVE: 'WORKER_VERIFIED',
  REJECTED: 'WORKER_REJECTED',
  NEEDS_MORE_INFO: 'WORKER_NEEDS_MORE_INFO',
  SUSPENDED: 'WORKER_SUSPENDED',
  PENDING: 'WORKER_PENDING',
};

async function notifyWorkerStatus(workerId: string, status: string, notes: string) {
  const messages: Record<string, { title: string; body: string }> = {
    ACTIVE: {
      title: 'Profile Approved! 🎉',
      body: 'Your Instantatoz worker account is now active. Go Online to start receiving nearby jobs!',
    },
    REJECTED: {
      title: 'Application Rejected',
      body: notes ? `Application update: ${notes}` : 'Your worker application could not be approved. Please contact support.',
    },
    NEEDS_MORE_INFO: {
      title: 'Action Needed on Profile',
      body: notes ? `Admin requested details: ${notes}` : 'Please contact Instantatoz team with required verification documents.',
    },
    SUSPENDED: {
      title: 'Account Suspended',
      body: notes ? `Reason: ${notes}` : 'Your worker account has been suspended by Admin.',
    },
  };

  const msg = messages[status];
  if (!msg) return;

  const database = db();
  await database.collection('notifications').add({
    title: msg.title,
    body: msg.body,
    type: 'SYSTEM',
    userId: workerId,
    userType: 'worker',
    read: false,
    data: { status },
    createdAt: FieldValue.serverTimestamp(),
  });

  try {
    const [wDev, uDev] = await Promise.all([
      database.collection('workers').doc(workerId).collection('devices').get(),
      database.collection('users').doc(workerId).collection('devices').get(),
    ]);
    const targets: StoredDeviceTarget[] = [];
    [wDev, uDev].forEach(snap => {
      snap.docs.forEach(d => {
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
        data: { type: 'SYSTEM', status },
      });
    }
  } catch (pushErr) {
    console.warn('[Verify Worker] Push send skipped:', pushErr);
  }
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const decodedClaims = await verifyAdmin('workers.verification');
    if (!decodedClaims) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { status, notes } = await request.json();
    const resolvedParams = await params;
    const workerId = resolvedParams.id;

    const firestoreStatus = STATUS_MAP[status];
    if (!firestoreStatus) {
      return NextResponse.json({ error: 'Invalid status' }, { status: 400 });
    }

    const workerRef = db().collection('workers').doc(workerId);
    const workerSnap = await workerRef.get();
    if (!workerSnap.exists) {
      return NextResponse.json({ error: 'Worker not found' }, { status: 404 });
    }

    const previousStatus = workerSnap.data()?.verificationStatus || 'PENDING';
    const updatePayload: Record<string, any> = {
      verificationStatus: firestoreStatus,
      adminNotes: notes || '',
      verifiedByAdminId: decodedClaims.uid,
      verifiedAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
    };

    if (firestoreStatus === 'SUSPENDED' || firestoreStatus === 'REJECTED') {
      updatePayload.isOnline = false;
      updatePayload.status = 'OFFLINE';
      updatePayload.activeJobId = null;
      updatePayload.geohash = FieldValue.delete();
      updatePayload.liveLocation = FieldValue.delete();
    }

    await workerRef.update(updatePayload);

    await db().collection('audit_logs').add({
      action: ACTION_MAP[firestoreStatus] || 'WORKER_VERIFICATION',
      targetId: workerId,
      workerId,
      adminId: decodedClaims.uid,
      adminRole: decodedClaims.role || 'ADMIN',
      oldValue: { verificationStatus: previousStatus },
      newValue: { verificationStatus: firestoreStatus },
      reason: notes || `Status changed from ${previousStatus} to ${firestoreStatus}`,
      timestamp: FieldValue.serverTimestamp(),
    });

    await notifyWorkerStatus(workerId, firestoreStatus, String(notes || ''));

    return NextResponse.json({ success: true, verificationStatus: firestoreStatus });
  } catch (error) {
    console.error('Error verifying worker:', error);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const decodedClaims = await verifyAdmin('workers');
    if (!decodedClaims) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const resolvedParams = await params;
    const workerId = resolvedParams.id;
    const body = await request.json();

    const workerRef = db().collection('workers').doc(workerId);
    const workerSnap = await workerRef.get();
    if (!workerSnap.exists) {
      return NextResponse.json({ error: 'Worker not found' }, { status: 404 });
    }

    const prev = workerSnap.data() || {};
    const updatePayload: Record<string, any> = {
      updatedAt: FieldValue.serverTimestamp(),
    };

    if (typeof body.category === 'string' && body.category.trim()) {
      updatePayload.category = body.category.trim();
    }
    if (Array.isArray(body.categories)) {
      const cleanCats: string[] = [];
      const seen = new Set<string>();
      if (updatePayload.category) {
        seen.add(String(updatePayload.category).trim().toLowerCase());
        cleanCats.push(String(updatePayload.category).trim());
      }
      for (const raw of body.categories) {
        const c = String(raw || '').trim();
        if (!c) continue;
        const lower = c.toLowerCase();
        if (!seen.has(lower)) {
          seen.add(lower);
          cleanCats.push(c);
        }
      }
      if (cleanCats.length > 0) {
        updatePayload.categories = cleanCats;
        updatePayload.skills = cleanCats;
        if (!updatePayload.category) {
          updatePayload.category = cleanCats[0];
        }
      }
    }
    if (body.hourlyRate !== undefined && !isNaN(Number(body.hourlyRate)) && Number(body.hourlyRate) >= 0) {
      updatePayload.hourlyRate = Number(body.hourlyRate);
    }
    if (typeof body.adminNotes === 'string') {
      updatePayload.adminNotes = body.adminNotes.trim();
    }
    if (body.location && typeof body.location === 'object') {
      updatePayload.registeredLocation = {
        ...(prev.registeredLocation || {}),
        state: String(body.location.state || prev.registeredLocation?.state || 'Uttarakhand').trim(),
        district: String(body.location.district || '').trim(),
        tehsil: String(body.location.tehsil || '').trim(),
        village: String(body.location.village || '').trim(),
      };
    }

    await workerRef.update(updatePayload);

    await db().collection('audit_logs').add({
      action: 'WORKER_UPDATED',
      targetId: workerId,
      adminId: decodedClaims.uid,
      adminRole: decodedClaims.role || 'ADMIN',
      oldValue: { category: prev.category, hourlyRate: prev.hourlyRate },
      newValue: { category: updatePayload.category ?? prev.category, hourlyRate: updatePayload.hourlyRate ?? prev.hourlyRate },
      reason: body.adminNotes || 'Worker details updated by Admin',
      timestamp: FieldValue.serverTimestamp(),
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Error updating worker:', error);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}

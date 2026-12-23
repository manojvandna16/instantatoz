import { NextResponse } from 'next/server';
import { FieldValue } from 'firebase-admin/firestore';
import { adminDb } from '@/lib/firebase-admin';
import { verifyAdmin } from '@/lib/verify-admin';
import { dispatchToDevices, type StoredDeviceTarget } from '@/lib/push';
import { APPROVED_WORKER_STATUSES, getGpsFreshness, parseLatLng, workerMatchesJobCategory } from '@/lib/geo-client';
import { geohashQueryBounds } from 'geofire-common';

function getConfigMs(val: any): number {
  if (!val) return 0;
  if (typeof val?.toMillis === 'function') return val.toMillis();
  if (typeof val?.seconds === 'number') return val.seconds * 1000;
  const parsed = Date.parse(String(val));
  return Number.isNaN(parsed) ? 0 : parsed;
}

async function getCommissionRate(db: ReturnType<typeof adminDb>): Promise<number> {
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
        candidates.push({ pct, updatedAtMs: getConfigMs(cData.updatedAt) });
      }
    }
    if (platformSnap.exists) {
      const pData = platformSnap.data() || {};
      const pct = Number(pData.commission);
      if (Number.isFinite(pct) && pct >= 0 && pct <= 100) {
        candidates.push({ pct, updatedAtMs: getConfigMs(pData.updatedAt) });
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

async function notifyUser(
  uid: string | undefined | null,
  title: string,
  body: string,
  jobId: string,
  link?: string
) {
  if (!uid) return;
  const db = adminDb();
  const ref = await db.collection('notifications').add({
    title,
    body,
    type: 'SYSTEM',
    userId: uid,
    read: false,
    data: { jobId },
    createdAt: FieldValue.serverTimestamp(),
  });

  try {
    const [uDev, wDev] = await Promise.all([
      db.collection('users').doc(uid).collection('devices').get(),
      db.collection('workers').doc(uid).collection('devices').get(),
    ]);
    const targets: StoredDeviceTarget[] = [];
    [uDev, wDev].forEach(snap => {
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
        title,
        body,
        link: link || `/jobs/${jobId}`,
        data: { type: 'SYSTEM', jobId, notificationId: ref.id },
      });
    }
  } catch {
    // non-fatal push failure
  }
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const claims = await verifyAdmin('jobs');
    if (!claims) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { id: jobId } = await params;
    const { action, reason, workerId } = await request.json();

    const db = adminDb();
    const jobRef = db.collection('jobs').doc(jobId);
    const jobSnap = await jobRef.get();
    if (!jobSnap.exists) {
      return NextResponse.json({ error: 'Job not found' }, { status: 404 });
    }

    const prev = jobSnap.data()!;

    if (action === 'EXPAND_ALERT') {
      const category = prev.category || '';
      const jobDistrict = String(prev.location?.district || '').trim().toLowerCase();
      const jobCoords = parseLatLng(prev.location || prev);
      const alreadyAssigned = new Set<string>(
        Array.isArray(prev.assignedWorkerIds) ? prev.assignedWorkerIds : []
      );

      const candidateMap = new Map<string, FirebaseFirestore.QueryDocumentSnapshot>();
      if (jobCoords) {
        const bounds = geohashQueryBounds([jobCoords.lat, jobCoords.lng], 10_000);
        const snaps = await Promise.all(
          bounds.map(([start, end]) =>
            db.collection('workers').where('geohash', '>=', start).where('geohash', '<=', end).get()
          )
        );
        for (const s of snaps) for (const d of s.docs) candidateMap.set(d.id, d);
      }

      const approvedSnap = await db
        .collection('workers')
        .where('verificationStatus', 'in', APPROVED_WORKER_STATUSES)
        .limit(200)
        .get();
      for (const d of approvedSnap.docs) {
        if (!candidateMap.has(d.id)) candidateMap.set(d.id, d);
      }

      const targetIds: string[] = [];
      for (const d of candidateMap.values()) {
        if (alreadyAssigned.has(d.id)) continue;
        const w = d.data();
        if (!APPROVED_WORKER_STATUSES.includes(w.verificationStatus)) continue;
        if (w.status === 'BUSY') continue;
        if (category && !workerMatchesJobCategory(w, category)) continue;
        const wDist = String(
          w.registeredLocation?.district || (typeof w.address === 'object' ? w.address?.district : '') || ''
        )
          .trim()
          .toLowerCase();
        const isOnlineFresh = w.isOnline === true && getGpsFreshness(w, 60).fresh;
        if (!isOnlineFresh && jobDistrict && wDist && wDist !== jobDistrict) continue;
        targetIds.push(d.id);
      }

      const batch = db.batch();
      const allTargets: StoredDeviceTarget[] = [];
      for (const wId of targetIds) {
        const notifRef = db.collection('notifications').doc();
        batch.set(notifRef, {
          userId: wId,
          title: 'Urgent Job Alert Nearby! 🔔',
          body: `${category || 'Service'} needed${prev.location?.district ? ` in ${prev.location.district}` : ''} (${prev.scheduleLabel || 'Instant'}) — tap to accept!`,
          type: 'NEW_JOB',
          data: { jobId, category, link: '/become-a-worker/dashboard' },
          read: false,
          createdAt: FieldValue.serverTimestamp(),
        });
      }
      if (targetIds.length > 0) {
        await batch.commit();
        await Promise.all(
          targetIds.map(async (wId) => {
            const [uDev, wDev] = await Promise.all([
              db.collection('users').doc(wId).collection('devices').get(),
              db.collection('workers').doc(wId).collection('devices').get(),
            ]);
            [uDev, wDev].forEach((snap) =>
              snap.docs.forEach((docSnap) => {
                const item = docSnap.data();
                if (item.fcmToken || item.webPushSubscription) {
                  allTargets.push({
                    docRef: docSnap.ref,
                    fcmToken: item.fcmToken || null,
                    webPushSubscription: item.webPushSubscription || null,
                  });
                }
              })
            );
          })
        );
        if (allTargets.length > 0) {
          await dispatchToDevices(allTargets, {
            title: 'Urgent Job Alert Nearby! 🔔',
            body: `${category || 'Service'} needed${prev.location?.district ? ` in ${prev.location.district}` : ''} — tap to accept!`,
            link: '/become-a-worker/dashboard',
            data: { type: 'NEW_JOB', jobId },
          });
        }
      }

      const mergedIds = Array.from(
        new Set([...(Array.isArray(prev.dispatchedWorkerIds) ? prev.dispatchedWorkerIds : []), ...targetIds])
      );
      await jobRef.update({
        dispatchWave: 2,
        dispatchTier: 'ADMIN_EXPANDED',
        dispatchedWorkerIds: mergedIds,
        lastDispatchedAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
      });

      await db.collection('audit_logs').add({
        action: 'JOB_EXPAND_ALERT',
        targetId: jobId,
        adminId: claims.uid,
        adminRole: claims.role || 'ADMIN',
        newValue: { notifiedCount: targetIds.length },
        reason: 'Admin expanded job alert to 5km/district workers',
        timestamp: FieldValue.serverTimestamp(),
      });

      return NextResponse.json({ success: true, notifiedCount: targetIds.length, status: prev.status });
    }

    if (action === 'ASSIGN_WORKER') {
      if (!workerId) return NextResponse.json({ error: 'workerId is required' }, { status: 400 });
      const commissionRate = await getCommissionRate(db);
      let assignedStatus = prev.status;
      let assignedWorkerName = 'Worker';
      let startOtpVal = prev.otp || '';

      await db.runTransaction(async (t) => {
        const jSnap = await t.get(jobRef);
        if (!jSnap.exists) throw new Error('Job not found');
        const jData = jSnap.data()!;
        if (['COMPLETED', 'CANCELLED', 'REFUNDED'].includes(jData.status)) {
          throw new Error(`Cannot assign worker to ${jData.status} job`);
        }

        const wRef = db.collection('workers').doc(workerId);
        const wSnap = await t.get(wRef);
        if (!wSnap.exists) throw new Error('Worker not found');
        const wData = wSnap.data()!;
        if (!APPROVED_WORKER_STATUSES.includes(wData.verificationStatus)) {
          throw new Error('Selected worker is not approved.');
        }

        const activeAssignSnap = await t.get(
          db.collection('job_assignments').where('workerId', '==', workerId).where('status', 'in', ['ASSIGNED', 'IN_PROGRESS'])
        );
        if (!activeAssignSnap.empty) {
          throw new Error('Selected worker already has another active job.');
        }

        const reqWorkers = jData.requiredWorkers || 1;
        const currAssigned: string[] = Array.isArray(jData.assignedWorkerIds) ? jData.assignedWorkerIds : [];
        const refundedAlloc = jData.refundedAllocations || 0;
        if (currAssigned.includes(workerId)) throw new Error('Worker already assigned to this job.');
        if (currAssigned.length + refundedAlloc >= reqWorkers) {
          throw new Error('Job already has required workers assigned.');
        }

        const hourlyRate = jData.hourlyRate || wData.hourlyRate || 150;
        const expectedHours = jData.estimatedHours || 1;
        const grossWorkerAmount = Math.round(hourlyRate * expectedHours * 100) / 100;
        const commissionAmount = Math.round(grossWorkerAmount * commissionRate * 100) / 100;
        const netWorkerAmount = Math.round(Math.max(0, grossWorkerAmount - commissionAmount) * 100) / 100;
        const commissionRatePercent = Math.round(commissionRate * 1000) / 10;
        startOtpVal = jData.otp || String(Math.floor(1000 + Math.random() * 9000));
        const endOtpVal = jData.endOtp || String(Math.floor(1000 + Math.random() * 9000));
        assignedWorkerName = wData.name || 'Worker';

        t.set(db.collection('job_assignments').doc(`${jobId}_${workerId}`), {
          jobId,
          customerId: jData.customerId || jData.userId || '',
          workerId,
          workerName: assignedWorkerName,
          status: 'ASSIGNED',
          assignedByAdmin: claims.uid,
          grossWorkerAmount,
          commissionAmount,
          netWorkerAmount,
          commissionRatePercent,
          startOtp: startOtpVal,
          endOtp: endOtpVal,
          createdAt: FieldValue.serverTimestamp(),
        });

        const nextAssignedIds = [...currAssigned, workerId];
        const isFull = nextAssignedIds.length + refundedAlloc >= reqWorkers;
        assignedStatus = isFull ? 'FULLY_ASSIGNED' : 'WORKER_ASSIGNED';

        t.update(jobRef, {
          assignedWorkerIds: nextAssignedIds,
          status: assignedStatus,
          ...(jData.otp ? {} : { otp: startOtpVal }),
          ...(jData.endOtp ? {} : { endOtp: endOtpVal }),
          ...(nextAssignedIds.length === 1 ? { workerIdAssigned: workerId, workerName: assignedWorkerName } : {}),
          updatedAt: FieldValue.serverTimestamp(),
        });

        t.update(wRef, {
          status: 'BUSY',
          activeJobId: jobId,
          updatedAt: FieldValue.serverTimestamp(),
        });
      });

      await db.collection('audit_logs').add({
        action: 'JOB_ASSIGN_WORKER',
        targetId: jobId,
        adminId: claims.uid,
        adminRole: claims.role || 'ADMIN',
        newValue: { workerId, workerName: assignedWorkerName, status: assignedStatus },
        reason: reason?.trim() || `Admin assigned ${assignedWorkerName} to job`,
        timestamp: FieldValue.serverTimestamp(),
      });

      await Promise.all([
        notifyUser(
          prev.customerId || prev.userId,
          'Worker Assigned ✅',
          `${assignedWorkerName} has been assigned to your ${prev.category || ''} booking. Start OTP: ${startOtpVal}`,
          jobId,
          `/jobs/${jobId}`
        ),
        notifyUser(
          workerId,
          'New Job Assigned by Admin ✅',
          `You have been assigned to ${prev.category || 'a job'} (${prev.jobNumber || jobId.slice(0, 8)}). Open dashboard to navigate!`,
          jobId,
          '/become-a-worker/dashboard'
        ),
      ]);

      return NextResponse.json({ success: true, status: assignedStatus, workerName: assignedWorkerName });
    }

    let nextStatus = prev.status;
    const updatePayload: Record<string, any> = {
      updatedAt: FieldValue.serverTimestamp(),
    };

    if (action === 'CANCEL') {
      nextStatus = 'CANCELLED';
      updatePayload.status = 'CANCELLED';
      updatePayload.cancelledAt = FieldValue.serverTimestamp();
      updatePayload.cancelledBy = claims.email || claims.uid;
      updatePayload.cancelReason = reason?.trim() || 'Cancelled by Admin';
    } else if (action === 'REOPEN_SEARCH') {
      nextStatus = 'FINDING_WORKERS';
      updatePayload.status = 'FINDING_WORKERS';
      updatePayload.workerIdAssigned = null;
      updatePayload.workerName = null;
      updatePayload.assignedWorkerIds = [];
    } else if (action === 'COMPLETE') {
      nextStatus = 'COMPLETED';
      updatePayload.status = 'COMPLETED';
      updatePayload.completedAt = FieldValue.serverTimestamp();
    } else if (action === 'MARK_REFUNDED') {
      nextStatus = 'REFUNDED';
      updatePayload.status = 'REFUNDED';
      updatePayload.paymentStatus = 'REFUNDED';
      updatePayload.refundedAt = FieldValue.serverTimestamp();
    } else {
      return NextResponse.json({ error: 'Unsupported action' }, { status: 400 });
    }

    await jobRef.update(updatePayload);

    // Free worker activeJobId & assignments on terminal or reopen admin actions
    const assignedIds = Array.from(new Set([
      ...(Array.isArray(prev.assignedWorkerIds) ? prev.assignedWorkerIds : []),
      ...(prev.workerIdAssigned ? [prev.workerIdAssigned] : []),
    ].filter(Boolean)));

    const assignSnap = await db.collection('job_assignments').where('jobId', '==', jobId).get().catch(() => null);
    const assignWorkerIds = assignSnap
      ? assignSnap.docs.map(d => d.data()?.workerId).filter(Boolean)
      : [];
    const allWorkerIds = Array.from(new Set([...assignedIds, ...assignWorkerIds]));

    if (allWorkerIds.length > 0) {
      const finalAssignStatus = action === 'COMPLETE' ? 'COMPLETED' : 'CANCELLED';
      await Promise.all(
        allWorkerIds.map(async (wId: string) => {
          const wSnap = await db.collection('workers').doc(wId).get().catch(() => null);
          const nextWStatus = wSnap?.data()?.isOnline ? 'ONLINE' : 'OFFLINE';
          await db.collection('workers').doc(wId).update({ activeJobId: null, status: nextWStatus }).catch(() => null);
        })
      );
    }
    if (assignSnap && !assignSnap.empty) {
      const finalAssignStatus = action === 'COMPLETE' ? 'COMPLETED' : 'CANCELLED';
      await Promise.all(
        assignSnap.docs.map(async (d) => {
          if (!['COMPLETED', 'CANCELLED'].includes(d.data()?.status)) {
            await d.ref.update({
              status: finalAssignStatus,
              ...(action === 'COMPLETE' ? { completedAt: FieldValue.serverTimestamp() } : { cancelledAt: FieldValue.serverTimestamp() }),
            }).catch(() => null);
          }
        })
      );
    }

    await db.collection('audit_logs').add({
      action: `JOB_${action}`,
      targetId: jobId,
      adminId: claims.uid,
      adminRole: claims.role || 'ADMIN',
      oldValue: { status: prev.status },
      newValue: { status: nextStatus },
      reason: reason?.trim() || `Admin changed job status to ${nextStatus}`,
      timestamp: FieldValue.serverTimestamp(),
    });

    await notifyUser(
      prev.customerId || prev.userId,
      `Job Update: ${nextStatus.replace(/_/g, ' ')}`,
      reason?.trim() || `Admin updated your ${prev.category || ''} booking to ${nextStatus.replace(/_/g, ' ')}.`,
      jobId
    );

    if (assignedIds.length > 0) {
      await Promise.all(
        assignedIds.map((wId: string) =>
          notifyUser(
            wId,
            `Job ${nextStatus.replace(/_/g, ' ')} by Admin`,
            reason?.trim() || `Admin updated job (${prev.category || jobId.slice(0, 8)}) to ${nextStatus.replace(/_/g, ' ')}.`,
            jobId
          )
        )
      );
    }

    return NextResponse.json({ success: true, status: nextStatus });
  } catch (error: any) {
    console.error('[Admin Job Action] Error:', error);
    return NextResponse.json({ error: error.message || 'Failed to update job' }, { status: 500 });
  }
}

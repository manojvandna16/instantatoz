import { NextResponse } from 'next/server';
import { adminDb } from '@/lib/firebase-admin';
import { verifyAdmin } from '@/lib/verify-admin';
import { dispatchToDevices, type StoredDeviceTarget } from '@/lib/push';

export async function POST(request: Request) {
  try {
    const claims = await verifyAdmin('notifications');
    if (!claims) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { targetUserId, targetUserType, title, body, type, data, imageUrl, link } = await request.json();

    const db = adminDb();
    const rawTargetId = typeof targetUserId === 'string' ? targetUserId.trim() : '';
    let resolvedTargetUid: string | null = null;

    if (rawTargetId) {
      const [directUserSnap, directWorkerSnap] = await Promise.all([
        db.collection('users').doc(rawTargetId).get(),
        db.collection('workers').doc(rawTargetId).get(),
      ]);

      if (directUserSnap.exists || directWorkerSnap.exists) {
        resolvedTargetUid = rawTargetId;
      } else {
        const lower = rawTargetId.toLowerCase();
        const [
          userByEmail,
          userByPhone,
          userByNumber,
          workerByEmail,
          workerByPhone,
          workerByNumber,
        ] = await Promise.all([
          db.collection('users').where('email', '==', lower).limit(1).get(),
          db.collection('users').where('phone', '==', rawTargetId).limit(1).get(),
          db.collection('users').where('userNumber', '==', rawTargetId.toUpperCase()).limit(1).get(),
          db.collection('workers').where('email', '==', lower).limit(1).get(),
          db.collection('workers').where('phone', '==', rawTargetId).limit(1).get(),
          db.collection('workers').where('workerNumber', '==', rawTargetId.toUpperCase()).limit(1).get(),
        ]);

        resolvedTargetUid =
          userByEmail.docs[0]?.id ||
          userByPhone.docs[0]?.id ||
          userByNumber.docs[0]?.id ||
          workerByEmail.docs[0]?.id ||
          workerByPhone.docs[0]?.id ||
          workerByNumber.docs[0]?.id ||
          null;
        if (!resolvedTargetUid) {
          return NextResponse.json(
            {
              error: `No user or worker found matching "${rawTargetId}". Choose "All Users", "Customers Only", or "Workers Only" to broadcast instead.`,
            },
            { status: 404 }
          );
        }
      }
    }

    if (!resolvedTargetUid && !targetUserType) {
      const role = claims.role;
      if (role !== 'SUPER_ADMIN' && role !== 'OPERATIONS_ADMIN') {
        return NextResponse.json({ error: 'Forbidden: broadcast requires elevated role' }, { status: 403 });
      }
    }

    if (!title || !body) {
      return NextResponse.json({ error: 'Title and body are required' }, { status: 400 });
    }

    // 1. Collect FCM & Web Push (PWA) targets from devices subcollections
    const targets: StoredDeviceTarget[] = [];
    let targetUids: Set<string> | null = null;

    if (targetUserType && !resolvedTargetUid) {
      targetUids = new Set<string>();
      if (targetUserType === 'customer') {
        const usersSnap = await db.collection('users').get();
        usersSnap.forEach(doc => {
          targetUids!.add(doc.id);
        });
      } else if (targetUserType === 'worker') {
        const workersSnap = await db.collection('workers').get();
        workersSnap.forEach(doc => targetUids!.add(doc.id));
      }
    }

    const collectSnap = (snap: FirebaseFirestore.QuerySnapshot) => {
      snap.forEach(d => {
        const item = d.data();
        if (item.fcmToken || item.webPushSubscription) {
          targets.push({
            docRef: d.ref,
            fcmToken: item.fcmToken || null,
            webPushSubscription: item.webPushSubscription || null,
          });
        }
      });
    };

    if (resolvedTargetUid) {
      const [devicesSnap, workerDevicesSnap] = await Promise.all([
        db.collection('users').doc(resolvedTargetUid).collection('devices').get(),
        db.collection('workers').doc(resolvedTargetUid).collection('devices').get(),
      ]);
      collectSnap(devicesSnap);
      collectSnap(workerDevicesSnap);
    } else if (targetUids) {
      const uidsArray = Array.from(targetUids);
      await Promise.all(
        uidsArray.map(async (uid) => {
          try {
            const [devicesSnap, workerDevicesSnap] = await Promise.all([
              db.collection('users').doc(uid).collection('devices').get(),
              db.collection('workers').doc(uid).collection('devices').get(),
            ]);
            collectSnap(devicesSnap);
            collectSnap(workerDevicesSnap);
          } catch (err) {
            console.error(`Failed to fetch devices for uid ${uid}`, err);
          }
        })
      );
    } else {
      const devicesSnap = await db.collectionGroup('devices').get();
      collectSnap(devicesSnap);
    }

    // 2. Dispatch via FCM (Mobile APK) + W3C VAPID Web Push (PWA/Browser)
    const dispatchResult = await dispatchToDevices(targets, {
      title,
      body,
      type: type || 'ADMIN_BROADCAST',
      imageUrl: imageUrl || null,
      link: link || null,
      data: {
        type: type || 'ADMIN_BROADCAST',
        ...(data ? Object.fromEntries(Object.entries(data).map(([k, v]) => [k, String(v)])) : {}),
      },
    } as any);

    const sentCount = dispatchResult.totalSent;
    const failedCount = dispatchResult.totalFailed;

    // 3. Always save to Firestore notifications log so in-app alerts still deliver
    let notifUserId: string;
    if (resolvedTargetUid) {
      notifUserId = resolvedTargetUid;
    } else if (targetUserType) {
      notifUserId = `FILTERED:${targetUserType}`;
    } else {
      notifUserId = 'ALL_USERS';
    }

    const { FieldValue } = await import('firebase-admin/firestore');
    await db.collection('notifications').add({
      title,
      body,
      type: type || 'ADMIN_BROADCAST',
      userId: notifUserId,
      userType: targetUserType || null,
      data: data || {},
      imageUrl: imageUrl || null,
      link: link || null,
      read: false,
      sentCount,
      fcmSent: dispatchResult.fcmSent,
      webPushSent: dispatchResult.webPushSent,
      failedCount,
      createdAt: FieldValue.serverTimestamp(),
    });

    let message =
      sentCount > 0
        ? `Sent push to ${sentCount} device(s) (${dispatchResult.fcmSent} Mobile FCM, ${dispatchResult.webPushSent} PWA Web Push) and saved in-app notification.`
        : 'Saved in-app notification (0 registered Mobile/PWA push subscriptions yet — users will receive it in-app and Web Push registers once they open PWA).';
    if (failedCount > 0) message += ` ${failedCount} device subscription(s) expired/failed.`;

    return NextResponse.json({
      success: true,
      sentCount,
      fcmSent: dispatchResult.fcmSent,
      webPushSent: dispatchResult.webPushSent,
      message,
    });
  } catch (error: any) {
    console.error('Error sending push notification:', error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

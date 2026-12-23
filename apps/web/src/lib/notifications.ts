import * as webpush from 'web-push';
import type { PushSubscription } from 'web-push';
import { adminDb, getAdminApp } from './firebase-admin';

interface WebTarget {
  docRef: FirebaseFirestore.DocumentReference;
  fcmToken?: string | null;
  webPushSubscription?: PushSubscription | null;
}

function initWebPush(): boolean {
  const pub = (
    process.env.NEXT_PUBLIC_WEB_PUSH_VAPID_PUBLIC_KEY ||
    'BPEM1ZdrpdzagTUFD0IbclbvmdRsKpKBKM39CXkii1bXtWy7u9gbgoPS9md1BBqdXdOwLU5yH-_o2CcdfPDdMNA'
  ).trim();
  const priv = (process.env.WEB_PUSH_VAPID_PRIVATE_KEY || '').trim();
  if (!pub || !priv) return false;
  webpush.setVapidDetails('mailto:support@instantatoz.online', pub, priv);
  return true;
}

async function collectDeviceTargets(userIds: string[]): Promise<WebTarget[]> {
  const db = adminDb();
  const targets: WebTarget[] = [];

  await Promise.all(
    userIds.map(async (uid) => {
      try {
        const [userDevicesSnap, workerDevicesSnap] = await Promise.all([
          db.collection('users').doc(uid).collection('devices').get(),
          db.collection('workers').doc(uid).collection('devices').get(),
        ]);

        [userDevicesSnap, workerDevicesSnap].forEach((snap) => {
          snap.forEach((doc) => {
            const d = doc.data();
            if (d.fcmToken || d.webPushSubscription) {
              targets.push({
                docRef: doc.ref,
                fcmToken: d.fcmToken || null,
                webPushSubscription: d.webPushSubscription || null,
              });
            }
          });
        });
      } catch (err) {
        console.error(`Failed to fetch devices for uid ${uid}:`, err);
      }
    })
  );

  return targets;
}

async function dispatchTargets(
  targets: WebTarget[],
  title: string,
  body: string,
  stringData: Record<string, string>
) {
  const fcmTokens = Array.from(
    new Set(targets.map((t) => t.fcmToken).filter((t): t is string => Boolean(t)))
  );
  const webByEndpoint = new Map<string, WebTarget>();
  for (const t of targets) {
    const sub = t.webPushSubscription;
    if (sub && typeof sub.endpoint === 'string' && sub.keys?.p256dh && sub.keys?.auth) {
      webByEndpoint.set(sub.endpoint, t);
    }
  }

  let fcmSent = 0;
  let webSent = 0;

  if (fcmTokens.length > 0) {
    const { getMessaging } = await import('firebase-admin/messaging');
    const messaging = getMessaging(getAdminApp());
    const results = await Promise.all(
      fcmTokens.map((token) =>
        messaging
          .send({
            token,
            notification: { title, body },
            data: stringData,
            android: {
              priority: 'high',
              notification: { sound: 'default', channelId: 'default' },
            },
            apns: {
              payload: { aps: { sound: 'default', badge: 1 } },
            },
          })
          .catch(() => null)
      )
    );
    fcmSent = results.filter((r) => r !== null).length;
  }

  if (webByEndpoint.size > 0 && initWebPush()) {
    const webPayload = JSON.stringify({
      title,
      body,
      icon: '/icons/icon-192.png',
      data: {
        ...stringData,
        url: stringData.link || (stringData.jobId ? `/jobs/${stringData.jobId}` : '/notifications'),
      },
    });
    const results = await Promise.all(
      Array.from(webByEndpoint.values()).map(async (t) => {
        try {
          await webpush.sendNotification(t.webPushSubscription!, webPayload);
          return true;
        } catch (err: any) {
          if (err?.statusCode === 404 || err?.statusCode === 410) {
            await t.docRef.delete().catch(() => {});
          }
          return false;
        }
      })
    );
    webSent = results.filter(Boolean).length;
  }

  return { fcmSent, webSent };
}

/**
 * Send push notification to a specific user (customer or worker) across Mobile FCM & PWA Web Push.
 * Also saves notification to Firestore for in-app inbox.
 */
export async function sendPushNotification(
  userId: string,
  title: string,
  body: string,
  data: Record<string, any> = {}
) {
  try {
    const { FieldValue } = await import('firebase-admin/firestore');
    const notifRef = await adminDb().collection('notifications').add({
      userId,
      title,
      body,
      type: data.type || 'SYSTEM',
      link: data.link || null,
      data,
      read: false,
      createdAt: FieldValue.serverTimestamp(),
    });

    const targets = await collectDeviceTargets([userId]);
    if (targets.length === 0) return;

    const stringData = Object.fromEntries(
      Object.entries({ ...data, notificationId: notifRef.id }).map(([k, v]) => [k, String(v)])
    );
    await dispatchTargets(targets, title, body, stringData);
  } catch (error) {
    console.error('Error in sendPushNotification:', error);
  }
}

/**
 * Send push notification to multiple workers (nearby workers for a new job).
 * Checks both users/{uid}/devices and workers/{uid}/devices across FCM & Web Push.
 */
export async function notifyNearbyWorkers(
  workerIds: string[],
  title: string,
  body: string,
  data: Record<string, any> = {}
) {
  if (!workerIds || workerIds.length === 0) return;

  try {
    const { FieldValue } = await import('firebase-admin/firestore');
    const db = adminDb();

    const batch = db.batch();
    for (const workerId of workerIds) {
      const ref = db.collection('notifications').doc();
      batch.set(ref, {
        userId: workerId,
        title,
        body,
        type: data.type || 'NEW_JOB',
        link: data.link || null,
        data,
        read: false,
        createdAt: FieldValue.serverTimestamp(),
      });
    }
    await batch.commit();

    const targets = await collectDeviceTargets(workerIds);
    if (targets.length === 0) return;

    const stringData = Object.fromEntries(
      Object.entries(data).map(([k, v]) => [k, String(v)])
    );
    await dispatchTargets(targets, title, body, stringData);
  } catch (error) {
    console.error('Error in notifyNearbyWorkers:', error);
  }
}

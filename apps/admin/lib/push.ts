import { getMessaging } from 'firebase-admin/messaging';
import * as webpush from 'web-push';
import type { PushSubscription } from 'web-push';
import { getAdminApp } from './firebase-admin';

export interface StoredDeviceTarget {
  docRef?: FirebaseFirestore.DocumentReference;
  fcmToken?: string | null;
  webPushSubscription?: PushSubscription | null;
}

export interface PushDispatchPayload {
  title: string;
  body: string;
  data?: Record<string, string>;
  imageUrl?: string | null;
  link?: string | null;
}

export interface PushDispatchResult {
  fcmSent: number;
  fcmFailed: number;
  webPushSent: number;
  webPushFailed: number;
  totalSent: number;
  totalFailed: number;
}

function configureWebPush(): boolean {
  const pub = (
    process.env.NEXT_PUBLIC_WEB_PUSH_VAPID_PUBLIC_KEY ||
    'BPEM1ZdrpdzagTUFD0IbclbvmdRsKpKBKM39CXkii1bXtWy7u9gbgoPS9md1BBqdXdOwLU5yH-_o2CcdfPDdMNA'
  ).trim();
  const priv = (process.env.WEB_PUSH_VAPID_PRIVATE_KEY || '').trim();
  if (!pub || !priv) return false;
  webpush.setVapidDetails('mailto:support@instantatoz.online', pub, priv);
  return true;
}

export async function dispatchToDevices(
  devices: StoredDeviceTarget[],
  payload: PushDispatchPayload
): Promise<PushDispatchResult> {
  const uniqueFcm = new Set<string>();
  const webByEndpoint = new Map<string, StoredDeviceTarget>();

  for (const dev of devices) {
    if (dev.fcmToken && typeof dev.fcmToken === 'string') {
      uniqueFcm.add(dev.fcmToken);
    }
    const sub = dev.webPushSubscription;
    if (sub && typeof sub.endpoint === 'string' && sub.keys?.p256dh && sub.keys?.auth) {
      webByEndpoint.set(sub.endpoint, dev);
    }
  }

  let fcmSent = 0;
  let fcmFailed = 0;
  let webPushSent = 0;
  let webPushFailed = 0;

  const stringData: Record<string, string> = Object.fromEntries(
    Object.entries({
      ...(payload.data || {}),
      ...(payload.link ? { link: payload.link } : {}),
    }).map(([k, v]) => [k, String(v)])
  );

  // 1. Send Firebase Cloud Messaging (Android APK + optional Web FCM)
  if (uniqueFcm.size > 0) {
    const messaging = getMessaging(getAdminApp());
    const results = await Promise.all(
      Array.from(uniqueFcm).map((token) =>
        messaging
          .send({
            token,
            notification: {
              title: payload.title,
              body: payload.body,
              ...(payload.imageUrl ? { image: payload.imageUrl } : {}),
            },
            data: stringData,
            android: {
              priority: 'high',
              notification: {
                sound: 'default',
                channelId: 'default',
                ...(payload.imageUrl ? { imageUrl: payload.imageUrl } : {}),
              },
            },
            ...(payload.link
              ? {
                  webpush: {
                    fcmOptions: { link: payload.link },
                  },
                }
              : {}),
          })
          .catch((err) => {
            console.warn('[Push] FCM send failed:', token.slice(0, 16), err?.message);
            return null;
          })
      )
    );
    fcmSent = results.filter((r) => r !== null).length;
    fcmFailed = results.length - fcmSent;
  }

  // 2. Send W3C VAPID Web Push (PWA Browser background & foreground notifications)
  if (webByEndpoint.size > 0 && configureWebPush()) {
    const webPayload = JSON.stringify({
      title: payload.title,
      body: payload.body,
      icon: '/icons/icon-192.png',
      image: payload.imageUrl || undefined,
      data: {
        ...stringData,
        url: payload.link || stringData.url || '/notifications',
      },
    });

    const webResults = await Promise.all(
      Array.from(webByEndpoint.values()).map(async (target) => {
        try {
          await webpush.sendNotification(target.webPushSubscription!, webPayload);
          return true;
        } catch (err: any) {
          const code = err?.statusCode;
          console.warn('[Push] WebPush send failed:', code || err?.message);
          if ((code === 404 || code === 410) && target.docRef) {
            await target.docRef.delete().catch(() => {});
          }
          return false;
        }
      })
    );
    webPushSent = webResults.filter(Boolean).length;
    webPushFailed = webResults.length - webPushSent;
  }

  return {
    fcmSent,
    fcmFailed,
    webPushSent,
    webPushFailed,
    totalSent: fcmSent + webPushSent,
    totalFailed: fcmFailed + webPushFailed,
  };
}

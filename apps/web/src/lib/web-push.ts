'use client';

import { auth } from './firebase';

const DEFAULT_WEB_PUSH_PUBLIC_KEY =
  'BPEM1ZdrpdzagTUFD0IbclbvmdRsKpKBKM39CXkii1bXtWy7u9gbgoPS9md1BBqdXdOwLU5yH-_o2CcdfPDdMNA';

function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const buffer = new ArrayBuffer(rawData.length);
  const outputArray = new Uint8Array(buffer);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

/**
 * Registers the PWA Service Worker (/sw.js). Safe to call multiple times.
 */
export async function registerPwaServiceWorker(): Promise<ServiceWorkerRegistration | null> {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) {
    return null;
  }
  try {
    const reg = await navigator.serviceWorker.register('/sw.js', { scope: '/' });
    return reg;
  } catch (err) {
    console.warn('[PWA] Service Worker registration failed:', err);
    return null;
  }
}

async function saveSubscriptionToServer(
  subscription: PushSubscription,
  fcmToken?: string | null
): Promise<boolean> {
  const currentUser = auth.currentUser;
  if (!currentUser) return false;
  try {
    const idToken = await currentUser.getIdToken();
    const res = await fetch('/api/mobile', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify({
        action: 'registerWebPush',
        data: {
          subscription: subscription.toJSON(),
          fcmToken: fcmToken || null,
          userAgent: typeof navigator !== 'undefined' ? navigator.userAgent : '',
        },
      }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

async function subscribeBrowserPush(uid: string): Promise<{ enabled: boolean; reason?: string }> {
  const reg = await registerPwaServiceWorker();
  if (!reg) {
    return { enabled: false, reason: 'Service Worker could not start on this browser.' };
  }

  let readyReg = reg;
  try {
    readyReg = await navigator.serviceWorker.ready;
  } catch {
    // Fallback to initial registration
  }

  if (!('pushManager' in readyReg)) {
    return {
      enabled: true,
      reason: 'In-app notifications enabled (this browser does not support background PushManager).',
    };
  }

  const publicKey = (
    process.env.NEXT_PUBLIC_WEB_PUSH_VAPID_PUBLIC_KEY || DEFAULT_WEB_PUSH_PUBLIC_KEY
  ).trim();

  try {
    let sub = await readyReg.pushManager.getSubscription();
    if (!sub) {
      sub = await readyReg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(publicKey),
      });
    }

    const saved = await saveSubscriptionToServer(sub);
    if (!saved && uid) {
      return {
        enabled: true,
        reason: 'Notifications granted — login session syncing shortly.',
      };
    }
    return { enabled: true };
  } catch (err: any) {
    console.warn('[WebPush] Subscribe error:', err?.message);
    return { enabled: false, reason: err?.message || 'Could not register PWA push subscription.' };
  }
}

/**
 * Explicitly prompts for browser Notification permission (when needed) and saves a
 * W3C Web Push subscription for the signed-in PWA user via /api/mobile.
 */
export async function enableWebPushForUser(
  uid: string
): Promise<{ enabled: boolean; reason?: string }> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return { enabled: false, reason: 'This browser does not support notifications.' };
  }

  const permission = await Notification.requestPermission();
  if (permission !== 'granted') {
    return {
      enabled: false,
      reason: 'Notification permission was denied in browser settings.',
    };
  }

  return subscribeBrowserPush(uid);
}

/**
 * Silently ensures an active Web Push subscription is saved whenever permission
 * is already granted and user is logged in.
 */
export async function syncWebPushIfGranted(uid: string): Promise<void> {
  if (typeof window === 'undefined' || !('Notification' in window)) return;
  if (Notification.permission !== 'granted') return;
  if (!uid) return;
  await subscribeBrowserPush(uid).catch(() => {});
}

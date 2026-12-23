/* Instantatoz PWA + W3C Web Push Service Worker */

const OFFLINE_CACHE = 'instantatoz-offline-v1';
const OFFLINE_URL = '/offline.html';

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(OFFLINE_CACHE)
      .then((cache) => cache.add(OFFLINE_URL))
      .catch(() => {})
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => k.startsWith('instantatoz-offline-') && k !== OFFLINE_CACHE)
            .map((k) => caches.delete(k))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (!req || req.method !== 'GET' || req.mode !== 'navigate') {
    return;
  }

  let url;
  try {
    url = new URL(req.url);
  } catch {
    return;
  }

  // Never intercept cross-origin requests (Razorpay, Firestore, Firebase) or API routes
  if (url.origin !== self.location.origin || url.pathname.startsWith('/api/')) {
    return;
  }

  event.respondWith(
    fetch(req).catch(async () => {
      const cached = await caches.match(OFFLINE_URL);
      return cached || Response.error();
    })
  );
});

// Handle Web Push messages (W3C VAPID Web Push & Firebase Cloud Messaging)
self.addEventListener('push', (event) => {
  let payload = {};
  if (event.data) {
    try {
      payload = event.data.json();
    } catch {
      payload = { title: 'Instantatoz', body: event.data.text() };
    }
  }

  const notif = payload.notification || {};
  const data = payload.data || {};
  const title = payload.title || notif.title || data.title || 'Instantatoz';
  const body = payload.body || notif.body || data.body || 'You have a new update.';
  const image = payload.image || notif.image || data.imageUrl || undefined;
  const targetUrl =
    data.link ||
    data.url ||
    (data.jobId ? '/jobs/' + data.jobId : '/notifications');

  const options = {
    body,
    icon: payload.icon || '/icons/icon-192.png',
    badge: '/icons/icon-192.png',
    ...(image ? { image } : {}),
    vibrate: [200, 100, 200],
    tag: data.notificationId || data.jobId || 'instantatoz-' + Date.now(),
    renotify: true,
    data: { url: targetUrl, ...data },
  };

  event.waitUntil(
    Promise.all([
      self.registration.showNotification(title, options),
      self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
        for (const client of clientList) {
          client.postMessage({
            type: 'INSTANTATOZ_PUSH_RECEIVED',
            title,
            body,
            data,
          });
        }
      }),
    ])
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetUrl = (event.notification.data && event.notification.data.url) || '/notifications';

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if ('focus' in client) {
          if ('navigate' in client) {
            client.navigate(targetUrl).catch(() => {});
          }
          return client.focus();
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl);
      }
    })
  );
});

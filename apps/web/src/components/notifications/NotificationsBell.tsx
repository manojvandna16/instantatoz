'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { Bell, CheckCheck, X } from 'lucide-react';
import { collection, limit, onSnapshot, orderBy, query, where } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { useAuth } from '@/components/providers/AuthProvider';
import { enableWebPushForUser, registerPwaServiceWorker, syncWebPushIfGranted } from '@/lib/web-push';

export interface WebNotificationItem {
  id: string;
  title: string;
  body: string;
  userId: string;
  read?: boolean;
  isBroadcast?: boolean;
  link?: string | null;
  data?: Record<string, any>;
  createdAt?: any;
}

const SHOWN_OS_NOTIFS_KEY = 'instantatoz_shown_notif_ids';

function readLocalSet(key: string): Set<string> {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? new Set(parsed.map(String)) : new Set();
  } catch {
    return new Set();
  }
}

function writeLocalSet(key: string, set: Set<string>, limit = 100) {
  try {
    localStorage.setItem(key, JSON.stringify(Array.from(set).slice(-limit)));
  } catch {
    // ignore
  }
}

async function showForegroundPwaAlert(item: WebNotificationItem) {
  if (typeof window === 'undefined' || !('Notification' in window)) return;
  if (Notification.permission !== 'granted') return;

  const shown = readLocalSet(SHOWN_OS_NOTIFS_KEY);
  if (shown.has(item.id)) return;
  shown.add(item.id);
  writeLocalSet(SHOWN_OS_NOTIFS_KEY, shown);

  const url = item.link || item.data?.link || (item.data?.jobId ? `/jobs/${item.data.jobId}` : '/notifications');
  try {
    if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.ready;
      if (reg?.showNotification) {
        await reg.showNotification(item.title || 'Instantatoz', {
          body: item.body || 'New update received.',
          icon: '/icons/icon-192.png',
          badge: '/icons/icon-192.png',
          tag: item.id,
          data: { url },
        });
        return;
      }
    }
    new Notification(item.title || 'Instantatoz', {
      body: item.body || 'New update received.',
      icon: '/icons/icon-192.png',
      tag: item.id,
    });
  } catch {
    // ignore browser notification errors
  }
}

export function NotificationsBell() {
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<WebNotificationItem[]>([]);
  const [pushMessage, setPushMessage] = useState('');
  const initialLoadedRef = useRef(false);
  const knownIdsRef = useRef<Set<string>>(new Set());
  const lastFetchAtRef = useRef<number>(0);

  const fetchNotifications = useCallback(async (minIntervalMs = 0) => {
    if (!user) return;
    const now = Date.now();
    if (minIntervalMs > 0 && now - lastFetchAtRef.current < minIntervalMs) {
      return;
    }
    lastFetchAtRef.current = now;
    try {
      const token = await user.getIdToken();
      const res = await fetch('/api/notifications', {
        headers: { Authorization: `Bearer ${token}` },
        cache: 'no-store',
      });
      if (!res.ok) return;
      const json = await res.json();
      const list: WebNotificationItem[] = Array.isArray(json.items) ? json.items : [];

      if (!initialLoadedRef.current) {
        list.forEach((n) => knownIdsRef.current.add(n.id));
        initialLoadedRef.current = true;
      } else {
        for (const n of list) {
          if (!knownIdsRef.current.has(n.id)) {
            knownIdsRef.current.add(n.id);
            if (!n.read) {
              showForegroundPwaAlert(n);
            }
          }
        }
      }

      setItems(list);
    } catch {
      // ignore transient network failure
    }
  }, [user]);

  useEffect(() => {
    registerPwaServiceWorker().catch(() => null);
  }, []);

  useEffect(() => {
    if (!user?.uid) {
      setItems([]);
      initialLoadedRef.current = false;
      knownIdsRef.current = new Set();
      return;
    }

    syncWebPushIfGranted(user.uid);
    fetchNotifications(0);

    const interval = setInterval(() => {
      if (typeof document === 'undefined' || document.visibilityState === 'visible') {
        fetchNotifications(110000);
      }
    }, 120000);

    const onVisible = () => {
      if (document.visibilityState === 'visible') {
        fetchNotifications(60000);
      }
    };
    document.addEventListener('visibilitychange', onVisible);

    // Bounded single-user Firestore listener (never blocked by broadcast security rules)
    const q = query(
      collection(db, 'notifications'),
      where('userId', '==', user.uid),
      orderBy('createdAt', 'desc'),
      limit(20)
    );
    const unsub = onSnapshot(
      q,
      () => {
        fetchNotifications(0);
      },
      () => {}
    );

    const onSwMsg = (evt: MessageEvent) => {
      if (evt.data?.type === 'INSTANTATOZ_PUSH_RECEIVED') {
        fetchNotifications(0);
      }
    };
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.addEventListener('message', onSwMsg);
    }

    return () => {
      clearInterval(interval);
      document.removeEventListener('visibilitychange', onVisible);
      unsub();
      if ('serviceWorker' in navigator) {
        navigator.serviceWorker.removeEventListener('message', onSwMsg);
      }
    };
  }, [user?.uid, fetchNotifications]);

  if (!user) return null;

  const unreadCount = items.filter((n) => !n.read).length;

  const markIdsRead = async (ids: string[]) => {
    if (ids.length === 0) return;
    setItems((prev) => prev.map((n) => (ids.includes(n.id) ? { ...n, read: true } : n)));
    try {
      const token = await user.getIdToken();
      await fetch('/api/notifications', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ ids }),
      });
    } catch {
      // ignore transient error
    }
  };

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="relative p-2 rounded-full text-gray-600 hover:text-gray-900 hover:bg-gray-100 transition-colors"
        aria-label="Notifications"
      >
        <Bell className="w-5 h-5" />
        {unreadCount > 0 && (
          <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-red-600 text-white text-[10px] font-bold flex items-center justify-center">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setOpen(false)} />
          <div className="absolute right-0 mt-2 w-80 sm:w-96 max-w-[calc(100vw-2rem)] bg-white rounded-2xl shadow-xl border border-gray-100 z-50 overflow-hidden">
            <div className="flex items-center justify-between px-4 py-3 border-b border-gray-100">
              <h3 className="font-semibold text-sm text-gray-900">Notifications</h3>
              <div className="flex items-center gap-2">
                <Link
                  href="/notifications"
                  onClick={() => setOpen(false)}
                  className="text-xs font-medium text-blue-600 hover:underline"
                >
                  Open Inbox
                </Link>
                <button onClick={() => setOpen(false)} className="text-gray-400 hover:text-gray-600">
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {typeof window !== 'undefined' && 'Notification' in window && Notification.permission !== 'granted' && (
              <div className="px-4 py-2.5 bg-blue-50 border-b border-blue-100 flex items-center justify-between gap-2">
                <span className="text-xs text-blue-900">Turn on device alerts?</span>
                <button
                  type="button"
                  onClick={async () => {
                    const res = await enableWebPushForUser(user.uid);
                    setPushMessage(res.reason || 'Push notifications enabled!');
                  }}
                  className="text-xs font-semibold px-2.5 py-1 bg-blue-600 text-white rounded-lg hover:bg-blue-700 shrink-0"
                >
                  Enable
                </button>
              </div>
            )}

            {pushMessage && (
              <p className="px-4 py-2 text-[11px] text-blue-700 bg-blue-50/70 border-b border-blue-100">
                {pushMessage}
              </p>
            )}

            <div className="max-h-80 overflow-y-auto divide-y divide-gray-100">
              {items.length === 0 ? (
                <div className="p-6 text-center text-xs text-gray-500">
                  No notifications yet.
                </div>
              ) : (
                items.slice(0, 10).map((n) => {
                  const isUnread = !n.read;
                  const jobHref = n.link || n.data?.link || (n.data?.jobId ? `/jobs/${n.data.jobId}` : '/notifications');
                  return (
                    <Link
                      key={n.id}
                      href={jobHref}
                      onClick={() => {
                        if (isUnread) markIdsRead([n.id]);
                        setOpen(false);
                      }}
                      className={`block px-4 py-3 hover:bg-gray-50 transition-colors ${
                        isUnread ? 'bg-blue-50/50' : ''
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-xs font-semibold text-gray-900">{n.title || 'Update'}</p>
                        {isUnread && <span className="w-2 h-2 rounded-full bg-blue-600 shrink-0 mt-1" />}
                      </div>
                      <p className="text-xs text-gray-600 mt-0.5 line-clamp-2">{n.body}</p>
                    </Link>
                  );
                })
              )}
            </div>

            {unreadCount > 0 && (
              <div className="px-4 py-2.5 border-t border-gray-100 bg-gray-50 flex justify-end">
                <button
                  type="button"
                  onClick={() => markIdsRead(items.filter((i) => !i.read).map((i) => i.id))}
                  className="flex items-center gap-1 text-xs font-medium text-blue-600 hover:text-blue-700"
                >
                  <CheckCheck className="w-3.5 h-3.5" /> Mark all read
                </button>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}

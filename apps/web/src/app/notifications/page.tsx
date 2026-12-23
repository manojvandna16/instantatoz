'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Bell, CheckCheck, Loader2, ArrowRight, RefreshCw } from 'lucide-react';
import { collection, limit, onSnapshot, orderBy, query, where } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { useAuth } from '@/components/providers/AuthProvider';
import { enableWebPushForUser, syncWebPushIfGranted } from '@/lib/web-push';

interface NotificationDoc {
  id: string;
  title?: string;
  body?: string;
  type?: string;
  userId: string;
  read?: boolean;
  link?: string | null;
  data?: Record<string, any>;
  createdAt?: any;
}

function formatWhen(val: any): string {
  if (!val) return '';
  try {
    const d = val?.toDate ? val.toDate() : val?.seconds ? new Date(val.seconds * 1000) : new Date(val);
    if (isNaN(d.getTime())) return '';
    return d.toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  } catch {
    return '';
  }
}

export default function NotificationsPage() {
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();
  const [items, setItems] = useState<NotificationDoc[]>([]);
  const [loading, setLoading] = useState(true);
  const [pushStatus, setPushStatus] = useState('');

  const loadInbox = useCallback(async () => {
    if (!user) return;
    try {
      const token = await user.getIdToken();
      const res = await fetch('/api/notifications', {
        headers: { Authorization: `Bearer ${token}` },
        cache: 'no-store',
      });
      if (res.ok) {
        const json = await res.json();
        setItems(Array.isArray(json.items) ? json.items : []);
      }
    } catch {
      // ignore transient error
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      router.replace('/login?redirect=/notifications');
      return;
    }

    syncWebPushIfGranted(user.uid);
    loadInbox();

    const q = query(
      collection(db, 'notifications'),
      where('userId', '==', user.uid),
      orderBy('createdAt', 'desc'),
      limit(30)
    );
    const unsub = onSnapshot(q, () => {
      loadInbox();
    }, () => {});

    const onSwMsg = (evt: MessageEvent) => {
      if (evt.data?.type === 'INSTANTATOZ_PUSH_RECEIVED') {
        loadInbox();
      }
    };
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.addEventListener('message', onSwMsg);
    }

    return () => {
      unsub();
      if ('serviceWorker' in navigator) {
        navigator.serviceWorker.removeEventListener('message', onSwMsg);
      }
    };
  }, [user, authLoading, router, loadInbox]);

  const markIdsRead = async (ids: string[]) => {
    if (!user || ids.length === 0) return;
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

  if (authLoading || loading) {
    return (
      <div className="min-h-[80vh] flex items-center justify-center bg-gray-50">
        <Loader2 className="w-8 h-8 animate-spin text-blue-600" />
      </div>
    );
  }

  const unreadIds = items.filter((i) => !i.read).map((i) => i.id);

  return (
    <div className="min-h-screen bg-gray-50 pt-20 pb-24 px-4 sm:px-6 lg:px-8">
      <div className="max-w-2xl mx-auto space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold text-gray-900 font-plus-jakarta flex items-center gap-2">
              <Bell className="w-6 h-6 text-blue-600" />
              Notifications
            </h1>
            <p className="text-sm text-gray-500 mt-0.5">
              Job alerts, OTP updates &amp; platform announcements
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={loadInbox}
              className="p-2 bg-white border border-gray-200 rounded-xl hover:bg-gray-50 text-gray-600"
              aria-label="Refresh notifications"
            >
              <RefreshCw className="w-4 h-4" />
            </button>
            {unreadIds.length > 0 && (
              <button
                onClick={() => markIdsRead(unreadIds)}
                className="inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-2 bg-white border border-gray-200 rounded-xl hover:bg-gray-50 text-blue-700"
              >
                <CheckCheck className="w-4 h-4" /> Mark all read ({unreadIds.length})
              </button>
            )}
          </div>
        </div>

        {/* Browser Push Activation Banner */}
        {typeof window !== 'undefined' && 'Notification' in window && user && (
          <div className="bg-blue-50 border border-blue-100 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-sm font-semibold text-blue-900">
                {Notification.permission === 'granted' ? 'Browser & PWA Push Active' : 'Get instant alerts on your phone'}
              </p>
              <p className="text-xs text-blue-800/80">
                {pushStatus || 'Install Instantatoz to your Home Screen for quick app-like access.'}
              </p>
            </div>
            {Notification.permission !== 'granted' ? (
              <button
                onClick={async () => {
                  const res = await enableWebPushForUser(user.uid);
                  setPushStatus(res.reason || 'Push alerts enabled for this device!');
                }}
                className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold rounded-xl transition-colors"
              >
                Enable Alerts
              </button>
            ) : (
              <button
                onClick={async () => {
                  const res = await enableWebPushForUser(user.uid);
                  setPushStatus(res.reason || 'PWA push subscription synced!');
                }}
                className="px-3.5 py-2 bg-white border border-blue-200 hover:bg-blue-100/50 text-blue-700 text-xs font-semibold rounded-xl transition-colors"
              >
                Re-sync Device
              </button>
            )}
          </div>
        )}

        {items.length === 0 ? (
          <div className="bg-white rounded-2xl border border-gray-100 p-12 text-center">
            <Bell className="w-10 h-10 text-gray-300 mx-auto mb-3" />
            <p className="font-semibold text-gray-900">No notifications yet</p>
            <p className="text-sm text-gray-500 mt-1">Updates about your bookings and worker requests will appear here.</p>
          </div>
        ) : (
          <div className="space-y-3">
            {items.map((n) => {
              const isUnread = !n.read;
              const targetHref = n.link || n.data?.link || (n.data?.jobId ? `/jobs/${n.data.jobId}` : null);
              return (
                <div
                  key={n.id}
                  onClick={() => {
                    if (isUnread) markIdsRead([n.id]);
                  }}
                  className={`bg-white rounded-2xl border p-4 transition-all cursor-pointer ${
                    isUnread ? 'border-blue-300 shadow-sm bg-blue-50/30' : 'border-gray-100'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <h2 className="font-semibold text-gray-900 text-sm flex items-center gap-2">
                      {isUnread && <span className="w-2 h-2 rounded-full bg-blue-600 shrink-0" />}
                      {n.title || 'Update'}
                    </h2>
                    <span className="text-[11px] text-gray-400 whitespace-nowrap">
                      {formatWhen(n.createdAt)}
                    </span>
                  </div>
                  <p className="text-sm text-gray-600 mt-1">{n.body}</p>
                  {targetHref && (
                    <Link
                      href={targetHref}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:underline mt-2.5"
                    >
                      View Details <ArrowRight className="w-3.5 h-3.5" />
                    </Link>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

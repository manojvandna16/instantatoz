'use client';

import { useEffect, useState } from 'react';
import { collection, getDocs, limit, onSnapshot, orderBy, query } from 'firebase/firestore';
import { getFirebaseDb } from '@/lib/firebase';
import { Bell, Search, Eye, X, RefreshCw, CheckCircle2, AlertCircle, Send } from 'lucide-react';
import { formatDate } from '@/lib/date-utils';
import LoadMoreBar from '@/components/common/LoadMoreBar';

interface RecipientOption {
  uid: string;
  label: string;
  role: 'Customer' | 'Worker';
}

interface Notification {
  id: string;
  userId?: string;
  title?: string;
  body?: string;
  type?: string;
  read?: boolean;
  createdAt: any;
  data?: Record<string, any>;
  imageUrl?: string;
  link?: string;
  userType?: string | null;
}

const TYPE_STYLES: Record<string, string> = {
  JOB_ACCEPTED: 'bg-blue-500/20 text-blue-400',
  JOB_COMPLETED: 'bg-green-500/20 text-green-400',
  JOB_CANCELLED: 'bg-red-500/20 text-red-400',
  PAYMENT_RECEIVED: 'bg-emerald-500/20 text-emerald-400',
  WORKER_ARRIVING: 'bg-purple-500/20 text-purple-400',
  SYSTEM: 'bg-gray-500/20 text-gray-400',
  PROMOTION: 'bg-amber-500/20 text-amber-400',
  ADMIN_BROADCAST: 'bg-orange-500/20 text-orange-400',
};

export default function NotificationsPage() {
  const [notifs, setNotifs] = useState<Notification[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('ALL');
  const [selected, setSelected] = useState<Notification | null>(null);

  // Send Notification State
  const [showSendModal, setShowSendModal] = useState(false);
  const [sendLoading, setSendLoading] = useState(false);
  const [sendMode, setSendMode] = useState<'all' | 'customer' | 'worker' | 'single'>('all');
  const [targetUserId, setTargetUserId] = useState('');
  const [recipients, setRecipients] = useState<RecipientOption[]>([]);
  const [pushImageUrl, setPushImageUrl] = useState('');
  const [pushLink, setPushLink] = useState('');
  const [pushTitle, setPushTitle] = useState('');
  const [pushBody, setPushBody] = useState('');
  const [pushResult, setPushResult] = useState<{success?: boolean; message?: string} | null>(null);
  const [pageLimit, setPageLimit] = useState(50);

  useEffect(() => {
    const db = getFirebaseDb();
    Promise.all([
      getDocs(query(collection(db, 'users'), orderBy('createdAt', 'desc'), limit(100))),
      getDocs(query(collection(db, 'workers'), orderBy('createdAt', 'desc'), limit(100))),
    ]).then(([uSnap, wSnap]) => {
      const workerIds = new Set(wSnap.docs.map(d => d.id));
      const byUid = new Map<string, RecipientOption>();
      uSnap.docs.forEach(d => {
        const u = d.data();
        const role: 'Customer' | 'Worker' = workerIds.has(d.id) ? 'Worker' : 'Customer';
        const meta = [u.email, u.phone, u.userNumber].filter(Boolean).join(' · ');
        byUid.set(d.id, {
          uid: d.id,
          label: `${u.name || 'User'}${meta ? ` (${meta})` : ''}`,
          role,
        });
      });
      wSnap.docs.forEach(d => {
        if (!byUid.has(d.id)) {
          const w = d.data();
          const meta = [w.phone, w.workerNumber].filter(Boolean).join(' · ');
          byUid.set(d.id, {
            uid: d.id,
            label: `${w.name || 'Worker'}${meta ? ` (${meta})` : ''}`,
            role: 'Worker',
          });
        }
      });
      setRecipients(Array.from(byUid.values()));
    }).catch(() => {});
  }, []);

  useEffect(() => {
    const db = getFirebaseDb();
    const getMs = (v: any) => v?.toMillis?.() ?? (v?.seconds ? v.seconds * 1000 : Date.parse(String(v || '')) || 0);
    const q = query(collection(db, 'notifications'), orderBy('createdAt', 'desc'), limit(pageLimit));
    const unsub = onSnapshot(q, snap => {
      const list = snap.docs.map(d => ({ id: d.id, ...d.data() } as Notification));
      list.sort((a, b) => getMs(b.createdAt) - getMs(a.createdAt));
      setNotifs(list);
      setLoading(false);
    }, () => setLoading(false));
    return unsub;
  }, [pageLimit]);

  const [audienceFilter, setAudienceFilter] = useState('ALL');

  const types = [...new Set(notifs.map(n => n.type).filter(Boolean))];

  const filtered = notifs.filter(n => {
    const q = search.toLowerCase();
    const searchOk = !q || n.title?.toLowerCase().includes(q) || n.body?.toLowerCase().includes(q) || n.userId?.includes(q);
    const typeOk = typeFilter === 'ALL' || n.type === typeFilter;
    
    let audienceOk = true;
    if (audienceFilter !== 'ALL') {
      if (audienceFilter === 'broadcast_all') {
        audienceOk = n.userId === 'ALL_USERS';
      } else if (audienceFilter === 'worker') {
        audienceOk = n.userId === 'FILTERED:worker' || n.userType === 'worker';
      } else if (audienceFilter === 'customer') {
        audienceOk = n.userId === 'FILTERED:customer' || n.userType === 'customer';
      } else if (audienceFilter === 'single') {
        audienceOk = n.userId !== 'ALL_USERS' && !n.userId?.startsWith('FILTERED:');
      }
    }
    
    return searchOk && typeOk && audienceOk;
  });

  const unreadCount = notifs.filter(n => !n.read && n.userId !== 'ALL_USERS' && !n.userId?.startsWith('FILTERED:')).length;

  const handleSendPush = async (e: React.FormEvent) => {
    e.preventDefault();
    if (sendMode === 'single' && !targetUserId.trim()) {
      setPushResult({ success: false, message: 'Please select a user or enter their UID / email / phone.' });
      return;
    }
    setSendLoading(true);
    setPushResult(null);
    try {
      const res = await fetch('/api/send-push', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          targetUserId: sendMode === 'single' ? targetUserId.trim() : null,
          targetUserType: sendMode === 'customer' || sendMode === 'worker' ? sendMode : undefined,
          title: pushTitle,
          body: pushBody,
          type: 'ADMIN_BROADCAST',
          imageUrl: pushImageUrl.trim() || undefined,
          link: pushLink.trim() || undefined,
        })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to send push');

      setPushResult({ success: true, message: data.message || `Sent to ${data.sentCount} device(s).` });
      setTimeout(() => {
        setShowSendModal(false);
        setPushTitle('');
        setPushBody('');
        setTargetUserId('');
        setSendMode('all');
        setPushImageUrl('');
        setPushLink('');
        setPushResult(null);
      }, 3000);
    } catch (err: any) {
      setPushResult({ success: false, message: err.message });
    } finally {
      setSendLoading(false);
    }
  };

  return (
    <div className="space-y-5 relative">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold text-white">Notifications</h1>
          <p className="text-sm text-gray-400 mt-0.5">{notifs.length} total · {unreadCount} unread</p>
        </div>
        <button 
          onClick={() => setShowSendModal(true)}
          className="flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-sm font-medium transition-colors"
        >
          <Send className="w-4 h-4" />
          Send Push
        </button>
      </div>

      {/* Summary */}
      <div className="grid grid-cols-3 gap-3">
        <div className="bg-gray-900 border border-gray-800 rounded-xl p-4">
          <p className="text-xs text-gray-500 mb-1">Total Sent</p>
          <p className="text-2xl font-bold text-white">{notifs.length}</p>
        </div>
        <div className="bg-blue-500/5 border border-blue-500/20 rounded-xl p-4">
          <p className="text-xs text-gray-500 mb-1">Unread</p>
          <p className="text-2xl font-bold text-blue-400">{unreadCount}</p>
        </div>
        <div className="bg-green-500/5 border border-green-500/20 rounded-xl p-4">
          <p className="text-xs text-gray-500 mb-1">Read</p>
          <p className="text-2xl font-bold text-green-400">{notifs.length - unreadCount}</p>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap gap-3">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-gray-500" />
          <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search title, body, user ID..."
            className="w-full bg-gray-900 border border-gray-800 rounded-lg pl-9 pr-3 py-2 text-sm text-white placeholder-gray-500 focus:outline-none focus:border-blue-500" />
        </div>
        <select value={audienceFilter} onChange={e => setAudienceFilter(e.target.value)}
          className="bg-gray-900 border border-gray-800 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-blue-500">
          <option value="ALL">All Audiences</option>
          <option value="broadcast_all">Broadcast (All Users)</option>
          <option value="worker">Workers</option>
          <option value="customer">Customers</option>
          <option value="single">Single Users</option>
        </select>
        <select value={typeFilter} onChange={e => setTypeFilter(e.target.value)}
          className="bg-gray-900 border border-gray-800 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-blue-500">
          <option value="ALL">All Event Types</option>
          {types.map(t => <option key={t} value={t!}>{t!.replace(/_/g, ' ')}</option>)}
        </select>
      </div>

      {/* Table */}
      <div className="bg-gray-900 border border-gray-800 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="border-b border-gray-800">
              <tr className="text-xs text-gray-500 uppercase tracking-wider">
                {['Title', 'Body', 'Type', 'Audience', 'Read', 'Date', 'Detail'].map(h => (
                  <th key={h} className="text-left px-4 py-3">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-800">
              {loading ? (
                [...Array(5)].map((_, i) => <tr key={i}>{[...Array(6)].map((_, j) => <td key={j} className="px-4 py-3"><div className="h-4 bg-gray-800 rounded animate-pulse" /></td>)}</tr>)
              ) : filtered.length === 0 ? (
                <tr><td colSpan={6} className="px-4 py-12 text-center text-gray-500">No notifications found.</td></tr>
              ) : filtered.map(n => (
                <tr key={n.id} className={`hover:bg-gray-800/30 transition-colors ${!n.read ? 'bg-blue-500/3' : ''}`}>
                  <td className="px-4 py-3">
                    <p className={`font-medium text-sm ${!n.read ? 'text-white' : 'text-gray-400'}`}>{n.title || '—'}</p>
                    {!n.read && <span className="text-xs bg-blue-500/20 text-blue-400 px-1.5 py-0.5 rounded">New</span>}
                  </td>
                  <td className="px-4 py-3 text-gray-400 max-w-[200px] truncate text-xs">{n.body || '—'}</td>
                  <td className="px-4 py-3">
                    {n.type && <span className={`text-xs px-2 py-0.5 rounded-full ${TYPE_STYLES[n.type] || 'bg-gray-500/20 text-gray-400'}`}>{n.type.replace(/_/g, ' ')}</span>}
                  </td>
                  <td className="px-4 py-3">
                    {n.userId === 'ALL_USERS' ? (
                      <span className="text-xs text-purple-400 bg-purple-500/10 px-2 py-1 rounded">All</span>
                    ) : n.userId === 'FILTERED:worker' || n.userType === 'worker' ? (
                      <span className="text-xs text-blue-400 bg-blue-500/10 px-2 py-1 rounded">Worker</span>
                    ) : n.userId === 'FILTERED:customer' || n.userType === 'customer' ? (
                      <span className="text-xs text-green-400 bg-green-500/10 px-2 py-1 rounded">Customer</span>
                    ) : (
                      <span className="text-xs text-gray-400 bg-gray-800 px-2 py-1 rounded truncate max-w-[80px] inline-block">{n.userId}</span>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    {n.userId === 'ALL_USERS' || n.userId?.startsWith('FILTERED:') ? (
                      <span className="text-xs text-gray-500 bg-gray-800/50 px-2 py-1 rounded">N/A</span>
                    ) : n.read ? (
                      <span title="Read" className="inline-flex">
                        <CheckCircle2 className="w-4 h-4 text-green-400" />
                      </span>
                    ) : (
                      <span title="Unread" className="inline-flex">
                        <AlertCircle className="w-4 h-4 text-blue-400" />
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-xs text-gray-500 whitespace-nowrap">{formatDate(n.createdAt, false)}</td>
                  <td className="px-4 py-3">
                    <button onClick={() => setSelected(n)} className="text-xs text-blue-400 hover:text-blue-300 underline">View</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <LoadMoreBar
          shownCount={filtered.length}
          loadedCount={notifs.length}
          pageLimit={pageLimit}
          onLoadMore={() => setPageLimit((l) => l + 50)}
          label="notifications"
        />
      </div>

      {/* Detail */}
      {selected && (
        <div className="fixed inset-0 z-50 flex">
          <div className="flex-1 bg-black/50" onClick={() => setSelected(null)} />
          <div className="w-full max-w-md bg-gray-950 border-l border-gray-800 overflow-y-auto">
            <div className="p-6">
              <div className="flex items-center justify-between mb-6">
                <h2 className="text-lg font-bold text-white">Notification</h2>
                <button onClick={() => setSelected(null)} className="text-gray-400 hover:text-white"><X className="w-5 h-5" /></button>
              </div>

              <div className="bg-gray-900 border border-gray-800 rounded-xl p-4 mb-5">
                {selected.type && <span className={`text-xs px-2 py-0.5 rounded-full mb-3 inline-block ${TYPE_STYLES[selected.type] || 'bg-gray-500/20 text-gray-400'}`}>{selected.type.replace(/_/g, ' ')}</span>}
                <p className="text-white font-semibold text-base mt-2">{selected.title || 'No title'}</p>
                <p className="text-gray-400 text-sm mt-2 leading-relaxed">{selected.body || 'No body'}</p>
              </div>

              <NSection title="Info">
                <NRow label="Notification ID" value={selected.id} mono />
                <NRow label="User ID" value={selected.userId || '—'} mono />
                <NRow label="Read" value={selected.read ? 'Yes' : 'No'} />
                <NRow label="Sent" value={formatDate(selected.createdAt)} />
              </NSection>

              {selected.imageUrl && (
                <NSection title="Image">
                  <div className="px-4 py-3">
                    <img src={selected.imageUrl} alt="Notification" className="max-w-full rounded-lg border border-gray-800" />
                  </div>
                </NSection>
              )}

              {selected.link && (
                <NSection title="Deep-link URL">
                  <NRow label="Link" value={selected.link} />
                </NSection>
              )}

              {selected.userType && (
                <NSection title="Audience">
                  <NRow label="User Type" value={selected.userType} />
                </NSection>
              )}

              {selected.data && Object.keys(selected.data).length > 0 && (
                <NSection title="Payload Data">
                  {Object.entries(selected.data).map(([k, v]) => (
                    <NRow key={k} label={k} value={String(v)} />
                  ))}
                </NSection>
              )}
            </div>
          </div>
        </div>
      )}
      {/* Send Push Modal */}
      {showSendModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60">
          <div className="bg-gray-900 border border-gray-800 rounded-xl w-full max-w-md overflow-hidden flex flex-col max-h-[90vh]">
            <div className="p-4 border-b border-gray-800 flex items-center justify-between">
              <h2 className="text-lg font-bold text-white">Send Push Notification</h2>
              <button onClick={() => setShowSendModal(false)} className="text-gray-400 hover:text-white">
                <X className="w-5 h-5" />
              </button>
            </div>
            
            <div className="p-4 overflow-y-auto">
              {pushResult && (
                <div className={`p-3 rounded-lg mb-4 text-sm ${pushResult.success ? 'bg-green-500/10 border border-green-500/20 text-green-400' : 'bg-red-500/10 border border-red-500/20 text-red-400'}`}>
                  {pushResult.message}
                </div>
              )}
              
              <form id="push-form" onSubmit={handleSendPush} className="space-y-4">
                <div>
                  <label className="block text-xs font-medium text-gray-400 mb-1.5">Who should receive this notification? *</label>
                  <div className="grid grid-cols-2 gap-2">
                    {[
                      { value: 'all', label: 'Broadcast: All Users' },
                      { value: 'customer', label: 'Customers Only' },
                      { value: 'worker', label: 'Workers Only' },
                      { value: 'single', label: 'Specific User / Worker' },
                    ].map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => setSendMode(opt.value as any)}
                        className={`px-3 py-2 rounded-lg text-xs font-semibold border transition-colors ${
                          sendMode === opt.value
                            ? 'bg-blue-600/20 border-blue-500 text-blue-300'
                            : 'bg-gray-950 border-gray-800 text-gray-400 hover:text-white'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                {sendMode === 'single' && (
                  <div className="space-y-2 bg-gray-950/70 border border-gray-800 rounded-lg p-3">
                    {recipients.length > 0 && (
                      <div>
                        <label className="block text-[11px] font-medium text-gray-400 mb-1">Pick Registered User / Worker</label>
                        <select
                          value={recipients.some(r => r.uid === targetUserId) ? targetUserId : ''}
                          onChange={e => setTargetUserId(e.target.value)}
                          className="w-full bg-gray-900 border border-gray-700 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-blue-500"
                        >
                          <option value="">-- Choose user or enter below --</option>
                          {recipients.map(r => (
                            <option key={r.uid} value={r.uid}>
                              [{r.role}] {r.label}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}
                    <div>
                      <label className="block text-[11px] font-medium text-gray-400 mb-1">Or paste UID / Email / Phone / USR- / WRK- *</label>
                      <input
                        value={targetUserId}
                        onChange={e => setTargetUserId(e.target.value)}
                        placeholder="UID, phone (+91...), email, or USR-000002"
                        className="w-full bg-gray-900 border border-gray-700 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-blue-500"
                      />
                    </div>
                  </div>
                )}

                <div>
                  <label className="block text-xs font-medium text-gray-400 mb-1">Notification Title *</label>
                  <input 
                    required
                    value={pushTitle} onChange={e => setPushTitle(e.target.value)} 
                    placeholder="e.g. Urgent Update / Important Notice"
                    className="w-full bg-gray-950 border border-gray-800 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-blue-500" 
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-400 mb-1">Message Body *</label>
                  <textarea 
                    required rows={3}
                    value={pushBody} onChange={e => setPushBody(e.target.value)} 
                    placeholder="Write the message users will see..."
                    className="w-full bg-gray-950 border border-gray-800 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-blue-500" 
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-400 mb-1">Image URL (optional)</label>
                  <input 
                    value={pushImageUrl} onChange={e => setPushImageUrl(e.target.value)} 
                    placeholder="https://example.com/image.png"
                    className="w-full bg-gray-950 border border-gray-800 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-blue-500" 
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-400 mb-1">Deep-link URL (optional — opens when notification tapped)</label>
                  <input 
                    value={pushLink} onChange={e => setPushLink(e.target.value)} 
                    placeholder="/app or /notifications or /my-jobs"
                    className="w-full bg-gray-950 border border-gray-800 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-blue-500" 
                  />
                </div>
              </form>
            </div>
            
            <div className="p-4 border-t border-gray-800 flex justify-end gap-3 bg-gray-950">
              <button 
                type="button" onClick={() => setShowSendModal(false)}
                className="px-4 py-2 text-sm font-medium text-gray-300 hover:text-white"
              >
                Cancel
              </button>
              <button 
                form="push-form" type="submit" disabled={sendLoading}
                className="px-4 py-2 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white rounded-lg text-sm font-medium flex items-center gap-2"
              >
                {sendLoading ? 'Sending...' : <><Send className="w-4 h-4" /> Send</>}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function NSection({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="mb-4">
      <p className="text-xs text-gray-500 uppercase tracking-wider font-semibold mb-2">{title}</p>
      <div className="bg-gray-900 border border-gray-800 rounded-xl divide-y divide-gray-800">{children}</div>
    </div>
  );
}
function NRow({ label, value, mono = false }: { label: string; value: string; mono?: boolean }) {
  return (
    <div className="flex items-center justify-between px-4 py-2.5 text-sm">
      <span className="text-gray-500">{label}</span>
      <span className={`${mono ? 'font-mono text-xs' : ''} text-white text-right max-w-[60%] break-all`}>{value}</span>
    </div>
  );
}

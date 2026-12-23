'use client';

import { useEffect, useState } from 'react';
import { collection, limit, onSnapshot, orderBy, query } from 'firebase/firestore';
import { getFirebaseDb } from '@/lib/firebase';
import { Search, Eye, X } from 'lucide-react';
import { formatDate } from '@/lib/date-utils';
import LoadMoreBar from '@/components/common/LoadMoreBar';

interface UserRecord {
  uid: string;
  name?: string;
  phone?: string;
  email?: string;
  role?: string;
  createdAt?: any;
  totalJobs?: number;
  addressString?: string;
  address?:
    | string
    | {
        houseNo?: string;
        village?: string;
        tehsil?: string;
        block?: string;
        district?: string;
        state?: string;
        pincode?: string;
      };
  location?: { district?: string; city?: string; state?: string; tehsil?: string };
}

function getMillis(val: any): number {
  if (!val) return 0;
  if (typeof val?.toMillis === 'function') return val.toMillis();
  if (typeof val?.seconds === 'number') return val.seconds * 1000;
  const parsed = Date.parse(String(val));
  return Number.isNaN(parsed) ? 0 : parsed;
}

function getUserLocationLabel(user: UserRecord): string {
  if (typeof user.address === 'object' && user.address) {
    const parts = [user.address.tehsil || user.address.block, user.address.district].filter(Boolean);
    if (parts.length > 0) return parts.join(', ');
  }
  if (user.location?.district) return user.location.district;
  if (user.location?.city) return user.location.city;
  if (user.addressString) return user.addressString;
  if (typeof user.address === 'string' && user.address) return user.address;
  return '—';
}

export default function UsersPage() {
  const [users, setUsers] = useState<UserRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState<UserRecord | null>(null);
  const [pageLimit, setPageLimit] = useState(50);

  useEffect(() => {
    const db = getFirebaseDb();
    const q = query(collection(db, 'users'), orderBy('createdAt', 'desc'), limit(pageLimit));
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list = snap.docs.map((d) => ({ uid: d.id, ...d.data() } as UserRecord));
        list.sort((a, b) => getMillis(b.createdAt) - getMillis(a.createdAt));
        setUsers(list);
        setLoading(false);
      },
      () => setLoading(false)
    );
    return unsub;
  }, [pageLimit]);

  const filtered = users.filter((u) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    const loc = getUserLocationLabel(u).toLowerCase();
    return (
      u.name?.toLowerCase().includes(q) ||
      u.phone?.includes(search.trim()) ||
      u.email?.toLowerCase().includes(q) ||
      loc.includes(q)
    );
  });

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold text-white">Users</h1>
          <p className="text-sm text-gray-400 mt-0.5">{users.length} registered users</p>
        </div>
      </div>

      <div className="bg-gray-900 border border-gray-800 rounded-xl p-4 flex gap-3">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-500" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search name, phone, email, district or block..."
            className="w-full bg-gray-800 border border-gray-700 rounded-lg pl-9 pr-4 py-2 text-sm text-white placeholder-gray-500 focus:outline-none focus:border-blue-500"
          />
        </div>
      </div>

      <div className="bg-gray-900 border border-gray-800 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-gray-800">
                {['User', 'Phone', 'Email', 'Location', 'Jobs Posted', 'Joined', 'Actions'].map((h) => (
                  <th key={h} className="text-left px-4 py-3 text-xs font-medium text-gray-400 uppercase tracking-wider">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-800">
              {loading ? (
                [...Array(5)].map((_, i) => (
                  <tr key={i}>
                    {[...Array(7)].map((_, j) => (
                      <td key={j} className="px-4 py-3">
                        <div className="h-4 bg-gray-800 rounded animate-pulse" />
                      </td>
                    ))}
                  </tr>
                ))
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-12 text-center text-gray-500">
                    No users found.
                  </td>
                </tr>
              ) : (
                filtered.map((user) => (
                  <tr key={user.uid} className="hover:bg-gray-800/30 transition-colors">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2.5">
                        <div className="w-8 h-8 bg-blue-600/20 border border-blue-600/30 rounded-full flex items-center justify-center text-xs font-bold text-blue-400">
                          {user.name?.[0]?.toUpperCase() ?? '?'}
                        </div>
                        <div>
                          <span className="text-white font-medium text-sm block">{user.name || 'Unknown'}</span>
                          {user.role && <span className="text-[11px] text-gray-500">{user.role}</span>}
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-gray-300">{user.phone || '—'}</td>
                    <td className="px-4 py-3 text-gray-400 text-xs">{user.email || '—'}</td>
                    <td className="px-4 py-3 text-gray-400 text-xs">{getUserLocationLabel(user)}</td>
                    <td className="px-4 py-3 text-center text-gray-300">{user.totalJobs ?? 0}</td>
                    <td className="px-4 py-3 text-xs text-gray-500">{formatDate(user.createdAt, false)}</td>
                    <td className="px-4 py-3">
                      <button
                        onClick={() => setSelected(user)}
                        className="p-1.5 text-gray-400 hover:text-white hover:bg-gray-700 rounded-lg transition-colors"
                        title="View details"
                      >
                        <Eye className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        <LoadMoreBar
          shownCount={filtered.length}
          loadedCount={users.length}
          pageLimit={pageLimit}
          onLoadMore={() => setPageLimit((l) => l + 50)}
          label="users"
        />
      </div>

      {/* User Detail Drawer */}
      {selected && (
        <div className="fixed inset-0 z-50 flex">
          <div className="flex-1 bg-black/50" onClick={() => setSelected(null)} />
          <div className="w-full max-w-md bg-gray-950 border-l border-gray-800 overflow-y-auto p-6">
            <div className="flex items-center justify-between mb-6">
              <h2 className="text-lg font-bold text-white">User Profile</h2>
              <button onClick={() => setSelected(null)} className="text-gray-400 hover:text-white">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="bg-gray-900 border border-gray-800 rounded-xl divide-y divide-gray-800">
              <DetailRow label="User ID" value={selected.uid} mono />
              <DetailRow label="Name" value={selected.name || '—'} />
              <DetailRow label="Role" value={selected.role || 'customer'} />
              <DetailRow label="Phone" value={selected.phone || '—'} />
              <DetailRow label="Email" value={selected.email || '—'} />
              <DetailRow label="Location" value={getUserLocationLabel(selected)} />
              {selected.addressString && <DetailRow label="Full Address" value={selected.addressString} />}
              <DetailRow label="Jobs Posted" value={String(selected.totalJobs ?? 0)} />
              <DetailRow label="Joined" value={formatDate(selected.createdAt)} />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function DetailRow({ label, value, mono = false }: { label: string; value: string; mono?: boolean }) {
  return (
    <div className="flex items-center justify-between px-4 py-2.5 text-sm">
      <span className="text-gray-500">{label}</span>
      <span className={`${mono ? 'font-mono text-xs' : ''} text-white text-right max-w-[60%] break-all`}>{value}</span>
    </div>
  );
}

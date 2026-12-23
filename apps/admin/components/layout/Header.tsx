'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Bell, Search, LogOut, MapPin } from 'lucide-react';
import { doc, onSnapshot } from 'firebase/firestore';
import { getFirebaseDb } from '@/lib/firebase';
import { useAuth } from '@/lib/auth-context';
import type { AdminUser } from '@/types';

export default function Header({ adminUser }: { adminUser: AdminUser }) {
  const router = useRouter();
  const { logout } = useAuth();
  const [searchQuery, setSearchQuery] = useState('');
  const [locationLabel, setLocationLabel] = useState('Uttarkashi, Uttarakhand');

  useEffect(() => {
    const db = getFirebaseDb();
    const unsub = onSnapshot(
      doc(db, 'platformConfig', 'main'),
      (snap) => {
        if (snap.exists()) {
          const d = snap.data();
          const dist = d.defaultDistrict || 'Uttarkashi';
          const st = d.defaultState || 'Uttarakhand';
          setLocationLabel(`${dist}, ${st}`);
        }
      },
      () => {}
    );
    return unsub;
  }, []);

  function handleQuickSearch(e: React.FormEvent) {
    e.preventDefault();
    const q = searchQuery.trim().toLowerCase();
    if (!q) return;
    if (q.startsWith('job') || q.includes('booking')) {
      router.push('/dashboard/jobs');
    } else if (q.startsWith('wrk') || q.includes('worker')) {
      router.push('/dashboard/workers');
    } else if (q.startsWith('pay_') || q.startsWith('order_') || q.includes('payment')) {
      router.push('/dashboard/payments');
    } else if (q.includes('payout') || q.includes('withdraw') || q.includes('upi')) {
      router.push('/dashboard/payouts');
    } else if (q.includes('refund')) {
      router.push('/dashboard/refunds');
    } else if (q.includes('cat')) {
      router.push('/dashboard/categories');
    } else {
      router.push('/dashboard/users');
    }
    setSearchQuery('');
  }

  return (
    <header className="h-14 bg-gray-900 border-b border-gray-800 flex items-center justify-between px-6 flex-shrink-0">
      {/* Search */}
      <form onSubmit={handleQuickSearch} className="flex items-center gap-3 flex-1 max-w-md">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-500" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Jump to JOB-, WRK-, pay_, payout, users..."
            className="w-full bg-gray-800 border border-gray-700 rounded-lg pl-9 pr-4 py-2 text-sm text-white placeholder-gray-500 focus:outline-none focus:border-blue-500 transition-colors"
          />
        </div>
      </form>

      {/* Right side */}
      <div className="flex items-center gap-3">
        {/* Location indicator */}
        <Link
          href="/dashboard/settings"
          className="flex items-center gap-1.5 text-xs text-gray-400 bg-gray-800 hover:bg-gray-700 px-3 py-1.5 rounded-lg transition-colors"
        >
          <MapPin className="w-3.5 h-3.5 text-blue-400" />
          <span>{locationLabel}</span>
        </Link>

        {/* Live indicator */}
        <div className="flex items-center gap-1.5 text-xs text-green-400">
          <span className="w-2 h-2 bg-green-400 rounded-full animate-pulse" />
          Live
        </div>

        {/* Notifications */}
        <Link href="/dashboard/notifications" className="relative p-2 text-gray-400 hover:text-white hover:bg-gray-800 rounded-lg transition-colors">
          <Bell className="w-4.5 h-4.5" />
          <span className="absolute top-1.5 right-1.5 w-1.5 h-1.5 bg-red-500 rounded-full" />
        </Link>

        {/* Logout */}
        <button
          onClick={logout}
          className="flex items-center gap-1.5 text-xs text-gray-400 hover:text-red-400 hover:bg-gray-800 px-3 py-2 rounded-lg transition-colors"
        >
          <LogOut className="w-4 h-4" />
          Logout
        </button>
      </div>
    </header>
  );
}

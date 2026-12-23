'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { collection, limit, onSnapshot, orderBy, query, where } from 'firebase/firestore';
import { Briefcase, Clock, IndianRupee, Loader2, MapPin, Plus, ArrowRight, Star } from 'lucide-react';
import { db } from '@/lib/firebase';
import { useAuth } from '@/components/providers/AuthProvider';
import { useLang } from '@/components/providers/LanguageProvider';
import { formatScheduleLabel } from '@/lib/categories-client';

interface MyJob {
  id: string;
  jobNumber?: string;
  category?: string;
  description?: string;
  status: string;
  address?: string;
  totalAmount?: number;
  estimatedHours?: number;
  scheduleType?: string;
  scheduledDate?: string | null;
  scheduledTime?: string | null;
  customerRating?: number | null;
  workerRating?: number | null;
  createdAt?: any;
}

const ACTIVE_STATUSES = [
  'PAYMENT_PENDING',
  'FINDING_WORKERS',
  'SEARCHING',
  'WORKER_ASSIGNED',
  'FULLY_ASSIGNED',
  'WORKER_ARRIVING',
  'WORKER_ARRIVED',
  'OTP_VERIFIED',
  'IN_PROGRESS',
  'NEEDS_RESOLUTION',
];

function getMs(val: any): number {
  if (!val) return 0;
  if (typeof val?.toMillis === 'function') return val.toMillis();
  if (typeof val?.seconds === 'number') return val.seconds * 1000;
  return Date.parse(String(val)) || 0;
}

export default function MyJobsPage() {
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();
  const { lang, t } = useLang();
  const [jobs, setJobs] = useState<MyJob[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<'active' | 'history'>('active');

  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      router.replace('/login?redirect=/my-jobs');
      return;
    }

    const q = query(
      collection(db, 'jobs'),
      where('customerId', '==', user.uid),
      orderBy('createdAt', 'desc'),
      limit(50)
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as any) } as MyJob));
        list.sort((a, b) => getMs(b.createdAt) - getMs(a.createdAt));
        setJobs(list);
        setLoading(false);
      },
      () => setLoading(false)
    );
    return () => unsub();
  }, [user, authLoading, router]);

  if (authLoading || loading) {
    return (
      <div className="min-h-[80vh] flex items-center justify-center bg-gray-50">
        <Loader2 className="w-8 h-8 animate-spin text-blue-600" />
      </div>
    );
  }

  const activeJobs = jobs.filter((j) => ACTIVE_STATUSES.includes(j.status));
  const historyJobs = jobs.filter((j) => !ACTIVE_STATUSES.includes(j.status));
  const shown = tab === 'active' ? activeJobs : historyJobs;

  return (
    <div className="min-h-screen bg-gray-50 pt-20 pb-28 px-4 sm:px-6 lg:px-8">
      <div className="max-w-2xl mx-auto space-y-5">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold text-gray-900 font-plus-jakarta">
              {t('My Bookings', 'मेरी बुकिंग')}
            </h1>
            <p className="text-sm text-gray-500 mt-0.5">
              {t('Track live OTPs, workers & past bookings', 'लाइव OTP, कामगार और पुरानी बुकिंग देखें')}
            </p>
          </div>
          <Link
            href="/post-job"
            className="inline-flex items-center gap-1.5 px-4 py-2.5 bg-blue-600 hover:bg-blue-700 text-white text-xs sm:text-sm font-semibold rounded-xl shadow-sm"
          >
            <Plus className="w-4 h-4" /> {t('Post Job', 'जॉब पोस्ट करें')}
          </Link>
        </div>

        <div className="flex gap-2 bg-white p-1.5 rounded-2xl border border-gray-200">
          <button
            onClick={() => setTab('active')}
            className={`flex-1 py-2 text-sm font-semibold rounded-xl transition-colors ${
              tab === 'active' ? 'bg-blue-600 text-white' : 'text-gray-600 hover:bg-gray-50'
            }`}
          >
            {t('Active', 'चालू')} ({activeJobs.length})
          </button>
          <button
            onClick={() => setTab('history')}
            className={`flex-1 py-2 text-sm font-semibold rounded-xl transition-colors ${
              tab === 'history' ? 'bg-blue-600 text-white' : 'text-gray-600 hover:bg-gray-50'
            }`}
          >
            {t('History', 'पुरानी')} ({historyJobs.length})
          </button>
        </div>

        {shown.length === 0 ? (
          <div className="bg-white rounded-3xl border border-gray-100 p-10 text-center">
            <Briefcase className="w-10 h-10 text-gray-300 mx-auto mb-3" />
            <p className="font-semibold text-gray-900">
              {tab === 'active'
                ? t('No active bookings', 'कोई चालू बुकिंग नहीं है')
                : t('No past bookings', 'कोई पुरानी बुकिंग नहीं है')}
            </p>
            <p className="text-sm text-gray-500 mt-1 mb-5">
              {t(
                'Book a verified worker or post a request in under a minute.',
                'कुछ ही सेकंड में कामगार बुक करें या जॉब पोस्ट करें।'
              )}
            </p>
            <Link
              href="/post-job"
              className="inline-flex items-center gap-2 px-5 py-2.5 bg-blue-600 text-white text-sm font-semibold rounded-xl"
            >
              <Plus className="w-4 h-4" /> {t('Post a Job', 'जॉब पोस्ट करें')}
            </Link>
          </div>
        ) : (
          <div className="space-y-3">
            {shown.map((job) => (
              <Link
                key={job.id}
                href={`/jobs/${job.id}`}
                className="block bg-white rounded-2xl border border-gray-200 p-4 hover:border-blue-300 hover:shadow-sm transition-all"
              >
                <div className="flex items-start justify-between gap-2 mb-2">
                  <div>
                    <span className="text-xs font-mono text-gray-400">{job.jobNumber || job.id.slice(0, 8)}</span>
                    <h3 className="font-bold text-gray-900">{job.category || 'Service Job'}</h3>
                    <span
                      className={`inline-block mt-1 text-[11px] font-semibold px-2 py-0.5 rounded-full ${
                        job.scheduleType === 'SCHEDULED'
                          ? 'bg-indigo-50 text-indigo-700'
                          : 'bg-emerald-50 text-emerald-700'
                      }`}
                    >
                      {formatScheduleLabel(job, lang)}
                    </span>
                  </div>
                  <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-blue-50 text-blue-700">
                    {job.status.replace(/_/g, ' ')}
                  </span>
                </div>
                {job.description && (
                  <p className="text-sm text-gray-600 line-clamp-2 mb-3">{job.description}</p>
                )}
                <div className="flex items-center justify-between text-xs text-gray-500 pt-2 border-t border-gray-100">
                  <div className="flex items-center gap-3">
                    <span className="flex items-center gap-1 font-semibold text-gray-900">
                      <IndianRupee className="w-3.5 h-3.5" /> {job.totalAmount || 0}
                    </span>
                    <span className="flex items-center gap-1">
                      <Clock className="w-3.5 h-3.5" /> {job.estimatedHours || 1}h
                    </span>
                    {job.address && (
                      <span className="hidden sm:flex items-center gap-1 max-w-[200px] truncate">
                        <MapPin className="w-3.5 h-3.5 shrink-0" /> {job.address}
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    {job.status === 'COMPLETED' && !job.customerRating && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 border border-amber-200 font-semibold">
                        <Star className="w-3 h-3 fill-amber-400 text-amber-500" /> Rate Worker / रेटिंग दें
                      </span>
                    )}
                    {job.status === 'COMPLETED' && !!job.customerRating && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 font-semibold">
                        <Star className="w-3 h-3 fill-emerald-500 text-emerald-600" /> {job.customerRating}/5 Rated
                      </span>
                    )}
                    <span className="text-blue-600 font-semibold inline-flex items-center gap-1">
                      Track <ArrowRight className="w-3.5 h-3.5" />
                    </span>
                  </div>
                </div>
              </Link>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

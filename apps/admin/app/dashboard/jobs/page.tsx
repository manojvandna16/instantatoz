'use client';

import { useEffect, useState } from 'react';
import { collection, doc, getDoc, limit, onSnapshot, orderBy, query } from 'firebase/firestore';
import { getFirebaseDb } from '@/lib/firebase';
import { Search, Eye, MapPin, X, RotateCcw, CheckCircle2, Ban } from 'lucide-react';
import type { Job } from '@/types';
import { clsx } from 'clsx';
import { formatDate } from '@/lib/date-utils';
import { getJobScheduleDisplay } from '@/lib/job-schedule';
import NearbyDispatchPanel from '@/components/jobs/NearbyDispatchPanel';
import LoadMoreBar from '@/components/common/LoadMoreBar';

function getMillis(val: any): number {
  if (!val) return 0;
  if (typeof val?.toMillis === 'function') return val.toMillis();
  if (typeof val?.seconds === 'number') return val.seconds * 1000;
  const parsed = Date.parse(String(val));
  return Number.isNaN(parsed) ? 0 : parsed;
}

const JOB_STATUS_STYLES: Record<string, string> = {
  PENDING: 'bg-gray-500/20 text-gray-400',
  PAYMENT_PENDING: 'bg-gray-500/20 text-gray-400',
  SEARCHING: 'bg-amber-500/20 text-amber-400',
  FINDING_WORKERS: 'bg-amber-500/20 text-amber-400',
  ACCEPTED: 'bg-blue-500/20 text-blue-400',
  WORKER_ASSIGNED: 'bg-blue-500/20 text-blue-400',
  FULLY_ASSIGNED: 'bg-blue-500/20 text-blue-400',
  WORKER_ARRIVING: 'bg-blue-600/20 text-blue-300',
  WORKER_ARRIVED: 'bg-purple-500/20 text-purple-400',
  OTP_VERIFIED: 'bg-purple-600/20 text-purple-300',
  IN_PROGRESS: 'bg-indigo-500/20 text-indigo-400',
  COMPLETED: 'bg-green-500/20 text-green-400',
  CANCELLED: 'bg-red-500/20 text-red-400',
  DISPUTED: 'bg-orange-500/20 text-orange-400',
  NEEDS_RESOLUTION: 'bg-orange-500/20 text-orange-400',
  REFUNDED: 'bg-pink-500/20 text-pink-400',
};

export default function JobsPage() {
  const [jobs, setJobs] = useState<Job[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [filterStatus, setFilterStatus] = useState('ALL');
  const [filterSchedule, setFilterSchedule] = useState<'ALL' | 'INSTANT' | 'SCHEDULED'>('ALL');
  const [selectedJob, setSelectedJob] = useState<Job | null>(null);
  const [selectedPhone, setSelectedPhone] = useState<string>('—');
  const [actionLoading, setActionLoading] = useState(false);
  const [pageLimit, setPageLimit] = useState(50);

  useEffect(() => {
    const db = getFirebaseDb();
    const q = query(collection(db, 'jobs'), orderBy('createdAt', 'desc'), limit(pageLimit));
    const unsub = onSnapshot(q, snap => {
      const list = snap.docs.map(d => ({ id: d.id, ...d.data() } as Job));
      list.sort((a: any, b: any) => getMillis(b.createdAt) - getMillis(a.createdAt));
      setJobs(list);
      setLoading(false);
    }, () => setLoading(false));
    return unsub;
  }, [pageLimit]);

  useEffect(() => {
    if (!selectedJob?.id) {
      setSelectedPhone('—');
      return;
    }
    const inlinePhone = selectedJob.customerPhone || (selectedJob as any).userPhone;
    if (inlinePhone) {
      setSelectedPhone(inlinePhone);
    } else {
      setSelectedPhone('Loading...');
    }
    const db = getFirebaseDb();
    getDoc(doc(db, 'jobs', selectedJob.id, 'private', 'secrets'))
      .then((snap) => {
        const sPhone = snap.exists() ? snap.data()?.customerPhone : null;
        setSelectedPhone(sPhone || inlinePhone || '—');
      })
      .catch(() => {
        setSelectedPhone(inlinePhone || '—');
      });
  }, [selectedJob?.id, selectedJob?.customerPhone]);

  async function handleJobAction(jobId: string, action: 'CANCEL' | 'REOPEN_SEARCH' | 'COMPLETE') {
    const reason = action === 'CANCEL' ? prompt('Enter cancellation reason for customer & audit log:') : '';
    if (action === 'CANCEL' && reason === null) return;
    setActionLoading(true);
    try {
      const res = await fetch(`/api/jobs/${jobId}/action`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, reason }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to update job');
      setSelectedJob(prev => (prev && prev.id === jobId ? { ...prev, status: data.status } : prev));
    } catch (e: any) {
      alert(e.message);
    } finally {
      setActionLoading(false);
    }
  }

  const filtered = jobs.filter(j => {
    const cName = j.customerName || j.userName || '';
    const matchSearch = !search ||
      j.id.toLowerCase().includes(search.toLowerCase()) ||
      (j.jobNumber || '').toLowerCase().includes(search.toLowerCase()) ||
      cName.toLowerCase().includes(search.toLowerCase()) ||
      j.category?.toLowerCase().includes(search.toLowerCase());
    const matchStatus = filterStatus === 'ALL' || j.status === filterStatus;
    const isSched = j.scheduleType === 'SCHEDULED';
    const matchSchedule =
      filterSchedule === 'ALL' ||
      (filterSchedule === 'SCHEDULED' && isSched) ||
      (filterSchedule === 'INSTANT' && !isSched);
    return matchSearch && matchStatus && matchSchedule;
  });

  const activeCount = jobs.filter(j => !['COMPLETED', 'CANCELLED', 'REFUNDED'].includes(j.status)).length;
  const instantCount = jobs.filter(j => j.scheduleType !== 'SCHEDULED').length;
  const scheduledCount = jobs.filter(j => j.scheduleType === 'SCHEDULED').length;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-white">Jobs</h1>
          <p className="text-sm text-gray-400 mt-0.5">
            {jobs.length} total · {activeCount} active · ⚡ {instantCount} तुरंत · 📅 {scheduledCount} कल/परसों
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs">
          {[
            { key: 'FINDING_WORKERS', label: 'FINDING WORKERS', statuses: ['SEARCHING', 'FINDING_WORKERS'] },
            { key: 'IN_PROGRESS', label: 'IN PROGRESS', statuses: ['IN_PROGRESS'] },
            { key: 'DISPUTED', label: 'DISPUTED', statuses: ['DISPUTED', 'NEEDS_RESOLUTION'] },
          ].map(item => (
            <span key={item.key} className={clsx('px-2.5 py-1 rounded-full', JOB_STATUS_STYLES[item.key])}>
              {jobs.filter(j => item.statuses.includes(j.status)).length} {item.label}
            </span>
          ))}
        </div>
      </div>

      {/* Filters */}
      <div className="bg-gray-900 border border-gray-800 rounded-xl p-4 flex flex-wrap gap-3">
        <div className="relative flex-1 min-w-48">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-500" />
          <input value={search} onChange={e => setSearch(e.target.value)}
            placeholder="Search job ID, customer, category..."
            className="w-full bg-gray-800 border border-gray-700 rounded-lg pl-9 pr-4 py-2 text-sm text-white placeholder-gray-500 focus:outline-none focus:border-blue-500" />
        </div>
        <select value={filterSchedule} onChange={e => setFilterSchedule(e.target.value as any)}
          className="bg-gray-800 border border-gray-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-blue-500">
          <option value="ALL">सभी समय (All Timing)</option>
          <option value="INSTANT">⚡ तुरंत (Instant)</option>
          <option value="SCHEDULED">📅 कल / परसों / तय समय</option>
        </select>
        <select value={filterStatus} onChange={e => setFilterStatus(e.target.value)}
          className="bg-gray-800 border border-gray-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-blue-500">
          <option value="ALL">All Status</option>
          {Object.keys(JOB_STATUS_STYLES).map(s => (
            <option key={s} value={s}>{s.replace(/_/g, ' ')}</option>
          ))}
        </select>
      </div>

      {/* Table */}
      <div className="bg-gray-900 border border-gray-800 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-gray-800">
                {['Job ID', 'Customer', 'Category', 'समय / Timing', 'Location', 'Workers', 'Hours', 'Amount', 'Status', 'Created', 'Action'].map(h => (
                  <th key={h} className="text-left px-4 py-3 text-xs font-medium text-gray-400 uppercase tracking-wider whitespace-nowrap">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-800">
              {loading ? (
                [...Array(5)].map((_, i) => (
                  <tr key={i}>
                    {[...Array(11)].map((_, j) => (
                      <td key={j} className="px-4 py-3"><div className="h-4 bg-gray-800 rounded animate-pulse" /></td>
                    ))}
                  </tr>
                ))
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={11} className="px-4 py-12 text-center text-gray-500">No jobs found.</td>
                </tr>
              ) : filtered.map(job => {
                const sched = getJobScheduleDisplay(job);
                return (
                <tr key={job.id} className="hover:bg-gray-800/30 transition-colors">
                  <td className="px-4 py-3 font-mono text-xs text-gray-400">{job.jobNumber || `${job.id.slice(0, 10)}...`}</td>
                  <td className="px-4 py-3">
                    <p className="text-white font-medium text-sm">{job.customerName || job.userName || '—'}</p>
                    <p className="text-xs text-gray-500">{job.customerPhone || job.userPhone || ''}</p>
                  </td>
                  <td className="px-4 py-3">
                    <span className="bg-blue-500/10 text-blue-400 text-xs px-2 py-0.5 rounded-full">{job.category}</span>
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap">
                    <span className={clsx('text-xs px-2.5 py-1 rounded-full font-medium', sched.badgeClass)}>
                      {sched.badgeText}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-gray-400 text-xs">
                    <div className="flex items-center gap-1">
                      <MapPin className="w-3 h-3" />
                      {job.location?.district || job.location?.city || job.address || job.location?.address || '—'}
                    </div>
                  </td>
                  <td className="px-4 py-3 text-center text-gray-300">{job.requiredWorkers ?? job.requestedWorkers ?? 1}</td>
                  <td className="px-4 py-3 text-center text-gray-300">{job.estimatedHours ?? job.expectedHours ?? 1}h</td>
                  <td className="px-4 py-3 text-gray-300 font-medium whitespace-nowrap">
                    ₹{(job.finalAmount || job.totalAmount || job.estimatedAmount || 0).toLocaleString('en-IN')}
                  </td>
                  <td className="px-4 py-3">
                    <span className={clsx('text-xs px-2 py-1 rounded-full font-medium whitespace-nowrap', JOB_STATUS_STYLES[job.status] || 'bg-gray-500/20 text-gray-400')}>
                      {job.status?.replace(/_/g, ' ')}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-xs text-gray-500 whitespace-nowrap">
                    {formatDate(job.createdAt, false)}
                  </td>
                  <td className="px-4 py-3">
                    <button
                      onClick={() => setSelectedJob(job)}
                      title="View Job Details"
                      className="p-1.5 text-gray-400 hover:text-white hover:bg-gray-700 rounded-lg transition-colors"
                    >
                      <Eye className="w-3.5 h-3.5" />
                    </button>
                  </td>
                </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <LoadMoreBar
          shownCount={filtered.length}
          loadedCount={jobs.length}
          pageLimit={pageLimit}
          onLoadMore={() => setPageLimit((l) => l + 50)}
          label="jobs"
        />
      </div>

      {selectedJob && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4" onClick={() => setSelectedJob(null)}>
          <div className="w-full max-w-2xl max-h-[90vh] overflow-y-auto bg-gray-900 border border-gray-800 rounded-2xl p-6 space-y-4" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between border-b border-gray-800 pb-3">
              <div>
                <h2 className="text-lg font-bold text-white">{selectedJob.jobNumber || selectedJob.id}</h2>
                <p className="text-xs text-gray-400 font-mono">{selectedJob.id}</p>
              </div>
              <button onClick={() => setSelectedJob(null)} className="text-gray-400 hover:text-white">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-3 text-sm">
              <div><span className="text-xs text-gray-500 block">Customer</span><span className="text-white">{selectedJob.customerName || selectedJob.userName || '—'}</span></div>
              <div><span className="text-xs text-gray-500 block">Customer Phone</span><span className="text-gray-300 font-mono">{selectedPhone}</span></div>
              <div><span className="text-xs text-gray-500 block">Category</span><span className="text-blue-400">{selectedJob.category}</span></div>
              <div><span className="text-xs text-gray-500 block">Status</span><span className="text-white">{selectedJob.status?.replace(/_/g, ' ')}</span></div>
              <div><span className="text-xs text-gray-500 block">Amount</span><span className="text-white font-semibold">₹{(selectedJob.finalAmount || selectedJob.totalAmount || selectedJob.estimatedAmount || 0).toLocaleString('en-IN')}</span></div>
              <div className="col-span-2">
                <span className="text-xs text-gray-500 block mb-1">कब चाहिए (Booking Timing)</span>
                <span className={clsx('inline-block text-xs px-2.5 py-1 rounded-full font-medium', getJobScheduleDisplay(selectedJob).badgeClass)}>
                  {getJobScheduleDisplay(selectedJob).detailText}
                </span>
              </div>
              {selectedJob.description && (
                <div className="col-span-2"><span className="text-xs text-gray-500 block">Work Details (काम का विवरण)</span><span className="text-gray-200">{selectedJob.description}</span></div>
              )}
              <div className="col-span-2"><span className="text-xs text-gray-500 block">Address</span><span className="text-gray-300">{selectedJob.address || selectedJob.location?.address || selectedJob.location?.district || '—'}</span></div>
            </div>
            <NearbyDispatchPanel
              job={selectedJob}
              onJobUpdated={(patch) => setSelectedJob((prev) => (prev ? { ...prev, ...patch } : prev))}
            />
            {!['COMPLETED', 'CANCELLED', 'REFUNDED'].includes(selectedJob.status) && (
              <div className="pt-3 border-t border-gray-800 flex flex-wrap gap-2">
                {selectedJob.status !== 'FINDING_WORKERS' && (
                  <button
                    disabled={actionLoading}
                    onClick={() => handleJobAction(selectedJob.id, 'REOPEN_SEARCH')}
                    className="flex-1 flex items-center justify-center gap-1.5 bg-amber-600/20 hover:bg-amber-600/30 border border-amber-600/40 text-amber-300 text-xs font-medium py-2 px-3 rounded-lg disabled:opacity-50"
                  >
                    <RotateCcw className="w-3.5 h-3.5" /> Re-open Search
                  </button>
                )}
                {selectedJob.status === 'IN_PROGRESS' && (
                  <button
                    disabled={actionLoading}
                    onClick={() => handleJobAction(selectedJob.id, 'COMPLETE')}
                    className="flex-1 flex items-center justify-center gap-1.5 bg-green-600 hover:bg-green-700 text-white text-xs font-medium py-2 px-3 rounded-lg disabled:opacity-50"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" /> Force Complete
                  </button>
                )}
                <button
                  disabled={actionLoading}
                  onClick={() => handleJobAction(selectedJob.id, 'CANCEL')}
                  className="flex-1 flex items-center justify-center gap-1.5 bg-red-600/20 hover:bg-red-600/30 border border-red-600/40 text-red-400 text-xs font-medium py-2 px-3 rounded-lg disabled:opacity-50"
                >
                  <Ban className="w-3.5 h-3.5" /> Cancel Job
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

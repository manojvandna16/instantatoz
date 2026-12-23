'use client';

import { useEffect, useState } from 'react';
import { collection, doc, getDoc, limit, onSnapshot, orderBy, query, where } from 'firebase/firestore';
import { getFirebaseDb } from '@/lib/firebase';
import { Zap, MapPin, Clock, RefreshCw, X, Briefcase } from 'lucide-react';
import { formatDate } from '@/lib/date-utils';
import { getJobScheduleDisplay } from '@/lib/job-schedule';
import NearbyDispatchPanel from '@/components/jobs/NearbyDispatchPanel';

const JOB_STATUS_STYLES: Record<string, string> = {
  PAYMENT_PENDING: 'bg-gray-500/20 text-gray-300',
  SEARCHING: 'bg-amber-500/20 text-amber-400',
  FINDING_WORKERS: 'bg-amber-500/20 text-amber-400',
  BROADCASTING: 'bg-amber-500/20 text-amber-400',
  ACCEPTED: 'bg-blue-500/20 text-blue-400',
  WORKER_ASSIGNED: 'bg-blue-500/20 text-blue-400',
  FULLY_ASSIGNED: 'bg-cyan-500/20 text-cyan-400',
  WORKER_ARRIVING: 'bg-blue-600/20 text-blue-300',
  WORKER_ARRIVED: 'bg-purple-500/20 text-purple-400',
  OTP_VERIFIED: 'bg-purple-600/20 text-purple-300',
  IN_PROGRESS: 'bg-indigo-500/20 text-indigo-400',
  NEEDS_RESOLUTION: 'bg-orange-500/20 text-orange-400',
};

interface LiveJob {
  id: string;
  jobNumber?: string;
  customerName?: string;
  userName?: string;
  customerPhone?: string;
  userPhone?: string;
  category: string;
  description?: string;
  status: string;
  scheduleType?: string;
  scheduledDate?: string | null;
  scheduledTime?: string | null;
  scheduleLabel?: string | null;
  address?: string;
  location?: { district?: string; tehsil?: string; city?: string; state?: string; address?: string };
  requiredWorkers?: number;
  requestedWorkers?: number;
  estimatedHours?: number;
  expectedHours?: number;
  totalAmount?: number;
  estimatedAmount?: number;
  finalAmount?: number;
  createdAt: any;
  acceptedAt?: any;
  startedAt?: any;
  workerIdAssigned?: string;
  assignedWorkerIds?: string[];
  assignedWorkers?: string[];
}

function getMillis(val: any): number {
  if (!val) return 0;
  if (typeof val?.toMillis === 'function') return val.toMillis();
  if (typeof val?.seconds === 'number') return val.seconds * 1000;
  const parsed = Date.parse(String(val));
  return Number.isNaN(parsed) ? 0 : parsed;
}

export default function LiveJobsPage() {
  const [jobs, setJobs] = useState<LiveJob[]>([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<LiveJob | null>(null);
  const [selectedPhone, setSelectedPhone] = useState<string>('—');

  useEffect(() => {
    const db = getFirebaseDb();
    const activeStatuses = Object.keys(JOB_STATUS_STYLES);
    const q = query(
      collection(db, 'jobs'),
      where('status', 'in', activeStatuses),
      orderBy('createdAt', 'desc'),
      limit(50)
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list = snap.docs.map((d) => ({ id: d.id, ...d.data() } as LiveJob));
        list.sort((a, b) => getMillis(b.createdAt) - getMillis(a.createdAt));
        setJobs(list);
        setLoading(false);
      },
      () => setLoading(false)
    );
    return unsub;
  }, []);

  useEffect(() => {
    if (!selected?.id) {
      setSelectedPhone('—');
      return;
    }
    const inlinePhone = selected.customerPhone || selected.userPhone;
    setSelectedPhone(inlinePhone || 'Loading...');
    const db = getFirebaseDb();
    getDoc(doc(db, 'jobs', selected.id, 'private', 'secrets'))
      .then((snap) => {
        const sPhone = snap.exists() ? snap.data()?.customerPhone : null;
        setSelectedPhone(sPhone || inlinePhone || '—');
      })
      .catch(() => setSelectedPhone(inlinePhone || '—'));
  }, [selected?.id, selected?.customerPhone, selected?.userPhone]);

  const getCustomerName = (j: LiveJob) => j.customerName || j.userName || 'Customer';
  const getCustomerPhone = (j: LiveJob) => j.customerPhone || j.userPhone || '—';
  const getWorkersNeeded = (j: LiveJob) => j.requiredWorkers ?? j.requestedWorkers ?? 1;
  const getHours = (j: LiveJob) => j.estimatedHours ?? j.expectedHours ?? 1;
  const getAmount = (j: LiveJob) => j.finalAmount ?? j.totalAmount ?? j.estimatedAmount ?? 0;
  const getAssignedWorkers = (j: LiveJob) =>
    j.assignedWorkerIds?.length
      ? j.assignedWorkerIds
      : j.assignedWorkers?.length
      ? j.assignedWorkers
      : j.workerIdAssigned
      ? [j.workerIdAssigned]
      : [];

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold text-white">Live Jobs</h1>
          <p className="text-sm text-gray-400 mt-0.5">
            {jobs.length} active job{jobs.length !== 1 ? 's' : ''} right now
          </p>
        </div>
        <div className="flex items-center gap-2 text-xs text-gray-500">
          <RefreshCw className="w-3.5 h-3.5 animate-spin text-green-400" style={{ animationDuration: '3s' }} />
          <span className="text-green-400">Live</span>
        </div>
      </div>

      {/* Status summary */}
      <div className="flex flex-wrap gap-2">
        {Object.entries(JOB_STATUS_STYLES).map(([status, style]) => {
          const count = jobs.filter((j) => j.status === status).length;
          if (!count) return null;
          return (
            <span key={status} className={`text-xs px-3 py-1.5 rounded-full font-medium ${style}`}>
              {count} {status.replace(/_/g, ' ')}
            </span>
          );
        })}
      </div>

      {loading ? (
        <div className="bg-gray-900 border border-gray-800 rounded-xl p-12 flex items-center justify-center">
          <div className="w-6 h-6 border-2 border-blue-500 border-t-transparent rounded-full animate-spin" />
          <span className="ml-3 text-gray-400 text-sm">Loading live jobs...</span>
        </div>
      ) : jobs.length === 0 ? (
        <div className="bg-gray-900 border border-gray-800 rounded-xl p-16 text-center">
          <Zap className="w-12 h-12 text-gray-700 mx-auto mb-4" />
          <p className="text-white font-semibold">No Active Jobs</p>
          <p className="text-gray-500 text-sm mt-1">All jobs are completed or there are no active jobs right now.</p>
        </div>
      ) : (
        <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
          {jobs.map((job) => (
            <div
              key={job.id}
              className="bg-gray-900 border border-gray-800 hover:border-gray-700 rounded-xl p-4 transition-colors cursor-pointer"
              onClick={() => setSelected(job)}
            >
              <div className="flex items-center justify-between gap-2 mb-3">
                <span className={`text-xs px-2.5 py-1 rounded-full font-medium ${JOB_STATUS_STYLES[job.status] || 'bg-gray-500/20 text-gray-400'}`}>
                  {job.status.replace(/_/g, ' ')}
                </span>
                <span className={`text-[11px] px-2 py-0.5 rounded-full font-medium ${getJobScheduleDisplay(job).badgeClass}`}>
                  {getJobScheduleDisplay(job).badgeText}
                </span>
              </div>

              <div className="mb-3">
                <p className="text-white font-semibold text-sm">{getCustomerName(job)}</p>
                <p className="text-gray-500 text-xs">{job.jobNumber || getCustomerPhone(job)}</p>
              </div>

              <div className="flex items-center gap-1 text-xs text-gray-400 mb-2">
                <Briefcase className="w-3 h-3" />
                <span className="bg-blue-500/10 text-blue-400 px-1.5 py-0.5 rounded text-xs">{job.category}</span>
                <span>·</span>
                <span>
                  {getWorkersNeeded(job)} worker{getWorkersNeeded(job) > 1 ? 's' : ''}
                </span>
                <span>·</span>
                <span>{getHours(job)}h</span>
              </div>

              <div className="flex items-center gap-1 text-xs text-gray-500 mb-3 truncate">
                <MapPin className="w-3 h-3 shrink-0" />
                <span className="truncate">
                  {job.location?.district || job.location?.tehsil || job.location?.city || job.location?.address || job.address || 'Location not specified'}
                </span>
              </div>

              <div className="flex items-center justify-between">
                <span className="text-white font-semibold text-sm">₹{getAmount(job).toLocaleString('en-IN')}</span>
                <div className="flex items-center gap-1 text-xs text-gray-500">
                  <Clock className="w-3 h-3" />
                  <span>{formatDate(job.createdAt, false)}</span>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Detail Drawer */}
      {selected && (
        <div className="fixed inset-0 z-50 flex">
          <div className="flex-1 bg-black/50" onClick={() => setSelected(null)} />
          <div className="w-full max-w-md bg-gray-950 border-l border-gray-800 overflow-y-auto">
            <div className="p-6">
              <div className="flex items-center justify-between mb-6">
                <h2 className="text-lg font-bold text-white">Job Details</h2>
                <button onClick={() => setSelected(null)} className="text-gray-400 hover:text-white">
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium mb-5 ${JOB_STATUS_STYLES[selected.status] || 'bg-gray-500/20 text-gray-400'}`}>
                <span className="w-1.5 h-1.5 bg-current rounded-full animate-pulse" />
                {selected.status.replace(/_/g, ' ')}
              </div>

              <InfoSection title="Customer">
                <InfoRow label="Name" value={getCustomerName(selected)} />
                <InfoRow label="Phone" value={selectedPhone} />
              </InfoSection>

              <InfoSection title="Job Info">
                <InfoRow label="Job ID" value={selected.jobNumber || selected.id} mono />
                <InfoRow label="Category" value={selected.category} />
                <InfoRow label="कब चाहिए" value={getJobScheduleDisplay(selected).detailText} />
                {selected.description && <InfoRow label="Work Detail" value={selected.description} />}
                <InfoRow label="Workers Needed" value={String(getWorkersNeeded(selected))} />
                <InfoRow label="Expected Hours" value={`${getHours(selected)}h`} />
                <InfoRow label="Amount" value={`₹${getAmount(selected).toLocaleString('en-IN')}`} />
              </InfoSection>

              <InfoSection title="Location">
                <InfoRow label="District" value={selected.location?.district || '—'} />
                <InfoRow label="Block / Tehsil" value={selected.location?.tehsil || selected.location?.city || '—'} />
                <InfoRow label="State" value={selected.location?.state || '—'} />
                {(selected.location?.address || selected.address) && (
                  <InfoRow label="Address" value={selected.location?.address || selected.address || ''} />
                )}
              </InfoSection>

              <InfoSection title="Timeline">
                <InfoRow label="Created" value={formatDate(selected.createdAt)} />
                {selected.acceptedAt && <InfoRow label="Accepted" value={formatDate(selected.acceptedAt)} />}
                {selected.startedAt && <InfoRow label="Started" value={formatDate(selected.startedAt)} />}
              </InfoSection>

              {getAssignedWorkers(selected).length > 0 && (
                <InfoSection title="Assigned Workers">
                  {getAssignedWorkers(selected).map((wId, i) => (
                    <InfoRow key={i} label={`Worker ${i + 1}`} value={wId} mono />
                  ))}
                </InfoSection>
              )}

              <NearbyDispatchPanel
                job={selected}
                onJobUpdated={(patch) => setSelected((prev) => (prev ? { ...prev, ...patch } : prev))}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function InfoSection({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="mb-4">
      <p className="text-xs text-gray-500 uppercase tracking-wider font-semibold mb-2">{title}</p>
      <div className="bg-gray-900 border border-gray-800 rounded-xl divide-y divide-gray-800">{children}</div>
    </div>
  );
}

function InfoRow({ label, value, mono = false }: { label: string; value: string; mono?: boolean }) {
  return (
    <div className="flex items-center justify-between px-4 py-2.5 text-sm">
      <span className="text-gray-500">{label}</span>
      <span className={`${mono ? 'font-mono text-xs' : ''} text-white text-right max-w-[60%] break-all`}>{value}</span>
    </div>
  );
}

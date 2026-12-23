'use client';

import { useEffect, useState, useCallback } from 'react';
import { MapPin, Radio, UserPlus, ExternalLink, RefreshCw, Loader2, CheckCircle2 } from 'lucide-react';
import { buildGoogleMapsLink, parseLatLng } from '@/lib/geo-client';

interface NearbyCandidate {
  id: string;
  name: string;
  phone?: string;
  workerNumber?: string;
  category?: string;
  isOnline: boolean;
  status: string;
  rating: number;
  distanceKm: number | null;
  etaMinutes: number | null;
  hasGps: boolean;
  gpsFresh: boolean;
  gpsAgeMinutes: number | null;
  district?: string;
  alreadyAssigned: boolean;
}

interface NearbyDispatchPanelProps {
  job: any;
  onJobUpdated?: (patch: Record<string, any>) => void;
}

export default function NearbyDispatchPanel({ job, onJobUpdated }: NearbyDispatchPanelProps) {
  const [loading, setLoading] = useState(false);
  const [busyWorkerId, setBusyWorkerId] = useState<string | null>(null);
  const [expanding, setExpanding] = useState(false);
  const [workers, setWorkers] = useState<NearbyCandidate[]>([]);
  const [primaryKm, setPrimaryKm] = useState(1);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const jobCoords = parseLatLng(job?.location || job);
  const canDispatch = !['COMPLETED', 'CANCELLED', 'REFUNDED'].includes(job?.status);

  const loadNearby = useCallback(async () => {
    if (!job?.id) return;
    setLoading(true);
    setError('');
    try {
      const res = await fetch(`/api/jobs/${job.id}/nearby-workers`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to load nearby workers');
      setWorkers(data.workers || []);
      if (data.primaryRadiusKm) setPrimaryKm(data.primaryRadiusKm);
    } catch (e: any) {
      setError(e.message || 'Could not load nearby workers');
    } finally {
      setLoading(false);
    }
  }, [job?.id]);

  useEffect(() => {
    setMessage('');
    setError('');
    loadNearby();
  }, [loadNearby]);

  const handleAssign = async (worker: NearbyCandidate) => {
    if (!confirm(`Assign ${worker.name} (${worker.distanceKm !== null ? `${worker.distanceKm} km` : 'local'}) to this job?`)) {
      return;
    }
    setBusyWorkerId(worker.id);
    setError('');
    setMessage('');
    try {
      const res = await fetch(`/api/jobs/${job.id}/action`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'ASSIGN_WORKER', workerId: worker.id }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to assign worker');
      setMessage(`✅ ${worker.name} assigned & notified!`);
      onJobUpdated?.({ status: data.status, workerName: worker.name });
      await loadNearby();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusyWorkerId(null);
    }
  };

  const handleExpandAlert = async () => {
    setExpanding(true);
    setError('');
    setMessage('');
    try {
      const res = await fetch(`/api/jobs/${job.id}/action`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'EXPAND_ALERT' }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to broadcast alert');
      setMessage(`📢 Re-alert sent to ${data.notifiedCount ?? 0} matching worker(s)!`);
      onJobUpdated?.({ dispatchWave: 2 });
    } catch (e: any) {
      setError(e.message);
    } finally {
      setExpanding(false);
    }
  };

  return (
    <div className="bg-gray-900/90 border border-gray-800 rounded-xl p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Radio className="w-4 h-4 text-emerald-400" />
          <span className="text-xs font-semibold text-white">GPS &amp; Nearby Worker Dispatch</span>
          <span className="text-[11px] px-2 py-0.5 rounded-full bg-blue-500/15 text-blue-300 border border-blue-500/20">
            {Number(job?.dispatchWave) === 1 ? `Wave 1 (${primaryKm} km)` : job?.dispatchWave ? `Wave ${job.dispatchWave} (Expanded)` : `Primary ${primaryKm} km`}
          </span>
        </div>
        <div className="flex items-center gap-2">
          {jobCoords && (
            <a
              href={buildGoogleMapsLink(jobCoords.lat, jobCoords.lng)}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-[11px] bg-emerald-600/20 hover:bg-emerald-600/30 border border-emerald-600/40 text-emerald-300 px-2.5 py-1 rounded-lg"
            >
              <MapPin className="w-3 h-3" /> Maps <ExternalLink className="w-2.5 h-2.5" />
            </a>
          )}
          <button
            type="button"
            onClick={loadNearby}
            disabled={loading}
            className="inline-flex items-center gap-1 text-[11px] bg-gray-800 hover:bg-gray-700 text-gray-300 px-2.5 py-1 rounded-lg disabled:opacity-50"
          >
            <RefreshCw className={`w-3 h-3 ${loading ? 'animate-spin' : ''}`} /> Refresh
          </button>
        </div>
      </div>

      {!jobCoords && (
        <p className="text-[11px] text-amber-300 bg-amber-500/10 border border-amber-500/20 rounded-lg px-2.5 py-1.5">
          Customer GPS coordinates missing — showing district-matched workers instead.
        </p>
      )}

      {message && (
        <p className="text-xs text-emerald-300 bg-emerald-500/10 border border-emerald-500/20 rounded-lg px-2.5 py-1.5 flex items-center gap-1.5">
          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" /> {message}
        </p>
      )}
      {error && (
        <p className="text-xs text-red-300 bg-red-500/10 border border-red-500/20 rounded-lg px-2.5 py-1.5">
          {error}
        </p>
      )}

      {canDispatch && (
        <button
          type="button"
          onClick={handleExpandAlert}
          disabled={expanding}
          className="w-full py-2 px-3 bg-blue-600/20 hover:bg-blue-600/30 border border-blue-500/30 text-blue-300 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 disabled:opacity-50"
        >
          {expanding ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Radio className="w-3.5 h-3.5" />}
          {expanding ? 'Broadcasting Re-Alert...' : '📢 Expand & Re-Alert All Matching Workers (5 km + District)'}
        </button>
      )}

      {loading ? (
        <div className="py-4 text-center text-xs text-gray-400">Checking live nearby workers...</div>
      ) : workers.length === 0 ? (
        <div className="py-3 text-center text-xs text-gray-500">
          No matching workers found in this category/area right now.
        </div>
      ) : (
        <div className="space-y-2 max-h-52 overflow-y-auto pr-1">
          {workers.map((w) => (
            <div
              key={w.id}
              className="bg-gray-800/70 border border-gray-700/60 rounded-lg px-3 py-2 flex items-center justify-between gap-2"
            >
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-xs font-semibold text-white truncate">{w.name}</span>
                  <span
                    className={`text-[10px] px-1.5 py-0.5 rounded-full font-medium ${
                      w.status === 'BUSY'
                        ? 'bg-blue-500/20 text-blue-300'
                        : w.isOnline
                          ? 'bg-green-500/20 text-green-400'
                          : 'bg-gray-600/30 text-gray-400'
                    }`}
                  >
                    {w.status === 'BUSY' ? 'BUSY' : w.isOnline ? 'ONLINE' : 'OFFLINE'}
                  </span>
                  {w.distanceKm !== null && (
                    <span
                      className={`text-[10px] px-1.5 py-0.5 rounded-full font-semibold ${
                        w.distanceKm <= primaryKm
                          ? 'bg-emerald-500/20 text-emerald-300'
                          : 'bg-sky-500/20 text-sky-300'
                      }`}
                    >
                      📍 {w.distanceKm} km{w.etaMinutes ? ` · ~${w.etaMinutes}m` : ''}
                    </span>
                  )}
                </div>
                <p className="text-[11px] text-gray-400 truncate mt-0.5">
                  {w.workerNumber || w.phone}
                  {w.gpsAgeMinutes !== null ? ` · GPS ${w.gpsAgeMinutes}m ago` : w.hasGps ? ' · GPS Live' : ' · District match'}
                  {w.rating > 0 ? ` · ⭐ ${w.rating.toFixed(1)}` : ''}
                </p>
              </div>
              {canDispatch && (
                w.alreadyAssigned ? (
                  <span className="text-[10px] text-emerald-400 font-semibold shrink-0">Assigned ✓</span>
                ) : (
                  <button
                    type="button"
                    disabled={busyWorkerId === w.id || w.status === 'BUSY'}
                    onClick={() => handleAssign(w)}
                    className="px-2.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 disabled:bg-gray-700 disabled:text-gray-400 text-white rounded-lg text-[11px] font-semibold flex items-center gap-1 shrink-0"
                  >
                    {busyWorkerId === w.id ? <Loader2 className="w-3 h-3 animate-spin" /> : <UserPlus className="w-3 h-3" />}
                    Assign
                  </button>
                )
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

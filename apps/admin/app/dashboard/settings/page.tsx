'use client';

import { useState, useEffect } from 'react';
import { doc, getDoc, setDoc, onSnapshot } from 'firebase/firestore';
import { getFirebaseDb } from '@/lib/firebase';
import { Settings, Save, Percent, MapPin, Clock, Star, AlertTriangle, RefreshCw } from 'lucide-react';

export default function SettingsPage() {
  const [loading, setLoading] = useState(true);
  const [commission, setCommission] = useState('15');
  const [matchRadius, setMatchRadius] = useState('5');
  const [maxExpandRadius, setMaxExpandRadius] = useState('15');
  const [gpsThrottleMeters, setGpsThrottleMeters] = useState('75');
  const [gpsThrottleSeconds, setGpsThrottleSeconds] = useState('45');
  const [gpsStaleMinutes, setGpsStaleMinutes] = useState('30');
  const [workerResponseTime, setWorkerResponseTime] = useState('5');
  const [arrivalTimeLimit, setArrivalTimeLimit] = useState('30');
  const [minRating, setMinRating] = useState('3.5');
  const [defaultDistrict, setDefaultDistrict] = useState('Uttarkashi');
  const [defaultState, setDefaultState] = useState('Uttarakhand');
  const [saved, setSaved] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const db = getFirebaseDb();
    const unsub = onSnapshot(doc(db, 'platformConfig', 'main'), async (snap) => {
      if (snap.exists()) {
        const data = snap.data();
        if (data.commission !== undefined) setCommission(String(data.commission));
        if (data.matchRadius !== undefined) setMatchRadius(String(data.matchRadius));
        if (data.maxExpandRadius !== undefined) setMaxExpandRadius(String(data.maxExpandRadius));
        if (data.gpsThrottleMeters !== undefined) setGpsThrottleMeters(String(data.gpsThrottleMeters));
        if (data.gpsThrottleSeconds !== undefined) setGpsThrottleSeconds(String(data.gpsThrottleSeconds));
        if (data.gpsStaleMinutes !== undefined) setGpsStaleMinutes(String(data.gpsStaleMinutes));
        if (data.workerResponseTime !== undefined) setWorkerResponseTime(String(data.workerResponseTime));
        if (data.arrivalTimeLimit !== undefined) setArrivalTimeLimit(String(data.arrivalTimeLimit));
        if (data.minRating !== undefined) setMinRating(String(data.minRating));
        if (data.defaultDistrict) setDefaultDistrict(String(data.defaultDistrict));
        if (data.defaultState) setDefaultState(String(data.defaultState));
      } else {
        try {
          const commSnap = await getDoc(doc(db, 'commission_config', 'current'));
          if (commSnap.exists() && commSnap.data()?.defaultRate !== undefined) {
            setCommission(String(commSnap.data().defaultRate));
          }
        } catch {
          // ignore fallback error
        }
      }
      setLoading(false);
    });
    return unsub;
  }, []);

  const handleSave = async () => {
    setSaving(true);
    try {
      const db = getFirebaseDb();
      const commissionNum = Number(commission);
      await setDoc(doc(db, 'platformConfig', 'main'), {
        commission: commissionNum,
        matchRadius: Number(matchRadius) || 5,
        maxExpandRadius: Math.max(Number(matchRadius) || 5, Number(maxExpandRadius) || 15),
        gpsThrottleMeters: Math.max(25, Number(gpsThrottleMeters) || 75),
        gpsThrottleSeconds: Math.max(15, Number(gpsThrottleSeconds) || 45),
        gpsStaleMinutes: Math.max(5, Number(gpsStaleMinutes) || 30),
        workerResponseTime: Number(workerResponseTime) || 5,
        arrivalTimeLimit: Number(arrivalTimeLimit) || 30,
        minRating: Number(minRating) || 3.5,
        defaultDistrict: defaultDistrict.trim() || 'Uttarkashi',
        defaultState: defaultState.trim() || 'Uttarakhand',
        updatedAt: new Date().toISOString()
      }, { merge: true });

      // Keep commission_config/current synced when saved by Finance/Super Admin
      try {
        await fetch('/api/finance/commission', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            defaultRate: commissionNum,
            reason: 'Updated from Platform Settings',
          }),
        });
      } catch {
        // Non-finance admins may still save platformConfig without touching commission_config
      }
      
      setSaved(true);
      setTimeout(() => setSaved(false), 3000);
    } catch (error) {
      console.error("Error saving config:", error);
      alert("Failed to save settings. Check console for details.");
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="space-y-5 max-w-2xl">
        <div>
          <h1 className="text-xl font-bold text-white">Platform Settings</h1>
          <p className="text-sm text-gray-400 mt-0.5">Configure core platform parameters.</p>
        </div>
        <div className="bg-gray-900 border border-gray-800 rounded-xl p-12 flex items-center justify-center">
          <div className="w-6 h-6 border-2 border-blue-500 border-t-transparent rounded-full animate-spin" />
          <span className="ml-3 text-gray-400 text-sm">Loading config...</span>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5 max-w-2xl">
      <div>
        <h1 className="text-xl font-bold text-white">Platform Settings</h1>
        <p className="text-sm text-gray-400 mt-0.5">Configure core platform parameters. Changes apply to new jobs.</p>
      </div>

      <div className="bg-amber-950/30 border border-amber-800/50 rounded-xl px-4 py-3 flex items-start gap-2.5">
        <AlertTriangle className="w-4 h-4 text-amber-400 flex-shrink-0 mt-0.5" />
        <p className="text-xs text-amber-300">
          Commission changes do <strong>not</strong> affect historical jobs. Only new jobs will use updated commission rate.
        </p>
      </div>

      {/* Commission */}
      <div className="bg-gray-900 border border-gray-800 rounded-xl p-5 space-y-4">
        <h2 className="text-sm font-semibold text-white flex items-center gap-2">
          <Percent className="w-4 h-4 text-blue-400" /> Commission & Fees
        </h2>
        <div>
          <label className="block text-xs text-gray-400 mb-1.5">Platform Commission (%)</label>
          <div className="flex items-center gap-2">
            <input type="number" min="0" max="50" value={commission} onChange={e => setCommission(e.target.value)}
              className="bg-gray-800 border border-gray-700 rounded-lg px-4 py-2 text-white text-sm w-32 focus:outline-none focus:border-blue-500" />
            <span className="text-gray-400 text-sm">% of job total</span>
          </div>
          <p className="text-xs text-gray-500 mt-1">Current: Worker receives {100 - parseInt(commission || '0')}% of job amount.</p>
        </div>
      </div>

      {/* Matching & Smart GPS */}
      <div className="bg-gray-900 border border-gray-800 rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-white flex items-center gap-2">
            <MapPin className="w-4 h-4 text-green-400" /> Worker Matching &amp; Smart GPS (Live Sync)
          </h2>
          <span className="text-[11px] bg-green-500/10 text-green-400 border border-green-500/20 px-2.5 py-0.5 rounded-full">
            Live Connected to Web &amp; App
          </span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs text-gray-400 mb-1.5">Primary Matching Radius (km)</label>
            <input type="number" min="0.5" max="25" step="0.5" value={matchRadius} onChange={e => setMatchRadius(e.target.value)}
              className="bg-gray-800 border border-gray-700 rounded-lg px-4 py-2 text-white text-sm w-full focus:outline-none focus:border-blue-500" />
            <p className="text-[11px] text-gray-500 mt-1">Default 1 km hyperlocal priority.</p>
          </div>
          <div>
            <label className="block text-xs text-gray-400 mb-1.5">Auto-Expand Max Radius (km)</label>
            <input type="number" min="1" max="50" step="1" value={maxExpandRadius} onChange={e => setMaxExpandRadius(e.target.value)}
              className="bg-gray-800 border border-gray-700 rounded-lg px-4 py-2 text-white text-sm w-full focus:outline-none focus:border-blue-500" />
            <p className="text-[11px] text-gray-500 mt-1">Used when 0 online workers inside primary ring.</p>
          </div>
          <div>
            <label className="block text-xs text-gray-400 mb-1.5">Minimum Worker Rating</label>
            <input type="number" min="1" max="5" step="0.1" value={minRating} onChange={e => setMinRating(e.target.value)}
              className="bg-gray-800 border border-gray-700 rounded-lg px-4 py-2 text-white text-sm w-full focus:outline-none focus:border-blue-500" />
            <p className="text-[11px] text-gray-500 mt-1">New workers (0 ratings) remain eligible.</p>
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-3 border-t border-gray-800">
          <div>
            <label className="block text-xs text-gray-400 mb-1.5">GPS Min Move Throttle (m)</label>
            <input type="number" min="25" max="1000" step="25" value={gpsThrottleMeters} onChange={e => setGpsThrottleMeters(e.target.value)}
              className="bg-gray-800 border border-gray-700 rounded-lg px-4 py-2 text-white text-sm w-full focus:outline-none focus:border-blue-500" />
            <p className="text-[11px] text-gray-500 mt-1">Billing saver: skips stationary writes.</p>
          </div>
          <div>
            <label className="block text-xs text-gray-400 mb-1.5">GPS Min Sync Interval (sec)</label>
            <input type="number" min="15" max="600" step="5" value={gpsThrottleSeconds} onChange={e => setGpsThrottleSeconds(e.target.value)}
              className="bg-gray-800 border border-gray-700 rounded-lg px-4 py-2 text-white text-sm w-full focus:outline-none focus:border-blue-500" />
            <p className="text-[11px] text-gray-500 mt-1">Prevents rapid Firestore writes.</p>
          </div>
          <div>
            <label className="block text-xs text-gray-400 mb-1.5">Live GPS Expiry (minutes)</label>
            <input type="number" min="5" max="180" step="5" value={gpsStaleMinutes} onChange={e => setGpsStaleMinutes(e.target.value)}
              className="bg-gray-800 border border-gray-700 rounded-lg px-4 py-2 text-white text-sm w-full focus:outline-none focus:border-blue-500" />
            <p className="text-[11px] text-gray-500 mt-1">Hides stale closed-tab locations.</p>
          </div>
        </div>
      </div>

      {/* Timing */}
      <div className="bg-gray-900 border border-gray-800 rounded-xl p-5 space-y-4">
        <h2 className="text-sm font-semibold text-white flex items-center gap-2">
          <Clock className="w-4 h-4 text-amber-400" /> Time Limits
        </h2>
        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="block text-xs text-gray-400 mb-1.5">Worker Response Time (minutes)</label>
            <input type="number" min="1" max="30" value={workerResponseTime} onChange={e => setWorkerResponseTime(e.target.value)}
              className="bg-gray-800 border border-gray-700 rounded-lg px-4 py-2 text-white text-sm w-full focus:outline-none focus:border-blue-500" />
            <p className="text-xs text-gray-500 mt-1">Worker must accept within this time.</p>
          </div>
          <div>
            <label className="block text-xs text-gray-400 mb-1.5">Arrival Time Limit (minutes)</label>
            <input type="number" min="5" max="120" value={arrivalTimeLimit} onChange={e => setArrivalTimeLimit(e.target.value)}
              className="bg-gray-800 border border-gray-700 rounded-lg px-4 py-2 text-white text-sm w-full focus:outline-none focus:border-blue-500" />
            <p className="text-xs text-gray-500 mt-1">Worker must arrive within this time.</p>
          </div>
        </div>
      </div>

      {/* Launch Region */}
      <div className="bg-gray-900 border border-gray-800 rounded-xl p-5 space-y-4">
        <h2 className="text-sm font-semibold text-white flex items-center gap-2">
          <MapPin className="w-4 h-4 text-purple-400" /> Launch Region
        </h2>
        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="block text-xs text-gray-400 mb-1.5">Default District</label>
            <input value={defaultDistrict} onChange={e => setDefaultDistrict(e.target.value)}
              className="bg-gray-800 border border-gray-700 rounded-lg px-4 py-2 text-white text-sm w-full focus:outline-none focus:border-blue-500" />
          </div>
          <div>
            <label className="block text-xs text-gray-400 mb-1.5">Default State</label>
            <input value={defaultState} onChange={e => setDefaultState(e.target.value)}
              className="bg-gray-800 border border-gray-700 rounded-lg px-4 py-2 text-white text-sm w-full focus:outline-none focus:border-blue-500" />
          </div>
        </div>
        <p className="text-xs text-gray-500">These are display defaults only. Service areas are managed separately in Service Areas.</p>
      </div>

      {/* Save */}
      <div className="flex items-center gap-3">
        <button onClick={handleSave} disabled={saving}
          className="flex items-center gap-2 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white font-semibold px-5 py-2.5 rounded-xl transition-colors shadow-lg shadow-blue-600/20">
          {saving ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
          {saving ? 'Saving...' : 'Save Settings'}
        </button>
        {saved && <span className="text-sm text-green-400 flex items-center gap-1.5"><span className="w-2 h-2 bg-green-400 rounded-full" />Saved successfully!</span>}
      </div>
    </div>
  );
}

'use client';

import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { doc, getDoc, collection, getDocs, query, limit } from 'firebase/firestore';
import { getFirebaseDb } from '@/lib/firebase';
import { CheckCircle, XCircle, MapPin, Briefcase, User, ArrowLeft, Loader2, Ban, Info, Save, Star, IndianRupee, ExternalLink } from 'lucide-react';
import Link from 'next/link';
import { buildGoogleMapsLink, getGpsFreshness, parseLatLng } from '@/lib/geo-client';

export default function WorkerDetailPage() {
  const params = useParams();
  const workerId = params?.id as string;
  const [worker, setWorker] = useState<any>(null);
  const [categories, setCategories] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [verifying, setVerifying] = useState(false);
  const [savingEdits, setSavingEdits] = useState(false);
  const [notes, setNotes] = useState('');
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  // Editable details
  const [editCategory, setEditCategory] = useState('');
  const [editCategoriesList, setEditCategoriesList] = useState<string[]>([]);
  const [editRate, setEditRate] = useState('');
  const [editDistrict, setEditDistrict] = useState('');
  const [editBlock, setEditBlock] = useState('');
  const [editVillage, setEditVillage] = useState('');

  useEffect(() => {
    async function fetchWorker() {
      if (!workerId) return;
      try {
        const db = getFirebaseDb();
        const [snapshot, catsSnap] = await Promise.all([
          getDoc(doc(db, 'workers', workerId)),
          getDocs(query(collection(db, 'categories'), limit(100))),
        ]);

        const catNames = catsSnap.docs
          .map(d => d.data())
          .filter(d => d.isActive !== false && d.name)
          .map(d => String(d.name).trim());
        setCategories([...new Set(catNames)].sort());

        if (snapshot.exists()) {
          const data: any = { id: snapshot.id, ...snapshot.data() };
          setWorker(data);
          setEditCategory(data.category || '');
          const mergedSkills = Array.from(
            new Set(
              [
                data.category,
                ...(Array.isArray(data.categories) ? data.categories : []),
                ...(Array.isArray(data.skills) ? data.skills : []),
              ]
                .map((s: any) => String(s || '').trim())
                .filter(Boolean)
            )
          );
          setEditCategoriesList(mergedSkills);
          setEditRate(String(data.hourlyRate || 150));
          const loc = data.registeredLocation || (typeof data.address === 'object' ? data.address : {}) || {};
          setEditDistrict(loc.district || '');
          setEditBlock(loc.tehsil || loc.block || '');
          setEditVillage(loc.village || loc.villageOrWard || '');
          setNotes(data.adminNotes || '');
        } else {
          setError('Worker document does not exist in database.');
        }
      } catch (err: any) {
        console.error('Fetch Worker Error:', err);
        setError(err.message || 'Permission denied or network error');
      } finally {
        setLoading(false);
      }
    }
    fetchWorker();
  }, [workerId]);

  const handleVerify = async (status: 'ACTIVE' | 'REJECTED' | 'NEEDS_MORE_INFO' | 'SUSPENDED') => {
    setVerifying(true);
    setError('');
    setSuccessMsg('');
    try {
      const res = await fetch(`/api/workers/${workerId}/verify`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status, notes }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to update worker status');

      setWorker((prev: any) => ({
        ...prev,
        verificationStatus: data.verificationStatus || status,
        adminNotes: notes,
        ...(status === 'SUSPENDED' || status === 'REJECTED' ? { isOnline: false, status: 'OFFLINE' } : {}),
      }));
      setSuccessMsg(`Worker status updated to ${data.verificationStatus || status} and worker notified.`);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setVerifying(false);
    }
  };

  const handleSaveDetails = async () => {
    setSavingEdits(true);
    setError('');
    setSuccessMsg('');
    try {
      const res = await fetch(`/api/workers/${workerId}/verify`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          category: editCategory,
          categories: Array.from(new Set([editCategory, ...editCategoriesList].filter(Boolean))),
          hourlyRate: Number(editRate) || 150,
          adminNotes: notes,
          location: {
            state: worker?.registeredLocation?.state || 'Uttarakhand',
            district: editDistrict,
            tehsil: editBlock,
            village: editVillage,
          },
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to save worker details');

      setWorker((prev: any) => ({
        ...prev,
        category: editCategory,
        categories: Array.from(new Set([editCategory, ...editCategoriesList].filter(Boolean))),
        skills: Array.from(new Set([editCategory, ...editCategoriesList].filter(Boolean))),
        hourlyRate: Number(editRate) || 150,
        adminNotes: notes,
        registeredLocation: {
          ...(prev.registeredLocation || {}),
          district: editDistrict,
          tehsil: editBlock,
          village: editVillage,
        },
      }));
      setSuccessMsg('Worker category, rate & location updated successfully.');
    } catch (err: any) {
      setError(err.message);
    } finally {
      setSavingEdits(false);
    }
  };

  if (loading) {
    return (
      <div className="flex h-64 items-center justify-center">
        <Loader2 className="w-8 h-8 text-blue-500 animate-spin" />
      </div>
    );
  }

  if (!worker) {
    return (
      <div className="text-gray-400">
        {error ? (
          <div className="bg-red-500/10 border border-red-500/50 text-red-400 p-4 rounded-lg">
            {error}
          </div>
        ) : 'Worker not found'}
      </div>
    );
  }

  const completedJobs = worker.stats?.completedJobs ?? worker.completedJobs ?? worker.totalJobs ?? 0;
  const avgRating = worker.stats?.averageRating ?? worker.rating ?? 0;
  const totalEarnings = worker.stats?.totalEarnings ?? 0;
  const addressFallback =
    worker.addressString ||
    (typeof worker.address === 'string' ? worker.address : '') ||
    [editVillage, editBlock, editDistrict].filter(Boolean).join(', ');

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div className="flex items-center gap-4">
        <Link href="/dashboard/workers" className="p-2 hover:bg-gray-800 rounded-lg text-gray-400 hover:text-white transition-colors">
          <ArrowLeft className="w-5 h-5" />
        </Link>
        <h1 className="text-2xl font-bold text-white">Worker Details</h1>
      </div>

      {error && (
        <div className="bg-red-500/10 border border-red-500/50 text-red-400 p-4 rounded-lg text-sm">
          {error}
        </div>
      )}
      {successMsg && (
        <div className="bg-green-500/10 border border-green-500/50 text-green-400 p-4 rounded-lg text-sm">
          {successMsg}
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {/* Left Column: Profile Card */}
        <div className="md:col-span-1 space-y-6">
          <div className="bg-gray-900 border border-gray-800 rounded-xl p-6">
            <div className="flex flex-col items-center text-center">
              {worker.profilePhoto || worker.profileUrl || worker.photoUrl ? (
                <img
                  src={worker.profilePhoto || worker.profileUrl || worker.photoUrl}
                  alt={worker.name}
                  className="w-24 h-24 rounded-full object-cover border-2 border-gray-700"
                />
              ) : (
                <div className="w-24 h-24 bg-gray-800 rounded-full flex items-center justify-center border-2 border-gray-700">
                  <User className="w-10 h-10 text-gray-500" />
                </div>
              )}
              <h2 className="mt-4 text-lg font-bold text-white">{worker.name}</h2>
              <p className="text-blue-400 font-mono text-sm">{worker.workerNumber || 'WRK-PENDING'}</p>
              <p className="text-gray-400 mt-1">{worker.phone}</p>
              {worker.email && <p className="text-gray-500 text-sm">{worker.email}</p>}

              <div className="mt-4 flex flex-wrap justify-center gap-2">
                <span
                  className={`px-2.5 py-1 text-xs font-medium rounded-full ${
                    ['ACTIVE', 'APPROVED', 'VERIFIED'].includes(worker.verificationStatus)
                      ? 'bg-green-500/20 text-green-400'
                      : worker.verificationStatus === 'REJECTED' || worker.verificationStatus === 'SUSPENDED'
                      ? 'bg-red-500/20 text-red-400'
                      : 'bg-amber-500/20 text-amber-400'
                  }`}
                >
                  {worker.verificationStatus || 'PENDING'}
                </span>
                <span className="bg-gray-800 text-gray-300 px-2.5 py-1 text-xs font-medium rounded-full">
                  {worker.isOnline ? 'ONLINE' : worker.status || 'OFFLINE'}
                </span>
              </div>

              <div className="grid grid-cols-3 gap-2 w-full mt-5 pt-4 border-t border-gray-800 text-center">
                <div>
                  <p className="text-xs text-gray-500">Jobs</p>
                  <p className="text-sm font-bold text-white">{completedJobs}</p>
                </div>
                <div>
                  <p className="text-xs text-gray-500 flex items-center justify-center gap-0.5"><Star className="w-3 h-3 text-yellow-400" />Rating</p>
                  <p className="text-sm font-bold text-yellow-400">{avgRating > 0 ? avgRating.toFixed(1) : '—'}</p>
                </div>
                <div>
                  <p className="text-xs text-gray-500 flex items-center justify-center gap-0.5"><IndianRupee className="w-3 h-3" />Earned</p>
                  <p className="text-sm font-bold text-green-400">₹{totalEarnings.toLocaleString('en-IN')}</p>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Right Column */}
        <div className="md:col-span-2 space-y-6">
          <div className="bg-gray-900 border border-gray-800 rounded-xl p-6 space-y-4">
            <h3 className="text-lg font-semibold text-white border-b border-gray-800 pb-3 flex items-center gap-2">
              <Briefcase className="w-5 h-5 text-gray-400" /> Category, Rate & Skills
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="text-xs text-gray-500 block mb-1">Category</label>
                {categories.length > 0 && !categories.includes(editCategory) ? (
                  <input
                    value={editCategory}
                    onChange={e => setEditCategory(e.target.value)}
                    className="w-full bg-gray-800 border border-gray-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-blue-500"
                  />
                ) : categories.length > 0 ? (
                  <select
                    value={editCategory}
                    onChange={e => setEditCategory(e.target.value)}
                    className="w-full bg-gray-800 border border-gray-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-blue-500"
                  >
                    <option value="">Select Category</option>
                    {categories.map(c => <option key={c} value={c}>{c}</option>)}
                  </select>
                ) : (
                  <input
                    value={editCategory}
                    onChange={e => setEditCategory(e.target.value)}
                    className="w-full bg-gray-800 border border-gray-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-blue-500"
                  />
                )}
              </div>
              <div>
                <label className="text-xs text-gray-500 block mb-1">Hourly Rate (₹/hr)</label>
                <input
                  type="number"
                  value={editRate}
                  onChange={e => setEditRate(e.target.value)}
                  className="w-full bg-gray-800 border border-gray-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-blue-500"
                />
              </div>
              <div className="sm:col-span-2">
                <p className="text-xs text-gray-500 mb-2">Selected Work Categories (Matching Skills — click to toggle)</p>
                <div className="flex flex-wrap gap-2">
                  {categories.map((catName) => {
                    const isMain = editCategory.toLowerCase() === catName.toLowerCase();
                    const isChecked =
                      isMain ||
                      editCategoriesList.some((s) => s.toLowerCase() === catName.toLowerCase());
                    return (
                      <button
                        key={catName}
                        type="button"
                        onClick={() => {
                          if (isMain) return;
                          setEditCategoriesList((prev) =>
                            isChecked
                              ? prev.filter((s) => s.toLowerCase() !== catName.toLowerCase())
                              : [...prev, catName]
                          );
                        }}
                        className={`text-xs px-2.5 py-1.5 rounded-lg border font-medium transition-colors ${
                          isChecked
                            ? 'bg-blue-600/20 text-blue-300 border-blue-500/50'
                            : 'bg-gray-800/70 text-gray-400 border-gray-700 hover:border-gray-500'
                        }`}
                      >
                        {isChecked ? '✓ ' : '+ '}
                        {catName}
                        {isMain ? ' (Primary)' : ''}
                      </button>
                    );
                  })}
                </div>
              </div>
              <div>
                <p className="text-xs text-gray-500">Experience</p>
                <p className="text-white text-sm mt-1">{worker.experience || '—'}</p>
              </div>
            </div>
          </div>

          <div className="bg-gray-900 border border-gray-800 rounded-xl p-6 space-y-4">
            <h3 className="text-lg font-semibold text-white border-b border-gray-800 pb-3 flex items-center gap-2">
              <MapPin className="w-5 h-5 text-gray-400" /> Location (District & Block)
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="text-xs text-gray-500 block mb-1">District</label>
                <input
                  value={editDistrict}
                  onChange={e => setEditDistrict(e.target.value)}
                  placeholder="e.g. Uttarkashi"
                  className="w-full bg-gray-800 border border-gray-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-blue-500"
                />
              </div>
              <div>
                <label className="text-xs text-gray-500 block mb-1">Block / Tehsil</label>
                <input
                  value={editBlock}
                  onChange={e => setEditBlock(e.target.value)}
                  placeholder="e.g. Bhatwari"
                  className="w-full bg-gray-800 border border-gray-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-blue-500"
                />
              </div>
              <div>
                <label className="text-xs text-gray-500 block mb-1">Village / Ward</label>
                <input
                  value={editVillage}
                  onChange={e => setEditVillage(e.target.value)}
                  placeholder="e.g. Joshiyara"
                  className="w-full bg-gray-800 border border-gray-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-blue-500"
                />
              </div>
            </div>
            {addressFallback && (
              <p className="text-xs text-gray-400">Saved Address: {addressFallback}</p>
            )}
            {(() => {
              const liveGps = parseLatLng(worker.liveLocation);
              const freshness = getGpsFreshness(worker, 30);
              return (
                <div className="bg-gray-800/60 border border-gray-700/60 rounded-lg px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div>
                    <span className="text-gray-400 block">Live GPS Signal</span>
                    {liveGps ? (
                      <span className={freshness.fresh ? 'text-green-400 font-medium' : 'text-amber-400 font-medium'}>
                        {liveGps.lat.toFixed(5)}, {liveGps.lng.toFixed(5)}
                        {freshness.ageMinutes !== null ? ` · Updated ${freshness.ageMinutes}m ago` : ' · Active'}
                      </span>
                    ) : (
                      <span className="text-gray-500">Offline / No live GPS coordinates active</span>
                    )}
                  </div>
                  {liveGps && (
                    <a
                      href={buildGoogleMapsLink(liveGps.lat, liveGps.lng)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 text-emerald-400 hover:underline font-medium"
                    >
                      Open in Maps <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  )}
                </div>
              );
            })()}
            <button
              disabled={savingEdits}
              onClick={handleSaveDetails}
              className="flex items-center gap-2 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-xs font-semibold px-4 py-2 rounded-lg transition-colors"
            >
              <Save className="w-3.5 h-3.5" />
              {savingEdits ? 'Saving...' : 'Save Rate, Category & Location'}
            </button>
          </div>

          {/* Admin Verification & Account Controls (always accessible) */}
          <div className="bg-gray-900 border border-gray-800 rounded-xl p-6 space-y-4">
            <h3 className="text-lg font-semibold text-white border-b border-gray-800 pb-3">Admin Verification & Status Controls</h3>
            <p className="text-sm text-gray-400">
              Verify offline documents, update account status, and automatically send a notification to the worker.
            </p>

            <textarea
              placeholder="Add verification / action notes..."
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full bg-gray-800 border border-gray-700 rounded-lg p-3 text-sm text-white focus:outline-none focus:border-blue-500"
              rows={3}
            />

            <div className="flex flex-wrap gap-3">
              {!['ACTIVE', 'APPROVED', 'VERIFIED'].includes(worker.verificationStatus) && (
                <button
                  disabled={verifying}
                  onClick={() => handleVerify('ACTIVE')}
                  className="flex-1 min-w-[140px] bg-green-600 hover:bg-green-500 text-white font-medium py-2.5 px-4 rounded-lg text-sm flex items-center justify-center gap-2 disabled:opacity-50"
                >
                  <CheckCircle className="w-4 h-4" /> Verify & Activate
                </button>
              )}
              {worker.verificationStatus !== 'NEEDS_MORE_INFO' && (
                <button
                  disabled={verifying}
                  onClick={() => handleVerify('NEEDS_MORE_INFO')}
                  className="flex-1 min-w-[130px] bg-blue-600/20 hover:bg-blue-600/30 border border-blue-600/40 text-blue-400 font-medium py-2.5 px-4 rounded-lg text-sm flex items-center justify-center gap-2 disabled:opacity-50"
                >
                  <Info className="w-4 h-4" /> Need More Info
                </button>
              )}
              {worker.verificationStatus !== 'REJECTED' && (
                <button
                  disabled={verifying}
                  onClick={() => handleVerify('REJECTED')}
                  className="flex-1 min-w-[120px] bg-red-600/20 hover:bg-red-600/30 border border-red-600/40 text-red-400 font-medium py-2.5 px-4 rounded-lg text-sm flex items-center justify-center gap-2 disabled:opacity-50"
                >
                  <XCircle className="w-4 h-4" /> Reject
                </button>
              )}
              {worker.verificationStatus !== 'SUSPENDED' && (
                <button
                  disabled={verifying}
                  onClick={() => {
                    if (confirm(`Suspend ${worker.name}? They will immediately go offline.`)) {
                      handleVerify('SUSPENDED');
                    }
                  }}
                  className="flex-1 min-w-[120px] bg-red-600 hover:bg-red-700 text-white font-medium py-2.5 px-4 rounded-lg text-sm flex items-center justify-center gap-2 disabled:opacity-50"
                >
                  <Ban className="w-4 h-4" /> Suspend
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

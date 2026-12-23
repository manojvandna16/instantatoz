'use client';

import { useState, useCallback, useEffect, useMemo } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { collection, getDocs, limit, query } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { serviceCategories, isCategoryDocBlocked } from '@/config/site';
import { searchNearbyWorkers } from '@/app/actions/geo';
import type { NearbyWorker } from '@/app/actions/geo';
import { RADII_OPTIONS_KM, categoriesMatch, formatDistanceLabel } from '@/lib/geo-utils';
import WorkerCard from '@/components/map/WorkerCard';
import { useLang } from '@/components/providers/LanguageProvider';
import { useAuth } from '@/components/providers/AuthProvider';
import { MapPin, Loader2, RefreshCw, AlertCircle, Users, SlidersHorizontal, Tag, ArrowRight, Radio } from 'lucide-react';

// Dynamically import map to avoid SSR errors (Leaflet needs browser)
const WorkerMap = dynamic(() => import('@/components/map/WorkerMap'), {
  ssr: false,
  loading: () => (
    <div className="w-full h-[420px] rounded-2xl bg-gray-100 flex items-center justify-center border border-gray-200">
      <Loader2 className="w-8 h-8 animate-spin text-blue-600" />
    </div>
  ),
});

type LocationState = 'idle' | 'requesting' | 'granted' | 'denied' | 'error';

export default function FindWorkerMapPage() {
  const { lang, t } = useLang();
  const { user } = useAuth();
  const [locationState, setLocationState] = useState<LocationState>('idle');
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [workers, setWorkers] = useState<NearbyWorker[]>([]);
  const [selectedWorker, setSelectedWorker] = useState<NearbyWorker | null>(null);
  const [selectedCategory, setSelectedCategory] = useState('ALL');
  const [dynamicCategories, setDynamicCategories] = useState<string[]>([]);
  const [blockedCategoryNames, setBlockedCategoryNames] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(false);
  const [radiusKm, setRadiusKm] = useState(5);
  const [appliedRadiusKm, setAppliedRadiusKm] = useState(5);
  const [expandedFromKm, setExpandedFromKm] = useState<number | null>(null);
  const [liveRadar, setLiveRadar] = useState(true);
  const [lastSyncedAt, setLastSyncedAt] = useState<string>('');
  const [error, setError] = useState('');

  useEffect(() => {
    getDocs(query(collection(db, 'categories'), limit(100)))
      .then((snap) => {
        const names: string[] = [];
        const blocked = new Set<string>();
        snap.docs.forEach((d) => {
          const data = d.data();
          const name = String(data.name || '').trim();
          if (!name) return;
          if (isCategoryDocBlocked(data)) {
            blocked.add(name.toLowerCase());
            return;
          }
          names.push(name);
        });
        setBlockedCategoryNames(blocked);
        setDynamicCategories(names);
      })
      .catch(() => {});
  }, []);

  const categoryOptions = useMemo(() => {
    const set = new Set<string>();
    serviceCategories.forEach((c) => {
      if (!blockedCategoryNames.has(c.name.toLowerCase())) set.add(c.name);
    });
    dynamicCategories.forEach((n) => set.add(n));
    workers.forEach((w) => {
      if (w.category && !blockedCategoryNames.has(w.category.toLowerCase())) set.add(w.category);
      if (Array.isArray(w.categories)) {
        w.categories.forEach((c) => c && !blockedCategoryNames.has(c.toLowerCase()) && set.add(c));
      }
      if (Array.isArray(w.skills)) {
        w.skills.forEach((s) => s && !blockedCategoryNames.has(s.toLowerCase()) && set.add(s));
      }
    });
    return Array.from(set).sort();
  }, [dynamicCategories, blockedCategoryNames, workers]);

  const filteredWorkers = useMemo(() => {
    const othersOnly = user?.uid ? workers.filter((w) => w.id !== user.uid) : workers;
    if (selectedCategory === 'ALL') return othersOnly;
    return othersOnly.filter((w) => {
      if (categoriesMatch(w.category, selectedCategory)) return true;
      if (Array.isArray(w.categories) && w.categories.some((c) => categoriesMatch(c, selectedCategory))) {
        return true;
      }
      if (Array.isArray(w.skills) && w.skills.some((s) => categoriesMatch(s, selectedCategory))) {
        return true;
      }
      return false;
    });
  }, [workers, selectedCategory, user?.uid]);

  const fetchWorkers = useCallback(
    async (
      lat: number,
      lng: number,
      radius?: number,
      options?: { autoExpand?: boolean; silent?: boolean; cat?: string }
    ) => {
      if (!options?.silent) setLoading(true);
      setError('');
      try {
        const res = await searchNearbyWorkers(lat, lng, radius, {
          autoExpand: options?.autoExpand ?? true,
          category: (options?.cat ?? selectedCategory) === 'ALL' ? null : (options?.cat ?? selectedCategory),
        });
        setWorkers(res.workers);
        setAppliedRadiusKm(res.appliedRadiusKm);
        setExpandedFromKm(res.expandedFromKm);
        if (radius === undefined && res.requestedRadiusKm) {
          setRadiusKm(res.requestedRadiusKm);
        }
        setLastSyncedAt(new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }));
      } catch {
        if (!options?.silent) setError('Could not fetch nearby workers. Please try again.');
      } finally {
        if (!options?.silent) setLoading(false);
      }
    },
    [selectedCategory]
  );

  const requestLocation = useCallback(() => {
    if (!navigator.geolocation) {
      setLocationState('error');
      setError('Your browser does not support location access.');
      return;
    }

    setLocationState('requesting');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = pos.coords.latitude;
        const lng = pos.coords.longitude;
        setCoords({ lat, lng });
        setLocationState('granted');
        fetchWorkers(lat, lng, undefined, { autoExpand: true });
      },
      () => {
        setLocationState('denied');
        setError('Location access was denied. Please allow location to find nearby workers.');
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  }, [fetchWorkers]);

  // Billing-safe Live Radar: polls every 45s ONLY while tab is visible
  useEffect(() => {
    if (locationState !== 'granted' || !coords || !liveRadar) return;
    const timer = setInterval(() => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      fetchWorkers(coords.lat, coords.lng, radiusKm, { autoExpand: expandedFromKm !== null, silent: true });
    }, 45000);
    return () => clearInterval(timer);
  }, [locationState, coords, liveRadar, radiusKm, expandedFromKm, fetchWorkers]);

  const handleRefresh = () => {
    if (coords) fetchWorkers(coords.lat, coords.lng, radiusKm, { autoExpand: true });
  };

  const handleRadiusChange = (newRadius: number) => {
    setRadiusKm(newRadius);
    if (coords) fetchWorkers(coords.lat, coords.lng, newRadius, { autoExpand: false });
  };

  return (
    <div className="min-h-screen bg-gray-50 pt-24 pb-28 lg:pb-16">
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8">
        
        {/* Header */}
        <div className="mb-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-3xl font-bold text-gray-900 font-plus-jakarta">
              {t('Find Workers Near You', 'अपने पास उपलब्ध कामगार खोजें')}
            </h1>
            <p className="text-gray-500 mt-1 text-sm sm:text-base">
              {t(
                'See verified workers online right now near your GPS location.',
                'अपनी लोकेशन के पास अभी Online कामगारों को देखें और तुरंत बुक करें।'
              )}
            </p>
          </div>
          <Link
            href="/post-job"
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-sm font-semibold shrink-0"
          >
            {t('Book by District & Block', 'ज़िला व ब्लॉक से बुक करें')}
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>

        {/* Error Banner */}
        {error && (
          <div className="mb-6 p-4 bg-red-50 text-red-700 rounded-xl flex items-start gap-3 border border-red-100">
            <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
            <p className="text-sm">{error}</p>
          </div>
        )}

        {/* Location Request Screen */}
        {locationState === 'idle' && (
          <div className="bg-white rounded-2xl border border-gray-200 shadow-sm p-10 text-center">
            <div className="w-20 h-20 bg-blue-100 rounded-full flex items-center justify-center mx-auto mb-6">
              <MapPin className="w-10 h-10 text-blue-600" />
            </div>
            <h2 className="text-xl font-bold text-gray-900 mb-3">Allow Location Access</h2>
            <p className="text-gray-500 text-sm max-w-sm mx-auto mb-8">
              Instantatoz needs your location to show you verified workers nearby. 
              Your exact location is never shared with workers — only approximate distance is shown.
            </p>
            <button
              onClick={requestLocation}
              className="inline-flex items-center gap-2 px-6 py-3 bg-blue-600 hover:bg-blue-700 text-white font-semibold rounded-xl transition-colors"
            >
              <MapPin className="w-5 h-5" />
              Share My Location
            </button>
            <p className="text-xs text-gray-400 mt-4">
              By sharing your location, you agree to our{' '}
              <Link href="/privacy-policy" className="text-blue-600 hover:underline">Privacy Policy</Link>.
            </p>
          </div>
        )}

        {/* Requesting */}
        {locationState === 'requesting' && (
          <div className="bg-white rounded-2xl border border-gray-200 shadow-sm p-10 text-center">
            <Loader2 className="w-12 h-12 animate-spin text-blue-600 mx-auto mb-4" />
            <p className="text-gray-600">Getting your location...</p>
          </div>
        )}

        {/* Denied */}
        {locationState === 'denied' && (
          <div className="bg-white rounded-2xl border border-orange-200 shadow-sm p-10 text-center">
            <AlertCircle className="w-12 h-12 text-orange-500 mx-auto mb-4" />
            <h2 className="text-lg font-bold text-gray-900 mb-2">Location Access Denied</h2>
            <p className="text-gray-500 text-sm mb-6 max-w-sm mx-auto">
              Please allow location access in your browser settings and try again.
            </p>
            <button
              onClick={requestLocation}
              className="px-5 py-2.5 bg-orange-500 hover:bg-orange-600 text-white font-semibold rounded-xl transition-colors"
            >
              Try Again
            </button>
          </div>
        )}

        {/* Map View */}
        {locationState === 'granted' && coords && (
          <div className="space-y-4">
            
            {/* Controls Row */}
            <div className="flex flex-wrap items-center gap-3 bg-white p-3 rounded-xl border border-gray-200 shadow-sm">
              <div className="flex items-center gap-2 flex-wrap flex-1 min-w-0">
                <SlidersHorizontal className="w-4 h-4 text-gray-500 shrink-0" />
                <span className="text-sm font-medium text-gray-700">Radius:</span>
                {RADII_OPTIONS_KM.map((r) => (
                  <button
                    key={r}
                    onClick={() => handleRadiusChange(r)}
                    className={`text-sm px-3 py-1.5 rounded-lg font-medium transition-colors ${
                      appliedRadiusKm === r
                        ? 'bg-blue-600 text-white'
                        : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                    }`}
                  >
                    {r} km
                  </button>
                ))}

                <div className="flex items-center gap-1.5 ml-1">
                  <Tag className="w-4 h-4 text-gray-500 shrink-0" />
                  <select
                    value={selectedCategory}
                    onChange={(e) => {
                      const nextCat = e.target.value;
                      setSelectedCategory(nextCat);
                      setSelectedWorker(null);
                      if (coords) fetchWorkers(coords.lat, coords.lng, radiusKm, { autoExpand: true, cat: nextCat });
                    }}
                    className="text-sm bg-gray-100 hover:bg-gray-200 text-gray-800 font-medium px-3 py-1.5 rounded-lg border border-gray-200 focus:outline-none focus:border-blue-500"
                  >
                    <option value="ALL">All Categories</option>
                    {categoryOptions.map((cat) => (
                      <option key={cat} value={cat}>{cat}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="flex items-center gap-2 flex-wrap">
                <button
                  type="button"
                  onClick={() => setLiveRadar((v) => !v)}
                  className={`flex items-center gap-1 text-xs px-2.5 py-1.5 rounded-lg font-semibold border transition-colors ${
                    liveRadar
                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                      : 'bg-gray-50 text-gray-500 border-gray-200'
                  }`}
                >
                  <Radio className={`w-3.5 h-3.5 ${liveRadar ? 'animate-pulse text-emerald-600' : ''}`} />
                  {liveRadar ? 'LIVE 20s' : 'Paused'}
                </button>
                <span className="flex items-center gap-1.5 text-sm text-gray-600">
                  <Users className="w-4 h-4 text-green-500" />
                  <span className="font-semibold text-gray-900">{filteredWorkers.length}</span> online
                </span>
                <button
                  onClick={handleRefresh}
                  disabled={loading}
                  className="flex items-center gap-1.5 px-3 py-1.5 bg-gray-100 hover:bg-gray-200 text-gray-700 text-sm font-medium rounded-lg transition-colors disabled:opacity-50"
                >
                  <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
                  Refresh
                </button>
              </div>
            </div>

            {expandedFromKm !== null && (
              <div className="p-3 bg-blue-50 border border-blue-200 rounded-xl text-xs sm:text-sm text-blue-800 flex items-center justify-between gap-2">
                <span>
                  {filteredWorkers.length > 0
                    ? t(
                        `No online workers within ${expandedFromKm} km — showing ${filteredWorkers.length} nearby worker(s) within ${appliedRadiusKm} km.`,
                        `${expandedFromKm} km के अंदर अभी कोई ऑनलाइन वर्कर नहीं है — पास के ${appliedRadiusKm} km दायरे में ${filteredWorkers.length} वर्कर दिखाए जा रहे हैं।`
                      )
                    : t(
                        `No online workers found within ${appliedRadiusKm} km right now. Post a job so workers in your Block get notified!`,
                        `अभी ${appliedRadiusKm} km के भीतर कोई ऑनलाइन वर्कर नहीं दिखा। सीधे Job Post करें ताकि आपके ब्लॉक के वर्कर तुरंत जुड़ सकें!`
                      )}
                </span>
                {lastSyncedAt && <span className="text-[11px] text-blue-600 font-mono shrink-0">{lastSyncedAt}</span>}
              </div>
            )}

            {/* Map */}
            <WorkerMap
              customerLat={coords.lat}
              customerLng={coords.lng}
              radiusKm={appliedRadiusKm}
              workers={filteredWorkers}
              onWorkerSelect={(w) => setSelectedWorker(w)}
            />

            {/* Worker Card (when selected from map pin) */}
            {selectedWorker && (
              <WorkerCard
                worker={selectedWorker}
                onClose={() => setSelectedWorker(null)}
              />
            )}

            {/* Workers List below map */}
            {filteredWorkers.length > 0 ? (
              <div>
                <h2 className="text-lg font-bold text-gray-900 mb-3">
                  Nearby Workers ({filteredWorkers.length})
                </h2>
                <div className="grid sm:grid-cols-2 gap-4">
                  {filteredWorkers.map((w) => (
                    <button
                      key={w.id}
                      onClick={() => setSelectedWorker(w)}
                      className="bg-white rounded-xl border border-gray-200 p-4 text-left hover:border-blue-300 hover:shadow-md transition-all"
                    >
                      <div className="flex items-center gap-3">
                        <div className="w-12 h-12 rounded-xl bg-green-100 flex items-center justify-center text-xl flex-shrink-0">
                          👷
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center justify-between gap-2">
                            <p className="font-semibold text-gray-900 truncate">{w.name}</p>
                            <span className="text-xs font-semibold text-blue-700 shrink-0">₹{w.hourlyRate}/hr</span>
                          </div>
                          <p className="text-xs text-gray-600 truncate">{w.category}{w.skills.length ? ` · ${w.skills.slice(0, 2).join(', ')}` : ''}</p>
                          <div className="flex items-center gap-2 mt-1">
                            {w.stats.averageRating > 0 && (
                              <span className="text-xs font-medium text-yellow-700">
                                ⭐ {w.stats.averageRating.toFixed(1)}
                              </span>
                            )}
                            <span className="text-xs text-blue-600 font-medium">
                              📍 {formatDistanceLabel(w.distanceKm, lang)} (~{w.etaMinutes}m)
                            </span>
                            <span className="text-xs bg-green-100 text-green-700 px-1.5 py-0.5 rounded-full font-medium">Online</span>
                          </div>
                        </div>
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            ) : !loading ? (
              <div className="bg-white rounded-2xl border border-gray-200 p-8 text-center">
                <p className="text-3xl mb-3">🔍</p>
                <h3 className="text-lg font-semibold text-gray-900 mb-2">
                  {selectedCategory === 'ALL'
                    ? t('No workers online nearby right now', 'अभी पास में कोई कामगार Online नहीं दिख रहा है')
                    : t(`No ${selectedCategory} workers online nearby`, `अभी पास में ${selectedCategory} का कामगार Online नहीं है`)}
                </h3>
                <p className="text-sm text-gray-500 mb-5">
                  {t(
                    'You can still post a job directly by District & Block so all matching workers receive a notification!',
                    'आप ज़िला और ब्लॉक चुनकर सीधे Job Post कर सकते हैं — सभी जुड़े कामगारों को तुरंत अलर्ट चला जाएगा!'
                  )}
                </p>
                <div className="flex flex-wrap items-center justify-center gap-3">
                  <Link
                    href="/post-job"
                    className="inline-flex items-center gap-1.5 px-5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold rounded-xl"
                  >
                    {t('Post a Job Instead', 'सीधे Job Post करें')}
                    <ArrowRight className="w-4 h-4" />
                  </Link>
                  {selectedCategory !== 'ALL' && (
                    <button
                      onClick={() => setSelectedCategory('ALL')}
                      className="text-sm text-blue-600 hover:underline font-medium"
                    >
                      {t('Show All Categories', 'सभी श्रेणियाँ देखें')}
                    </button>
                  )}
                  <button
                    onClick={() => handleRadiusChange(10)}
                    className="text-sm text-blue-600 hover:underline font-medium"
                  >
                    {t('Expand to 10 km', '10 km तक देखें')}
                  </button>
                </div>
              </div>
            ) : null}
          </div>
        )}

      </div>
    </div>
  );
}

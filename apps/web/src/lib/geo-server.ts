import { geohashQueryBounds, distanceBetween } from 'geofire-common';
import type { Firestore } from 'firebase-admin/firestore';
import {
  DEFAULT_MATCH_SETTINGS,
  type MatchSettings,
  categoriesMatch,
  estimateEtaMinutes,
  isWorkerLocationFresh,
  normalizeMatchSettings,
  parseLatLng,
} from './geo-utils';
import { notifyNearbyWorkers } from './notifications';

export const APPROVED_WORKER_STATUSES = ['ACTIVE', 'APPROVED', 'VERIFIED'];

function workerMatchesJobCategory(workerData: any, targetCategory?: string | null): boolean {
  if (!targetCategory || targetCategory === 'ALL') return true;
  if (categoriesMatch(workerData?.category, targetCategory)) return true;
  if (Array.isArray(workerData?.categories)) {
    if (workerData.categories.some((c: any) => categoriesMatch(String(c || ''), targetCategory))) {
      return true;
    }
  }
  if (Array.isArray(workerData?.skills)) {
    if (workerData.skills.some((s: any) => categoriesMatch(String(s || ''), targetCategory))) {
      return true;
    }
  }
  return false;
}

function getWorkerDistrict(w: any): string {
  return String(
    w?.registeredLocation?.district ||
      w?.registeredLocation?.districtName ||
      (typeof w?.address === 'object' ? w?.address?.district || w?.address?.districtName : '') ||
      ''
  )
    .trim()
    .toLowerCase();
}

export interface NearbyWorkerResult {
  id: string;
  name: string;
  profilePhoto: string | null;
  category: string;
  categories?: string[];
  hourlyRate: number;
  skills: string[];
  experience: string;
  workerNumber: string;
  lat: number;
  lng: number;
  distanceKm: number;
  distanceMeters: number;
  etaMinutes: number;
  gpsAgeMinutes: number | null;
  stats: {
    completedJobs: number;
    averageRating: number;
    ratingCount: number;
  };
}

export interface NearbySearchResponse {
  workers: NearbyWorkerResult[];
  requestedRadiusKm: number;
  appliedRadiusKm: number;
  expandedFromKm: number | null;
  settings: MatchSettings;
}

// 60-second in-memory cache so repeated geo lookups avoid extra Firestore reads for config
let cachedSettings: { value: MatchSettings; fetchedAt: number } | null = null;

export async function getPlatformMatchSettings(db: Firestore): Promise<MatchSettings> {
  const now = Date.now();
  if (cachedSettings && now - cachedSettings.fetchedAt < 60_000) {
    return cachedSettings.value;
  }

  try {
    const snap = await db.collection('platformConfig').doc('main').get();
    const parsed = snap.exists ? normalizeMatchSettings(snap.data()) : DEFAULT_MATCH_SETTINGS;
    cachedSettings = { value: parsed, fetchedAt: now };
    return parsed;
  } catch {
    return DEFAULT_MATCH_SETTINGS;
  }
}

/**
 * Single bounded geohash query (uses Firestore's built-in single-field geohash index, no composite index required).
 * Because offline workers have geohash deleted, this avoids reading offline or distant worker docs.
 */
async function queryBoundedOnlineWorkers(
  db: Firestore,
  centerLat: number,
  centerLng: number,
  maxRadiusKm: number
): Promise<FirebaseFirestore.QueryDocumentSnapshot[]> {
  const bounds = geohashQueryBounds([centerLat, centerLng], maxRadiusKm * 1000);
  const workersCol = db.collection('workers');
  const snapshots = await Promise.all(
    bounds.map(([start, end]) =>
      workersCol.where('geohash', '>=', start).where('geohash', '<=', end).get()
    )
  );

  const seen = new Set<string>();
  const docs: FirebaseFirestore.QueryDocumentSnapshot[] = [];
  for (const snap of snapshots) {
    for (const doc of snap.docs) {
      if (seen.has(doc.id)) continue;
      seen.add(doc.id);
      docs.push(doc);
    }
  }
  return docs;
}

export async function findNearbyWorkersCore(params: {
  db: Firestore;
  customerLat: number;
  customerLng: number;
  radiusKm?: number;
  category?: string | null;
  autoExpand?: boolean;
  includeBusy?: boolean;
}): Promise<NearbySearchResponse> {
  const settings = await getPlatformMatchSettings(params.db);
  const requestedRadiusKm =
    typeof params.radiusKm === 'number' && params.radiusKm > 0
      ? Math.min(params.radiusKm, 50)
      : settings.matchRadiusKm;

  const autoExpand = params.autoExpand === true;
  const maxQueryRadiusKm = autoExpand
    ? Math.max(requestedRadiusKm, settings.maxExpandRadiusKm)
    : requestedRadiusKm;

  const docs = await queryBoundedOnlineWorkers(
    params.db,
    params.customerLat,
    params.customerLng,
    maxQueryRadiusKm
  );

  const center: [number, number] = [params.customerLat, params.customerLng];
  const nowMs = Date.now();
  const candidates: NearbyWorkerResult[] = [];

  for (const doc of docs) {
    const data = doc.data();
    if (data.isOnline !== true) continue;
    if (!APPROVED_WORKER_STATUSES.includes(data.verificationStatus)) continue;
    if (!params.includeBusy && data.status === 'BUSY') continue;
    if (params.category && params.category !== 'ALL' && !workerMatchesJobCategory(data, params.category)) {
      continue;
    }

    const loc = parseLatLng(data.liveLocation);
    if (!loc) continue;

    const freshness = isWorkerLocationFresh(data, settings.gpsStaleMinutes, nowMs);
    if (!freshness.fresh) continue;

    const avgRating = Number(data.stats?.averageRating ?? data.averageRating ?? data.rating ?? 0);
    const ratingCount = Number(data.stats?.ratingCount ?? data.ratingCount ?? 0);
    if (ratingCount > 0 && avgRating > 0 && avgRating < settings.minRating) {
      // Allow rated workers >= minRating; never hide new workers with 0 ratings
      continue;
    }

    const distanceKmRaw = distanceBetween([loc.lat, loc.lng], center);
    const distanceMeters = Math.round(distanceKmRaw * 1000);
    const distanceKm = Math.round(distanceKmRaw * 10) / 10;
    if (distanceKmRaw > maxQueryRadiusKm) continue;

    const rawCats = [
      data.category || 'General',
      ...(Array.isArray(data.categories) ? data.categories : []),
      ...(Array.isArray(data.skills) ? data.skills : []),
    ];
    const uniqueCats = Array.from(
      new Set(rawCats.map((c: any) => String(c || '').trim()).filter(Boolean))
    );

    candidates.push({
      id: doc.id,
      name: data.name || 'Worker',
      profilePhoto: data.profilePhoto || data.profileUrl || data.photoUrl || null,
      category: data.category || uniqueCats[0] || 'General',
      categories: uniqueCats,
      hourlyRate: Number(data.hourlyRate) || 150,
      skills: uniqueCats,
      experience: data.experience || '',
      workerNumber: data.workerNumber || '',
      lat: loc.lat,
      lng: loc.lng,
      distanceKm,
      distanceMeters,
      etaMinutes: estimateEtaMinutes(distanceKmRaw),
      gpsAgeMinutes: freshness.ageMinutes,
      stats: {
        completedJobs: data.stats?.completedJobs || data.completedJobs || 0,
        averageRating: avgRating,
        ratingCount,
      },
    });
  }

  candidates.sort((a, b) => a.distanceMeters - b.distanceMeters);

  // If autoExpand is requested and primary ring has 0 workers, step smoothly through larger rings
  const primaryMatches = candidates.filter((w) => w.distanceMeters <= requestedRadiusKm * 1000);
  if (primaryMatches.length > 0 || !autoExpand) {
    return {
      workers: primaryMatches,
      requestedRadiusKm,
      appliedRadiusKm: requestedRadiusKm,
      expandedFromKm: null,
      settings,
    };
  }

  const expandRings = Array.from(
    new Set([3, 5, 10, maxQueryRadiusKm].filter((r) => r > requestedRadiusKm && r <= maxQueryRadiusKm))
  ).sort((a, b) => a - b);

  for (const ringKm of expandRings) {
    const ringMatches = candidates.filter((w) => w.distanceMeters <= ringKm * 1000);
    if (ringMatches.length > 0) {
      return {
        workers: ringMatches,
        requestedRadiusKm,
        appliedRadiusKm: ringKm,
        expandedFromKm: requestedRadiusKm,
        settings,
      };
    }
  }

  return {
    workers: [],
    requestedRadiusKm,
    appliedRadiusKm: maxQueryRadiusKm,
    expandedFromKm: requestedRadiusKm,
    settings,
  };
}

export interface GeoDispatchSummary {
  wave: 1 | 2 | 3;
  tierLabel: string;
  notifiedCount: number;
  notifiedWorkerIds: string[];
  radiusKmUsed: number | null;
}

/**
 * Smart geo-dispatch without scanning the full workers collection:
 * - Instant jobs with customer GPS: Wave 1 targets <= matchRadiusKm (default 5km) first.
 *   If 0 online workers are inside 5km, expands immediately to <= maxExpandRadiusKm (default 15km), then District fallback.
 * - Scheduled jobs or jobs without GPS: uses wider ring / district fallback cleanly.
 */
export async function dispatchJobGeoNotifications(params: {
  db: Firestore;
  jobId: string;
  category: string;
  district?: string | null;
  scheduleType?: string | null;
  scheduleLabel?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  excludeWorkerIds?: string[];
  forceExpand?: boolean;
}): Promise<GeoDispatchSummary> {
  const { db, jobId, category } = params;
  if (!category) {
    return { wave: 1, tierLabel: 'NONE', notifiedCount: 0, notifiedWorkerIds: [], radiusKmUsed: null };
  }

  const settings = await getPlatformMatchSettings(db);
  const exclude = new Set(params.excludeWorkerIds || []);
  const isScheduled = params.scheduleType === 'SCHEDULED';
  const coords = parseLatLng({ lat: params.latitude, lng: params.longitude });
  const schedTag = params.scheduleLabel ? ` (${params.scheduleLabel})` : '';
  const districtText = params.district ? ` in ${params.district}` : '';

  let selectedIds: string[] = [];
  let wave: 1 | 2 | 3 = 1;
  let tierLabel = '1KM';
  let radiusKmUsed: number | null = settings.matchRadiusKm;
  let closestDistLabel = '';

  if (coords) {
    const expandKm = Math.max(settings.matchRadiusKm, settings.maxExpandRadiusKm);
    const docs = await queryBoundedOnlineWorkers(db, coords.lat, coords.lng, expandKm);
    const nowMs = Date.now();
    const extendedStaleMinutes = Math.max(settings.gpsStaleMinutes * 6, 180);
    const matchedStrictWave1: Array<{ id: string; distanceMeters: number }> = [];
    const matchedExpanded: Array<{ id: string; distanceMeters: number }> = [];

    for (const doc of docs) {
      if (exclude.has(doc.id)) continue;
      const w = doc.data();
      if (w.isOnline !== true || w.status === 'BUSY') continue;
      if (!APPROVED_WORKER_STATUSES.includes(w.verificationStatus)) continue;
      if (!workerMatchesJobCategory(w, category)) continue;

      const wCoords = parseLatLng(w.liveLocation);
      if (!wCoords) continue;
      const distKm = distanceBetween([coords.lat, coords.lng], [wCoords.lat, wCoords.lng]);
      const distanceMeters = Math.round(distKm * 1000);
      if (distKm > expandKm) continue;

      const isFreshStrict = isWorkerLocationFresh(w, settings.gpsStaleMinutes, nowMs).fresh;
      const isFreshExtended = isWorkerLocationFresh(w, extendedStaleMinutes, nowMs).fresh;

      if (isFreshStrict && distanceMeters <= settings.matchRadiusKm * 1000) {
        matchedStrictWave1.push({ id: doc.id, distanceMeters });
      }
      if (isFreshExtended) {
        matchedExpanded.push({ id: doc.id, distanceMeters });
      }
    }

    matchedStrictWave1.sort((a, b) => a.distanceMeters - b.distanceMeters);
    matchedExpanded.sort((a, b) => a.distanceMeters - b.distanceMeters);

    if (!params.forceExpand && !isScheduled && matchedStrictWave1.length > 0) {
      selectedIds = matchedStrictWave1.map((w) => w.id);
      wave = 1;
      tierLabel = `${settings.matchRadiusKm}KM_PRIORITY`;
      radiusKmUsed = settings.matchRadiusKm;
      const d = matchedStrictWave1[0].distanceMeters;
      closestDistLabel = d < 1000 ? ` · ~${Math.max(50, Math.round(d / 50) * 50)}m away` : '';
    } else if (matchedExpanded.length > 0) {
      selectedIds = matchedExpanded.map((w) => w.id);
      wave = 2;
      tierLabel = `${expandKm}KM_EXPANDED`;
      radiusKmUsed = expandKm;
    }
  }

  // Fallback only when no live-GPS workers matched in primary/expanded rings
  if (selectedIds.length === 0) {
    wave = 3;
    tierLabel = 'DISTRICT_FALLBACK';
    radiusKmUsed = null;

    const cleanDist = String(params.district || '').trim().toLowerCase();
    const approvedSnap = await db
      .collection('workers')
      .where('verificationStatus', 'in', APPROVED_WORKER_STATUSES)
      .limit(250)
      .get();

    const approvedMatching = approvedSnap.docs.filter((d) => {
      if (exclude.has(d.id)) return false;
      const w = d.data();
      return w.status !== 'BUSY' && workerMatchesJobCategory(w, category);
    });

    const onlineDistrictIds = approvedMatching
      .filter((d) => {
        const w = d.data();
        const wDist = getWorkerDistrict(w);
        return w.isOnline === true && (!cleanDist || !wDist || wDist === cleanDist);
      })
      .map((d) => d.id);

    const areaFallbackIds = approvedMatching
      .filter((d) => {
        if (!cleanDist) return true;
        const wDist = getWorkerDistrict(d.data());
        return !wDist || wDist === cleanDist;
      })
      .map((d) => d.id);

    selectedIds =
      onlineDistrictIds.length > 0
        ? onlineDistrictIds
        : areaFallbackIds.length > 0
          ? areaFallbackIds
          : approvedMatching.map((d) => d.id);
  }

  if (selectedIds.length > 0) {
    const priorityTag = wave === 1 ? '📍 Nearby Urgent' : '🔔 New Job Available';
    await notifyNearbyWorkers(
      selectedIds,
      `${priorityTag}!`,
      `New ${category} work available${districtText}${closestDistLabel}${schedTag} — tap to accept!`,
      { type: 'NEW_JOB', jobId, category, wave: String(wave), link: '/become-a-worker/dashboard' }
    );
  }

  return {
    wave,
    tierLabel,
    notifiedCount: selectedIds.length,
    notifiedWorkerIds: selectedIds,
    radiusKmUsed,
  };
}

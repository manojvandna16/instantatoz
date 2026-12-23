/**
 * Shared client + server geospatial, distance, ETA, GPS freshness, and throttling utilities.
 */

export interface MatchSettings {
  matchRadiusKm: number;
  maxExpandRadiusKm: number;
  workerResponseTimeMin: number;
  arrivalTimeLimitMin: number;
  minRating: number;
  gpsThrottleMeters: number;
  gpsThrottleSeconds: number;
  gpsStaleMinutes: number;
}

export const DEFAULT_MATCH_SETTINGS: MatchSettings = {
  matchRadiusKm: 5,
  maxExpandRadiusKm: 15,
  workerResponseTimeMin: 5,
  arrivalTimeLimitMin: 30,
  minRating: 3.5,
  gpsThrottleMeters: 75,
  gpsThrottleSeconds: 45,
  gpsStaleMinutes: 30,
};

export const RADII_OPTIONS_KM = [1, 2, 3, 5, 10, 15] as const;

export function normalizeMatchSettings(raw?: Record<string, any> | null): MatchSettings {
  const num = (v: any, fallback: number, min: number, max: number) => {
    const n = Number(v);
    if (!Number.isFinite(n) || n < min || n > max) return fallback;
    return n;
  };
  const primary = num(raw?.matchRadius, DEFAULT_MATCH_SETTINGS.matchRadiusKm, 0.5, 25);
  const maxExpand = Math.max(
    primary,
    num(raw?.maxExpandRadius, DEFAULT_MATCH_SETTINGS.maxExpandRadiusKm, 1, 50)
  );
  return {
    matchRadiusKm: primary,
    maxExpandRadiusKm: maxExpand,
    workerResponseTimeMin: num(raw?.workerResponseTime, DEFAULT_MATCH_SETTINGS.workerResponseTimeMin, 1, 60),
    arrivalTimeLimitMin: num(raw?.arrivalTimeLimit, DEFAULT_MATCH_SETTINGS.arrivalTimeLimitMin, 5, 180),
    minRating: num(raw?.minRating, DEFAULT_MATCH_SETTINGS.minRating, 1, 5),
    gpsThrottleMeters: num(raw?.gpsThrottleMeters, DEFAULT_MATCH_SETTINGS.gpsThrottleMeters, 25, 1000),
    gpsThrottleSeconds: num(raw?.gpsThrottleSeconds, DEFAULT_MATCH_SETTINGS.gpsThrottleSeconds, 15, 600),
    gpsStaleMinutes: num(raw?.gpsStaleMinutes, DEFAULT_MATCH_SETTINGS.gpsStaleMinutes, 5, 180),
  };
}

export function categoriesMatch(catA?: string | null, catB?: string | null): boolean {
  const a = String(catA || '').trim().toLowerCase();
  const b = String(catB || '').trim().toLowerCase();
  if (!a || !b) return false;
  if (a === b) return true;
  const tokA = a.split(/[\s/&,-]+/)[0];
  const tokB = b.split(/[\s/&,-]+/)[0];
  return tokA.length > 2 && tokB.length > 2 && tokA === tokB;
}

export function parseLatLng(loc: any): { lat: number; lng: number } | null {
  if (!loc || typeof loc !== 'object') return null;
  const rawLat = loc.latitude ?? loc.lat;
  const rawLng = loc.longitude ?? loc.lng;
  const lat = typeof rawLat === 'number' ? rawLat : Number(rawLat);
  const lng = typeof rawLng === 'number' ? rawLng : Number(rawLng);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  if (Math.abs(lat) < 0.0001 && Math.abs(lng) < 0.0001) return null;
  if (lat < -90 || lat > 90 || lng < -180 || lng > 180) return null;
  return { lat, lng };
}

export function getTimestampMs(val: any): number {
  if (!val) return 0;
  if (typeof val === 'number') return val;
  if (typeof val?.toMillis === 'function') return val.toMillis();
  if (typeof val?.seconds === 'number') return val.seconds * 1000;
  const parsed = Date.parse(String(val));
  return Number.isNaN(parsed) ? 0 : parsed;
}

export function haversineMeters(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const toRad = (d: number) => (d * Math.PI) / 180;
  const R = 6371000;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function calcDistanceKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const km = haversineMeters(lat1, lng1, lat2, lng2) / 1000;
  return Math.round(km * 10) / 10;
}

export function estimateEtaMinutes(distanceKm: number): number {
  return Math.max(3, Math.round(distanceKm * 4 + 3));
}

export function formatDistanceLabel(distanceKm: number, lang: 'en' | 'hi' = 'en'): string {
  if (!Number.isFinite(distanceKm)) return '';
  if (distanceKm < 1) {
    const meters = Math.max(50, Math.round((distanceKm * 1000) / 50) * 50);
    return lang === 'hi' ? `${meters} मी दूर` : `${meters} m away`;
  }
  return lang === 'hi' ? `${distanceKm.toFixed(1)} km दूर` : `${distanceKm.toFixed(1)} km away`;
}

export function isWorkerLocationFresh(
  workerData: any,
  maxStaleMinutes = DEFAULT_MATCH_SETTINGS.gpsStaleMinutes,
  nowMs = Date.now()
): { fresh: boolean; ageMinutes: number | null; updatedAtMs: number } {
  const tsMs =
    getTimestampMs(workerData?.liveLocation?.updatedAt) ||
    getTimestampMs(workerData?.liveLocation?.lastUpdated) ||
    getTimestampMs(workerData?.liveLocation?.timestamp) ||
    getTimestampMs(workerData?.updatedAt);

  if (!tsMs) {
    return { fresh: true, ageMinutes: null, updatedAtMs: 0 };
  }

  const ageMs = Math.max(0, nowMs - tsMs);
  const ageMinutes = Math.round(ageMs / 60000);
  return {
    fresh: ageMs <= maxStaleMinutes * 60_000,
    ageMinutes,
    updatedAtMs: tsMs,
  };
}

/**
 * Billing-safe GPS write gate:
 * Skips Firestore writes while stationary; only writes once worker moved >= minMeters
 * AND minIntervalMs elapsed, OR on slow heartbeatMs (default 5 min) so GPS freshness stays valid.
 */
export function shouldPublishGpsUpdate(
  prev: { lat: number; lng: number; writtenAtMs: number } | null,
  next: { lat: number; lng: number },
  nowMs = Date.now(),
  opts: { minMeters?: number; minIntervalMs?: number; heartbeatMs?: number } = {}
): boolean {
  if (!prev) return true;
  const minMeters = opts.minMeters ?? DEFAULT_MATCH_SETTINGS.gpsThrottleMeters;
  const minIntervalMs = opts.minIntervalMs ?? DEFAULT_MATCH_SETTINGS.gpsThrottleSeconds * 1000;
  const heartbeatMs = opts.heartbeatMs ?? 300_000;

  const elapsedMs = nowMs - prev.writtenAtMs;
  if (elapsedMs >= heartbeatMs) return true;

  const movedMeters = haversineMeters(prev.lat, prev.lng, next.lat, next.lng);
  return movedMeters >= minMeters && elapsedMs >= minIntervalMs;
}

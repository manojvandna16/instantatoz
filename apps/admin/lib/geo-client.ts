export const APPROVED_WORKER_STATUSES = ['ACTIVE', 'APPROVED', 'VERIFIED'];

export function categoriesMatch(catA?: string | null, catB?: string | null): boolean {
  const a = String(catA || '').trim().toLowerCase();
  const b = String(catB || '').trim().toLowerCase();
  if (!a || !b) return false;
  if (a === b) return true;
  const tokA = a.split(/[\s/&,-]+/)[0];
  const tokB = b.split(/[\s/&,-]+/)[0];
  return tokA.length > 2 && tokB.length > 2 && tokA === tokB;
}

export function workerMatchesJobCategory(workerData: any, targetCategory?: string | null): boolean {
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

export function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const toRad = (d: number) => (d * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  return Math.round(R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)) * 10) / 10;
}

export function estimateEtaMinutes(distanceKm: number): number {
  return Math.max(3, Math.round(distanceKm * 4 + 3));
}

export function getMillis(val: any): number {
  if (!val) return 0;
  if (typeof val === 'number') return val;
  if (typeof val?.toMillis === 'function') return val.toMillis();
  if (typeof val?.seconds === 'number') return val.seconds * 1000;
  const parsed = Date.parse(String(val));
  return Number.isNaN(parsed) ? 0 : parsed;
}

export function getGpsFreshness(workerData: any, maxStaleMinutes = 30) {
  const tsMs =
    getMillis(workerData?.liveLocation?.updatedAt) ||
    getMillis(workerData?.liveLocation?.lastUpdated) ||
    getMillis(workerData?.liveLocation?.timestamp) ||
    getMillis(workerData?.updatedAt);

  if (!tsMs) {
    return { hasGps: Boolean(parseLatLng(workerData?.liveLocation)), fresh: true, ageMinutes: null as number | null };
  }
  const ageMinutes = Math.max(0, Math.round((Date.now() - tsMs) / 60000));
  return {
    hasGps: Boolean(parseLatLng(workerData?.liveLocation)),
    fresh: ageMinutes <= maxStaleMinutes,
    ageMinutes,
  };
}

export function buildGoogleMapsLink(lat: number, lng: number): string {
  return `https://www.google.com/maps?q=${lat},${lng}`;
}

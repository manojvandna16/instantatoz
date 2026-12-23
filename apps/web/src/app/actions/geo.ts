'use server';

import { adminDb } from '@/lib/firebase-admin';
import { findNearbyWorkersCore, type NearbySearchResponse, type NearbyWorkerResult } from '@/lib/geo-server';

export type NearbyWorker = NearbyWorkerResult;
export type { NearbySearchResponse };

export async function searchNearbyWorkers(
  customerLat: number,
  customerLng: number,
  radiusKm?: number,
  options?: {
    category?: string | null;
    autoExpand?: boolean;
  }
): Promise<NearbySearchResponse> {
  try {
    return await findNearbyWorkersCore({
      db: adminDb(),
      customerLat,
      customerLng,
      radiusKm,
      category: options?.category,
      autoExpand: options?.autoExpand,
    });
  } catch (error) {
    console.error('[searchNearbyWorkers] Error:', error);
    return {
      workers: [],
      requestedRadiusKm: radiusKm || 5,
      appliedRadiusKm: radiusKm || 5,
      expandedFromKm: null,
      settings: {
        matchRadiusKm: 5,
        maxExpandRadiusKm: 15,
        workerResponseTimeMin: 5,
        arrivalTimeLimitMin: 30,
        minRating: 3.5,
        gpsThrottleMeters: 75,
        gpsThrottleSeconds: 45,
        gpsStaleMinutes: 30,
      },
    };
  }
}

/**
 * Backwards-compatible wrapper used across client components.
 */
export async function getNearbyWorkers(
  customerLat: number,
  customerLng: number,
  radiusKm?: number
): Promise<NearbyWorker[]> {
  const res = await searchNearbyWorkers(customerLat, customerLng, radiusKm, { autoExpand: false });
  return res.workers;
}

import { NextResponse } from 'next/server';
import { geohashQueryBounds, distanceBetween } from 'geofire-common';
import { adminDb } from '@/lib/firebase-admin';
import { verifyAdmin } from '@/lib/verify-admin';
import {
  APPROVED_WORKER_STATUSES,
  estimateEtaMinutes,
  getGpsFreshness,
  parseLatLng,
  workerMatchesJobCategory,
} from '@/lib/geo-client';

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const claims = await verifyAdmin('jobs');
    if (!claims) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { id: jobId } = await params;
    const db = adminDb();
    const [jobSnap, cfgSnap] = await Promise.all([
      db.collection('jobs').doc(jobId).get(),
      db.collection('platformConfig').doc('main').get(),
    ]);

    if (!jobSnap.exists) {
      return NextResponse.json({ error: 'Job not found' }, { status: 404 });
    }

    const job = jobSnap.data()!;
    const cfg = cfgSnap.exists ? cfgSnap.data()! : {};
    const primaryKm = Number(cfg.matchRadius) > 0 ? Number(cfg.matchRadius) : 5;
    const maxExpandKm = Math.max(primaryKm, Number(cfg.maxExpandRadius) || 15);
    const staleMin = Number(cfg.gpsStaleMinutes) > 0 ? Number(cfg.gpsStaleMinutes) : 30;

    const jobCoords = parseLatLng(job.location || job);
    const assignedSet = new Set<string>(
      Array.isArray(job.assignedWorkerIds)
        ? job.assignedWorkerIds
        : job.workerIdAssigned
          ? [job.workerIdAssigned]
          : []
    );

    const workerDocsMap = new Map<string, FirebaseFirestore.QueryDocumentSnapshot>();

    // Bounded geohash query first when job has GPS (no full scan)
    if (jobCoords) {
      const bounds = geohashQueryBounds([jobCoords.lat, jobCoords.lng], maxExpandKm * 1000);
      const snaps = await Promise.all(
        bounds.map(([start, end]) =>
          db.collection('workers').where('geohash', '>=', start).where('geohash', '<=', end).get()
        )
      );
      for (const s of snaps) {
        for (const d of s.docs) workerDocsMap.set(d.id, d);
      }
    }

    // Also include up to 150 approved category/district workers so Admin sees local backups if GPS list is sparse
    if (workerDocsMap.size < 15) {
      const approvedSnap = await db
        .collection('workers')
        .where('verificationStatus', 'in', APPROVED_WORKER_STATUSES)
        .limit(150)
        .get();
      for (const d of approvedSnap.docs) {
        if (!workerDocsMap.has(d.id)) workerDocsMap.set(d.id, d);
      }
    }

    const jobDistrict = String(job.location?.district || '').trim().toLowerCase();
    const candidates: any[] = [];

    for (const doc of workerDocsMap.values()) {
      const w = doc.data();
      if (!APPROVED_WORKER_STATUSES.includes(w.verificationStatus)) continue;
      if (job.category && !workerMatchesJobCategory(w, job.category)) continue;

      const wCoords = parseLatLng(w.liveLocation);
      const freshness = getGpsFreshness(w, staleMin);
      const distKm =
        jobCoords && wCoords
          ? Math.round(distanceBetween([jobCoords.lat, jobCoords.lng], [wCoords.lat, wCoords.lng]) * 10) / 10
          : null;

      const wDistrict = String(
        w.registeredLocation?.district || (typeof w.address === 'object' ? w.address?.district : '') || ''
      )
        .trim()
        .toLowerCase();

      // Keep if within maxExpandKm OR same district / no district
      if (distKm !== null && distKm > maxExpandKm && jobDistrict && wDistrict && wDistrict !== jobDistrict) {
        continue;
      }
      if (distKm === null && jobDistrict && wDistrict && wDistrict !== jobDistrict) {
        continue;
      }

      candidates.push({
        id: doc.id,
        name: w.name || 'Worker',
        phone: w.phone || '',
        workerNumber: w.workerNumber || '',
        category: w.category || '',
        skills: Array.isArray(w.categories) && w.categories.length > 0 ? w.categories : (Array.isArray(w.skills) ? w.skills : []),
        isOnline: w.isOnline === true,
        status: w.status || (w.isOnline ? 'ONLINE' : 'OFFLINE'),
        rating: Number(w.stats?.averageRating ?? w.rating ?? 0),
        distanceKm: distKm,
        etaMinutes: distKm !== null ? estimateEtaMinutes(distKm) : null,
        hasGps: Boolean(wCoords),
        gpsFresh: freshness.fresh,
        gpsAgeMinutes: freshness.ageMinutes,
        lat: wCoords?.lat ?? null,
        lng: wCoords?.lng ?? null,
        district: w.registeredLocation?.district || '',
        alreadyAssigned: assignedSet.has(doc.id),
      });
    }

    candidates.sort((a, b) => {
      if (a.isOnline !== b.isOnline) return a.isOnline ? -1 : 1;
      if (a.distanceKm !== null && b.distanceKm !== null) return a.distanceKm - b.distanceKm;
      if (a.distanceKm !== null) return -1;
      if (b.distanceKm !== null) return 1;
      return (b.rating || 0) - (a.rating || 0);
    });

    return NextResponse.json({
      success: true,
      hasJobGps: Boolean(jobCoords),
      jobLat: jobCoords?.lat ?? null,
      jobLng: jobCoords?.lng ?? null,
      primaryRadiusKm: primaryKm,
      maxExpandRadiusKm: maxExpandKm,
      dispatchWave: Number(job.dispatchWave) || 1,
      dispatchTier: job.dispatchTier || 'STANDARD',
      workers: candidates.slice(0, 25),
    });
  } catch (error: any) {
    console.error('[admin nearby-workers] Error:', error);
    return NextResponse.json({ error: error.message || 'Internal Server Error' }, { status: 500 });
  }
}

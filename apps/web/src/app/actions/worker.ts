'use server';

import { adminDb } from '@/lib/firebase-admin';

const APPROVED_STATUSES = new Set(['ACTIVE', 'APPROVED', 'VERIFIED']);

export interface PublicWorkerProfile {
  id: string;
  name: string;
  profilePhoto: string | null;
  category: string;
  hourlyRate: number;
  skills: string[];
  experience: string;
  status: string;
  isOnline: boolean;
  lat: number | null;
  lng: number | null;
  stats: {
    completedJobs: number;
    averageRating: number;
    ratingCount: number;
  };
  workerNumber: string;
}

export async function getPublicWorkerProfile(workerId: string): Promise<PublicWorkerProfile | null> {
  try {
    const workerDoc = await adminDb().collection('workers').doc(workerId).get();
    if (!workerDoc.exists) return null;

    const data = workerDoc.data();
    if (!data) return null;

    if (!APPROVED_STATUSES.has(data.verificationStatus)) {
      return null;
    }

    const loc = data.liveLocation;
    const lat = typeof loc?.lat === 'number' ? loc.lat : typeof loc?.latitude === 'number' ? loc.latitude : null;
    const lng = typeof loc?.lng === 'number' ? loc.lng : typeof loc?.longitude === 'number' ? loc.longitude : null;

    return {
      id: workerDoc.id,
      name: data.name || 'Worker',
      profilePhoto: data.profilePhoto || data.profileUrl || data.photoUrl || null,
      category: data.category || 'General',
      hourlyRate: Number(data.hourlyRate) || 150,
      skills: Array.isArray(data.skills) ? data.skills : [],
      experience: data.experience || 'New',
      status: data.status || (data.isOnline ? 'ONLINE' : 'OFFLINE'),
      isOnline: Boolean(data.isOnline),
      lat,
      lng,
      stats: {
        completedJobs: data.completedJobs || data.stats?.completedJobs || 0,
        averageRating: data.averageRating || data.stats?.averageRating || data.rating || 0,
        ratingCount: data.ratingCount || data.stats?.ratingCount || 0,
      },
      workerNumber: data.workerNumber || '',
    };
  } catch (error) {
    console.error('Error fetching public worker profile:', error);
    return null;
  }
}

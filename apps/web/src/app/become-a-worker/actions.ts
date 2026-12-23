'use server';

import { adminDb, adminAuth, serializeFirestoreData } from '@/lib/firebase-admin';
import { FieldValue } from 'firebase-admin/firestore';
import { COLLECTIONS } from '@/lib/db';

export type WorkerRegistrationInput = {
  fullName: string;
  phone: string;
  email?: string;
  profilePhotoUrl: string;
  category: string;         // e.g. "Electrician" — was missing, now added
  skills: string[];         // Multiple skills array
  hourlyRate: number;       // Worker's rate per hour — was missing, now added
  experience: string;
  location: {
    country: string;
    state: string;
    stateId: string;
    district: string;
    districtId: string;
    tehsil: string;
    tehsilId: string;
    village: string;
    villageId: string;
  };
};


export async function registerWorkerAction(idToken: string, data: WorkerRegistrationInput) {
  try {
    // 1. Verify token securely
    const decodedToken = await adminAuth().verifyIdToken(idToken);
    const uid = decodedToken.uid;

    const workerRef = adminDb().collection(COLLECTIONS.WORKERS).doc(uid);
    const counterRef = adminDb().collection('counters').doc('workers');

    // 2. Transactionally get or create the worker document
    const result = await adminDb().runTransaction(async (transaction) => {
      const [workerDoc, counterDoc, legacyCounterDoc] = await Promise.all([
        transaction.get(workerRef),
        transaction.get(counterRef),
        transaction.get(adminDb().collection('counters').doc('worker')),
      ]);

      // Check for duplicate profile (allow re-registration if soft-deleted)
      if (workerDoc.exists && workerDoc.data()?.verificationStatus !== 'DELETED') {
        throw new Error('Worker profile already exists.');
      }

      // 3. Increment counter safely across unified counter docs
      const prevCount = Math.max(
        Number(counterDoc.data()?.value || 0),
        Number(legacyCounterDoc.data()?.value || 0),
        1
      );
      const count = prevCount + 1;
      
      transaction.set(counterRef, { value: count }, { merge: true });

      // 4. Format workerNumber
      const workerNumber = `WRK-${count.toString().padStart(6, '0')}`;
      const addressString = [
        data.location?.village,
        data.location?.tehsil,
        data.location?.district,
        data.location?.state,
      ].filter(Boolean).join(', ');

      // 5. Create worker profile
      const newWorkerData = {
        id: uid,
        uid,
        name: data.fullName,
        phone: data.phone,
        email: data.email || '',
        profilePhoto: data.profilePhotoUrl,
        profileUrl: data.profilePhotoUrl,
        category: data.category,
        skills: data.skills?.length ? data.skills : [data.category],
        hourlyRate: data.hourlyRate,
        experience: data.experience,
        registeredLocation: data.location,
        addressString,
        
        workerNumber,
        verificationStatus: 'PENDING',
        status: 'OFFLINE',
        isOnline: false,
        liveLocation: null,
        geohash: null,
        activeJobId: null,
        rating: 0,
        totalJobs: 0,
        consent: {
          workerTermsAccepted: true,
          workerTermsVersion: '2026-08-01',
          acceptedAt: FieldValue.serverTimestamp(),
        },
        stats: {
          completedJobs: 0,
          averageRating: 0,
          ratingCount: 0,
          totalEarnings: 0,
        },
        joinedAt: FieldValue.serverTimestamp(),
        createdAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
      };

      transaction.set(workerRef, newWorkerData);
      transaction.set(
        adminDb().collection(COLLECTIONS.USERS).doc(uid),
        {
          uid,
          name: data.fullName,
          phone: data.phone,
          ...(data.email ? { email: data.email } : {}),
          ...(data.profilePhotoUrl ? { profilePhoto: data.profilePhotoUrl, photoUrl: data.profilePhotoUrl } : {}),
          address: data.location,
          addressString,
          hasWorkerProfile: true,
          updatedAt: FieldValue.serverTimestamp(),
        },
        { merge: true }
      );

      return newWorkerData;
    });

    return { success: true, result: serializeFirestoreData(result) };
  } catch (error: any) {
    console.error('[WorkerRegistrationAction] Failed:', error);
    return { success: false, error: error.message };
  }
}

'use server';

import { adminDb, adminAuth, verifyIdToken } from '@/lib/firebase-admin';
import { FieldValue } from 'firebase-admin/firestore';
import { COLLECTIONS } from '@/lib/db';

export async function stopBeingWorker(idToken: string) {
  try {
    const decoded = await verifyIdToken(idToken);
    const uid = decoded.uid;

    const db = adminDb();
    const workerRef = db.collection(COLLECTIONS.WORKERS).doc(uid);
    const userRef = db.collection(COLLECTIONS.USERS).doc(uid);

    // Stop being a worker cleanly (frees geo queries, clears verificationStatus, preserves customer profile)
    const workerSnap = await workerRef.get();
    if (workerSnap.exists) {
      await workerRef.update({
        status: 'DELETED',
        verificationStatus: 'DELETED',
        isOnline: false,
        activeJobId: null,
        geohash: FieldValue.delete(),
        liveLocation: FieldValue.delete(),
        name: 'Anonymized Worker',
        profilePhoto: '',
        profileUrl: '',
        phone: 'Anonymized',
        updatedAt: FieldValue.serverTimestamp(),
      });
    }

    // Clear worker device push tokens and reset user's worker flags
    const devSnap = await workerRef.collection('devices').get();
    if (!devSnap.empty) {
      const batch = db.batch();
      devSnap.docs.forEach((d) => batch.delete(d.ref));
      await batch.commit();
    }

    await userRef.set(
      {
        hasWorkerProfile: false,
        activeMode: 'customer',
        updatedAt: FieldValue.serverTimestamp(),
      },
      { merge: true }
    );

    return { success: true };
  } catch (err: any) {
    console.error('stopBeingWorker error:', err);
    return { success: false, error: err.message };
  }
}

export async function deleteFullAccount(idToken: string) {
  try {
    const decoded = await verifyIdToken(idToken);
    const uid = decoded.uid;

    // We must process Firestore BEFORE deleting the Auth user
    const db = adminDb();
    const userRef = db.collection(COLLECTIONS.USERS).doc(uid);
    const workerRef = db.collection(COLLECTIONS.WORKERS).doc(uid);

    // 1. Soft Delete / Anonymize Customer Profile
    const userDoc = await userRef.get();
    if (userDoc.exists) {
      await userRef.update({
        status: 'DELETED',
        hasWorkerProfile: false,
        activeMode: 'customer',
        phone: 'Anonymized',
        email: FieldValue.delete(),
        updatedAt: FieldValue.serverTimestamp(),
      });
    }

    // 2. Soft Delete / Anonymize Worker Profile & clear location/devices
    const workerDoc = await workerRef.get();
    if (workerDoc.exists) {
      await workerRef.update({
        status: 'DELETED',
        verificationStatus: 'DELETED',
        isOnline: false,
        activeJobId: null,
        geohash: FieldValue.delete(),
        liveLocation: FieldValue.delete(),
        name: 'Anonymized Worker',
        profilePhoto: '',
        profileUrl: '',
        phone: 'Anonymized',
        email: FieldValue.delete(),
        updatedAt: FieldValue.serverTimestamp(),
      });
    }

    const [uDevs, wDevs] = await Promise.all([
      userRef.collection('devices').get(),
      workerRef.collection('devices').get(),
    ]);
    if (!uDevs.empty || !wDevs.empty) {
      const batch = db.batch();
      uDevs.docs.forEach((d) => batch.delete(d.ref));
      wDevs.docs.forEach((d) => batch.delete(d.ref));
      await batch.commit();
    }

    // 3. Delete Firebase Auth User (prevents future logins)
    await adminAuth().deleteUser(uid);

    return { success: true };
  } catch (err: any) {
    console.error('deleteFullAccount error:', err);
    return { success: false, error: err.message };
  }
}

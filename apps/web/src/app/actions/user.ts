'use server';

import { adminDb, adminAuth, serializeFirestoreData } from '@/lib/firebase-admin';
import { FieldValue } from 'firebase-admin/firestore';
import { COLLECTIONS } from '@/lib/db';

const DEFAULT_CONSENT = {
  termsVersion: '2026-08-01',
  privacyVersion: '2026-08-01',
};

export async function getOrCreateUserProfile(
  idToken: string,
  consentVersions?: { termsVersion: string; privacyVersion: string }
) {
  try {
    const decodedToken = await adminAuth().verifyIdToken(idToken);
    const uid = decodedToken.uid;
    const phone = decodedToken.phone_number || '';
    const email = decodedToken.email || '';
    const name = decodedToken.name || (email ? email.split('@')[0] : 'User');
    const photoUrl = decodedToken.picture || null;

    const userRef = adminDb().collection(COLLECTIONS.USERS).doc(uid);
    const counterRef = adminDb().collection('counters').doc('users');

    const result = await adminDb().runTransaction(async (transaction) => {
      const [userDoc, counterDoc] = await Promise.all([
        transaction.get(userRef),
        transaction.get(counterRef),
      ]);

      if (userDoc.exists) {
        const existing = userDoc.data() || {};
        // Backfill Google name/email/photo if previously empty
        const backfill: Record<string, any> = {};
        if (!existing.uid) backfill.uid = uid;
        if (!existing.name && name) backfill.name = name;
        if (!existing.email && email) backfill.email = email;
        if (!existing.photoUrl && photoUrl) backfill.photoUrl = photoUrl;
        if (Object.keys(backfill).length > 0) {
          backfill.updatedAt = FieldValue.serverTimestamp();
          transaction.update(userRef, backfill);
        }
        return { isNew: false, data: { ...existing, ...backfill } };
      }

      const versions = consentVersions || DEFAULT_CONSENT;
      const count = (counterDoc.exists ? counterDoc.data()?.value || 0 : 0) + 1;
      transaction.set(counterRef, { value: count }, { merge: true });

      const userNumber = `USR-${count.toString().padStart(6, '0')}`;
      const newUserData = {
        id: uid,
        uid,
        userNumber,
        name,
        email,
        phone,
        photoUrl,
        profilePhoto: photoUrl,
        status: 'ACTIVE',
        hasWorkerProfile: false,
        activeMode: 'customer',
        consent: {
          termsAccepted: true,
          privacyPolicyAccepted: true,
          termsVersion: versions.termsVersion,
          privacyVersion: versions.privacyVersion,
          acceptedAt: FieldValue.serverTimestamp(),
        },
        createdAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
      };

      transaction.set(userRef, newUserData);
      return { isNew: true, data: newUserData };
    });

    return { success: true, result: serializeFirestoreData(result) };
  } catch (error: any) {
    console.error('[UserAction] Failed to get or create user profile:', error);
    return { success: false, error: error.message };
  }
}

export async function updateUserContactProfile(
  idToken: string,
  payload: {
    name?: string;
    phone?: string;
    address?: {
      country?: string;
      state?: string;
      district?: string;
      tehsil?: string;
      villageOrWard?: string;
      locality?: string;
    };
    addressString?: string;
  }
) {
  try {
    const decoded = await adminAuth().verifyIdToken(idToken);
    const uid = decoded.uid;

    const updates: Record<string, any> = {
      updatedAt: FieldValue.serverTimestamp(),
    };
    if (typeof payload.name === 'string' && payload.name.trim()) {
      updates.name = payload.name.trim();
    }
    if (typeof payload.phone === 'string') {
      updates.phone = payload.phone.trim();
    }
    if (payload.address && typeof payload.address === 'object') {
      updates.address = payload.address;
    }
    if (typeof payload.addressString === 'string') {
      updates.addressString = payload.addressString.trim();
    }

    const db = adminDb();
    await db.collection(COLLECTIONS.USERS).doc(uid).set(updates, { merge: true });

    // Also mirror updated contact details to worker profile if registered
    const workerRef = db.collection(COLLECTIONS.WORKERS).doc(uid);
    const workerSnap = await workerRef.get();
    if (workerSnap.exists && workerSnap.data()?.verificationStatus !== 'DELETED') {
      const workerUpdates: Record<string, any> = {
        updatedAt: FieldValue.serverTimestamp(),
      };
      if (updates.name) workerUpdates.name = updates.name;
      if (typeof updates.phone === 'string') workerUpdates.phone = updates.phone;
      if (updates.addressString) workerUpdates.addressString = updates.addressString;
      if (updates.address) {
        workerUpdates.registeredLocation = {
          state: updates.address.state || '',
          district: updates.address.district || '',
          tehsil: updates.address.tehsil || '',
          village: updates.address.villageOrWard || '',
        };
      }
      await workerRef.set(workerUpdates, { merge: true });
    }
    return { success: true };
  } catch (error: any) {
    console.error('[UserAction] updateUserContactProfile error:', error);
    return { success: false, error: error.message };
  }
}

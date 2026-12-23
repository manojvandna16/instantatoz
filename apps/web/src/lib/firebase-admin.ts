import { initializeApp, getApps, cert, type App } from 'firebase-admin/app';
import { getFirestore as getAdminFirestore } from 'firebase-admin/firestore';
import { getAuth as getAdminAuth } from 'firebase-admin/auth';
import { getStorage as getAdminStorage } from 'firebase-admin/storage';

const DEFAULT_PROJECT_ID = 'instantatoz';
const DEFAULT_STORAGE_BUCKET = 'instantatoz.firebasestorage.app';

export function getAdminApp(): App {
  if (getApps().length > 0) return getApps()[0];

  const rawProjectId =
    process.env.FIREBASE_PROJECT_ID ||
    process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID ||
    DEFAULT_PROJECT_ID;
  const projectId = rawProjectId.replace(/^["']|["']$/g, '');
  const clientEmail = process.env.FIREBASE_CLIENT_EMAIL?.replace(/^["']|["']$/g, '');
  let privateKey = process.env.FIREBASE_PRIVATE_KEY;

  if (privateKey) {
    privateKey = privateKey.replace(/^["']|["']$/g, '').replace(/\\n/g, '\n');
  }

  if (!clientEmail || !privateKey) {
    throw new Error(
      'Firebase Admin credentials (FIREBASE_CLIENT_EMAIL / FIREBASE_PRIVATE_KEY) are missing on server.'
    );
  }

  return initializeApp({
    credential: cert({
      projectId,
      clientEmail,
      privateKey,
    }),
    storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET || DEFAULT_STORAGE_BUCKET,
  });
}

/** Admin Firestore — bypasses security rules (server-only) */
export const adminDb = () => getAdminFirestore(getAdminApp());

/** Admin Auth — verify ID tokens, manage users (server-only) */
export const adminAuth = () => getAdminAuth(getAdminApp());

/** Admin Storage — upload/manage files server-side */
export const adminStorage = () => getAdminStorage(getAdminApp());

/** Verify a Firebase ID token from an incoming API request. */
export async function verifyIdToken(idToken: string) {
  return adminAuth().verifyIdToken(idToken);
}

/** Convert Firestore Admin values (Timestamp, GeoPoint, FieldValue) into plain JSON-safe data for Client Components. */
export function serializeFirestoreData<T>(value: T): T {
  if (value === null || value === undefined || typeof value !== 'object') {
    return value;
  }
  if (value instanceof Date) {
    return value.toISOString() as unknown as T;
  }
  const maybeWithToDate = value as unknown as { toDate?: () => Date };
  if (typeof maybeWithToDate.toDate === 'function') {
    return maybeWithToDate.toDate().toISOString() as unknown as T;
  }
  if (Array.isArray(value)) {
    return value.map((item) => serializeFirestoreData(item)) as unknown as T;
  }
  const proto = Object.getPrototypeOf(value);
  if (proto !== Object.prototype && proto !== null) {
    const obj = value as Record<string, unknown>;
    if (typeof obj.latitude === 'number' && typeof obj.longitude === 'number') {
      return { latitude: obj.latitude, longitude: obj.longitude } as unknown as T;
    }
    if (typeof obj._seconds === 'number') {
      return new Date(obj._seconds * 1000).toISOString() as unknown as T;
    }
    return new Date().toISOString() as unknown as T;
  }
  const plain: Record<string, unknown> = {};
  for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
    plain[key] = serializeFirestoreData(val);
  }
  return plain as T;
}

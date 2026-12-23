// =============================================================
// Firebase Auth Helpers — Instantatoz
// apps/web/src/lib/auth.ts
// Google Sign-In (primary & sole auth across Web PWA + Mobile)
// =============================================================

import {
  GoogleAuthProvider,
  signInWithPopup,
  signInWithRedirect,
  getRedirectResult,
  signOut as firebaseSignOut,
  onAuthStateChanged,
  type User,
} from 'firebase/auth';
import { auth } from './firebase';

/**
 * Sign in or sign up with Google.
 * Always tries signInWithPopup first (reliable in desktop Chrome & Android WebAPK/PWA without
 * third-party redirect cookie partitioning), falling back to signInWithRedirect only when popups
 * are explicitly blocked or unsupported.
 */
export async function signInWithGoogle(): Promise<User | null> {
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });

  try {
    const result = await signInWithPopup(auth, provider);
    return result.user;
  } catch (err: any) {
    if (
      err?.code === 'auth/popup-blocked' ||
      err?.code === 'auth/operation-not-supported-in-this-environment'
    ) {
      await signInWithRedirect(auth, provider);
      return null;
    }
    throw err;
  }
}

/**
 * Resolve any pending Google redirect login result on page load.
 */
export async function completeGoogleRedirect(): Promise<User | null> {
  try {
    const result = await getRedirectResult(auth);
    return result?.user || null;
  } catch {
    return null;
  }
}

/** Sign out the currently authenticated user */
export async function signOut(): Promise<void> {
  await firebaseSignOut(auth);
}

/** Subscribe to auth state changes */
export function onAuthChange(callback: (user: User | null) => void): () => void {
  return onAuthStateChanged(auth, callback);
}

/** Get currently signed-in Firebase user */
export function getCurrentUser(): User | null {
  return auth.currentUser;
}

/** Get current user's Firebase ID token */
export async function getIdToken(forceRefresh = false): Promise<string | null> {
  if (!auth.currentUser) return null;
  return auth.currentUser.getIdToken(forceRefresh);
}

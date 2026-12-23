'use client';

import { useEffect, useRef } from 'react';
import { usePathname } from 'next/navigation';
import { logPageView } from '@/lib/analytics';
import { onAuthChange, completeGoogleRedirect } from '@/lib/auth';
import { getOrCreateUserProfile } from '@/app/actions/user';

/**
 * Initializes page-view analytics, Google redirect completion,
 * and USR-XXXXXX Firestore user profile synchronization.
 */
export function FirebaseProvider({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const initializedUid = useRef<string | null>(null);

  useEffect(() => {
    if (pathname) {
      logPageView(document.title, pathname);
    }
  }, [pathname]);

  useEffect(() => {
    completeGoogleRedirect().catch(() => null);

    const unsubscribe = onAuthChange(async (user) => {
      if (!user) {
        initializedUid.current = null;
        return;
      }
      if (initializedUid.current === user.uid) return;
      initializedUid.current = user.uid;

      try {
        const token = await user.getIdToken();
        let consent = undefined;
        try {
          const consentJson = sessionStorage.getItem('pendingConsent');
          if (consentJson) {
            consent = JSON.parse(consentJson);
          }
        } catch {
          // ignore storage access issues
        }

        const res = await getOrCreateUserProfile(token, consent);
        if (res.success) {
          try {
            sessionStorage.removeItem('pendingConsent');
          } catch {
            // ignore
          }
        } else {
          initializedUid.current = null;
        }
      } catch (error) {
        console.error('Failed to initialize user profile:', error);
        initializedUid.current = null;
      }
    });

    return () => unsubscribe();
  }, []);

  return <>{children}</>;
}

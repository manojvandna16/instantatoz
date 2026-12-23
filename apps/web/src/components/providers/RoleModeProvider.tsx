'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { doc, onSnapshot } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { useAuth } from '@/components/providers/AuthProvider';

export type AppRoleMode = 'customer' | 'worker';

const MODE_KEY = 'instantatoz_mode';
const APPROVED_STATUSES = ['ACTIVE', 'APPROVED', 'VERIFIED'];

interface RoleModeContextValue {
  roleMode: AppRoleMode;
  hydrated: boolean;
  setRoleMode: (next: AppRoleMode, options?: { navigate?: boolean }) => void;
  workerProfile: any | null;
  workerChecked: boolean;
  isApprovedWorker: boolean;
}

const RoleModeContext = createContext<RoleModeContextValue>({
  roleMode: 'customer',
  hydrated: false,
  setRoleMode: () => {},
  workerProfile: null,
  workerChecked: false,
  isApprovedWorker: false,
});

export function RoleModeProvider({ children }: { children: React.ReactNode }) {
  const { user, loading: authLoading } = useAuth();
  const router = useRouter();
  const pathname = usePathname();

  const [roleMode, setRoleModeState] = useState<AppRoleMode>('customer');
  const [hydrated, setHydrated] = useState(false);
  const [workerProfile, setWorkerProfile] = useState<any | null>(null);
  const [workerChecked, setWorkerChecked] = useState(false);

  // Load persisted role on mount (default strictly 'customer')
  useEffect(() => {
    try {
      const saved = localStorage.getItem(MODE_KEY);
      if (saved === 'worker' || saved === 'customer') {
        setRoleModeState(saved);
      }
    } catch {
      // ignore storage failure
    } finally {
      setHydrated(true);
    }

    const onExternalModeChange = (evt: Event) => {
      const detail = (evt as CustomEvent)?.detail;
      if (detail === 'worker' || detail === 'customer') {
        setRoleModeState(detail);
      }
    };
    window.addEventListener('instantatoz:mode-change', onExternalModeChange);
    return () => window.removeEventListener('instantatoz:mode-change', onExternalModeChange);
  }, []);

  // Live worker verification listener so Admin approval status is always up to date
  useEffect(() => {
    if (authLoading) return;
    if (!user?.uid) {
      setWorkerProfile(null);
      setWorkerChecked(true);
      return;
    }

    const unsub = onSnapshot(
      doc(db, 'workers', user.uid),
      (snap) => {
        const w = snap.exists() ? snap.data() : null;
        setWorkerProfile(w && w.verificationStatus !== 'DELETED' ? { id: snap.id, ...w } : null);
        setWorkerChecked(true);
      },
      () => {
        setWorkerChecked(true);
      }
    );

    return () => unsub();
  }, [user?.uid, authLoading]);

  const isApprovedWorker = Boolean(
    workerProfile && APPROVED_STATUSES.includes(workerProfile.verificationStatus)
  );

  const setRoleMode = useCallback(
    (next: AppRoleMode, options?: { navigate?: boolean }) => {
      setRoleModeState(next);
      try {
        localStorage.setItem(MODE_KEY, next);
        window.dispatchEvent(new CustomEvent('instantatoz:mode-change', { detail: next }));
      } catch {
        // ignore storage errors
      }

      if (options?.navigate === false) return;

      if (next === 'worker') {
        if (!user) {
          router.push('/app');
        } else if (isApprovedWorker) {
          if (!pathname?.startsWith('/become-a-worker/dashboard')) {
            router.push('/become-a-worker/dashboard');
          }
        } else if (workerProfile) {
          if (!pathname?.startsWith('/become-a-worker/status')) {
            router.push('/become-a-worker/status');
          }
        } else {
          if (pathname !== '/app' && !pathname?.startsWith('/become-a-worker/register')) {
            router.push('/app');
          }
        }
      } else {
        // Switched back to Customer mode: move off Worker-only routes
        if (pathname?.startsWith('/become-a-worker')) {
          router.push('/app');
        }
      }
    },
    [user, isApprovedWorker, workerProfile, pathname, router]
  );

  return (
    <RoleModeContext.Provider
      value={{
        roleMode,
        hydrated,
        setRoleMode,
        workerProfile,
        workerChecked,
        isApprovedWorker,
      }}
    >
      {children}
    </RoleModeContext.Provider>
  );
}

export function useRoleMode() {
  return useContext(RoleModeContext);
}

// lib/auth-context.tsx — Admin Auth Context (Email/Password, Google Sign-In, Password Reset)
'use client';

import { createContext, useContext, useEffect, useState } from 'react';
import {
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signInWithPopup,
  GoogleAuthProvider,
  sendPasswordResetEmail,
  signOut,
  User,
} from 'firebase/auth';
import { getFirebaseAuth } from './firebase';
import { isAdminRole } from './roles';
import type { AdminUser } from '@/types';

interface AuthContextType {
  user: User | null;
  adminUser: AdminUser | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<void>;
  loginWithGoogle: () => Promise<void>;
  resetPassword: (email: string) => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType>({
  user: null,
  adminUser: null,
  loading: true,
  login: async () => {},
  loginWithGoogle: async () => {},
  resetPassword: async () => {},
  logout: async () => {},
});

async function establishAdminSession(firebaseUser: User) {
  await firebaseUser.getIdTokenResult(true);
  const idTokenResult = await firebaseUser.getIdTokenResult();
  const claims = idTokenResult.claims;
  if (claims.admin !== true || !isAdminRole(claims.role)) {
    await signOut(getFirebaseAuth());
    throw new Error('Access denied. This account is not authorized as an admin.');
  }

  const token = await firebaseUser.getIdToken();
  const sessionResponse = await fetch('/api/auth/session', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ token }),
  });
  if (!sessionResponse.ok) {
    const data = await sessionResponse.json().catch(() => ({ error: 'Session creation failed' }));
    throw new Error(data.error || 'Failed to create session');
  }
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [adminUser, setAdminUser] = useState<AdminUser | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const firebaseAuth = getFirebaseAuth();

    const unsubscribe = onAuthStateChanged(firebaseAuth, async (firebaseUser) => {
      if (firebaseUser) {
        setUser(firebaseUser);
        try {
          const idTokenResult = await firebaseUser.getIdTokenResult();
          const claims = idTokenResult.claims;
          if (claims.admin === true && isAdminRole(claims.role)) {
            setAdminUser({
              uid: firebaseUser.uid,
              email: firebaseUser.email || '',
              role: claims.role,
              name: firebaseUser.displayName || 'Admin',
              createdAt: new Date().toISOString(),
              active: true,
            });
          } else {
            setAdminUser(null);
          }
        } catch {
          setAdminUser(null);
        }
      } else {
        setUser(null);
        setAdminUser(null);
      }
      setLoading(false);
    });
    return unsubscribe;
  }, []);

  const login = async (email: string, password: string) => {
    const firebaseAuth = getFirebaseAuth();
    const cred = await signInWithEmailAndPassword(firebaseAuth, email, password);
    await establishAdminSession(cred.user);
  };

  const loginWithGoogle = async () => {
    const firebaseAuth = getFirebaseAuth();
    const provider = new GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'select_account' });
    const cred = await signInWithPopup(firebaseAuth, provider);
    await establishAdminSession(cred.user);
  };

  const resetPassword = async (email: string) => {
    const firebaseAuth = getFirebaseAuth();
    await sendPasswordResetEmail(firebaseAuth, email.trim());
  };

  const logout = async () => {
    await signOut(getFirebaseAuth());
    await fetch('/api/auth/session', { method: 'DELETE' });
    window.location.href = '/';
  };

  return (
    <AuthContext.Provider value={{ user, adminUser, loading, login, loginWithGoogle, resetPassword, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);

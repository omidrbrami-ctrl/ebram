import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut as firebaseSignOut,
  type User,
} from 'firebase/auth';
import {
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import {
  BOOTSTRAP_ADMIN_EMAIL,
  OperationType,
  auth,
  db,
  googleProvider,
  handleFirestoreError,
} from './config';
import type { StaffRole, UserProfile } from '../types/commerce';

interface AuthContextValue {
  user: User | null;
  profile: UserProfile | null;
  staffRole: StaffRole | null;
  isStaff: boolean;
  isAdmin: boolean;
  isSuperAdmin: boolean;
  authReady: boolean;
  authError: string | null;
  signInWithGoogle: () => Promise<void>;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<void>;
  updateProfileFields: (
    patch: Partial<Pick<UserProfile, 'displayName' | 'phone' | 'locale' | 'currency' | 'marketingOptIn' | 'deletionRequestedAt'>>,
  ) => Promise<void>;
  getIdToken: () => Promise<string | null>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [staffRole, setStaffRole] = useState<StaffRole | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const loadUserRecords = useCallback(async (fbUser: User) => {
    const userRef = doc(db, 'users', fbUser.uid);
    let loadedProfile: UserProfile | null = null;
    try {
      const snap = await getDoc(userRef);
      if (snap.exists()) {
        loadedProfile = snap.data() as UserProfile;
      } else if (fbUser.email && fbUser.emailVerified) {
        const fresh: Omit<UserProfile, 'createdAt' | 'updatedAt'> & {
          createdAt: ReturnType<typeof serverTimestamp>;
          updatedAt: ReturnType<typeof serverTimestamp>;
        } = {
          uid: fbUser.uid,
          email: fbUser.email,
          displayName: (fbUser.displayName || fbUser.email.split('@')[0] || 'Customer').slice(0, 120),
          role: 'customer',
          locale: 'en',
          currency: 'USD',
          loyaltyPoints: 0,
          storeCreditCents: 0,
          marketingOptIn: false,
          twoFactorEnabled: false,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        };
        await setDoc(userRef, fresh);
        loadedProfile = { ...fresh, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() };
      }
    } catch (err) {
      console.error('Profile sync error:', err);
    }

    let resolvedRole: StaffRole | null = null;
    if (fbUser.email === BOOTSTRAP_ADMIN_EMAIL && fbUser.emailVerified) {
      resolvedRole = 'super_admin';
    } else {
      try {
        const adminSnap = await getDoc(doc(db, 'admins', fbUser.uid));
        if (adminSnap.exists()) {
          resolvedRole = (adminSnap.data()?.role as StaffRole) ?? null;
        }
      } catch {
        resolvedRole = null;
      }
    }

    setProfile(loadedProfile);
    setStaffRole(resolvedRole);
  }, []);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (fbUser) => {
      setUser(fbUser);
      if (fbUser) {
        await loadUserRecords(fbUser);
      } else {
        setProfile(null);
        setStaffRole(null);
      }
      setAuthReady(true);
    });
    return unsub;
  }, [loadUserRecords]);

  const signInWithGoogle = useCallback(async () => {
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Sign-in was cancelled.';
      if (!msg.includes('popup-closed-by-user')) {
        setAuthError('Unable to complete Google sign-in. Please allow popups and try again.');
      }
    }
  }, []);

  const signOut = useCallback(async () => {
    setAuthError(null);
    await firebaseSignOut(auth);
  }, []);

  const refreshProfile = useCallback(async () => {
    if (auth.currentUser) {
      await loadUserRecords(auth.currentUser);
    }
  }, [loadUserRecords]);

  const updateProfileFields = useCallback(
    async (
      patch: Partial<
        Pick<
          UserProfile,
          'displayName' | 'phone' | 'locale' | 'currency' | 'marketingOptIn' | 'deletionRequestedAt'
        >
      >,
    ) => {
      if (!auth.currentUser) return;
      const path = `users/${auth.currentUser.uid}`;
      try {
        await updateDoc(doc(db, 'users', auth.currentUser.uid), {
          ...patch,
          updatedAt: serverTimestamp(),
        });
        setProfile((prev) => (prev ? { ...prev, ...patch } : prev));
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, path);
      }
    },
    [],
  );

  const getIdToken = useCallback(async () => {
    if (!auth.currentUser) return null;
    try {
      return await auth.currentUser.getIdToken();
    } catch {
      return null;
    }
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      profile,
      staffRole,
      isStaff: staffRole !== null,
      isAdmin: staffRole === 'super_admin' || staffRole === 'store_admin',
      isSuperAdmin: staffRole === 'super_admin',
      authReady,
      authError,
      signInWithGoogle,
      signOut,
      refreshProfile,
      updateProfileFields,
      getIdToken,
    }),
    [
      user,
      profile,
      staffRole,
      authReady,
      authError,
      signInWithGoogle,
      signOut,
      refreshProfile,
      updateProfileFields,
      getIdToken,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}

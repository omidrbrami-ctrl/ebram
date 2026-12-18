import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import { BOOTSTRAP_ADMIN_EMAIL, OperationType } from './errors';
import { useI18n } from '../i18n';
import type { StaffRole, UserProfile } from '../types/commerce';

const REDIRECT_FLAG = 'arsenal_auth_redirect_pending';
const SESSION_HINT_KEY = 'arsenal_has_session_v1';

const EAGER_AUTH_PREFIXES = ['/account', '/console', '/checkout', '/vendors', '/support'];

type FirebaseRuntime = {
  cfg: typeof import('./config');
  fbAuth: typeof import('firebase/auth');
  fbStore: typeof import('firebase/firestore');
};

let runtimePromise: Promise<FirebaseRuntime> | null = null;

function loadFirebaseRuntime(): Promise<FirebaseRuntime> {
  if (!runtimePromise) {
    runtimePromise = Promise.all([
      import('./config'),
      import('firebase/auth'),
      import('firebase/firestore'),
    ]).then(([cfg, fbAuth, fbStore]) => ({ cfg, fbAuth, fbStore }));
  }
  return runtimePromise;
}

function shouldBootAuthImmediately(): boolean {
  if (typeof window === 'undefined') return false;
  const p = window.location.pathname || '/';
  if (EAGER_AUTH_PREFIXES.some((prefix) => p === prefix || p.startsWith(`${prefix}/`))) {
    return true;
  }
  try {
    if (window.sessionStorage.getItem(REDIRECT_FLAG) === '1') return true;
    if (window.localStorage.getItem(SESSION_HINT_KEY) === '1') return true;
  } catch {
    // ignore restricted storage
  }
  return false;
}

function isTopLevelWindow(): boolean {
  try {
    return typeof window !== 'undefined' && window.self === window.top;
  } catch {
    return false;
  }
}

function extractAuthErrorCode(err: unknown): string {
  if (err && typeof err === 'object' && 'code' in err && typeof (err as { code?: unknown }).code === 'string') {
    return (err as { code: string }).code;
  }
  const msg = err instanceof Error ? err.message : String(err ?? '');
  const match = msg.match(/\((auth\/[a-z0-9-]+)\)/i);
  if (match) return match[1].toLowerCase();
  return 'auth/unknown';
}

interface AuthErrorState {
  code: string;
  reason?: 'redirect_lost';
}

interface AuthContextValue {
  user: User | null;
  profile: UserProfile | null;
  staffRole: StaffRole | null;
  isStaff: boolean;
  isAdmin: boolean;
  isSuperAdmin: boolean;
  authReady: boolean;
  signingIn: boolean;
  authError: string | null;
  authErrorCode: string | null;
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
  const { t } = useI18n();
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [staffRole, setStaffRole] = useState<StaffRole | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [signingIn, setSigningIn] = useState(false);
  const [authErrorState, setAuthErrorState] = useState<AuthErrorState | null>(null);
  const signingInRef = useRef(false);
  const loadSeqRef = useRef(0);
  const runtimeRef = useRef<FirebaseRuntime | null>(null);

  const loadUserRecords = useCallback(async (fbUser: User, rt?: FirebaseRuntime) => {
    const seq = ++loadSeqRef.current;
    const { cfg, fbStore } = rt ?? (await loadFirebaseRuntime());
    const userRef = fbStore.doc(cfg.db, 'users', fbUser.uid);
    let loadedProfile: UserProfile | null = null;
    try {
      const snap = await fbStore.getDoc(userRef);
      if (snap.exists()) {
        loadedProfile = snap.data() as UserProfile;
      } else if (fbUser.email && fbUser.emailVerified) {
        const fresh = {
          uid: fbUser.uid,
          email: fbUser.email,
          displayName: (fbUser.displayName || fbUser.email.split('@')[0] || 'Customer').slice(0, 120),
          role: 'customer' as const,
          locale: (() => {
            try {
              return window.localStorage.getItem('arsenal_locale_v1') === 'en' ? ('en' as const) : ('fa' as const);
            } catch {
              return 'fa' as const;
            }
          })(),
          currency: 'USD' as const,
          loyaltyPoints: 0,
          storeCreditCents: 0,
          marketingOptIn: false,
          twoFactorEnabled: false,
          createdAt: fbStore.serverTimestamp(),
          updatedAt: fbStore.serverTimestamp(),
        };
        await fbStore.setDoc(userRef, fresh);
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
        const adminSnap = await fbStore.getDoc(fbStore.doc(cfg.db, 'admins', fbUser.uid));
        if (adminSnap.exists()) {
          resolvedRole = (adminSnap.data()?.role as StaffRole) ?? null;
        }
      } catch {
        resolvedRole = null;
      }
    }

    if (loadSeqRef.current !== seq) return;
    setProfile(loadedProfile);
    setStaffRole(resolvedRole);
  }, []);

  useEffect(() => {
    let active = true;
    let started = false;
    let unsub: (() => void) | null = null;
    let readyFallback: number | null = null;
    let deferTimer: number | null = null;

    const cleanupTriggers = () => {
      window.removeEventListener('pointerdown', startBoot);
      window.removeEventListener('keydown', startBoot);
      window.removeEventListener('touchstart', startBoot);
      window.removeEventListener('scroll', startBoot);
      window.removeEventListener('popstate', startBoot);
      window.removeEventListener('load', scheduleAfterLoad);
      if (deferTimer !== null) {
        window.clearTimeout(deferTimer);
        deferTimer = null;
      }
    };

    const startBoot = () => {
      if (started || !active) return;
      started = true;
      cleanupTriggers();

      readyFallback = window.setTimeout(() => {
        if (active) setAuthReady(true);
      }, 5000);

      void loadFirebaseRuntime()
        .then((rt) => {
          if (!active) return;
          runtimeRef.current = rt;
          const { cfg, fbAuth } = rt;

          unsub = fbAuth.onAuthStateChanged(cfg.auth, async (fbUser) => {
            if (!active) return;
            setUser(fbUser);
            try {
              if (fbUser) window.localStorage.setItem(SESSION_HINT_KEY, '1');
              else window.localStorage.removeItem(SESSION_HINT_KEY);
            } catch {
              // ignore storage errors
            }
            if (fbUser) {
              setAuthErrorState(null);
              if (fbUser.email === BOOTSTRAP_ADMIN_EMAIL && fbUser.emailVerified) {
                setStaffRole('super_admin');
              }
              await Promise.race([
                loadUserRecords(fbUser, rt),
                new Promise<void>((resolve) => window.setTimeout(resolve, 4500)),
              ]);
            } else {
              loadSeqRef.current += 1;
              setProfile(null);
              setStaffRole(null);
            }
            if (active) {
              if (readyFallback !== null) window.clearTimeout(readyFallback);
              setAuthReady(true);
            }
          });

          if (isTopLevelWindow()) {
            let hadPendingRedirect = false;
            try {
              hadPendingRedirect = window.sessionStorage.getItem(REDIRECT_FLAG) === '1';
            } catch {
              hadPendingRedirect = false;
            }

            if (hadPendingRedirect) {
              void fbAuth
                .getRedirectResult(cfg.auth)
                .then(async (result) => {
                  try {
                    window.sessionStorage.removeItem(REDIRECT_FLAG);
                  } catch {
                    // ignore cleanup failures
                  }
                  if (!active) return;
                  if (result?.user) {
                    setAuthErrorState(null);
                    return;
                  }
                  await cfg.auth.authStateReady();
                  if (active && !cfg.auth.currentUser) {
                    setAuthErrorState({ code: 'auth/redirect-cancelled', reason: 'redirect_lost' });
                  }
                })
                .catch((err) => {
                  try {
                    window.sessionStorage.removeItem(REDIRECT_FLAG);
                  } catch {
                    // ignore cleanup failures
                  }
                  if (!active) return;
                  const code = extractAuthErrorCode(err);
                  console.error('Google redirect sign-in error:', code, err);
                  if (code !== 'auth/popup-closed-by-user' && code !== 'auth/cancelled-popup-request') {
                    setAuthErrorState({ code });
                  }
                });
            }
          }
        })
        .catch(() => {
          if (active) {
            if (readyFallback !== null) window.clearTimeout(readyFallback);
            setAuthReady(true);
          }
        });
    };

    const scheduleAfterLoad = () => {
      if (started || deferTimer !== null) return;
      deferTimer = window.setTimeout(startBoot, 5500);
    };

    if (shouldBootAuthImmediately()) {
      startBoot();
    } else {
      window.addEventListener('pointerdown', startBoot, { passive: true, once: true });
      window.addEventListener('keydown', startBoot, { passive: true, once: true });
      window.addEventListener('touchstart', startBoot, { passive: true, once: true });
      window.addEventListener('scroll', startBoot, { passive: true, once: true });
      window.addEventListener('popstate', startBoot, { passive: true, once: true });
      if (document.readyState === 'complete') {
        scheduleAfterLoad();
      } else {
        window.addEventListener('load', scheduleAfterLoad, { once: true });
      }
    }

    return () => {
      active = false;
      cleanupTriggers();
      if (readyFallback !== null) window.clearTimeout(readyFallback);
      if (unsub) unsub();
    };
  }, [loadUserRecords]);

  const signInWithGoogle = useCallback(async () => {
    if (signingInRef.current) return;
    signingInRef.current = true;
    setSigningIn(true);
    setAuthErrorState(null);
    let redirecting = false;
    try {
      const rt = runtimeRef.current ?? (await loadFirebaseRuntime());
      runtimeRef.current = rt;
      await rt.fbAuth.signInWithPopup(rt.cfg.auth, rt.cfg.googleProvider);
    } catch (err) {
      const code = extractAuthErrorCode(err);
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        return;
      }
      if (
        (code === 'auth/popup-blocked' || code === 'auth/operation-not-supported-in-this-environment') &&
        isTopLevelWindow()
      ) {
        try {
          const rt = runtimeRef.current ?? (await loadFirebaseRuntime());
          runtimeRef.current = rt;
          try {
            window.sessionStorage.setItem(REDIRECT_FLAG, '1');
          } catch {
            // ignore storage restrictions
          }
          redirecting = true;
          await rt.fbAuth.signInWithRedirect(rt.cfg.auth, rt.cfg.googleProvider);
          return;
        } catch (redirectErr) {
          redirecting = false;
          try {
            window.sessionStorage.removeItem(REDIRECT_FLAG);
          } catch {
            // ignore storage restrictions
          }
          const redirectCode = extractAuthErrorCode(redirectErr);
          console.error('Google redirect fallback error:', redirectCode, redirectErr);
          setAuthErrorState({ code: redirectCode });
          return;
        }
      }
      console.error('Google sign-in error:', code, err);
      setAuthErrorState({ code });
    } finally {
      if (!redirecting) {
        signingInRef.current = false;
        setSigningIn(false);
      }
    }
  }, []);

  const authError = useMemo(() => {
    if (!authErrorState) return null;
    const { code, reason } = authErrorState;
    const host = typeof window !== 'undefined' ? window.location.hostname : '';
    if (reason === 'redirect_lost' || code === 'auth/web-storage-unsupported' || code === 'auth/third-party-cookie-blocked') {
      return t(
        'Your browser blocked the sign-in session. Open the site in a normal (non-Incognito) Chrome or Safari tab, allow popups, and try again.',
        'مرورگر نشست ورود را مسدود کرد. سایت را در تب معمولی (غیر ناشناس) Chrome یا Safari باز کنید، اجازه پاپ‌آپ بدهید و دوباره تلاش کنید.',
      );
    }
    if (code === 'auth/unauthorized-domain') {
      return t(
        `This domain (${host}) is not authorized in Firebase Authentication yet. Add it under Authentication → Settings → Authorized domains, then reload.`,
        `دامنه فعلی (${host}) هنوز در لیست دامنه‌های مجاز Firebase نیست. آن را در Authentication → Settings → Authorized domains اضافه کرده و صفحه را دوباره باز کنید.`,
      );
    }
    if (code === 'auth/popup-blocked') {
      return t(
        'Your browser blocked the Google sign-in popup. Please allow popups for this site in your browser settings and try again.',
        'مرورگر پنجره ورود گوگل (Popup) را مسدود کرده است. در تنظیمات مرورگر اجازه باز شدن پاپ‌آپ را برای این سایت بدهید و دوباره تلاش کنید.',
      );
    }
    if (code === 'auth/network-request-failed') {
      return t(
        'Could not reach Google sign-in servers. Check your internet connection or VPN and try again.',
        'اتصال به سرورهای ورود گوگل برقرار نشد. اینترنت یا VPN خود را بررسی کرده و دوباره تلاش کنید.',
      );
    }
    if (code === 'auth/internal-error') {
      return t(
        'Google sign-in could not load in this browser. Check your VPN, temporarily disable ad blockers or strict cookie blocking, and try again.',
        'سرویس ورود گوگل در این مرورگر بارگذاری نشد. VPN را بررسی کنید، تبلیغ‌شکن یا مسدودکننده کوکی را موقتاً غیرفعال کنید و دوباره امتحان کنید.',
      );
    }
    if (code === 'auth/operation-not-allowed') {
      return t(
        'Google sign-in is disabled for this project. Enable Google under Firebase Authentication → Sign-in method.',
        'ورود با گوگل در پروژه Firebase غیرفعال است. آن را در بخش Authentication → Sign-in method فعال کنید.',
      );
    }
    if (code === 'auth/disallowed-useragent') {
      return t(
        'Google blocks sign-in inside in-app browsers. Open this link in Chrome or Safari instead.',
        'گوگل ورود داخل مرورگر اپلیکیشن‌ها (مثل تلگرام یا اینستاگرام) را مسدود می‌کند. لینک را در Chrome یا Safari باز کنید.',
      );
    }
    return t(
      'Unable to complete Google sign-in. Please allow popups, check your VPN, and try again.',
      'ورود با حساب گوگل انجام نشد. اجازه پاپ‌آپ و اتصال VPN را بررسی کنید و دوباره تلاش کنید.',
    );
  }, [authErrorState, t]);

  const signOut = useCallback(async () => {
    setAuthErrorState(null);
    try {
      window.localStorage.removeItem(SESSION_HINT_KEY);
    } catch {
      // ignore storage errors
    }
    const rt = runtimeRef.current;
    if (rt) {
      await rt.fbAuth.signOut(rt.cfg.auth);
    }
  }, []);

  const refreshProfile = useCallback(async () => {
    const rt = runtimeRef.current;
    if (rt?.cfg.auth.currentUser) {
      await loadUserRecords(rt.cfg.auth.currentUser, rt);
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
      const rt = runtimeRef.current ?? (await loadFirebaseRuntime());
      runtimeRef.current = rt;
      const current = rt.cfg.auth.currentUser;
      if (!current) return;
      const path = `users/${current.uid}`;
      try {
        await rt.fbStore.updateDoc(rt.fbStore.doc(rt.cfg.db, 'users', current.uid), {
          ...patch,
          updatedAt: rt.fbStore.serverTimestamp(),
        });
        setProfile((prev) => (prev ? { ...prev, ...patch } : prev));
      } catch (err) {
        rt.cfg.handleFirestoreError(err, OperationType.UPDATE, path);
      }
    },
    [],
  );

  const getIdToken = useCallback(async () => {
    const rt = runtimeRef.current;
    if (!rt?.cfg.auth.currentUser) return null;
    try {
      return await rt.cfg.auth.currentUser.getIdToken();
    } catch {
      return null;
    }
  }, []);

  const authErrorCode = authErrorState?.code ?? null;

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      profile,
      staffRole,
      isStaff: staffRole !== null,
      isAdmin: staffRole === 'super_admin' || staffRole === 'store_admin',
      isSuperAdmin: staffRole === 'super_admin',
      authReady,
      signingIn,
      authError,
      authErrorCode,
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
      signingIn,
      authError,
      authErrorCode,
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

export function AuthErrorNotice({ className = '' }: { className?: string }) {
  const { authError, authErrorCode } = useAuth();
  if (!authError) return null;
  return (
    <div
      role="alert"
      className={`border border-[#F0C2BF] bg-[#FDF3F2] px-3.5 py-2.5 text-xs text-[#8A1C14] space-y-1 leading-relaxed ${className}`}
    >
      <p>{authError}</p>
      {authErrorCode && (
        <p dir="ltr" className="font-mono-num text-[11px] text-[#B42318]">
          {authErrorCode}
        </p>
      )}
    </div>
  );
}

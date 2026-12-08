import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from 'react';
import {
  getRedirectResult,
  onAuthStateChanged,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  type User,
} from 'firebase/auth';
import {
  auth,
  googleProvider,
  hasExplicitEnvFirebaseConfig,
  isFirebaseConfigured,
} from '../lib/firebase';
import { syncUserProfileMergeSafe } from '../services/syncLifeFirestore';

const DEMO_STORAGE_KEY = 'synclife-demo-mode';

function isMobileSafari(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent;
  const isIOS = /iP(ad|hone|od)/i.test(ua);
  const isWebKit = /WebKit/i.test(ua);
  const isOtherIOSBrowser = /CriOS|FxiOS|EdgiOS|OPiOS/i.test(ua);
  return isIOS && isWebKit && !isOtherIOSBrowser;
}

function mapAuthError(err: unknown): string {
  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code: unknown }).code)
      : '';

  switch (code) {
    case 'auth/popup-closed-by-user':
      return 'Okno logowania Google zostało zamknięte przed ukończeniem.';
    case 'auth/popup-blocked':
      return 'Przeglądarka zablokowała okno logowania. Przekierowywanie do strony logowania Google...';
    case 'auth/unauthorized-domain':
      return 'Ta domena nie znajduje się na liście autoryzowanych domen w Firebase Console (Uwierzytelnianie → Ustawienia → Autoryzowane domeny).';
    case 'auth/network-request-failed':
      return 'Brak połączenia z siecią. Sprawdź internet i spróbuj ponownie.';
    default:
      return err instanceof Error
        ? err.message
        : 'Nie udało się zalogować przez Google.';
  }
}

interface AuthContextValue {
  user: User | null;
  loading: boolean;
  signingIn: boolean;
  error: string | null;
  demoMode: boolean;
  isFirebaseConfigured: boolean;
  hasExplicitEnvFirebaseConfig: boolean;
  clearError: () => void;
  signInWithGoogle: () => Promise<void>;
  signOutUser: () => Promise<void>;
  enterDemoMode: () => void;
  exitDemoMode: () => void;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

function readInitialDemoMode(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(DEMO_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [signingIn, setSigningIn] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [demoMode, setDemoMode] = useState<boolean>(readInitialDemoMode);

  useEffect(() => {
    if (!isFirebaseConfigured) {
      setLoading(false);
      return;
    }

    // Complete pending redirect sign-in (mobile Safari / popup fallback)
    getRedirectResult(auth).catch((err) => {
      setError(mapAuthError(err));
    });

    const unsubscribe = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setLoading(false);
      if (nextUser) {
        setDemoMode(false);
        try {
          window.localStorage.removeItem(DEMO_STORAGE_KEY);
        } catch {
          // Ignore storage errors
        }
        // PulseForge-safe merge: only displayName & email, never touches PulseForge fields
        void syncUserProfileMergeSafe(nextUser.uid, {
          displayName: nextUser.displayName ?? undefined,
          email: nextUser.email ?? undefined,
        });
      }
    });

    return unsubscribe;
  }, []);

  const signInWithGoogle = useCallback(async () => {
    if (!isFirebaseConfigured) {
      setError(
        'Brak konfiguracji Firebase w pliku .env. Wypełnij dane z PulseForge lub uruchom Tryb Demo.'
      );
      return;
    }

    setError(null);
    setSigningIn(true);
    try {
      if (isMobileSafari()) {
        await signInWithRedirect(auth, googleProvider);
        return;
      }
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code: unknown }).code)
          : '';

      if (
        code === 'auth/popup-blocked' ||
        code === 'auth/operation-not-supported-in-this-environment'
      ) {
        try {
          await signInWithRedirect(auth, googleProvider);
          return;
        } catch (redirectErr) {
          setError(mapAuthError(redirectErr));
        }
      } else {
        setError(mapAuthError(err));
      }
    } finally {
      setSigningIn(false);
    }
  }, []);

  const signOutUser = useCallback(async () => {
    setError(null);
    setDemoMode(false);
    try {
      window.localStorage.removeItem(DEMO_STORAGE_KEY);
    } catch {
      // Ignore storage errors
    }
    if (isFirebaseConfigured && auth.currentUser) {
      await signOut(auth);
    }
  }, []);

  const enterDemoMode = useCallback(() => {
    setError(null);
    setDemoMode(true);
    try {
      window.localStorage.setItem(DEMO_STORAGE_KEY, 'true');
    } catch {
      // Ignore storage errors
    }
  }, []);

  const exitDemoMode = useCallback(() => {
    setDemoMode(false);
    try {
      window.localStorage.removeItem(DEMO_STORAGE_KEY);
    } catch {
      // Ignore storage errors
    }
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        signingIn,
        error,
        demoMode,
        isFirebaseConfigured,
        hasExplicitEnvFirebaseConfig,
        clearError: () => setError(null),
        signInWithGoogle,
        signOutUser,
        enterDemoMode,
        exitDemoMode,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth musi być używany wewnątrz AuthProvider');
  }
  return ctx;
}

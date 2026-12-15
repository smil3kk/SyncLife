import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from 'react';
import {
  onAuthStateChanged,
  signInWithPopup,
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
import { mapGoogleAuthError } from '../utils/authErrorMapper';

const DEMO_STORAGE_KEY = 'synclife-demo-mode';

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

  const signInWithGoogle = useCallback((): Promise<void> => {
    if (!isFirebaseConfigured) {
      setError(
        'Brak konfiguracji Firebase w pliku .env. Wypełnij dane z PulseForge lub uruchom Tryb Demo.'
      );
      return Promise.resolve();
    }

    setError(null);
    setSigningIn(true);

    // Invoke signInWithPopup synchronously inside the user click handler
    // (zero `await` calls before it) so iOS Safari allows the popup window.
    return signInWithPopup(auth, googleProvider)
      .then(() => {
        // User profile sync and state updates are handled by onAuthStateChanged.
      })
      .catch((err: unknown) => {
        setError(mapGoogleAuthError(err));
      })
      .finally(() => {
        setSigningIn(false);
      });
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

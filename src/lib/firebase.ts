import { getApp, getApps, initializeApp, type FirebaseApp } from 'firebase/app';
import {
  browserLocalPersistence,
  browserPopupRedirectResolver,
  getAuth,
  GoogleAuthProvider,
  initializeAuth,
  setPersistence,
  type Auth,
} from 'firebase/auth';
import {
  getFirestore,
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
  type Firestore,
} from 'firebase/firestore';
import { getStorage, type FirebaseStorage } from 'firebase/storage';
import firebaseAppletConfig from '../../firebase-applet-config.json';

function readEnv(key: string): string {
  const val = (import.meta.env as Record<string, string | undefined>)[key];
  return typeof val === 'string' ? val.trim() : '';
}

const envApiKey = readEnv('VITE_FIREBASE_API_KEY');
const envAuthDomain = readEnv('VITE_FIREBASE_AUTH_DOMAIN');
const envProjectId = readEnv('VITE_FIREBASE_PROJECT_ID');
const envStorageBucket = readEnv('VITE_FIREBASE_STORAGE_BUCKET');
const envMessagingSenderId = readEnv('VITE_FIREBASE_MESSAGING_SENDER_ID');
const envAppId = readEnv('VITE_FIREBASE_APP_ID');
const envDatabaseId = readEnv('VITE_FIREBASE_FIRESTORE_DATABASE_ID');

const hasEnvConfig = Boolean(envApiKey && envProjectId && envAppId);
const hasAppletFallback = Boolean(
  firebaseAppletConfig.apiKey &&
    firebaseAppletConfig.projectId &&
    firebaseAppletConfig.appId
);

/**
 * True when Firebase credentials are available either from `.env` (`VITE_FIREBASE_*`)
 * or from the shared PulseForge `firebase-applet-config.json`.
 */
export const isFirebaseConfigured = hasEnvConfig || hasAppletFallback;

/**
 * True specifically when the user supplied explicit `VITE_FIREBASE_*` values in `.env`.
 */
export const hasExplicitEnvFirebaseConfig = hasEnvConfig;

const firebaseConfig = {
  apiKey: envApiKey || firebaseAppletConfig.apiKey,
  authDomain: envAuthDomain || firebaseAppletConfig.authDomain,
  projectId: envProjectId || firebaseAppletConfig.projectId,
  storageBucket: envStorageBucket || firebaseAppletConfig.storageBucket,
  messagingSenderId: envMessagingSenderId || firebaseAppletConfig.messagingSenderId,
  appId: envAppId || firebaseAppletConfig.appId,
  measurementId: firebaseAppletConfig.measurementId || '',
};

export const FIRESTORE_DATABASE_ID =
  envDatabaseId || firebaseAppletConfig.firestoreDatabaseId;

export const FIREBASE_PROJECT_ID = firebaseConfig.projectId;

function initFirebaseApp(): FirebaseApp {
  if (getApps().length > 0) {
    return getApp();
  }
  return initializeApp(firebaseConfig);
}

function initOfflineFirestore(firebaseApp: FirebaseApp): Firestore {
  try {
    return initializeFirestore(
      firebaseApp,
      {
        localCache: persistentLocalCache({
          tabManager: persistentMultipleTabManager(),
        }),
      },
      FIRESTORE_DATABASE_ID
    );
  } catch {
    // Fallback if Firestore was already initialized (HMR) or browser restricts IndexedDB
    return getFirestore(firebaseApp, FIRESTORE_DATABASE_ID);
  }
}

/**
 * Initializes Firebase Auth with `browserLocalPersistence` upfront so
 * `signInWithPopup` can execute synchronously inside iOS Safari click handlers
 * without any preceding `await setPersistence(...)`.
 */
function initFirebaseAuth(firebaseApp: FirebaseApp): Auth {
  try {
    return initializeAuth(firebaseApp, {
      persistence: browserLocalPersistence,
      popupRedirectResolver: browserPopupRedirectResolver,
    });
  } catch {
    // Fallback if Auth was already initialized (e.g. Vite HMR)
    const existingAuth = getAuth(firebaseApp);
    void setPersistence(existingAuth, browserLocalPersistence).catch(() => {
      // Ignore persistence errors in restricted storage environments
    });
    return existingAuth;
  }
}

export const app: FirebaseApp = initFirebaseApp();
export const db: Firestore = initOfflineFirestore(app);
export const auth: Auth = initFirebaseAuth(app);
export const storage: FirebaseStorage = getStorage(app);

export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({
  prompt: 'select_account',
});

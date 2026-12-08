// Re-export unified Firebase instance (with offline persistence, Auth, and Storage)
export {
  app,
  auth,
  db,
  FIREBASE_PROJECT_ID,
  FIRESTORE_DATABASE_ID,
  googleProvider,
  hasExplicitEnvFirebaseConfig,
  isFirebaseConfigured,
  storage,
} from './lib/firebase';

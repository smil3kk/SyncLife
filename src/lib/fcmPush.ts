import { arrayRemove, arrayUnion, doc, setDoc } from 'firebase/firestore';
import { getMessaging, getToken, isSupported, onMessage } from 'firebase/messaging';
import { app, db } from './firebase';

const LOCAL_FCM_TOKEN_STORAGE_KEY = 'synclife_fcm_token_v1';

export type PushPermissionState =
  | 'granted'
  | 'denied'
  | 'default'
  | 'unsupported';

export function readFirebaseVapidKey(): string {
  const env = import.meta.env as Record<string, string | undefined>;
  const raw = env.VITE_FIREBASE_VAPID_KEY ?? '';
  const trimmed = raw.trim();
  if (!trimmed || trimmed === 'WKLEJ_KLUCZ_VAPID') return '';
  return trimmed;
}

export function isWebPushSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    'Notification' in window &&
    'serviceWorker' in navigator &&
    'PushManager' in window
  );
}

export function getPushPermissionState(): PushPermissionState {
  if (!isWebPushSupported()) return 'unsupported';
  return Notification.permission;
}

export function getSavedLocalFcmToken(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage.getItem(LOCAL_FCM_TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

export interface EnableWebPushResult {
  token: string;
  savedToFirestore: boolean;
}

/**
 * Requests browser Notification permission, registers `/firebase-messaging-sw.js`,
 * retrieves the FCM token using `VITE_FIREBASE_VAPID_KEY`, and appends it to
 * `users/{uid}.fcmTokens` via `arrayUnion` + `{ merge: true }` (PulseForge-safe).
 */
export async function enableWebPushForUser(
  userUid: string | null
): Promise<EnableWebPushResult> {
  if (!isWebPushSupported()) {
    throw new Error(
      'Twoja przeglądarka nie obsługuje powiadomień Push. Na iPhone dodaj najpierw SyncLife do ekranu początkowego (PWA).'
    );
  }

  const vapidKey = readFirebaseVapidKey();
  if (!vapidKey) {
    throw new Error(
      'Brak klucza VITE_FIREBASE_VAPID_KEY w pliku .env. Zobacz instrukcję docs/PUSH_SETUP_PL.md, jak włączyć Web Push w 2 minuty.'
    );
  }

  const permission = await Notification.requestPermission();
  if (permission !== 'granted') {
    throw new Error(
      'Powiadomienia zostały zablokowane w przeglądarce. Zmień zgodę w ustawieniach witryny, aby otrzymywać alerty.'
    );
  }

  const messagingSupported = await isSupported().catch(() => false);
  if (!messagingSupported) {
    throw new Error(
      'Firebase Cloud Messaging wymaga połączenia HTTPS (lub localhost) oraz obsługi Service Worker.'
    );
  }

  const registration = await navigator.serviceWorker.register(
    '/firebase-messaging-sw.js',
    { scope: '/' }
  );
  await navigator.serviceWorker.ready;

  const messaging = getMessaging(app);
  const token = await getToken(messaging, {
    vapidKey,
    serviceWorkerRegistration: registration,
  });

  if (!token) {
    throw new Error(
      'Nie udało się pobrać tokenu FCM z serwera Google. Sprawdź klucz VAPID i spróbuj ponownie.'
    );
  }

  try {
    window.localStorage.setItem(LOCAL_FCM_TOKEN_STORAGE_KEY, token);
  } catch {
    // Ignore storage quota errors
  }

  let savedToFirestore = false;
  if (userUid) {
    await setDoc(
      doc(db, 'users', userUid),
      { fcmTokens: arrayUnion(token) },
      { merge: true }
    );
    savedToFirestore = true;
  }

  return { token, savedToFirestore };
}

/**
 * Removes this device's FCM token from `users/{uid}.fcmTokens` via `arrayRemove`
 * without touching any other device tokens or PulseForge profile fields.
 */
export async function disableWebPushForUser(
  userUid: string | null
): Promise<void> {
  const existingToken = getSavedLocalFcmToken();
  try {
    window.localStorage.removeItem(LOCAL_FCM_TOKEN_STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }

  if (userUid && existingToken) {
    await setDoc(
      doc(db, 'users', userUid),
      { fcmTokens: arrayRemove(existingToken) },
      { merge: true }
    );
  }
}

/**
 * Attaches an optional foreground FCM listener so incoming pushes while the tab is open
 * can also trigger an in-app toast cleanly.
 */
export async function subscribeForegroundPushMessages(
  onPayload: (payload: { title: string; body: string }) => void
): Promise<() => void> {
  if (!isWebPushSupported()) return () => {};
  const supported = await isSupported().catch(() => false);
  if (!supported) return () => {};

  const messaging = getMessaging(app);
  return onMessage(messaging, (payload) => {
    const title =
      payload.notification?.title ||
      payload.data?.title ||
      'SyncLife · Nowe powiadomienie';
    const body =
      payload.notification?.body || payload.data?.body || '';
    if (title || body) {
      onPayload({ title, body });
    }
  });
}

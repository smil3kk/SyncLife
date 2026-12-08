# Powiadomienia Push (FCM) w SyncLife — Instrukcja konfiguracji

SyncLife korzysta z **Firebase Cloud Messaging (FCM)**, aby wysyłać konkretne powiadomienia na telefon (PWA na iOS 16.4+ i Androidzie) oraz komputer — m.in. raporty z brakujących zakupów, karmienie kota, tryb wyjazd, nowe wydatki i szybkie pingi partnera.

Tokeny urządzeń zapisywane są bezpiecznie w tablicy `users/{uid}.fcmTokens` (przez `arrayUnion` i `{ merge: true }`), dzięki czemu nie nadpisują danych z aplikacji **PulseForge** i obsługują wiele urządzeń jednocześnie.

---

## Krok 1: Wygeneruj klucz VAPID w Firebase Console

1. Otwórz projekt **`operating-platform-jk4jk`** w [Firebase Console](https://console.firebase.google.com/).
2. Kliknij ikonę koła zębatego → **Ustawienia projektu** (*Project settings*).
3. Przejdź do zakładki **Cloud Messaging**.
4. W sekcji **Konfiguracja sieci Web** (*Web configuration*) → **Certyfikaty Web Push** kliknij **Wygeneruj parę kluczy** (*Generate key pair*).
5. Skopiuj wygenerowany klucz (długi ciąg zaczynający się zwykle od `B...`) i wklej go do pliku `.env` w katalogu głównym projektu:

```env
VITE_FIREBASE_VAPID_KEY=TUTAJ_WKLEJ_SKOPIOWANY_KLUCZ_VAPID
```

6. Uruchom ponownie `npm run dev` (lub wdróż nowy build na Hosting/Vercel).
7. W aplikacji SyncLife wejdź w **Ustawienia (ikona koła zębatego)** → **„Powiadomienia Push na telefon”** → kliknij **„Włącz Push”** i zaakceptuj zgodę w przeglądarce.

> **Ważne dla iPhone (iOS 16.4+):** Apple wymaga, aby najpierw dodać aplikację do ekranu początkowego (**Safari → Udostępnij → Do ekranu początkowego**), a dopiero potem uruchomić ją z ikony na pulpicie i włączyć **„Powiadomienia Push na telefon”** w Ustawieniach.

---

## Krok 2: Wdróż lekką Cloud Function wysyłającą prawdziwy Push

Gdy partner wyśle szybki sygnał, zakończy zakupy, nakarmi kota lub doda wydatek, SyncLife tworzy dokument w kolekcji:
`households/{householdId}/notifications/{notifId}` (w nazwanej bazie Firestore `ai-studio-dca1accc-0d44-4b6d-9810-0cc9419d51a8`).

Poniższa funkcja Cloud Functions (2. generacji) nasłuchuje na nowe dokumenty i natychmiast wysyła Push na wszystkie urządzenia odbiorcy (`recipientUid`):

### 1. Inicjalizacja (jednorazowo)

```bash
npm install -g firebase-tools
firebase login
firebase init functions
# Wybierz: Existing project -> operating-platform-jk4jk, JavaScript (Node 20)
```

### 2. Gotowy plik `functions/index.js` (do wklejenia)

```js
const { onDocumentCreated } = require('firebase-functions/v2/firestore');
const { initializeApp } = require('firebase-admin/app');
const { getFirestore, FieldValue } = require('firebase-admin/firestore');
const { getMessaging } = require('firebase-admin/messaging');

initializeApp();

const DATABASE_ID = 'ai-studio-dca1accc-0d44-4b6d-9810-0cc9419d51a8';
const db = getFirestore(DATABASE_ID);

/**
 * Wysyła prawdziwe powiadomienie Web Push (FCM) za każdym razem,
 * gdy w `households/{householdId}/notifications/{notifId}` pojawi się nowy alert.
 */
exports.sendSyncLifeNotificationPush = onDocumentCreated(
  {
    document: 'households/{householdId}/notifications/{notifId}',
    database: DATABASE_ID,
    region: 'europe-central2',
  },
  async (event) => {
    const snap = event.data;
    if (!snap) return;

    const notif = snap.data();
    const recipientUid = notif.recipientUid;
    if (!recipientUid || typeof recipientUid !== 'string') {
      return;
    }

    // Pobierz tokeny FCM odbiorcy z współdzielonego dokumentu users/{uid}
    const userRef = db.collection('users').doc(recipientUid);
    const userSnap = await userRef.get();
    if (!userSnap.exists) return;

    const rawTokens = userSnap.data()?.fcmTokens;
    const tokens = Array.isArray(rawTokens)
      ? rawTokens.filter((t) => typeof t === 'string' && t.length > 20)
      : [];

    if (tokens.length === 0) return;

    const title = notif.title || 'SyncLife · Nowe powiadomienie';
    const body = notif.body || 'Sprawdź nową aktywność od partnera.';
    const type = notif.type || 'general';

    const response = await getMessaging().sendEachForMulticast({
      tokens,
      notification: {
        title,
        body,
      },
      data: {
        title,
        body,
        type,
        householdId: event.params.householdId,
        notificationId: event.params.notifId,
        url: '/',
      },
      webpush: {
        headers: {
          Urgency: 'high',
        },
        fcmOptions: {
          link: '/',
        },
      },
    });

    // Automatycznie usuń wygasłe lub nieprawidłowe tokeny z users/{uid}.fcmTokens
    const staleTokens = [];
    response.responses.forEach((res, idx) => {
      if (!res.success && res.error) {
        const code = res.error.code;
        if (
          code === 'messaging/registration-token-not-registered' ||
          code === 'messaging/invalid-registration-token'
        ) {
          staleTokens.push(tokens[idx]);
        }
      }
    });

    if (staleTokens.length > 0) {
      await userRef.set(
        { fcmTokens: FieldValue.arrayRemove(...staleTokens) },
        { merge: true }
      );
    }
  }
);
```

### 3. Wdrożenie funkcji

```bash
firebase deploy --only functions
```

---

## Krok 3: Indeks Firestore dla listy powiadomień (opcjonalnie)

SyncLife pobiera powiadomienia odbiorcy zapytaniem:
`where('recipientUid', '==', currentUser.uid)` + `orderBy('createdAt', 'desc')` + `limit(30)`.

Jeśli w konsoli przeglądarki pojawi się link do utworzenia indeksu złożonego dla kolekcji `notifications` (`recipientUid` ASC + `createdAt` DESC), wystarczy kliknąć ten link w Firebase Console — do czasu jego zbudowania aplikacja automatycznie używa bezpiecznego trybu zapasowego z sortowaniem po stronie klienta.

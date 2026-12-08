# INTEGRACJA PulseForge ↔ SyncLife (Firebase & Firestore)

Dokumentacja wygenerowana na podstawie pełnego skanu kodu projektu **PulseForge** (`src/firebase.ts`, `firebase-applet-config.json`, `firestore.rules`, `src/types/app.ts`, `src/hooks/useAppData.ts`, `src/utils/firestoreSanitize.ts`, `.env.example`).

---

## 1. Konfiguracja Firebase i zmienne środowiskowe

### 1.1. Konfiguracja klienta Firebase (`firebase-applet-config.json` + `src/firebase.ts`)

PulseForge **nie ładuje konfiguracji Firebase z `.env`** — importuje ją bezpośrednio z pliku `firebase-applet-config.json` w głównym katalogu projektu:

```json
{
  "projectId": "operating-platform-jk4jk",
  "appId": "1:553286567494:web:b487ce0293f59c4d04ac47",
  "apiKey": "AIzaSyAbpERh77BnBbqpfsbTI8DUv6yFxwdyWwg",
  "authDomain": "operating-platform-jk4jk.firebaseapp.com",
  "firestoreDatabaseId": "ai-studio-dca1accc-0d44-4b6d-9810-0cc9419d51a8",
  "storageBucket": "operating-platform-jk4jk.firebasestorage.app",
  "messagingSenderId": "553286567494",
  "measurementId": "",
  "oAuthClientId": "553286567494-trc9esoo58h1jqncj9sdll5sfjho4laj.apps.googleusercontent.com",
  "recaptchaSiteKey": ""
}
```

### 1.2. Krytyczny detal inicjalizacji Firestore (nazwana baza danych!)

PulseForge korzysta z **nazwanej bazy Firestore** (`firestoreDatabaseId`), a **NIE** z domyślnej bazy `(default)`.  
W SyncLife **musisz** przekazać `firestoreDatabaseId` jako drugi argument do `getFirestore(...)`, inaczej aplikacje będą czytać i zapisywać do dwóch różnych baz:

```ts
import { initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider } from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';

const firebaseConfig = {
  projectId: 'operating-platform-jk4jk',
  appId: '1:553286567494:web:b487ce0293f59c4d04ac47',
  apiKey: 'AIzaSyAbpERh77BnBbqpfsbTI8DUv6yFxwdyWwg',
  authDomain: 'operating-platform-jk4jk.firebaseapp.com',
  storageBucket: 'operating-platform-jk4jk.firebasestorage.app',
  messagingSenderId: '553286567494',
  measurementId: '',
};

const FIRESTORE_DATABASE_ID = 'ai-studio-dca1accc-0d44-4b6d-9810-0cc9419d51a8';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, FIRESTORE_DATABASE_ID);
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
```

### 1.3. Zmienne środowiskowe (`.env.example` / `server.ts`)

Zmienne środowiskowe są używane wyłącznie po stronie serwera Express (`server.ts`, funkcje AI Gemini), nie do konfiguracji Firebase:

| Zmienna | Wymagana | Przeznaczenie |
| :--- | :--- | :--- |
| `GEMINI_API_KEY` | Tak (dla AI) | Klucz API Google Gemini używany przez endpointy `/api/ai/*` w `server.ts`. |
| `APP_URL` | Opcjonalna | Adres URL aplikacji (np. Cloud Run) dla linków / OAuth. |
| `PORT` | Opcjonalna | Port serwera HTTP (domyślnie `3000`, bind na `0.0.0.0`). |

---

## 2. Struktura kolekcji i pól w Firestore (Produkty / Spiżarnia / Posiłki)

### 2.1. Zasady nadrzędne i powiązanie z `user.uid` (`firestore.rules`)

Wszystkie dane w PulseForge są izolowane per użytkownik pod ścieżką główną **`users/{user.uid}`**.  
Zapis z SyncLife przejdzie walidację `firestore.rules` **wyłącznie wtedy**, gdy spełnione są wszystkie poniższe warunki:

1. **Uwierzytelnienie i weryfikacja e-maila**:
   - Użytkownik musi być zalogowany w tym samym projekcie Firebase Auth (`request.auth != null`), z tym samym `user.uid`.
   - `request.auth.token.email_verified == true` (konta Google mają to automatycznie; konta e-mail/hasło muszą być zweryfikowane).
2. **Istnienie dokumentu profilu rodzica (`hasValidParentUser`)**:
   - Dokument `users/{user.uid}` **musi istnieć** przed zapisem do jakiejkolwiek podkolekcji (reguły sprawdzają `exists(/databases/$(database)/documents/users/$(userId))`).
3. **Ścisłe dopasowanie kluczy (`hasAll` + `hasOnly`)**:
   - Każda kolekcja ma białą listę pól. **Brak wymaganego pola albo wysłanie dodatkowego, nieznanego pola (np. `sourceApp: "SyncLife"`, `price`, `quantity`) odrzuci zapis błędem `PERMISSION_DENIED`.**
   - Niedozwolone są wartości `undefined` oraz `NaN`/`Infinity`.
4. **Identyfikatory i znaczniki czasu**:
   - ID dokumentu (`productId`, `mealId`, `favoriteId`) musi spełniać regex: `^[a-zA-Z0-9_\-]+$` (długość `1–128` znaków).
   - Pole `userId` wewnątrz dokumentu musi być identyczne z `request.auth.uid` oraz z `{userId}` w ścieżce.
   - Przy tworzeniu dokumentu (`create`) oba pola `createdAt` i `updatedAt` muszą być ustawione przez `serverTimestamp()` (`== request.time`).
   - Pole `dateKey` (tam gdzie występuje) musi mieć ścisły format `YYYY-MM-DD`.
5. **Stan funkcji „Lodówka / Spiżarnia” w PulseForge**:
   - PulseForge **nie posiada obecnie osobnej kolekcji `pantry` / `fridge`** — modal „Złóż posiłek z lodówki (AI)” (`src/components/FridgeMealModal.tsx`) działa na wpisanych doraźnie składnikach w pamięci i zapisuje gotowy posiłek do `users/{uid}/meals`.
   - Produkty żywnościowe kupione/własne, które mają pojawić się od razu w aplikacji PulseForge (w zakładce **Jedzenie → Szybkie Dopięcie**), należy zapisywać w kolekcji **`users/{uid}/customQuickProducts/{productId}`**.
   - Zjedzone posiłki trafiają do **`users/{uid}/meals/{mealId}`**, a szablony ulubionych posiłków do **`users/{uid}/favorite_meals/{favoriteId}`**.

---

### 2.2. Kolekcja 1: Własne produkty / Spiżarnia produktowa (rekomendowana dla SyncLife)

- **Ścieżka**: `users/{user.uid}/customQuickProducts/{productId}`
- **Format ID**: `cqp_<timestamp>_<losoweZnaki>` (dowolny string pasujący do `^[a-zA-Z0-9_\-]+$`, 1–128 znaków)
- **Gdzie pojawia się w PulseForge**: natychmiast w zakładce **Jedzenie → Szybkie Dopięcie** (listener w `src/hooks/useAppData.ts`, `where('userId', '==', uid)`, `limit(150)`).

| Pole | Typ w Firestore | Wymagane | Walidacja (`firestore.rules`) / Opis |
| :--- | :--- | :--- | :--- |
| `userId` | `string` | Tak | Identyczne z `user.uid` (`^[a-zA-Z0-9_\-]+$`). |
| `name` | `string` | Tak | Nazwa produktu, długość `1–80` znaków (np. `"Serek wiejski Piątnica"`). |
| `category` | `string` | Tak | Jedna z 3 wartości: `'protein'` \| `'carbs'` \| `'fat'`. |
| `portionLabel` | `string` | Tak | Etykieta porcji, długość `1–40` znaków (np. `"1 opakowanie (200g)"`, `"100g"`). |
| `baseGrams` | `number` | Tak | Gramatura bazowa porcji, zakres `1–2000` (liczba całkowita). |
| `calories` | `number` | Tak | Kalorie (kcal) dla `baseGrams`, zakres `0–5000`. |
| `protein` | `number` | Tak | Białko (g) dla `baseGrams`, zakres `0–300` (zaokrąglane do 1 miejsca po przecinku). |
| `carbs` | `number` | Tak | Węglowodany (g) dla `baseGrams`, zakres `0–600` (do 1 miejsca po przecinku). |
| `fat` | `number` | Tak | Tłuszcze (g) dla `baseGrams`, zakres `0–300` (do 1 miejsca po przecinku). |
| `createdAt` | `timestamp` | Tak | `serverTimestamp()` — przy `create` musi być `== request.time`. |
| `updatedAt` | `timestamp` | Tak | `serverTimestamp()` — przy `create` i `update` musi być `== request.time`. |

> **Uwaga przy `update`**: dozwolone modyfikowane klucze to wyłącznie `['name', 'category', 'portionLabel', 'baseGrams', 'calories', 'protein', 'carbs', 'fat', 'updatedAt']` (pola `userId` i `createdAt` są niezmienne).

#### Przykład zapisu produktu ze SyncLife do PulseForge

```ts
import { doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { auth, db } from './firebase';

export async function saveBoughtProductToPulseForge(product: {
  name: string;
  category: 'protein' | 'carbs' | 'fat';
  portionLabel: string;
  baseGrams: number;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
}) {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Brak zalogowanego użytkownika');

  const productId = `cqp_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const ref = doc(db, 'users', uid, 'customQuickProducts', productId);

  await setDoc(ref, {
    userId: uid,
    name: product.name.trim().slice(0, 80) || 'Własny produkt',
    category: product.category,
    portionLabel: product.portionLabel.trim().slice(0, 40) || `${product.baseGrams}g`,
    baseGrams: Math.max(1, Math.min(2000, Math.round(product.baseGrams))),
    calories: Math.max(0, Math.min(5000, Math.round(product.calories))),
    protein: Math.max(0, Math.min(300, Math.round(product.protein * 10) / 10)),
    carbs: Math.max(0, Math.min(600, Math.round(product.carbs * 10) / 10)),
    fat: Math.max(0, Math.min(300, Math.round(product.fat * 10) / 10)),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  return productId;
}
```

---

### 2.3. Kolekcja 2: Dziennik posiłków

- **Ścieżka**: `users/{user.uid}/meals/{mealId}`
- **Format ID**: `meal_<timestamp>_<losoweZnaki>` (regex `^[a-zA-Z0-9_\-]+$`, 1–128 znaków)
- **Gdzie pojawia się w PulseForge**: zakładka **Jedzenie** (dzisiejszy dziennik + pasek „Ostatnie”) oraz **Pulpit** (pierścienie kalorii i makro dla `dateKey === dzisiejsza data`).

| Pole | Typ w Firestore | Wymagane | Walidacja (`firestore.rules`) / Opis |
| :--- | :--- | :--- | :--- |
| `userId` | `string` | Tak | Identyczne z `user.uid`. |
| `dateKey` | `string` | Tak | Data posiłku w formacie `YYYY-MM-DD` (np. `"2026-12-08"`). |
| `mealType` | `string` | Tak | Jedna z 4 wartości: `'sniadanie'` \| `'obiad'` \| `'kolacja'` \| `'przekaska'`. |
| `title` | `string` | Tak | Nazwa posiłku, długość `1–120` znaków. |
| `rawInput` | `string` | Tak | Oryginalny tekst wejściowy / opis, długość `0–1000` znaków (może być `""`). |
| `source` | `string` | Tak | Jedna z 3 wartości: `'text'` \| `'photo'` \| `'manual'`. |
| `ingredients` | `array<map>` | Tak | Lista składników `MealIngredient[]` (maks. `30` elementów, może być `[]`). |
| `totalCalories` | `number` | Tak | Suma kcal, zakres `0–10000`. |
| `totalProtein` | `number` | Tak | Suma białka (g), zakres `0–600`. |
| `totalCarbs` | `number` | Tak | Suma węglowodanów (g), zakres `0–1200`. |
| `totalFat` | `number` | Tak | Suma tłuszczu (g), zakres `0–500`. |
| `aiNotes` | `string` | Tak | Notatka / komentarz, długość `0–600` znaków (może być `""`). |
| `createdAt` | `timestamp` | Tak | `serverTimestamp()` (`== request.time` przy `create`). |
| `updatedAt` | `timestamp` | Tak | `serverTimestamp()` (`== request.time` przy `create` i `update`). |

#### Struktura pojedynczego elementu w tablicy `ingredients` (`MealIngredient`)

| Pole | Typ | Zakres / Opis |
| :--- | :--- | :--- |
| `id` | `string` | Unikalny identyfikator składnika (np. `"ing_0_..."`, maks. 80 znaków). |
| `name` | `string` | Nazwa składnika (np. `"Pierś z kurczaka"`, maks. 100 znaków). |
| `grams` | `number` | Gramatura w gramach (`0–5000`, liczba całkowita). |
| `calories` | `number` | Kalorie składnika (`0–10000`, liczba całkowita). |
| `protein` | `number` | Białko w g (`0–600`, do 1 miejsca po przecinku). |
| `carbs` | `number` | Węglowodany w g (`0–1200`, do 1 miejsca po przecinku). |
| `fat` | `number` | Tłuszcze w g (`0–500`, do 1 miejsca po przecinku). |

---

### 2.4. Kolekcja 3: Ulubione posiłki (szablony wielokrotnego użytku)

- **Ścieżka**: `users/{user.uid}/favorite_meals/{favoriteId}`
- **Format ID**: `fav_<timestamp>_<losoweZnaki>` (regex `^[a-zA-Z0-9_\-]+$`, 1–128 znaków)
- **Gdzie pojawia się w PulseForge**: **Jedzenie → Więcej opcji → Ulubione posiłki**.

Posiada **identyczne pola jak `meals`** z dwoma różnicami:
- **brak** pola `dateKey`,
- **wymagane** dodatkowe pole `sourceMealKey: string` (długość `1–140` znaków), budowane jako znormalizowany klucz deduplikacji (w PulseForge: `lowercase(title)|kcal|protein|carbs|fat`, zob. `buildFavoriteMealKey` w `src/utils/foodHelpers.ts`).

Pełna lista wymaganych kluczy (`hasAll` + `hasOnly`):
`userId`, `sourceMealKey`, `mealType`, `title`, `rawInput`, `source`, `ingredients`, `totalCalories`, `totalProtein`, `totalCarbs`, `totalFat`, `aiNotes`, `createdAt`, `updatedAt`.

---

## 3. Pełna mapa pozostałych podkolekcji w PulseForge (informacyjnie)

Wszystkie poniższe kolekcje żyją pod `users/{user.uid}/...` w tej samej bazie `ai-studio-dca1accc-0d44-4b6d-9810-0cc9419d51a8`:

- `users/{uid}` — profil, cele kaloryczne/makro (Treningowy / Nietreningowy), parametry fizyczne, Autopilot AI, Deload, motyw.
- `users/{uid}/dailyHydration/{YYYY-MM-DD}` — woda (`waterMl`), kofeina (`caffeineLogs`), suplementy (`creatineTaken`, `citrullineTaken`, `wpcTaken`, `wpcMealId`).
- `users/{uid}/dailySteps/{YYYY-MM-DD}` — dzienne kroki (`steps`).
- `users/{uid}/dailyDayTypes/{YYYY-MM-DD}` — tryb dnia (`training` / `rest`) i status ukończenia treningu.
- `users/{uid}/daily_calorie_adjustments/{YYYY-MM-DD}` — rozłożone nadwyżki kalorii w bilansie tygodniowym.
- `users/{uid}/weightLogs/{YYYY-MM-DD}` — pomiary wagi porannej (`weightKg`).
- `users/{uid}/sleepLogs/{sleepId}` — wpisy snu i oceny regeneracji (1–10).
- `users/{uid}/workoutPlans/{planId}` — plany treningowe użytkownika (oraz dokument techniczny kalendarza).
- `users/{uid}/workoutAdaptations/{YYYY-MM-DD}` — dzienne adaptacje treningu AI.
- `users/{uid}/customExercises/{exerciseId}` — własne ćwiczenia użytkownika.
- `users/{uid}/exerciseStats/{exerciseKey}` — ostatnie serie i rekordy PR.
- `users/{uid}/exerciseNotes/{exerciseKey}` — notatki techniczne do ćwiczeń.
- `users/{uid}/chatMessages/{messageId}` — historia czatu z Trenerem AI.

> **Wskazówka dla przyszłej dedykowanej spiżarni (np. `users/{uid}/pantry/{itemId}`)**:  
> Ponieważ `firestore.rules` kończy się domyślnym `allow read, write: if false;`, utworzenie nowej, osobnej kolekcji spiżarni wymagałoby najpierw dopisania jej reguły `match /pantry/{itemId}` w `firestore.rules` i wdrożenia reguł w Firebase. Do tego czasu **natywną, działającą od ręki integracją produktową między SyncLife a PulseForge jest `users/{uid}/customQuickProducts/{productId}`**.

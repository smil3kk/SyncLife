/**
 * SyncLife — docelowy schemat Firestore (wspólny projekt z PulseForge).
 *
 * Te interfejsy opisują docelowy kształt dokumentów dla NOWYCH modułów SyncLife.
 * Istniejące, już działające kolekcje (households, shoppingItems, notifications)
 * nadal korzystają z typów w `synclife.ts` — patrz `firestore.synclife.rules`.
 *
 * Konwencje:
 *  - Znaczniki czasu: `FirestoreTimestamp` (Timestamp z Firestore po odczycie,
 *    `serverTimestamp()` przy zapisie).
 *  - Daty kalendarzowe: string `YYYY-MM-DD` (`DateKey`).
 *  - Kwoty: liczby w PLN (grosze jako część dziesiętna).
 */

import type { Timestamp } from 'firebase/firestore';

export type FirestoreTimestamp = Timestamp;

/** Data kalendarzowa w formacie `YYYY-MM-DD`. */
export type DateKey = string;

export type ThemeId = 'apple-dark' | 'violet-dark' | 'emerald-dark';

export type Priority = 'niski' | 'normalny' | 'pilny';

// ---------------------------------------------------------------------------
// Gospodarstwo i użytkownicy
// ---------------------------------------------------------------------------

export interface EmergencyInfo {
  landlordName: string;
  landlordPhone: string;
  administrationPhone: string;
  addressLine: string;
  /** Lokalizacja głównego zaworu wody / bezpieczników. */
  utilityNotes: string;
}

export interface Household {
  id: string;
  name: string;
  memberUids: string[];
  inviteCode: string;
  favoriteStores: string[];
  emergencyInfo: EmergencyInfo;
}

export interface UserProfile {
  uid: string;
  displayName: string;
  email: string;
  householdId: string | null;
  fcmTokens: string[];
  /** Np. „Na uczelni”, „W pracy”. */
  statusText: string;
  /** Np. „Wracam ok. 18:30”. */
  returnHint: string;
  theme: ThemeId;
}

// ---------------------------------------------------------------------------
// Zakupy, spiżarnia, lista „Do mieszkania”
// ---------------------------------------------------------------------------

export type ShoppingUnit = 'szt.' | 'g' | 'kg' | 'ml' | 'l' | 'opak.';

export type ShoppingCategory =
  | 'Warzywa i owoce'
  | 'Nabiał i jajka'
  | 'Mięso i ryby'
  | 'Pieczywo i suche'
  | 'Napoje'
  | 'Dla kota'
  | 'Chemia i dom'
  | 'Inne';

export interface ShoppingItem {
  id: string;
  householdId: string;
  name: string;
  quantity: number;
  unit: ShoppingUnit;
  category: ShoppingCategory;
  /** Preferowany sklep, np. „Biedronka”. */
  storeTag: string | null;
  /** Cena promocyjna w PLN znaleziona w gazetce. */
  promoPrice: number | null;
  /** Czy produkt jest spożywczy (trafia do PulseForge po zakupie). */
  isFood: boolean;
  isBought: boolean;
  priority: Priority;
  addedByUid: string;
  assignedToUid: string | null;
  createdAt: FirestoreTimestamp;
}

export type PantryZone = 'lodowka' | 'zamrazarka' | 'spizarnia' | 'inne';

export type StockLevel = 'duzo' | 'malo' | 'konczy_sie' | 'brak';

/**
 * Ścieżka: `households/{householdId}/pantryItems/{id}`.
 * `ownerId` = UID właściciela produktu lub `'shared'` dla całego domu.
 */
export interface PantryItem {
  id: string;
  householdId: string;
  ownerId: string | 'shared';
  name: string;
  quantity: number;
  unit: ShoppingUnit;
  zone: PantryZone;
  stockLevel: StockLevel;
  expiryDate: DateKey | null;
  updatedAt: FirestoreTimestamp;
}

export type HomeRoom = 'Salon' | 'Kuchnia' | 'Sypialnia' | 'Łazienka' | 'Przedpokój' | 'Balkon';

export type WishlistStatus = 'pomysl' | 'planowane' | 'kupione';

export interface WishlistLink {
  label: string;
  url: string;
}

export interface WishlistItem {
  id: string;
  householdId: string;
  name: string;
  room: HomeRoom;
  estimatedPrice: number | null;
  links: WishlistLink[];
  priority: Priority;
  status: WishlistStatus;
  notes: string;
  addedByUid: string;
}

// ---------------------------------------------------------------------------
// Kot
// ---------------------------------------------------------------------------

export interface PetDailyStatus {
  dateKey: DateKey;
  fedMorningByUid: string | null;
  fedEveningByUid: string | null;
  waterChangedByUid: string | null;
  litterCleanedByUid: string | null;
}

export interface PetSupply {
  name: string;
  stockLevel: StockLevel;
  /** Szacowana liczba dni do wyczerpania. */
  daysLeft: number | null;
}

export type PetHealthRecordType = 'szczepienie' | 'odrobaczanie' | 'wizyta' | 'lek' | 'inne';

export interface PetHealthRecord {
  id: string;
  type: PetHealthRecordType;
  title: string;
  date: DateKey;
  nextDueDate: DateKey | null;
  notes: string;
}

export interface VetInfo {
  clinicName: string;
  phone: string;
  address: string;
  /** Numer kartoteki / mikroczipu. */
  patientNumber: string;
}

export interface PetCare {
  householdId: string;
  catName: string;
  weightKg: number | null;
  dailyStatus: PetDailyStatus;
  supplies: PetSupply[];
  healthRecords: PetHealthRecord[];
  vetInfo: VetInfo;
}

// ---------------------------------------------------------------------------
// Powiadomienia
// ---------------------------------------------------------------------------

export type NotificationType =
  | 'shopping_report'
  | 'signal'
  | 'pet'
  | 'finance'
  | 'chore'
  | 'system';

export interface AppNotification {
  id: string;
  householdId: string;
  senderUid: string;
  senderName: string;
  recipientUid: string | null;
  type: NotificationType;
  title: string;
  body: string;
  missingItems: string[];
  isRead: boolean;
  createdAt: FirestoreTimestamp;
}

// ---------------------------------------------------------------------------
// Finanse
// ---------------------------------------------------------------------------

export type ExpenseCategory = 'Zakupy' | 'Rachunki' | 'Kot' | 'Dom' | 'Wyjścia' | 'Transport' | 'Inne';

export type ExpenseSplit = 'po_polowie' | 'tylko_ja' | 'tylko_partner';

export interface Expense {
  id: string;
  householdId: string;
  title: string;
  amount: number;
  category: ExpenseCategory;
  paidByUid: string;
  split: ExpenseSplit;
  date: DateKey;
  isRecurringBill: boolean;
  isPaid: boolean;
  /** Dzień miesiąca płatności dla rachunków cyklicznych (1–31). */
  dueDay: number | null;
  createdAt: FirestoreTimestamp;
}

export interface SavingsGoal {
  id: string;
  householdId: string;
  title: string;
  targetAmount: number;
  currentAmount: number;
  deadline: DateKey | null;
  createdAt: FirestoreTimestamp;
}

// ---------------------------------------------------------------------------
// Dom
// ---------------------------------------------------------------------------

export type ChoreFrequency = 'codziennie' | 'co_2_dni' | 'co_tydzien' | 'co_2_tygodnie' | 'co_miesiac';

export interface Chore {
  id: string;
  householdId: string;
  title: string;
  room: HomeRoom | null;
  frequency: ChoreFrequency;
  assignedToUid: string | null;
  lastDoneAt: FirestoreTimestamp | null;
  lastDoneByUid: string | null;
  nextDueDate: DateKey;
}

export type MeterUtility = 'prad' | 'woda_zimna' | 'woda_ciepla' | 'gaz' | 'ogrzewanie';

export interface MeterReading {
  id: string;
  householdId: string;
  utility: MeterUtility;
  value: number;
  unit: 'kWh' | 'm³' | 'GJ';
  readingDate: DateKey;
  recordedByUid: string;
  photoUrl: string | null;
}

export type VaultCategory = 'Najem' | 'Gwarancje' | 'Ubezpieczenia' | 'Weterynarz' | 'Uczelnia' | 'Inne';

export interface VaultDocument {
  id: string;
  householdId: string;
  title: string;
  category: VaultCategory;
  issuer: string;
  expiresAt: DateKey | null;
  storagePath: string | null;
  notes: string;
  uploadedByUid: string;
  createdAt: FirestoreTimestamp;
}

export interface SharedNote {
  id: string;
  householdId: string;
  title: string;
  content: string;
  isPinned: boolean;
  color: 'domyslny' | 'zolty' | 'niebieski' | 'zielony' | 'rozowy';
  authorUid: string;
  updatedAt: FirestoreTimestamp;
}

// ---------------------------------------------------------------------------
// Plan, nauka, siłownia, zadania
// ---------------------------------------------------------------------------

export type ScheduleCategory = 'Uczelnia' | 'Praca' | 'Siłownia' | 'Wspólne' | 'Inne';

export interface ScheduleEvent {
  id: string;
  householdId: string;
  ownerUid: string | 'shared';
  title: string;
  category: ScheduleCategory;
  date: DateKey;
  /** Godzina `HH:mm`. */
  startTime: string;
  /** Godzina `HH:mm`. */
  endTime: string;
  location: string | null;
  /** Reguła powtarzania, np. „co tydzień”. */
  recurrence: 'brak' | 'co_tydzien' | 'co_2_tygodnie';
}

export interface StudyExam {
  id: string;
  householdId: string;
  ownerUid: string;
  subject: string;
  examType: 'egzamin' | 'kolokwium' | 'projekt' | 'zaliczenie';
  date: DateKey;
  time: string | null;
  location: string | null;
  /** Postęp nauki 0–100. */
  preparationPercent: number;
  notes: string;
}

export interface GymLog {
  id: string;
  householdId: string;
  ownerUid: string;
  date: DateKey;
  workoutName: string;
  durationMinutes: number;
  notes: string;
  /** Opcjonalne powiązanie z planem treningowym w PulseForge. */
  pulseForgePlanId: string | null;
}

export interface TodoItem {
  id: string;
  householdId: string;
  title: string;
  isDone: boolean;
  assignedToUid: string | null;
  dueDate: DateKey | null;
  priority: Priority;
  createdByUid: string;
  createdAt: FirestoreTimestamp;
}

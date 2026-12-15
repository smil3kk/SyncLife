/**
 * SyncLife — Firestore-ready TypeScript schema
 * Designed for direct wiring to Firebase Firestore collections in Stage 2 (Antigravity).
 */

/**
 * Docelowy schemat Firestore dla nowych modułów (Household, UserProfile, PantryItem,
 * SavingsGoal, StudyExam, GymLog, TodoItem…). Użycie:
 *   import type { Schema } from './types/synclife';
 *   const item: Schema.PantryItem = …;
 * Typy poniżej (bez przestrzeni `Schema`) obsługują istniejącą, działającą integrację.
 */
export type * as Schema from './schema';

export type ThemeId = 'apple-dark' | 'violet-dark' | 'emerald-dark';

export type NavTabId = 'today' | 'shopping' | 'home-pet' | 'finance' | 'plan';

export type PartnerStatus =
  | 'W domu'
  | 'Na uczelni'
  | 'W pracy'
  | 'W sklepie'
  | 'Na siłowni'
  | 'Dom rodzinny'
  | 'W trasie'
  | 'Uczę się (nie przeszkadzać)'
  | 'W drodze';

export type ReturnHintOption =
  | 'Za 15 min'
  | 'Za 30 min'
  | 'Za 1h'
  | 'Do 16:00'
  | 'Wieczorem';

export interface HouseholdMember {
  uid: string;
  firstName: string;
  displayName: string;
  email: string;
  photoURL: string | null;
  initials: string;
  status: PartnerStatus;
  statusUpdatedAt: string;
  returnHint?: string | null;
  accentHex: string;
}

export interface UtilityRates {
  electricityPln: number;
  coldWaterPln: number;
  hotWaterPln: number;
  heatingPln: number;
}

export interface Household {
  id: string;
  name: string;
  inviteCode: string;
  memberIds: string[];
  members?: Record<string, HouseholdMember>;
  petName: string;
  weeklyBudgetLimit: number;
  awayModeActive: boolean;
  favoriteStores?: string[];
  utilityRates?: UtilityRates;
  awayChecklist?: AwayChecklistItem[];
  familyTrip?: FamilyTripState;
  emergencyInfo?: HouseholdEmergencyInfo;
  moveInChecklist?: MoveInChecklistItem[];
  shiftTemplates?: ShiftTemplate[];
  gymWeeklyTargets?: Record<string, number>;
  supplements?: SupplementItem[];
  weeklyBriefing?: WeeklyBriefingCache | null;
  pinnedNote?: string;
  pinnedNoteBy?: string;
  pinnedNoteAt?: string;
  createdBy?: string;
  createdAt: string;
}

export interface UserProfile {
  id: string;
  householdId: string;
  firstName: string;
  initials: string;
  role: 'partner';
  status: PartnerStatus;
  statusUpdatedAt: string;
  returnHint?: string | null;
  photoURL?: string | null;
  accentHex: string;
}

export type ShoppingCategory =
  | 'Warzywa i owoce'
  | 'Nabiał i jajka'
  | 'Mięso i ryby'
  | 'Pieczywo i suche'
  | 'Dla kota'
  | 'Chemia i dom'
  | 'Inne';

export type ShoppingUnit = 'szt' | 'g' | 'kg' | 'ml' | 'opak.';

export type ShoppingPriority = 'Pilne na dziś' | 'Przy okazji';

export type PulseForgeCategory = 'protein' | 'carbs' | 'fat';

export interface PulseForgeQuickProductDraft {
  name: string;
  category: PulseForgeCategory;
  portionLabel: string;
  baseGrams: number;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
}

export interface ShoppingItem {
  id: string;
  householdId: string;
  name: string;
  quantity: string;
  quantityValue?: number;
  unit?: ShoppingUnit;
  category: ShoppingCategory;
  priority?: ShoppingPriority;
  isFood?: boolean;
  checked: boolean;
  addedBy: string;
  addedByUid?: string;
  addedByInitials?: string;
  checkedByUid?: string | null;
  checkedByName?: string | null;
  assignedToUid?: string | null;
  assignedToName?: string | null;
  storeHint?: string;
  promoPrice?: number | null;
  nutrition?: PulseForgeQuickProductDraft;
  createdAtIso?: string;
  updatedAtIso?: string;
}

export type PantryZone = 'lodowka' | 'zamrazarka' | 'spizarnia' | 'inne';

export type PantryZoneTab = 'wszystkie' | PantryZone;

export type PantryStockLevel = 'duzo' | 'konczy_sie' | 'brak';

export interface PantryItem {
  id: string;
  householdId: string;
  ownerId?: string;
  name: string;
  quantity: number;
  unit: string;
  zone: PantryZone;
  stockLevel: PantryStockLevel;
  level: 'dużo' | 'mało' | 'kończy się' | 'brak';
  expiryDate: string | null; // YYYY-MM-DD | null
  updatedAt: string;
}

export type HomeRoom =
  | 'Wszystkie'
  | 'Kuchnia'
  | 'Salon'
  | 'Łazienka'
  | 'Sypialnia'
  | 'Biurko / Elektronika'
  | 'AGD i Sprzątanie'
  | 'Przedpokój'
  | 'Balkon';

export type ApartmentRoom = Exclude<HomeRoom, 'Wszystkie'>;

export type WishlistPriority = 'Pilne' | 'Średnie' | 'Na później';

export type WishlistStatus = 'Do kupienia' | 'Szukamy okazji' | 'Kupione';

export interface WishlistStoreLink {
  label: string;
  url: string;
  pricePln?: number | null;
}

export interface WishlistItem {
  id: string;
  householdId: string;
  name: string;
  room: ApartmentRoom;
  estimatedPrice: number;
  links: WishlistStoreLink[];
  priority: WishlistPriority;
  status: WishlistStatus;
  notes: string;
  addedByUid: string;
  addedByName?: string;
}

export interface ComparedProductOption {
  title: string;
  estimatedPricePln: number | null;
  storeLabel: string;
  sourceUrl: string | null;
  pros: string[];
  cons: string[];
  isWinner: boolean;
}

export interface ComparisonGroundedSource {
  title: string;
  url: string;
}

export interface ProductComparison {
  id: string;
  householdId: string;
  queryTitle: string;
  criteriaNote: string;
  room: ApartmentRoom;
  verdict: string;
  options: ComparedProductOption[];
  sources: ComparisonGroundedSource[];
  createdByUid: string;
  createdByName: string;
  createdAt: string;
}

export type PetCareTaskKey = 'foodMorning' | 'foodEvening' | 'water' | 'litter';

export interface PetCareTask {
  key: PetCareTaskKey;
  label: string;
  subtitle: string;
  completed: boolean;
  completedBy?: string;
  completedAt?: string;
}

export type PetSupplyKey = 'wetFood' | 'dryFood' | 'litter';

export type PetSupplyStockLevel = 'duzo' | 'malo' | 'konczy_sie' | 'brak';

export interface PetSupplyItem {
  key: PetSupplyKey;
  name: string;
  percent: number;
  stockLevel: PetSupplyStockLevel;
  daysLeft: number | null;
}

export type PetHealthRecordType =
  | 'Szczepienie'
  | 'Odrobaczanie'
  | 'Sterylizacja / Kastracja'
  | 'Waga'
  | 'Wizyta u weta';

export interface PetHealthRecord {
  id: string;
  type: PetHealthRecordType;
  title: string;
  date: string; // YYYY-MM-DD
  nextDueDate: string | null; // YYYY-MM-DD | null
  notes: string;
}

export interface PetVetInfo {
  clinicName: string;
  phone: string;
  address: string;
  patientNumber: string;
}

export interface PetCare {
  id: string;
  householdId: string;
  petName: string;
  breed: string;
  weightKg: number;
  lastVetVisit: string;
  nextDeworming: string;
  vetPhone: string;
  dateKey: string;
  tasks: PetCareTask[];
  supplies: PetSupplyItem[];
  healthRecords: PetHealthRecord[];
  vetInfo: PetVetInfo;
}

export interface AppNotification {
  id: string;
  householdId: string;
  type:
    | 'shopping_report'
    | 'signal'
    | 'pet'
    | 'finance'
    | 'away_mode'
    | 'expense_added';
  title: string;
  body: string;
  missingItems?: string[];
  missingItemIds?: string[];
  createdAt: string;
  read: boolean;
  senderName: string;
  senderUid?: string;
  recipientUid?: string | null;
  recipientName?: string;
  boughtCount?: number;
  syncedToPulseForgeCount?: number;
}

export type ExpenseCategory =
  | 'Zakupy'
  | 'Jedzenie na mieście'
  | 'Chemia'
  | 'Dla Kota'
  | 'Rozrywka'
  | 'Rachunki'
  | 'Kot'
  | 'Dom'
  | 'Wyjścia'
  | 'Transport'
  | 'Rozliczenie'
  | 'Inne';

export type ExpenseSplitMode =
  | 'po_polowie'
  | 'tylko_ja'
  | 'tylko_partner'
  | 'wlasny';

export interface Expense {
  id: string;
  householdId: string;
  title: string;
  amount: number;
  category: ExpenseCategory;
  paidById: string;
  date: string;
  dateKey?: string; // YYYY-MM-DD
  split?: ExpenseSplitMode;
  splitRatio?: number;
  customPartnerSharePln?: number | null;
  settled?: boolean;
  isSettlement?: boolean;
  isRecurringBill?: boolean;
  isPaid?: boolean;
  paidMonth?: string | null; // YYYY-MM
  dueDay?: number;
  createdAtIso?: string;
}

export interface SavingsGoal {
  id: string;
  householdId: string;
  title: string;
  targetAmount: number;
  currentAmount: number;
  deadline: string | null; // YYYY-MM-DD | null
  syncWithWishlistUrgent?: boolean;
}

export type ChoreRoom = 'Kuchnia' | 'Łazienka' | 'Salon' | 'Sypialnia' | 'Inne';

export type ChoreEffortPoints = 5 | 10 | 20 | 30;

export type ChoreRotationMode = 'Na zmianę' | 'Ty' | 'Partner' | 'Ktokolwiek';

export interface ChoreCompletionEntry {
  byUid: string;
  byName: string;
  points: number;
  dateKey: string; // YYYY-MM-DD
}

export interface Chore {
  id: string;
  householdId: string;
  title: string;
  room: ChoreRoom;
  frequency: string;
  frequencyDays: number;
  effortPoints: ChoreEffortPoints;
  rotationMode: ChoreRotationMode;
  assignedToUid: string | null;
  assignedToName: string;
  nextDueDate: string; // YYYY-MM-DD
  completed: boolean;
  lastDoneAt?: string;
  lastCompletedAt?: string | null;
  lastCompletedByUid?: string | null;
  lastCompletedByName?: string | null;
  completionHistory?: ChoreCompletionEntry[];
}

export interface MeterReading {
  id: string;
  householdId: string;
  utility: 'Prąd' | 'Woda zimna' | 'Woda ciepła' | 'Gaz';
  value: number;
  unit: string;
  previousValue: number;
  recordedAt: string;
}

export interface MonthlyMeterReading {
  id: string;
  householdId: string;
  month: string; // YYYY-MM
  electricityKwh: number | null;
  coldWaterM3: number | null;
  hotWaterM3: number | null;
  heatingGj: number | null;
  photoUrl: string | null;
  recordedByUid?: string;
  recordedByName?: string;
  recordedAt: string;
}

export type VaultDocumentCategory =
  | 'Mieszkanie (Umowa / Protokół)'
  | 'Gwarancje AGD/RTV'
  | 'Kot'
  | 'Inne';

export interface VaultDocument {
  id: string;
  householdId: string;
  title: string;
  category: VaultDocumentCategory;
  issuer: string;
  expiresAt: string | null; // YYYY-MM-DD | null
  storagePath: string | null;
  fileUrl: string | null;
  fileName: string | null;
  mimeType: string | null;
  fileSizeLabel: string;
  notes: string;
  uploadedByUid?: string;
  createdAt?: string;
}

export type SharedNoteCategory =
  | 'Ważne kody i dane'
  | 'Filmy i seriale'
  | 'Pomysły na wyjścia'
  | 'Inne';

export interface SharedNoteChecklistItem {
  id: string;
  text: string;
  done: boolean;
}

export interface SharedNote {
  id: string;
  householdId: string;
  title: string;
  category: SharedNoteCategory;
  content: string;
  checklist: SharedNoteChecklistItem[];
  isPinned: boolean;
  authorUid?: string;
  authorName?: string;
  updatedAt: string;
}

export type ScheduleCategory =
  | 'Uczelnia'
  | 'Praca'
  | 'Siłownia'
  | 'Wspólne'
  | 'Dom rodzinny';

export type ScheduleRecurrence =
  | 'brak'
  | 'co_tydzien'
  | 'tydzien_parzysty'
  | 'tydzien_nieparzysty'
  | 'co_2_tygodnie';

export type SchedulePrivacyMode = 'details' | 'busy_only';

export interface ShiftTemplate {
  id: string;
  ownerUid: string;
  label: string;
  startTime: string; // HH:MM
  endTime: string; // HH:MM
}

export interface ScheduleEvent {
  id: string;
  householdId: string;
  dayIndex: number; // 0 = Pon, ..., 6 = Nd
  date?: string; // YYYY-MM-DD (Firestore)
  title: string;
  startTime: string;
  endTime: string;
  category: ScheduleCategory;
  ownerName: string;
  ownerUid?: string;
  location?: string;
  recurrence?: ScheduleRecurrence;
  dayOfWeek?: number | null; // 0 = Pon, ..., 6 = Nd for recurring classes
  privacyMode?: SchedulePrivacyMode;
  shiftTemplateId?: string | null;
}

export type TodoScope = 'shared' | 'private';

export interface SharedTodo {
  id: string;
  householdId: string;
  title: string;
  completed: boolean;
  assigneeName: string;
  assignedToUid?: string | null;
  dueDate?: string | null; // YYYY-MM-DD | null
  scope?: TodoScope;
  createdByUid?: string;
  createdAtIso?: string;
  updatedAtIso?: string;
}

export type StudyExamType =
  | 'Kolokwium'
  | 'Egzamin'
  | 'Projekt / Oddanie'
  | 'Zaliczenie';

export type StudyExamStressLevel = 'Luz' | 'Średnie' | 'Ciężkie / Sesja';

export interface StudyExam {
  id: string;
  householdId: string;
  ownerUid: string;
  ownerName: string;
  subject: string;
  examType: StudyExamType;
  date: string; // YYYY-MM-DD
  time?: string | null;
  location?: string | null;
  notes: string;
  stressLevel: StudyExamStressLevel;
  passed: boolean;
}

export type GymWorkoutTag = 'Góra' | 'Dół' | 'FBW' | 'Cardio';

export interface GymLog {
  id: string;
  householdId: string;
  ownerUid: string;
  ownerName: string;
  date: string; // YYYY-MM-DD
  workoutName: string;
  tag: GymWorkoutTag;
  durationMinutes: number;
  notes: string;
}

export interface SupplementItem {
  id: string;
  name: string;
  lowStock: boolean;
}

export interface WeeklyBriefingCache {
  updatedAtLabel: string;
  generatedByName: string;
  bestDayForShoppingAndChores: string;
  moneyAndWishlist: string;
  fridgeAndDinners: string;
  catAndDeadlines: string;
}

export interface AwayChecklistItem {
  id: string;
  label: string;
  checked: boolean;
}

export interface PackingItem {
  id: string;
  label: string;
  ownerUid: string; // 'shared' | partner uid
  checked: boolean;
}

export interface JarBringItem {
  id: string;
  name: string;
  zone: 'lodowka' | 'zamrazarka';
  checked: boolean;
  syncedToPantry?: boolean;
}

export interface FamilyTripState {
  title: string;
  packingItems: PackingItem[];
  jarItems: JarBringItem[];
}

export interface EmergencyContactCard {
  id: string;
  role: string;
  name: string;
  phone: string;
  note: string;
}

export interface HouseholdEmergencyInfo {
  contacts: EmergencyContactCard[];
  waterValveLocation: string;
  fuseBoxLocation: string;
  insurancePolicyNumber: string;
}

export interface MoveInChecklistItem {
  id: string;
  label: string;
  done: boolean;
}

export interface MoveInIssueEntry {
  id: string;
  householdId: string;
  room: ApartmentRoom;
  description: string;
  photoUrl: string | null;
  recordedDateKey: string; // YYYY-MM-DD
  recordedAt: string;
  recordedByUid?: string;
  recordedByName: string;
}

export interface EmergencyContact {
  id: string;
  label: string;
  name: string;
  phone: string;
  note: string;
}

export interface QuickSignal {
  id: string;
  label: string;
  message: string;
}

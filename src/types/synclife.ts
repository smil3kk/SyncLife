/**
 * SyncLife — Firestore-ready TypeScript schema
 * Designed for direct wiring to Firebase Firestore collections in Stage 2 (Antigravity).
 */

export type ThemeId = 'apple-dark' | 'violet-dark' | 'emerald-dark';

export type NavTabId = 'today' | 'shopping' | 'home-pet' | 'finance' | 'plan';

export type PartnerStatus = 'W domu' | 'W pracy' | 'Na uczelni' | 'W drodze';

export interface Household {
  id: string;
  name: string;
  inviteCode: string;
  memberIds: string[];
  petName: string;
  weeklyBudgetLimit: number;
  awayModeActive: boolean;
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
  accentHex: string;
}

export type ShoppingCategory =
  | 'Warzywa i owoce'
  | 'Nabiał i jajka'
  | 'Pieczywo i suche'
  | 'Dla kota'
  | 'Chemia i dom';

export interface ShoppingItem {
  id: string;
  householdId: string;
  name: string;
  quantity: string;
  category: ShoppingCategory;
  checked: boolean;
  addedBy: string;
  storeHint?: string;
}

export interface PantryItem {
  id: string;
  householdId: string;
  name: string;
  quantity: number;
  unit: string;
  level: 'dużo' | 'mało' | 'kończy się';
  updatedAt: string;
}

export type HomeRoom = 'Wszystkie' | 'Salon' | 'Kuchnia' | 'Sypialnia' | 'Łazienka';

export interface WishlistItem {
  id: string;
  householdId: string;
  name: string;
  room: Exclude<HomeRoom, 'Wszystkie'>;
  price: number;
  store: string;
  url: string;
  priority: 'Pilne' | 'Na później';
  purchased: boolean;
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
}

export interface AppNotification {
  id: string;
  householdId: string;
  type: 'shopping_report' | 'signal' | 'pet' | 'finance';
  title: string;
  body: string;
  missingItems?: string[];
  createdAt: string;
  read: boolean;
  senderName: string;
}

export interface Expense {
  id: string;
  householdId: string;
  title: string;
  amount: number;
  category: 'Zakupy' | 'Rachunki' | 'Kot' | 'Dom' | 'Wyjścia';
  paidById: string;
  date: string;
  isRecurringBill?: boolean;
  isPaid?: boolean;
  dueDay?: number;
}

export interface Chore {
  id: string;
  householdId: string;
  title: string;
  frequency: string;
  assignedToName: string;
  completed: boolean;
  lastDoneAt?: string;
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

export interface VaultDocument {
  id: string;
  householdId: string;
  title: string;
  category: 'Najem' | 'Gwarancje' | 'Ubezpieczenia' | 'Weterynarz';
  issuer: string;
  expiresAt?: string;
  fileSizeLabel: string;
  notes: string;
}

export type ScheduleCategory = 'Uczelnia' | 'Praca' | 'Siłownia' | 'Wspólne';

export interface ScheduleEvent {
  id: string;
  householdId: string;
  dayIndex: number; // 0 = Pon, ..., 6 = Nd
  title: string;
  startTime: string;
  endTime: string;
  category: ScheduleCategory;
  ownerName: string;
  location?: string;
}

export interface SharedTodo {
  id: string;
  householdId: string;
  title: string;
  completed: boolean;
  assigneeName: string;
}

export interface AwayChecklistItem {
  id: string;
  label: string;
  checked: boolean;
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

import type { User } from 'firebase/auth';
import {
  arrayRemove,
  arrayUnion,
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import {
  getDownloadURL,
  ref as storageRef,
  uploadBytes,
} from 'firebase/storage';
import { db, storage } from '../lib/firebase';
import { compressImageForVision } from './aiService';
import { toDateSafe, type DateInputLike } from '../utils/analyticsHelpers';

function extractTimestampIso(raw: unknown): string | undefined {
  const dt = toDateSafe(raw as DateInputLike);
  return dt ? dt.toISOString() : undefined;
}
import type {
  AppNotification,
  AwayChecklistItem,
  Chore,
  ChoreCompletionEntry,
  ChoreEffortPoints,
  ChoreRoom,
  ChoreRotationMode,
  Expense,
  ExpenseCategory,
  ExpenseSplitMode,
  FamilyTripState,
  GymLog,
  GymWorkoutTag,
  Household,
  HouseholdEmergencyInfo,
  HouseholdMember,
  MonthlyMeterReading,
  MoveInChecklistItem,
  MoveInIssueEntry,
  PantryItem,
  PantryStockLevel,
  PantryZone,
  PartnerStatus,
  PetCare,
  PetCareTask,
  PetCareTaskKey,
  PetHealthRecord,
  PetSupplyItem,
  PetVetInfo,
  PulseForgeQuickProductDraft,
  SavingsGoal,
  ScheduleCategory,
  ScheduleEvent,
  SchedulePrivacyMode,
  ScheduleRecurrence,
  SharedNote,
  SharedNoteCategory,
  SharedNoteChecklistItem,
  SharedTodo,
  ShiftTemplate,
  ShoppingCategory,
  ShoppingItem,
  ShoppingPriority,
  ShoppingUnit,
  StudyExam,
  StudyExamStressLevel,
  StudyExamType,
  SupplementItem,
  ThemeId,
  TodoScope,
  UtilityRates,
  VaultDocument,
  VaultDocumentCategory,
  WeeklyBriefingCache,
  ApartmentRoom,
  ComparedProductOption,
  ComparisonGroundedSource,
  ProductComparison,
  WishlistItem,
  WishlistPriority,
  WishlistStatus,
  WishlistStoreLink,
} from '../types/synclife';
import {
  buildPulseForgeProductFields,
  generatePulseForgeProductId,
} from '../utils/pulseForgeMapper';
import {
  buildPantryDocId,
  detectIsFoodItem,
  inferPantryUnit,
  inferPantryZone,
  parseNumericQuantity,
} from '../utils/shoppingHelpers';
import {
  buildDefaultPetSupplies,
  clampSupplyPercent,
  formatPolishDateKey,
  normalizePetHealthRecordType,
  percentToStockLevel,
  PET_SUPPLY_SLOTS,
  stockLevelToFallbackPercent,
} from '../utils/petCareHelpers';
import {
  normalizePantryStockLevel,
  normalizePantryUnitForFirestore,
  normalizePantryZone,
  stockLevelToLegacyLevel,
} from '../utils/pantryHelpers';
import {
  calculateNextDueDateKey,
  CHORE_ROOMS,
  DEFAULT_CHORE_SEEDS,
  firestoreEnumToFrequencyDays,
  formatFrequencyDaysLabel,
  frequencyDaysToFirestoreEnum,
  getChoreDueCountdown,
  resolveNextChoreAssigneeUid,
} from '../utils/choresHelpers';
import { DEFAULT_UTILITY_RATES, getCurrentMonthKey } from '../utils/metersHelpers';
import { DEFAULT_SAVINGS_GOALS_SEED } from '../utils/financeHelpers';
import {
  formatFileSizeLabel,
  normalizeSharedNoteCategory,
  normalizeVaultCategory,
} from '../utils/vaultHelpers';
import {
  normalizeScheduleCategory,
  normalizeScheduleRecurrence,
} from '../utils/planHelpers';
import {
  DEFAULT_SUPPLEMENTS,
  normalizeExamStress,
  normalizeExamType,
  normalizeWorkoutTag,
} from '../utils/studentLifestyleHelpers';

const INVITE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function generateRandomCode(length: number): string {
  let out = '';
  for (let i = 0; i < length; i += 1) {
    out += INVITE_ALPHABET[Math.floor(Math.random() * INVITE_ALPHABET.length)];
  }
  return out;
}

/**
 * Generates a unique 6-character uppercase invite code (e.g. `K7M9P2`).
 */
export function generateHouseholdInviteCode(): string {
  return generateRandomCode(6);
}

export function normalizeInviteCode(raw: string): string {
  return raw.trim().toUpperCase().replace(/\s+/g, '');
}

export function formatCurrentClockTime(): string {
  return new Date().toLocaleTimeString('pl-PL', {
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function getTodayDateKey(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function dateKeyToDayIndex(dateKey: string): number {
  const parsed = new Date(`${dateKey}T12:00:00`);
  if (Number.isNaN(parsed.getTime())) return 0;
  // JS getDay(): 0 = Sun, 1 = Mon ... 6 = Sat -> convert to 0 = Mon ... 6 = Sun
  return (parsed.getDay() + 6) % 7;
}

export function formatFirestoreTimestamp(value: unknown): string {
  if (!value) return 'Przed chwilą';
  let date: Date | null = null;
  if (value instanceof Timestamp) {
    date = value.toDate();
  } else if (
    typeof value === 'object' &&
    value !== null &&
    'toDate' in value &&
    typeof (value as { toDate?: unknown }).toDate === 'function'
  ) {
    date = (value as { toDate: () => Date }).toDate();
  } else if (typeof value === 'string') {
    return value;
  }

  if (!date || Number.isNaN(date.getTime())) return 'Przed chwilą';

  const now = new Date();
  const isToday =
    date.getFullYear() === now.getFullYear() &&
    date.getMonth() === now.getMonth() &&
    date.getDate() === now.getDate();

  const timeStr = date.toLocaleTimeString('pl-PL', {
    hour: '2-digit',
    minute: '2-digit',
  });

  if (isToday) return `Dzisiaj, ${timeStr}`;

  const dateStr = date.toLocaleDateString('pl-PL', {
    day: '2-digit',
    month: '2-digit',
  });
  return `${dateStr}, ${timeStr}`;
}

export function computeInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return (parts[0] ?? 'US').slice(0, 2).toUpperCase() || 'US';
}

export function buildMemberFromAuthUser(
  user: User,
  accentHex = '#60A5FA'
): HouseholdMember {
  const displayName =
    user.displayName?.trim() ||
    user.email?.split('@')[0]?.trim() ||
    'Użytkownik';
  const parts = displayName.split(/\s+/).filter(Boolean);
  const firstName = parts[0] || 'Użytkownik';

  return {
    uid: user.uid,
    firstName: firstName.slice(0, 40),
    displayName: displayName.slice(0, 80),
    email: (user.email ?? '').slice(0, 120),
    photoURL: user.photoURL ?? null,
    initials: computeInitials(displayName),
    status: 'W domu',
    statusUpdatedAt: formatCurrentClockTime(),
    returnHint: null,
    accentHex,
  };
}

function generateId(prefix: string): string {
  const rand = Math.random().toString(36).replace(/[^a-z0-9]/gi, '').slice(0, 8);
  return `${prefix}_${Date.now()}_${rand || 'id'}`;
}

export interface SyncLifeUserMergeFields {
  displayName?: string;
  email?: string;
  householdId?: string | null;
  statusText?: string;
  returnHint?: string;
  theme?: ThemeId;
}

/**
 * PulseForge-safe profile sync on `users/{uid}`.
 * ALWAYS uses `{ merge: true }` and writes ONLY SyncLife-owned fields so existing
 * PulseForge fitness/diet fields are NEVER overwritten.
 * Wrapped in a non-blocking try/catch so strict PulseForge `hasOnly` rules never break
 * SyncLife login or household pairing before merged `firestore.rules` are deployed.
 */
export async function syncUserProfileMergeSafe(
  uid: string,
  fields: SyncLifeUserMergeFields
): Promise<void> {
  const payload: Record<string, string | null> = {};

  if (typeof fields.displayName === 'string' && fields.displayName.trim()) {
    payload.displayName = fields.displayName.trim().slice(0, 80);
  }
  if (typeof fields.email === 'string') {
    payload.email = fields.email.trim().slice(0, 120);
  }
  if (fields.householdId !== undefined) {
    payload.householdId = fields.householdId;
  }
  if (typeof fields.statusText === 'string') {
    payload.statusText = fields.statusText.trim().slice(0, 60);
  }
  if (typeof fields.returnHint === 'string') {
    payload.returnHint = fields.returnHint.trim().slice(0, 80);
  }
  if (fields.theme) {
    payload.theme = fields.theme;
  }

  if (Object.keys(payload).length === 0) return;

  try {
    await setDoc(doc(db, 'users', uid), payload, { merge: true });
  } catch {
    // Non-fatal: PulseForge's production rules may restrict extra keys on `users/{uid}`
    // until the merged `firestore.rules` file is deployed.
  }
}

/**
 * Listens in real time to the household that contains `uid` in `memberUids`.
 */
export function subscribeToUserHousehold(
  uid: string,
  onData: (household: Household | null) => void,
  onError: (error: Error) => void
): Unsubscribe {
  const q = query(
    collection(db, 'households'),
    where('memberUids', 'array-contains', uid),
    limit(1)
  );

  return onSnapshot(
    q,
    (snapshot) => {
      if (snapshot.empty) {
        onData(null);
        return;
      }

      const snap = snapshot.docs[0];
      const data = snap.data();
      const rawMembers = Array.isArray(data.memberUids)
        ? data.memberUids
        : Array.isArray(data.memberIds)
          ? data.memberIds
          : [];
      const memberList = rawMembers.filter((id): id is string => typeof id === 'string');

      const household: Household = {
        id: snap.id,
        name: typeof data.name === 'string' ? data.name : 'Nasze mieszkanie',
        inviteCode: typeof data.inviteCode === 'string' ? data.inviteCode : '',
        memberIds: memberList,
        members:
          data.members && typeof data.members === 'object'
            ? (data.members as Record<string, HouseholdMember>)
            : {},
        petName: typeof data.petName === 'string' ? data.petName : 'Mruczek',
        weeklyBudgetLimit:
          typeof data.weeklyBudgetLimit === 'number' ? data.weeklyBudgetLimit : 550,
        awayModeActive: Boolean(data.awayModeActive),
        favoriteStores: Array.isArray(data.favoriteStores)
          ? data.favoriteStores.filter((s): s is string => typeof s === 'string')
          : undefined,
        utilityRates:
          data.utilityRates && typeof data.utilityRates === 'object'
            ? {
                electricityPln:
                  typeof (data.utilityRates as Record<string, unknown>).electricityPln === 'number'
                    ? ((data.utilityRates as Record<string, unknown>).electricityPln as number)
                    : DEFAULT_UTILITY_RATES.electricityPln,
                coldWaterPln:
                  typeof (data.utilityRates as Record<string, unknown>).coldWaterPln === 'number'
                    ? ((data.utilityRates as Record<string, unknown>).coldWaterPln as number)
                    : DEFAULT_UTILITY_RATES.coldWaterPln,
                hotWaterPln:
                  typeof (data.utilityRates as Record<string, unknown>).hotWaterPln === 'number'
                    ? ((data.utilityRates as Record<string, unknown>).hotWaterPln as number)
                    : DEFAULT_UTILITY_RATES.hotWaterPln,
                heatingPln:
                  typeof (data.utilityRates as Record<string, unknown>).heatingPln === 'number'
                    ? ((data.utilityRates as Record<string, unknown>).heatingPln as number)
                    : DEFAULT_UTILITY_RATES.heatingPln,
              }
            : undefined,
        awayChecklist: Array.isArray(data.awayChecklist)
          ? (data.awayChecklist as AwayChecklistItem[]).filter(
              (item) =>
                item &&
                typeof item.id === 'string' &&
                typeof item.label === 'string' &&
                typeof item.checked === 'boolean'
            )
          : undefined,
        familyTrip:
          data.familyTrip && typeof data.familyTrip === 'object'
            ? (data.familyTrip as FamilyTripState)
            : undefined,
        emergencyInfo:
          data.emergencyInfo && typeof data.emergencyInfo === 'object'
            ? (data.emergencyInfo as HouseholdEmergencyInfo)
            : undefined,
        moveInChecklist: Array.isArray(data.moveInChecklist)
          ? (data.moveInChecklist as MoveInChecklistItem[]).filter(
              (item) =>
                item &&
                typeof item.id === 'string' &&
                typeof item.label === 'string' &&
                typeof item.done === 'boolean'
            )
          : undefined,
        shiftTemplates: Array.isArray(data.shiftTemplates)
          ? (data.shiftTemplates as ShiftTemplate[]).filter(
              (tpl) =>
                tpl &&
                typeof tpl.id === 'string' &&
                typeof tpl.ownerUid === 'string' &&
                typeof tpl.label === 'string' &&
                typeof tpl.startTime === 'string' &&
                typeof tpl.endTime === 'string'
            )
          : undefined,
        gymWeeklyTargets:
          data.gymWeeklyTargets && typeof data.gymWeeklyTargets === 'object'
            ? (data.gymWeeklyTargets as Record<string, number>)
            : undefined,
        supplements: Array.isArray(data.supplements)
          ? (data.supplements as SupplementItem[]).filter(
              (sup) =>
                sup &&
                typeof sup.id === 'string' &&
                typeof sup.name === 'string' &&
                typeof sup.lowStock === 'boolean'
            )
          : undefined,
        weeklyBriefing:
          data.weeklyBriefing &&
          typeof data.weeklyBriefing === 'object' &&
          typeof (data.weeklyBriefing as Record<string, unknown>).updatedAtLabel ===
            'string'
            ? (data.weeklyBriefing as WeeklyBriefingCache)
            : null,
        pinnedNote: typeof data.pinnedNote === 'string' ? data.pinnedNote : '',
        pinnedNoteBy: typeof data.pinnedNoteBy === 'string' ? data.pinnedNoteBy : undefined,
        pinnedNoteAt: typeof data.pinnedNoteAt === 'string' ? data.pinnedNoteAt : undefined,
        createdBy: typeof data.createdBy === 'string' ? data.createdBy : undefined,
        createdAt: formatFirestoreTimestamp(data.createdAt),
      };
      onData(household);
    },
    (err) => onError(err)
  );
}

/**
 * Creates a new household document + its `householdInvites/{inviteCode}` lookup document atomically,
 * and merges `householdId` into `users/{uid}` without touching PulseForge fields.
 */
export async function createHousehold(
  user: User,
  options: { name: string; petName?: string }
): Promise<{ householdId: string; inviteCode: string }> {
  const householdId = generateId('hh');
  const inviteCode = generateHouseholdInviteCode();
  const member = buildMemberFromAuthUser(user, '#60A5FA');

  const householdRef = doc(db, 'households', householdId);
  const inviteRef = doc(db, 'householdInvites', inviteCode);

  const batch = writeBatch(db);
  batch.set(householdRef, {
    name: options.name.trim().slice(0, 80) || 'Nasze mieszkanie',
    inviteCode,
    memberUids: [user.uid],
    memberIds: [user.uid],
    members: {
      [user.uid]: member,
    },
    petName: (options.petName ?? 'Mruczek').trim().slice(0, 50) || 'Mruczek',
    weeklyBudgetLimit: 550,
    awayModeActive: false,
    createdBy: user.uid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  batch.set(inviteRef, {
    householdId,
    inviteCode,
    createdBy: user.uid,
    createdAt: serverTimestamp(),
  });

  await batch.commit();

  await syncUserProfileMergeSafe(user.uid, {
    displayName: member.displayName,
    email: member.email,
    householdId,
    statusText: member.status,
  });

  return { householdId, inviteCode };
}

/**
 * Joins an existing household using its 6-character uppercase invite code.
 * Appends `user.uid` to `memberUids` & `memberIds` and sets `users/{uid}.householdId` via `{ merge: true }`.
 */
export async function joinHouseholdByCode(
  user: User,
  rawCode: string,
  previousHouseholdId?: string | null
): Promise<string> {
  const code = normalizeInviteCode(rawCode);
  if (!code || code.length < 6) {
    throw new Error('Wpisz poprawny 6-znakowy kod zaproszenia (np. K7M9P2).');
  }

  const inviteRef = doc(db, 'householdInvites', code);
  const inviteSnap = await getDoc(inviteRef);
  if (!inviteSnap.exists()) {
    throw new Error('Nie znaleziono gospodarstwa dla podanego kodu zaproszenia.');
  }

  const inviteData = inviteSnap.data();
  const targetHouseholdId =
    typeof inviteData.householdId === 'string' ? inviteData.householdId : '';
  if (!targetHouseholdId) {
    throw new Error('Kod zaproszenia jest nieprawidłowy.');
  }

  if (previousHouseholdId && previousHouseholdId === targetHouseholdId) {
    throw new Error('Już należysz do tego gospodarstwa domowego.');
  }

  const member = buildMemberFromAuthUser(user, '#F472B6');
  const householdRef = doc(db, 'households', targetHouseholdId);

  try {
    await updateDoc(householdRef, {
      memberUids: arrayUnion(user.uid),
      memberIds: arrayUnion(user.uid),
      [`members.${user.uid}`]: member,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : '';
    if (message.includes('permission-denied') || message.includes('PERMISSION_DENIED')) {
      throw new Error(
        'Nie udało się dołączyć — gospodarstwo może mieć już 2 połączonych członków lub brakuje reguł Firestore dla kolekcji households.'
      );
    }
    throw err;
  }

  await syncUserProfileMergeSafe(user.uid, {
    displayName: member.displayName,
    email: member.email,
    householdId: targetHouseholdId,
    statusText: member.status,
  });

  if (previousHouseholdId && previousHouseholdId !== targetHouseholdId) {
    try {
      await leaveHousehold(previousHouseholdId, user.uid, false);
    } catch {
      // Non-fatal: the user is already joined to the target household
    }
  }

  return targetHouseholdId;
}

export async function leaveHousehold(
  householdId: string,
  uid: string,
  clearUserHouseholdId = true
): Promise<void> {
  const householdRef = doc(db, 'households', householdId);
  await updateDoc(householdRef, {
    memberUids: arrayRemove(uid),
    memberIds: arrayRemove(uid),
    [`members.${uid}`]: deleteField(),
    updatedAt: serverTimestamp(),
  });

  if (clearUserHouseholdId) {
    await syncUserProfileMergeSafe(uid, { householdId: null });
  }
}

export async function updateMemberStatus(
  householdId: string,
  uid: string,
  status: PartnerStatus
): Promise<void> {
  const householdRef = doc(db, 'households', householdId);
  await updateDoc(householdRef, {
    [`members.${uid}.status`]: status,
    [`members.${uid}.statusUpdatedAt`]: formatCurrentClockTime(),
    updatedAt: serverTimestamp(),
  });

  await syncUserProfileMergeSafe(uid, { statusText: status });
}

export async function updateMemberReturnHint(
  householdId: string,
  uid: string,
  returnHint: string | null
): Promise<void> {
  const cleanHint = returnHint ? returnHint.trim().slice(0, 40) : null;
  const householdRef = doc(db, 'households', householdId);
  await updateDoc(householdRef, {
    [`members.${uid}.returnHint`]: cleanHint,
    [`members.${uid}.statusUpdatedAt`]: formatCurrentClockTime(),
    updatedAt: serverTimestamp(),
  });

  await syncUserProfileMergeSafe(uid, { returnHint: cleanHint ?? '' });
}

export async function updateHouseholdPinnedNote(
  householdId: string,
  note: string,
  authorName: string
): Promise<void> {
  const householdRef = doc(db, 'households', householdId);
  await updateDoc(householdRef, {
    pinnedNote: note.trim().slice(0, 200),
    pinnedNoteBy: authorName.trim().slice(0, 40),
    pinnedNoteAt: formatCurrentClockTime(),
    updatedAt: serverTimestamp(),
  });
}

export async function updateHouseholdFavoriteStores(
  householdId: string,
  stores: string[]
): Promise<void> {
  const cleanStores = Array.from(
    new Set(
      stores
        .map((s) => s.trim().slice(0, 50))
        .filter((s) => s.length > 0)
    )
  ).slice(0, 30);

  const householdRef = doc(db, 'households', householdId);
  await updateDoc(householdRef, {
    favoriteStores: cleanStores,
    updatedAt: serverTimestamp(),
  });
}

export async function updateMemberNickname(
  householdId: string,
  uid: string,
  rawNickname: string
): Promise<void> {
  const trimmed = rawNickname.trim().slice(0, 40);
  if (!trimmed) {
    throw new Error('Wpisz imię lub pseudonim (min. 1 znak).');
  }

  const householdRef = doc(db, 'households', householdId);
  await updateDoc(householdRef, {
    [`members.${uid}.firstName`]: trimmed,
    [`members.${uid}.displayName`]: trimmed,
    [`members.${uid}.initials`]: computeInitials(trimmed),
    updatedAt: serverTimestamp(),
  });

  await syncUserProfileMergeSafe(uid, { displayName: trimmed });
}

/**
 * Real-time listener for shared shopping list under `households/{householdId}/shoppingItems`.
 */
export function subscribeToShoppingItems(
  householdId: string,
  onData: (items: ShoppingItem[]) => void,
  onError: (error: Error) => void
): Unsubscribe {
  const itemsRef = collection(db, 'households', householdId, 'shoppingItems');
  const q = query(itemsRef, orderBy('createdAt', 'desc'));

  return onSnapshot(
    q,
    (snapshot) => {
      const items: ShoppingItem[] = snapshot.docs.map((docSnap) => {
        const data = docSnap.data();
        return {
          id: docSnap.id,
          householdId,
          name: typeof data.name === 'string' ? data.name : 'Produkt',
          quantity: typeof data.quantity === 'string' ? data.quantity : '1 szt',
          quantityValue:
            typeof data.quantityValue === 'number' ? data.quantityValue : undefined,
          unit:
            typeof data.unit === 'string'
              ? (data.unit.replace('szt.', 'szt') as ShoppingUnit)
              : undefined,
          category: (typeof data.category === 'string'
            ? data.category
            : 'Warzywa i owoce') as ShoppingCategory,
          priority:
            data.priority === 'Pilne na dziś' || data.priority === 'Przy okazji'
              ? data.priority
              : 'Przy okazji',
          isFood: typeof data.isFood === 'boolean' ? data.isFood : undefined,
          checked: Boolean(data.checked),
          addedBy: typeof data.addedBy === 'string' ? data.addedBy : 'Domownik',
          addedByUid: typeof data.addedByUid === 'string' ? data.addedByUid : undefined,
          addedByInitials:
            typeof data.addedByInitials === 'string'
              ? data.addedByInitials
              : computeInitials(typeof data.addedBy === 'string' ? data.addedBy : 'DM'),
          checkedByUid:
            typeof data.checkedByUid === 'string' ? data.checkedByUid : null,
          checkedByName:
            typeof data.checkedByName === 'string' ? data.checkedByName : null,
          assignedToUid:
            typeof data.assignedToUid === 'string' ? data.assignedToUid : null,
          assignedToName:
            typeof data.assignedToName === 'string' ? data.assignedToName : null,
          storeHint:
            typeof data.storeHint === 'string' && data.storeHint.trim()
              ? data.storeHint
              : undefined,
          promoPrice:
            typeof data.promoPrice === 'number' && Number.isFinite(data.promoPrice)
              ? data.promoPrice
              : null,
          createdAtIso: extractTimestampIso(data.createdAt),
          updatedAtIso: extractTimestampIso(data.updatedAt),
        };
      });
      onData(items);
    },
    (err) => onError(err)
  );
}

export async function addShoppingItem(
  householdId: string,
  user: { uid: string; firstName: string },
  payload: {
    name: string;
    quantity: string;
    quantityValue?: number;
    unit?: ShoppingUnit;
    category: ShoppingCategory;
    storeHint?: string;
    priority?: ShoppingPriority;
    isFood?: boolean;
    promoPrice?: number | null;
  }
): Promise<string> {
  const itemId = generateId('shop');
  const itemRef = doc(db, 'households', householdId, 'shoppingItems', itemId);
  const resolvedIsFood =
    typeof payload.isFood === 'boolean'
      ? payload.isFood
      : detectIsFoodItem({ category: payload.category });
  const numericQty =
    typeof payload.quantityValue === 'number' && Number.isFinite(payload.quantityValue)
      ? Math.max(0.1, Math.min(100000, payload.quantityValue))
      : parseNumericQuantity({ quantity: payload.quantity });

  await setDoc(itemRef, {
    householdId,
    name: payload.name.trim().slice(0, 120),
    quantity: (payload.quantity.trim() || '1 szt').slice(0, 60),
    quantityValue: numericQty,
    unit: payload.unit ?? 'szt',
    category: payload.category,
    priority: payload.priority ?? 'Przy okazji',
    isFood: resolvedIsFood,
    checked: false,
    addedBy: user.firstName.slice(0, 40),
    addedByUid: user.uid,
    addedByInitials: computeInitials(user.firstName),
    checkedByUid: null,
    checkedByName: null,
    assignedToUid: null,
    assignedToName: null,
    storeHint: (payload.storeHint ?? '').trim().slice(0, 40),
    ...(typeof payload.promoPrice === 'number' &&
    Number.isFinite(payload.promoPrice) &&
    payload.promoPrice >= 0
      ? { promoPrice: Math.round(payload.promoPrice * 100) / 100 }
      : {}),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  return itemId;
}

export async function toggleShoppingItem(
  householdId: string,
  itemId: string,
  nextChecked: boolean,
  user: { uid: string; firstName: string }
): Promise<void> {
  const itemRef = doc(db, 'households', householdId, 'shoppingItems', itemId);
  await updateDoc(itemRef, {
    checked: nextChecked,
    checkedByUid: nextChecked ? user.uid : null,
    checkedByName: nextChecked ? user.firstName.slice(0, 40) : null,
    updatedAt: serverTimestamp(),
  });
}

export async function removeShoppingItem(
  householdId: string,
  itemId: string
): Promise<void> {
  const itemRef = doc(db, 'households', householdId, 'shoppingItems', itemId);
  const batch = writeBatch(db);
  batch.delete(itemRef);
  await batch.commit();
}

function mapNotificationSnapshotDoc(
  householdId: string,
  docSnap: { id: string; data: () => Record<string, unknown> }
): AppNotification & { _sortMs: number } {
  const data = docSnap.data();
  const missingItems = Array.isArray(data.missingItems)
    ? data.missingItems.filter((item): item is string => typeof item === 'string')
    : [];
  const missingItemIds = Array.isArray(data.missingItemIds)
    ? data.missingItemIds.filter((item): item is string => typeof item === 'string')
    : [];
  const ts = data.createdAt;
  const sortMs =
    ts instanceof Timestamp
      ? ts.toMillis()
      : typeof ts === 'object' &&
          ts !== null &&
          'toMillis' in ts &&
          typeof (ts as { toMillis?: unknown }).toMillis === 'function'
        ? (ts as { toMillis: () => number }).toMillis()
        : 0;

  return {
    id: docSnap.id,
    householdId,
    type: (typeof data.type === 'string'
      ? data.type
      : 'shopping_report') as AppNotification['type'],
    title: typeof data.title === 'string' ? data.title : 'Powiadomienie',
    body: typeof data.body === 'string' ? data.body : '',
    missingItems: missingItems.length > 0 ? missingItems : undefined,
    missingItemIds: missingItemIds.length > 0 ? missingItemIds : undefined,
    createdAt: formatFirestoreTimestamp(data.createdAt),
    read: Boolean(data.read),
    senderName: typeof data.senderName === 'string' ? data.senderName : 'Partner',
    senderUid: typeof data.senderUid === 'string' ? data.senderUid : undefined,
    recipientUid:
      typeof data.recipientUid === 'string' ? data.recipientUid : null,
    recipientName:
      typeof data.recipientName === 'string' ? data.recipientName : undefined,
    boughtCount:
      typeof data.boughtCount === 'number' ? data.boughtCount : undefined,
    syncedToPulseForgeCount:
      typeof data.syncedToPulseForgeCount === 'number'
        ? data.syncedToPulseForgeCount
        : undefined,
    _sortMs: sortMs,
  };
}

/**
 * Real-time listener for recipient-scoped notifications under `households/{householdId}/notifications`
 * (`where('recipientUid', '==', currentUserUid)`, `orderBy('createdAt', 'desc')`, `limit(30)`),
 * with an automatic fallback if the composite index is still building.
 */
export function subscribeToNotifications(
  householdId: string,
  recipientUid: string | null,
  onData: (notifications: AppNotification[]) => void,
  onError: (error: Error) => void
): Unsubscribe {
  const notifRef = collection(db, 'households', householdId, 'notifications');
  const primaryQuery = recipientUid
    ? query(
        notifRef,
        where('recipientUid', '==', recipientUid),
        orderBy('createdAt', 'desc'),
        limit(30)
      )
    : query(notifRef, orderBy('createdAt', 'desc'), limit(30));

  let activeUnsub: Unsubscribe = () => {};
  let fallbackUsed = false;

  const emitSorted = (docs: Array<{ id: string; data: () => Record<string, unknown> }>) => {
    const mapped = docs
      .map((d) => mapNotificationSnapshotDoc(householdId, d))
      .sort((a, b) => b._sortMs - a._sortMs)
      .slice(0, 30)
      .map(({ _sortMs: _ignored, ...rest }) => rest);
    onData(mapped);
  };

  activeUnsub = onSnapshot(
    primaryQuery,
    (snapshot) => emitSorted(snapshot.docs),
    (err) => {
      // If Firestore composite index (recipientUid + createdAt) is missing, gracefully fall back
      if (
        !fallbackUsed &&
        recipientUid &&
        (err.message.includes('index') || err.message.includes('failed-precondition'))
      ) {
        fallbackUsed = true;
        const fallbackQuery = query(
          notifRef,
          where('recipientUid', '==', recipientUid),
          limit(30)
        );
        activeUnsub = onSnapshot(
          fallbackQuery,
          (snap) => emitSorted(snap.docs),
          (fallbackErr) => onError(fallbackErr)
        );
        return;
      }
      onError(err);
    }
  );

  return () => {
    activeUnsub();
  };
}

export async function createHouseholdNotification(
  householdId: string,
  payload: {
    type: AppNotification['type'];
    title: string;
    body: string;
    missingItems?: string[];
    senderUid: string;
    senderName: string;
    recipientUid: string | null;
    recipientName: string;
    boughtCount?: number;
    syncedToPulseForgeCount?: number;
  }
): Promise<string> {
  const notifId = generateId('notif');
  const notifRef = doc(db, 'households', householdId, 'notifications', notifId);
  await setDoc(notifRef, {
    householdId,
    type: payload.type,
    title: payload.title.trim().slice(0, 120),
    body: payload.body.trim().slice(0, 600),
    missingItems: (payload.missingItems ?? []).slice(0, 100),
    read: false,
    senderUid: payload.senderUid,
    senderName: payload.senderName.trim().slice(0, 40),
    recipientUid: payload.recipientUid,
    recipientName: payload.recipientName.trim().slice(0, 40),
    boughtCount: payload.boughtCount ?? 0,
    syncedToPulseForgeCount: payload.syncedToPulseForgeCount ?? 0,
    createdAt: serverTimestamp(),
  });
  return notifId;
}

export async function markNotificationRead(
  householdId: string,
  notificationId: string
): Promise<void> {
  const notifRef = doc(db, 'households', householdId, 'notifications', notificationId);
  await updateDoc(notifRef, { read: true });
}

export async function markNotificationsRead(
  householdId: string,
  notificationIds: string[]
): Promise<void> {
  if (notificationIds.length === 0) return;
  const batch = writeBatch(db);
  for (const id of notificationIds) {
    batch.update(doc(db, 'households', householdId, 'notifications', id), {
      read: true,
    });
  }
  await batch.commit();
}

export interface FinishShoppingResult {
  removedBoughtCount: number;
  syncedPantryCount: number;
  syncedPulseForgeIds: string[];
  loggedExpenseAmount: number | null;
  pulseForgeWarning: string | null;
  notificationCreated: boolean;
  missingCount: number;
}

/**
 * Executes the full "Zakończ zakupy / Wyjdź ze sklepu" checkout flow:
 * 1. Upserts every bought food item (`isFood: true`) into `pantry_items` (shared with PulseForge)
 *    AND saves checked food items to `users/{user.uid}/customQuickProducts/{productId}`.
 * 2. Deletes bought items from `households/{householdId}/shoppingItems`.
 * 3. If an optional receipt amount (PLN) is provided, logs an expense to `households/{householdId}/expenses`.
 * 4. Creates a `shopping_report` notification in `households/{householdId}/notifications`
 *    for the OTHER partner with exact bought count, `missingItems`, and `missingItemIds`.
 */
export async function finishShoppingSession(params: {
  household: Household;
  user: User;
  senderFirstName: string;
  boughtItems: ShoppingItem[];
  foodDraftsToSync: PulseForgeQuickProductDraft[];
  missingItems: ShoppingItem[];
  receiptAmountPln?: number | null;
}): Promise<FinishShoppingResult> {
  const {
    household,
    user,
    senderFirstName,
    boughtItems,
    foodDraftsToSync,
    missingItems,
    receiptAmountPln,
  } = params;

  const syncedPulseForgeIds: string[] = [];
  let pulseForgeWarning: string | null = null;

  // Step 1a: Sync checked food items to PulseForge `users/{uid}/customQuickProducts`
  if (foodDraftsToSync.length > 0) {
    if (!user.emailVerified) {
      pulseForgeWarning =
        'Adres e-mail konta nie jest zweryfikowany — PulseForge wymaga zweryfikowanego adresu e-mail do zapisu produktów.';
    } else {
      const parentUserRef = doc(db, 'users', user.uid);
      const parentUserSnap = await getDoc(parentUserRef);

      if (!parentUserSnap.exists()) {
        pulseForgeWarning =
          'Nie znaleziono jeszcze Twojego profilu w bazie PulseForge. Zaloguj się najpierw raz w PulseForge, aby włączyć automatyczny zapis do Szybkiego Dopięcia.';
      } else {
        try {
          const pfBatch = writeBatch(db);
          foodDraftsToSync.forEach((draft, idx) => {
            const productId = generatePulseForgeProductId(idx);
            const fields = buildPulseForgeProductFields(user.uid, draft);
            const ref = doc(db, 'users', user.uid, 'customQuickProducts', productId);

            pfBatch.set(ref, {
              userId: fields.userId,
              name: fields.name,
              category: fields.category,
              portionLabel: fields.portionLabel,
              baseGrams: fields.baseGrams,
              calories: fields.calories,
              protein: fields.protein,
              carbs: fields.carbs,
              fat: fields.fat,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
            syncedPulseForgeIds.push(productId);
          });
          await pfBatch.commit();
        } catch (err) {
          syncedPulseForgeIds.length = 0;
          const msg = err instanceof Error ? err.message : String(err);
          pulseForgeWarning = `Nie udało się zapisać produktów do PulseForge (${msg}).`;
        }
      }
    }
  }

  // Step 1b + 2 + 3 + 4: Single atomic Firestore batch for pantry_items, shoppingItems, expenses & notifications
  const checkoutBatch = writeBatch(db);
  const boughtFoodItems = boughtItems.filter(detectIsFoodItem);

  for (const foodItem of boughtFoodItems) {
    const pantryDocId = buildPantryDocId(household.id, foodItem.name);
    const pantryRef = doc(db, 'pantry_items', pantryDocId);
    checkoutBatch.set(
      pantryRef,
      {
        householdId: household.id,
        ownerId: user.uid,
        name: foodItem.name.trim().slice(0, 80),
        quantity: parseNumericQuantity(foodItem),
        unit: inferPantryUnit(foodItem),
        zone: inferPantryZone(foodItem.category, foodItem.name),
        stockLevel: 'high',
        expiryDate: null,
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
  }

  for (const item of boughtItems) {
    const itemRef = doc(db, 'households', household.id, 'shoppingItems', item.id);
    checkoutBatch.delete(itemRef);
  }

  const validReceiptAmount =
    typeof receiptAmountPln === 'number' &&
    Number.isFinite(receiptAmountPln) &&
    receiptAmountPln > 0
      ? Math.round(receiptAmountPln * 100) / 100
      : null;

  if (validReceiptAmount !== null) {
    const expenseId = generateId('exp');
    const expenseRef = doc(db, 'households', household.id, 'expenses', expenseId);
    const stores = Array.from(
      new Set(boughtItems.map((i) => i.storeHint).filter(Boolean))
    );
    const storeSuffix = stores.length === 1 ? ` (${stores[0]})` : '';
    checkoutBatch.set(expenseRef, {
      householdId: household.id,
      title: `Zakupy spożywcze${storeSuffix}`.slice(0, 120),
      amount: validReceiptAmount,
      category: 'Zakupy',
      paidByUid: user.uid,
      split: 'po_polowie',
      date: getTodayDateKey(),
      isRecurringBill: false,
      isPaid: true,
      dueDay: null,
      createdAt: serverTimestamp(),
    });
  }

  const partnerUid =
    household.memberIds.find((memberId) => memberId !== user.uid) ?? null;
  const partnerName =
    (partnerUid && household.members?.[partnerUid]?.firstName) || 'Partner';

  const missingNames = missingItems.map((item) => item.name.trim());
  const missingItemIds = missingItems.map((item) => item.id);

  const summaryBody =
    missingItems.length > 0
      ? `Kupiono ${boughtItems.length} produktów. NIE KUPIONO (${missingItems.length}): ${missingNames.join(', ')}`
      : `${senderFirstName} kupił(a) wszystkie ${boughtItems.length} produktów z listy!`;

  const notifId = generateId('notif');
  const notifRef = doc(db, 'households', household.id, 'notifications', notifId);
  checkoutBatch.set(notifRef, {
    householdId: household.id,
    type: 'shopping_report',
    title:
      missingItems.length > 0
        ? `Raport z zakupów · Nie kupiono (${missingItems.length})`
        : 'Raport z zakupów · Wszystko kupione!',
    body: summaryBody.slice(0, 600),
    missingItems: missingNames.slice(0, 100),
    missingItemIds: missingItemIds.slice(0, 100),
    read: false,
    senderUid: user.uid,
    senderName: senderFirstName.slice(0, 40),
    recipientUid: partnerUid,
    recipientName: partnerName.slice(0, 40),
    boughtCount: boughtItems.length,
    syncedToPulseForgeCount: syncedPulseForgeIds.length,
    createdAt: serverTimestamp(),
  });

  await checkoutBatch.commit();

  return {
    removedBoughtCount: boughtItems.length,
    syncedPantryCount: boughtFoodItems.length,
    syncedPulseForgeIds,
    loggedExpenseAmount: validReceiptAmount,
    pulseForgeWarning,
    notificationCreated: true,
    missingCount: missingItems.length,
  };
}

/**
 * Interactive partner response ("Ja dokupię po drodze"):
 * Assigns `assignedToUid` & `assignedToName` on the missing shopping items and marks the notification read.
 */
export async function claimMissingShoppingItems(params: {
  householdId: string;
  notification: AppNotification;
  claimer: { uid: string; firstName: string };
  currentShoppingItems: ShoppingItem[];
}): Promise<number> {
  const { householdId, notification, claimer, currentShoppingItems } = params;

  const targetIds = new Set<string>();
  const currentById = new Map(currentShoppingItems.map((item) => [item.id, item]));

  if (notification.missingItemIds && notification.missingItemIds.length > 0) {
    for (const id of notification.missingItemIds) {
      if (currentById.has(id)) targetIds.add(id);
    }
  }

  // Fallback by name if notification came from older format or missingItemIds empty
  if (targetIds.size === 0 && notification.missingItems && notification.missingItems.length > 0) {
    const normalizedMissing = new Set(
      notification.missingItems.map((label) =>
        label.replace(/\s*\([^)]*\)\s*$/, '').trim().toLowerCase()
      )
    );
    for (const item of currentShoppingItems) {
      if (!item.checked && normalizedMissing.has(item.name.trim().toLowerCase())) {
        targetIds.add(item.id);
      }
    }
  }

  const batch = writeBatch(db);
  for (const itemId of targetIds) {
    const itemRef = doc(db, 'households', householdId, 'shoppingItems', itemId);
    batch.update(itemRef, {
      assignedToUid: claimer.uid,
      assignedToName: claimer.firstName.slice(0, 40),
      updatedAt: serverTimestamp(),
    });
  }

  const notifRef = doc(db, 'households', householdId, 'notifications', notification.id);
  batch.update(notifRef, { read: true });

  await batch.commit();
  return targetIds.size;
}

// ---------------------------------------------------------------------------
// Live Cat Care (`households/{householdId}/petCare/{householdId}`)
// ---------------------------------------------------------------------------

interface FirestorePetDailyStatus {
  dateKey: string;
  fedMorningByUid: string | null;
  fedMorningByName?: string | null;
  fedMorningAt?: string | null;
  fedEveningByUid: string | null;
  fedEveningByName?: string | null;
  fedEveningAt?: string | null;
  waterChangedByUid: string | null;
  waterChangedByName?: string | null;
  waterChangedAt?: string | null;
  litterCleanedByUid: string | null;
  litterCleanedByName?: string | null;
  litterCleanedAt?: string | null;
}

const PET_TASK_DEFS: {
  key: PetCareTaskKey;
  label: string;
  subtitle: string;
  uidField:
    | 'fedMorningByUid'
    | 'fedEveningByUid'
    | 'waterChangedByUid'
    | 'litterCleanedByUid';
  nameField:
    | 'fedMorningByName'
    | 'fedEveningByName'
    | 'waterChangedByName'
    | 'litterCleanedByName';
  atField:
    | 'fedMorningAt'
    | 'fedEveningAt'
    | 'waterChangedAt'
    | 'litterCleanedAt';
}[] = [
  {
    key: 'foodMorning',
    label: 'Karma Rano',
    subtitle: 'Poranna porcja',
    uidField: 'fedMorningByUid',
    nameField: 'fedMorningByName',
    atField: 'fedMorningAt',
  },
  {
    key: 'foodEvening',
    label: 'Karma Wieczór',
    subtitle: 'Kolacja ok. 19:00',
    uidField: 'fedEveningByUid',
    nameField: 'fedEveningByName',
    atField: 'fedEveningAt',
  },
  {
    key: 'water',
    label: 'Świeża woda',
    subtitle: 'Miska / fontanna',
    uidField: 'waterChangedByUid',
    nameField: 'waterChangedByName',
    atField: 'waterChangedAt',
  },
  {
    key: 'litter',
    label: 'Kuweta ogarnięta',
    subtitle: 'Sprzątanie',
    uidField: 'litterCleanedByUid',
    nameField: 'litterCleanedByName',
    atField: 'litterCleanedAt',
  },
];

export function buildDefaultPetCare(householdId: string, petName: string): PetCare {
  const todayKey = getTodayDateKey();
  return {
    id: householdId,
    householdId,
    petName: petName || 'Mruczek',
    breed: 'Kot domowy',
    weightKg: 4.5,
    lastVetVisit: 'Brak wpisu',
    nextDeworming: 'Do ustalenia',
    vetPhone: '+48 22 644 12 80',
    dateKey: todayKey,
    tasks: PET_TASK_DEFS.map((def) => ({
      key: def.key,
      label: def.label,
      subtitle: def.subtitle,
      completed: false,
    })),
    supplies: buildDefaultPetSupplies({ wetFood: 80, dryFood: 80, litter: 80 }),
    healthRecords: [],
    vetInfo: {
      clinicName: 'Klinika weterynaryjna',
      phone: '+48 22 644 12 80',
      address: '',
      patientNumber: '',
    },
  };
}

function parseStoredSupplies(rawSupplies: unknown): PetSupplyItem[] {
  const rawList = Array.isArray(rawSupplies) ? rawSupplies : [];
  return PET_SUPPLY_SLOTS.map((slot) => {
    const match = rawList.find((entry) => {
      if (!entry || typeof entry !== 'object') return false;
      const e = entry as Record<string, unknown>;
      return (
        e.key === slot.key ||
        (typeof e.name === 'string' &&
          e.name.trim().toLowerCase() === slot.name.toLowerCase())
      );
    }) as Record<string, unknown> | undefined;

    if (!match) {
      return {
        key: slot.key,
        name: slot.name,
        percent: 80,
        stockLevel: 'duzo',
        daysLeft: null,
      };
    }

    const percent =
      typeof match.percent === 'number' && Number.isFinite(match.percent)
        ? clampSupplyPercent(match.percent)
        : stockLevelToFallbackPercent(match.stockLevel);

    return {
      key: slot.key,
      name: slot.name,
      percent,
      stockLevel: percentToStockLevel(percent),
      daysLeft:
        typeof match.daysLeft === 'number' && Number.isFinite(match.daysLeft)
          ? Math.max(0, Math.round(match.daysLeft))
          : null,
    };
  });
}

function serializeSuppliesForFirestore(supplies: PetSupplyItem[]) {
  return supplies.slice(0, 50).map((item) => {
    const percent = clampSupplyPercent(item.percent);
    return {
      key: item.key,
      name: item.name.trim().slice(0, 80) || 'Zapas',
      percent,
      stockLevel: percentToStockLevel(percent),
      daysLeft:
        typeof item.daysLeft === 'number' && Number.isFinite(item.daysLeft)
          ? Math.max(0, Math.min(3650, Math.round(item.daysLeft)))
          : null,
    };
  });
}

function parseStoredHealthRecords(rawRecords: unknown): PetHealthRecord[] {
  if (!Array.isArray(rawRecords)) return [];
  const parsed: PetHealthRecord[] = [];
  for (const entry of rawRecords) {
    if (!entry || typeof entry !== 'object') continue;
    const rec = entry as Record<string, unknown>;
    const id = typeof rec.id === 'string' && rec.id.trim() ? rec.id.trim() : null;
    const title = typeof rec.title === 'string' && rec.title.trim() ? rec.title.trim() : null;
    const date = typeof rec.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(rec.date) ? rec.date : null;
    if (!id || !title || !date) continue;

    parsed.push({
      id,
      type: normalizePetHealthRecordType(rec.type),
      title,
      date,
      nextDueDate:
        typeof rec.nextDueDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(rec.nextDueDate)
          ? rec.nextDueDate
          : null,
      notes: typeof rec.notes === 'string' ? rec.notes : '',
    });
  }

  return parsed.sort((a, b) => b.date.localeCompare(a.date));
}

function serializeHealthRecordsForFirestore(records: PetHealthRecord[]) {
  return records.slice(0, 100).map((rec) => ({
    id: rec.id.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64) || `rec_${Date.now()}`,
    type: rec.type,
    title: rec.title.trim().slice(0, 120) || 'Wpis zdrowotny',
    date: /^\d{4}-\d{2}-\d{2}$/.test(rec.date) ? rec.date : getTodayDateKey(),
    nextDueDate:
      rec.nextDueDate && /^\d{4}-\d{2}-\d{2}$/.test(rec.nextDueDate)
        ? rec.nextDueDate
        : null,
    notes: (rec.notes ?? '').trim().slice(0, 600),
  }));
}

function parseStoredVetInfo(rawVet: unknown): PetVetInfo {
  const v = rawVet && typeof rawVet === 'object' ? (rawVet as Record<string, unknown>) : {};
  return {
    clinicName:
      typeof v.clinicName === 'string' && v.clinicName.trim()
        ? v.clinicName.trim()
        : 'Klinika weterynaryjna',
    phone: typeof v.phone === 'string' ? v.phone.trim() : '',
    address: typeof v.address === 'string' ? v.address.trim() : '',
    patientNumber: typeof v.patientNumber === 'string' ? v.patientNumber.trim() : '',
  };
}

function serializeVetInfoForFirestore(vet: PetVetInfo) {
  return {
    clinicName: (vet.clinicName ?? '').trim().slice(0, 120),
    phone: (vet.phone ?? '').trim().slice(0, 40),
    address: (vet.address ?? '').trim().slice(0, 200),
    patientNumber: (vet.patientNumber ?? '').trim().slice(0, 60),
  };
}

function createEmptyDailyStatus(dateKey: string): FirestorePetDailyStatus {
  return {
    dateKey,
    fedMorningByUid: null,
    fedMorningByName: null,
    fedMorningAt: null,
    fedEveningByUid: null,
    fedEveningByName: null,
    fedEveningAt: null,
    waterChangedByUid: null,
    waterChangedByName: null,
    waterChangedAt: null,
    litterCleanedByUid: null,
    litterCleanedByName: null,
    litterCleanedAt: null,
  };
}

function buildPetCareDocumentPayload(
  household: Household,
  existingData: Record<string, unknown> | null,
  overrides: {
    catName?: string;
    weightKg?: number;
    dailyStatus?: FirestorePetDailyStatus;
    supplies?: PetSupplyItem[];
    healthRecords?: PetHealthRecord[];
    vetInfo?: PetVetInfo;
  }
) {
  const todayKey = getTodayDateKey();
  const existingDaily: FirestorePetDailyStatus =
    existingData?.dailyStatus &&
    typeof existingData.dailyStatus === 'object' &&
    (existingData.dailyStatus as { dateKey?: string }).dateKey === todayKey
      ? {
          ...createEmptyDailyStatus(todayKey),
          ...(existingData.dailyStatus as Partial<FirestorePetDailyStatus>),
        }
      : createEmptyDailyStatus(todayKey);

  const catName =
    (overrides.catName ??
      (typeof existingData?.catName === 'string' ? existingData.catName : '') ??
      household.petName)
      .trim()
      .slice(0, 50) || 'Mruczek';

  const rawWeight =
    overrides.weightKg ??
    (typeof existingData?.weightKg === 'number' && existingData.weightKg > 0
      ? existingData.weightKg
      : 4.5);
  const weightKg = Math.round(Math.max(0.2, Math.min(50, rawWeight)) * 100) / 100;

  const supplies = overrides.supplies ?? parseStoredSupplies(existingData?.supplies);
  const healthRecords =
    overrides.healthRecords ?? parseStoredHealthRecords(existingData?.healthRecords);
  const vetInfo = overrides.vetInfo ?? parseStoredVetInfo(existingData?.vetInfo);

  return {
    householdId: household.id,
    catName,
    weightKg,
    dailyStatus: overrides.dailyStatus ?? existingDaily,
    supplies: serializeSuppliesForFirestore(supplies),
    healthRecords: serializeHealthRecordsForFirestore(healthRecords),
    vetInfo: serializeVetInfoForFirestore(vetInfo),
  };
}

export function subscribeToPetCare(
  householdId: string,
  fallbackPetName: string,
  membersMap: Record<string, HouseholdMember> | undefined,
  onData: (petCare: PetCare) => void,
  onError: (error: Error) => void
): Unsubscribe {
  const petRef = doc(db, 'households', householdId, 'petCare', householdId);

  return onSnapshot(
    petRef,
    (snap) => {
      const todayKey = getTodayDateKey();
      const base = buildDefaultPetCare(householdId, fallbackPetName);
      if (!snap.exists()) {
        onData(base);
        return;
      }

      const data = snap.data();
      const rawDaily =
        data.dailyStatus && typeof data.dailyStatus === 'object'
          ? (data.dailyStatus as Partial<FirestorePetDailyStatus>)
          : null;
      const isToday = rawDaily?.dateKey === todayKey;

      const tasks: PetCareTask[] = PET_TASK_DEFS.map((def) => {
        if (!isToday || !rawDaily) {
          return {
            key: def.key,
            label: def.label,
            subtitle: def.subtitle,
            completed: false,
          };
        }
        const byUid = rawDaily[def.uidField] ?? null;
        const completed = Boolean(byUid);
        const byName =
          rawDaily[def.nameField] ||
          (byUid && membersMap?.[byUid]?.firstName) ||
          undefined;
        const at = rawDaily[def.atField] || undefined;

        return {
          key: def.key,
          label: def.label,
          subtitle: def.subtitle,
          completed,
          completedBy: completed ? byName : undefined,
          completedAt: completed ? at : undefined,
        };
      });

      const supplies = parseStoredSupplies(data.supplies);
      const healthRecords = parseStoredHealthRecords(data.healthRecords);
      const vetInfo = parseStoredVetInfo(data.vetInfo);

      const latestVetRec = healthRecords.find((r) => r.type === 'Wizyta u weta') ?? healthRecords[0];
      const nextDewormRec = healthRecords.find(
        (r) => r.type === 'Odrobaczanie' && r.nextDueDate
      );

      onData({
        ...base,
        petName:
          typeof data.catName === 'string' && data.catName.trim()
            ? data.catName
            : fallbackPetName || 'Mruczek',
        weightKg: typeof data.weightKg === 'number' ? data.weightKg : base.weightKg,
        lastVetVisit: latestVetRec ? formatPolishDateKey(latestVetRec.date) : base.lastVetVisit,
        nextDeworming: nextDewormRec?.nextDueDate
          ? formatPolishDateKey(nextDewormRec.nextDueDate)
          : base.nextDeworming,
        vetPhone: vetInfo.phone || base.vetPhone,
        dateKey: todayKey,
        tasks,
        supplies,
        healthRecords,
        vetInfo,
      });
    },
    (err) => onError(err)
  );
}

/**
 * Toggles one of the 4 daily cat-care cards in `households/{householdId}/petCare/{householdId}`
 * and writes a `pet` notification for the partner when completed.
 */
export async function togglePetCareTask(params: {
  household: Household;
  user: User;
  senderFirstName: string;
  taskKey: PetCareTaskKey;
}): Promise<void> {
  const { household, user, senderFirstName, taskKey } = params;
  const def = PET_TASK_DEFS.find((d) => d.key === taskKey);
  if (!def) return;

  const todayKey = getTodayDateKey();
  const timeStr = formatCurrentClockTime();
  const petRef = doc(db, 'households', household.id, 'petCare', household.id);

  const existingSnap = await getDoc(petRef);
  const existingData = existingSnap.exists()
    ? (existingSnap.data() as Record<string, unknown>)
    : null;

  const currentDaily: FirestorePetDailyStatus =
    existingData?.dailyStatus &&
    typeof existingData.dailyStatus === 'object' &&
    (existingData.dailyStatus as { dateKey?: string }).dateKey === todayKey
      ? {
          ...createEmptyDailyStatus(todayKey),
          ...(existingData.dailyStatus as Partial<FirestorePetDailyStatus>),
        }
      : createEmptyDailyStatus(todayKey);

  const wasCompleted = Boolean(currentDaily[def.uidField]);
  const nextCompleted = !wasCompleted;

  const nextDaily: FirestorePetDailyStatus = {
    ...currentDaily,
    dateKey: todayKey,
    [def.uidField]: nextCompleted ? user.uid : null,
    [def.nameField]: nextCompleted ? senderFirstName.slice(0, 40) : null,
    [def.atField]: nextCompleted ? timeStr : null,
  };

  const payload = buildPetCareDocumentPayload(household, existingData, {
    dailyStatus: nextDaily,
  });

  await setDoc(petRef, payload);

  // Send real-time pet care notification to partner when checked off
  if (nextCompleted) {
    const partnerUid =
      household.memberIds.find((memberId) => memberId !== user.uid) ?? null;
    const partnerName =
      (partnerUid && household.members?.[partnerUid]?.firstName) || 'Partner';

    await createHouseholdNotification(household.id, {
      type: 'pet',
      title: `${payload.catName} · ${def.label}`,
      body: `${senderFirstName} odhaczył(a) „${def.label}” o ${timeStr}.`,
      senderUid: user.uid,
      senderName: senderFirstName,
      recipientUid: partnerUid,
      recipientName: partnerName,
    });
  }
}

export async function updatePetProfile(
  household: Household,
  patch: { catName: string; weightKg: number }
): Promise<void> {
  const petRef = doc(db, 'households', household.id, 'petCare', household.id);
  const existingSnap = await getDoc(petRef);
  const existingData = existingSnap.exists()
    ? (existingSnap.data() as Record<string, unknown>)
    : null;

  const payload = buildPetCareDocumentPayload(household, existingData, {
    catName: patch.catName,
    weightKg: patch.weightKg,
  });

  await setDoc(petRef, payload);

  // Best-effort sync of petName on household doc for topbar/hub summaries
  if (payload.catName !== household.petName) {
    try {
      await updateDoc(doc(db, 'households', household.id), {
        petName: payload.catName,
        updatedAt: serverTimestamp(),
      });
    } catch {
      // Non-blocking if older rules are deployed
    }
  }
}

export async function updatePetSupplies(
  household: Household,
  supplies: PetSupplyItem[]
): Promise<void> {
  const petRef = doc(db, 'households', household.id, 'petCare', household.id);
  const existingSnap = await getDoc(petRef);
  const existingData = existingSnap.exists()
    ? (existingSnap.data() as Record<string, unknown>)
    : null;

  const payload = buildPetCareDocumentPayload(household, existingData, {
    supplies,
  });

  await setDoc(petRef, payload);
}

export async function upsertPetHealthRecord(
  household: Household,
  record: PetHealthRecord
): Promise<void> {
  const petRef = doc(db, 'households', household.id, 'petCare', household.id);
  const existingSnap = await getDoc(petRef);
  const existingData = existingSnap.exists()
    ? (existingSnap.data() as Record<string, unknown>)
    : null;

  const existingRecords = parseStoredHealthRecords(existingData?.healthRecords);
  const existsIdx = existingRecords.findIndex((r) => r.id === record.id);
  const nextRecords =
    existsIdx >= 0
      ? existingRecords.map((r) => (r.id === record.id ? record : r))
      : [record, ...existingRecords];

  const payload = buildPetCareDocumentPayload(household, existingData, {
    healthRecords: nextRecords,
  });

  await setDoc(petRef, payload);
}

export async function deletePetHealthRecord(
  household: Household,
  recordId: string
): Promise<void> {
  const petRef = doc(db, 'households', household.id, 'petCare', household.id);
  const existingSnap = await getDoc(petRef);
  if (!existingSnap.exists()) return;
  const existingData = existingSnap.data() as Record<string, unknown>;

  const existingRecords = parseStoredHealthRecords(existingData.healthRecords);
  const nextRecords = existingRecords.filter((r) => r.id !== recordId);

  const payload = buildPetCareDocumentPayload(household, existingData, {
    healthRecords: nextRecords,
  });

  await setDoc(petRef, payload);
}

export async function updatePetVetInfo(
  household: Household,
  vetInfo: PetVetInfo
): Promise<void> {
  const petRef = doc(db, 'households', household.id, 'petCare', household.id);
  const existingSnap = await getDoc(petRef);
  const existingData = existingSnap.exists()
    ? (existingSnap.data() as Record<string, unknown>)
    : null;

  const payload = buildPetCareDocumentPayload(household, existingData, {
    vetInfo,
  });

  await setDoc(petRef, payload);
}

// ---------------------------------------------------------------------------
// Live Shared Schedule (`households/{householdId}/scheduleEvents/{eventId}`)
// ---------------------------------------------------------------------------

export function subscribeToScheduleEvents(
  householdId: string,
  membersMap: Record<string, HouseholdMember> | undefined,
  onData: (events: ScheduleEvent[]) => void,
  onError: (error: Error) => void
): Unsubscribe {
  const ref = collection(db, 'households', householdId, 'scheduleEvents');

  return onSnapshot(
    ref,
    (snapshot) => {
      const events: ScheduleEvent[] = snapshot.docs.map((docSnap) => {
        const data = docSnap.data();
        const dateKey =
          typeof data.date === 'string' ? data.date : getTodayDateKey();
        const ownerUid =
          typeof data.ownerUid === 'string' ? data.ownerUid : 'shared';
        const ownerName =
          ownerUid === 'shared'
            ? 'Razem'
            : membersMap?.[ownerUid]?.firstName || 'Domownik';

        const validCategory = normalizeScheduleCategory(data.category);
        const recurrence = normalizeScheduleRecurrence(data.recurrence);
        const dayOfWeek =
          typeof data.dayOfWeek === 'number' &&
          data.dayOfWeek >= 0 &&
          data.dayOfWeek <= 6
            ? Math.trunc(data.dayOfWeek)
            : dateKeyToDayIndex(dateKey);
        const privacyMode: SchedulePrivacyMode =
          data.privacyMode === 'busy_only' ? 'busy_only' : 'details';

        return {
          id: docSnap.id,
          householdId,
          dayIndex: dayOfWeek,
          date: dateKey,
          title: typeof data.title === 'string' ? data.title : 'Wydarzenie',
          startTime: typeof data.startTime === 'string' ? data.startTime : '12:00',
          endTime: typeof data.endTime === 'string' ? data.endTime : '13:00',
          category: validCategory,
          ownerName,
          ownerUid,
          location:
            typeof data.location === 'string' && data.location.trim()
              ? data.location
              : undefined,
          recurrence,
          dayOfWeek,
          privacyMode,
          shiftTemplateId:
            typeof data.shiftTemplateId === 'string' ? data.shiftTemplateId : null,
        };
      });
      onData(events);
    },
    (err) => onError(err)
  );
}

export interface AddScheduleEventPayload {
  ownerUid: string | 'shared';
  title: string;
  category: ScheduleCategory;
  date?: string;
  startTime: string;
  endTime: string;
  location?: string;
  recurrence?: ScheduleRecurrence;
  dayOfWeek?: number | null;
  privacyMode?: SchedulePrivacyMode;
  shiftTemplateId?: string | null;
}

export async function addScheduleEvent(
  householdId: string,
  payload: AddScheduleEventPayload
): Promise<string> {
  const eventId = generateId('ev');
  const eventRef = doc(db, 'households', householdId, 'scheduleEvents', eventId);
  const dateKey = payload.date || getTodayDateKey();
  const safeStart = /^\d{2}:\d{2}$/.test(payload.startTime)
    ? payload.startTime
    : '12:00';
  const safeEnd = /^\d{2}:\d{2}$/.test(payload.endTime)
    ? payload.endTime
    : safeStart;
  const recurrence: ScheduleRecurrence = payload.recurrence ?? 'brak';
  const dayOfWeek =
    typeof payload.dayOfWeek === 'number' &&
    payload.dayOfWeek >= 0 &&
    payload.dayOfWeek <= 6
      ? Math.trunc(payload.dayOfWeek)
      : dateKeyToDayIndex(dateKey);
  const privacyMode: SchedulePrivacyMode =
    payload.ownerUid === 'shared'
      ? 'details'
      : payload.privacyMode === 'busy_only'
        ? 'busy_only'
        : 'details';

  await setDoc(eventRef, {
    householdId,
    ownerUid: payload.ownerUid,
    title: payload.title.trim().slice(0, 120) || 'Wydarzenie',
    category: payload.category,
    date: dateKey,
    startTime: safeStart,
    endTime: safeEnd,
    location: payload.location?.trim() ? payload.location.trim().slice(0, 120) : null,
    recurrence,
    dayOfWeek,
    privacyMode,
    shiftTemplateId: payload.shiftTemplateId ?? null,
  });

  return eventId;
}

export async function deleteScheduleEvent(
  householdId: string,
  eventId: string
): Promise<void> {
  await deleteDoc(doc(db, 'households', householdId, 'scheduleEvents', eventId));
}

export async function updateHouseholdShiftTemplates(
  householdId: string,
  templates: ShiftTemplate[]
): Promise<void> {
  const cleanTemplates = templates.slice(0, 30).map((tpl, idx) => ({
    id:
      tpl.id && /^[a-zA-Z0-9_-]{1,64}$/.test(tpl.id)
        ? tpl.id
        : `tpl_${Date.now()}_${idx}`,
    ownerUid: tpl.ownerUid,
    label: tpl.label.trim().slice(0, 60) || 'Zmiana',
    startTime: /^\d{2}:\d{2}$/.test(tpl.startTime) ? tpl.startTime : '08:00',
    endTime: /^\d{2}:\d{2}$/.test(tpl.endTime) ? tpl.endTime : '16:00',
  }));

  await updateDoc(doc(db, 'households', householdId), {
    shiftTemplates: cleanTemplates,
    updatedAt: serverTimestamp(),
  });
}

/**
 * Stamps or removes a shift template across multiple calendar dates in one atomic batch.
 */
export async function stampShiftEventsBatch(params: {
  householdId: string;
  ownerUid: string;
  template: ShiftTemplate;
  datesToAdd: string[];
  eventIdsToRemove: string[];
}): Promise<void> {
  const { householdId, ownerUid, template, datesToAdd, eventIdsToRemove } = params;
  if (datesToAdd.length === 0 && eventIdsToRemove.length === 0) return;

  const batch = writeBatch(db);

  for (const eventId of eventIdsToRemove) {
    batch.delete(doc(db, 'households', householdId, 'scheduleEvents', eventId));
  }

  for (const dateKey of datesToAdd) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) continue;
    const eventId = generateId('shift');
    const eventRef = doc(db, 'households', householdId, 'scheduleEvents', eventId);
    batch.set(eventRef, {
      householdId,
      ownerUid,
      title: template.label.trim().slice(0, 120) || 'Zmiana w pracy',
      category: 'Praca',
      date: dateKey,
      startTime: template.startTime,
      endTime: template.endTime,
      location: null,
      recurrence: 'brak',
      dayOfWeek: dateKeyToDayIndex(dateKey),
      privacyMode: 'details',
      shiftTemplateId: template.id,
    });
  }

  await batch.commit();
}

// ---------------------------------------------------------------------------
// Live Shared & Private To-Do Items (`households/{householdId}/todoItems`)
// ---------------------------------------------------------------------------

export interface AddTodoItemPayload {
  title: string;
  scope: TodoScope;
  assignedToUid?: string | null;
  dueDate?: string | null;
}

export function subscribeToTodoItems(
  householdId: string,
  currentUserUid: string,
  membersMap: Record<string, HouseholdMember> | undefined,
  onData: (todos: SharedTodo[]) => void,
  onError: (error: Error) => void
): Unsubscribe {
  const colRef = collection(db, 'households', householdId, 'todoItems');
  const sharedQuery = query(colRef, where('scope', '==', 'shared'));
  const ownQuery = query(colRef, where('createdByUid', '==', currentUserUid));

  const sharedMap = new Map<string, SharedTodo>();
  const ownMap = new Map<string, SharedTodo>();

  const mapDoc = (docSnap: { id: string; data: () => Record<string, unknown> }): SharedTodo => {
    const data = docSnap.data();
    const assignedToUid =
      typeof data.assignedToUid === 'string' ? data.assignedToUid : null;
    const createdByUid =
      typeof data.createdByUid === 'string' ? data.createdByUid : undefined;
    const scope: TodoScope = data.scope === 'private' ? 'private' : 'shared';
    const assigneeName =
      scope === 'private'
        ? 'Tylko moje'
        : (assignedToUid && membersMap?.[assignedToUid]?.firstName) || 'Wspólne';

    return {
      id: docSnap.id,
      householdId,
      title: typeof data.title === 'string' ? data.title : 'Zadanie',
      completed: Boolean(data.isDone),
      assigneeName,
      assignedToUid,
      dueDate:
        typeof data.dueDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(data.dueDate)
          ? data.dueDate
          : null,
      scope,
      createdByUid,
      createdAtIso: extractTimestampIso(data.createdAt),
      updatedAtIso: extractTimestampIso(data.updatedAt),
    };
  };

  const emitMerged = () => {
    const merged = new Map<string, SharedTodo>();
    sharedMap.forEach((v, k) => merged.set(k, v));
    ownMap.forEach((v, k) => merged.set(k, v));

    const list = Array.from(merged.values()).sort((a, b) => {
      if (a.completed !== b.completed) return a.completed ? 1 : -1;
      if (a.dueDate && b.dueDate) return a.dueDate.localeCompare(b.dueDate);
      if (a.dueDate) return -1;
      if (b.dueDate) return 1;
      return a.title.localeCompare(b.title, 'pl');
    });
    onData(list);
  };

  const unsubShared = onSnapshot(
    sharedQuery,
    (snapshot) => {
      sharedMap.clear();
      snapshot.docs.forEach((d) => sharedMap.set(d.id, mapDoc(d)));
      emitMerged();
    },
    (err) => onError(err)
  );

  const unsubOwn = onSnapshot(
    ownQuery,
    (snapshot) => {
      ownMap.clear();
      snapshot.docs.forEach((d) => ownMap.set(d.id, mapDoc(d)));
      emitMerged();
    },
    (err) => onError(err)
  );

  return () => {
    unsubShared();
    unsubOwn();
  };
}

export async function addTodoItem(
  householdId: string,
  createdByUid: string,
  payload: AddTodoItemPayload
): Promise<string> {
  const todoId = generateId('todo');
  const ref = doc(db, 'households', householdId, 'todoItems', todoId);
  const validDue =
    payload.dueDate && /^\d{4}-\d{2}-\d{2}$/.test(payload.dueDate)
      ? payload.dueDate
      : null;

  await setDoc(ref, {
    householdId,
    title: payload.title.trim().slice(0, 160) || 'Zadanie',
    isDone: false,
    assignedToUid:
      payload.scope === 'private'
        ? createdByUid
        : payload.assignedToUid ?? null,
    dueDate: validDue,
    priority: 'normalny',
    scope: payload.scope,
    createdByUid,
    createdAt: serverTimestamp(),
  });

  return todoId;
}

export async function toggleTodoItem(
  householdId: string,
  todoId: string,
  nextCompleted: boolean
): Promise<void> {
  await updateDoc(doc(db, 'households', householdId, 'todoItems', todoId), {
    isDone: nextCompleted,
  });
}

export async function deleteTodoItem(
  householdId: string,
  todoId: string
): Promise<void> {
  await deleteDoc(doc(db, 'households', householdId, 'todoItems', todoId));
}

// ---------------------------------------------------------------------------
// Live Study & Exams (`households/{householdId}/studyExams/{examId}`)
// & Gym Logs (`households/{householdId}/gymLogs/{logId}`) — Step 17
// ---------------------------------------------------------------------------

export interface AddStudyExamPayload {
  ownerUid: string;
  subject: string;
  examType: StudyExamType;
  date: string;
  notes?: string;
  stressLevel: StudyExamStressLevel;
}

export function subscribeToStudyExams(
  householdId: string,
  membersMap: Record<string, HouseholdMember> | undefined,
  onData: (exams: StudyExam[]) => void,
  onError: (error: Error) => void
): Unsubscribe {
  const colRef = collection(db, 'households', householdId, 'studyExams');

  return onSnapshot(
    colRef,
    (snapshot) => {
      const exams: StudyExam[] = snapshot.docs.map((docSnap) => {
        const data = docSnap.data();
        const ownerUid = typeof data.ownerUid === 'string' ? data.ownerUid : '';
        const ownerName =
          (ownerUid && membersMap?.[ownerUid]?.firstName) || 'Domownik';

        return {
          id: docSnap.id,
          householdId,
          ownerUid,
          ownerName,
          subject: typeof data.subject === 'string' ? data.subject : 'Przedmiot',
          examType: normalizeExamType(data.examType),
          date:
            typeof data.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(data.date)
              ? data.date
              : getTodayDateKey(),
          time: typeof data.time === 'string' ? data.time : null,
          location: typeof data.location === 'string' ? data.location : null,
          notes: typeof data.notes === 'string' ? data.notes : '',
          stressLevel: normalizeExamStress(data.stressLevel),
          passed: Boolean(data.passed),
        };
      });
      onData(exams);
    },
    (err) => onError(err)
  );
}

export async function addStudyExam(
  householdId: string,
  payload: AddStudyExamPayload
): Promise<string> {
  const examId = generateId('exam');
  const ref = doc(db, 'households', householdId, 'studyExams', examId);
  const safeDate = /^\d{4}-\d{2}-\d{2}$/.test(payload.date)
    ? payload.date
    : getTodayDateKey();

  await setDoc(ref, {
    householdId,
    ownerUid: payload.ownerUid,
    subject: payload.subject.trim().slice(0, 120) || 'Zaliczenie',
    examType: payload.examType,
    date: safeDate,
    time: null,
    location: null,
    preparationPercent: 0,
    notes: (payload.notes ?? '').trim().slice(0, 1000),
    stressLevel: payload.stressLevel,
    passed: false,
  });

  return examId;
}

export async function toggleStudyExamPassed(
  householdId: string,
  examId: string,
  nextPassed: boolean
): Promise<void> {
  await updateDoc(doc(db, 'households', householdId, 'studyExams', examId), {
    passed: nextPassed,
    preparationPercent: nextPassed ? 100 : 0,
  });
}

export async function deleteStudyExam(
  householdId: string,
  examId: string
): Promise<void> {
  await deleteDoc(doc(db, 'households', householdId, 'studyExams', examId));
}

export function subscribeToGymLogs(
  householdId: string,
  membersMap: Record<string, HouseholdMember> | undefined,
  onData: (logs: GymLog[]) => void,
  onError: (error: Error) => void
): Unsubscribe {
  const colRef = collection(db, 'households', householdId, 'gymLogs');

  return onSnapshot(
    colRef,
    (snapshot) => {
      const logs: GymLog[] = snapshot.docs.map((docSnap) => {
        const data = docSnap.data();
        const ownerUid = typeof data.ownerUid === 'string' ? data.ownerUid : '';
        const ownerName =
          (ownerUid && membersMap?.[ownerUid]?.firstName) || 'Domownik';

        return {
          id: docSnap.id,
          householdId,
          ownerUid,
          ownerName,
          date:
            typeof data.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(data.date)
              ? data.date
              : getTodayDateKey(),
          workoutName:
            typeof data.workoutName === 'string'
              ? data.workoutName
              : 'Trening',
          tag: normalizeWorkoutTag(data.tag),
          durationMinutes:
            typeof data.durationMinutes === 'number' && data.durationMinutes > 0
              ? Math.round(data.durationMinutes)
              : 60,
          notes: typeof data.notes === 'string' ? data.notes : '',
        };
      });
      logs.sort((a, b) => b.date.localeCompare(a.date));
      onData(logs);
    },
    (err) => onError(err)
  );
}

export async function addGymLog(
  householdId: string,
  ownerUid: string,
  payload: {
    tag: GymWorkoutTag;
    date?: string;
    durationMinutes?: number;
    notes?: string;
  }
): Promise<string> {
  const logId = generateId('gym');
  const ref = doc(db, 'households', householdId, 'gymLogs', logId);
  const safeDate =
    payload.date && /^\d{4}-\d{2}-\d{2}$/.test(payload.date)
      ? payload.date
      : getTodayDateKey();

  await setDoc(ref, {
    householdId,
    ownerUid,
    date: safeDate,
    workoutName: `Trening — ${payload.tag}`,
    durationMinutes: Math.max(
      1,
      Math.min(600, Math.round(payload.durationMinutes ?? 60))
    ),
    notes: (payload.notes ?? '').trim().slice(0, 1000),
    pulseForgePlanId: null,
    tag: payload.tag,
  });

  return logId;
}

export async function deleteGymLog(
  householdId: string,
  logId: string
): Promise<void> {
  await deleteDoc(doc(db, 'households', householdId, 'gymLogs', logId));
}

export async function updateHouseholdGymWeeklyTarget(
  householdId: string,
  existingTargets: Record<string, number> | undefined,
  userUid: string,
  target: number
): Promise<void> {
  const safeTarget = Math.max(1, Math.min(14, Math.round(target)));
  const nextTargets: Record<string, number> = {
    ...(existingTargets ?? {}),
    [userUid]: safeTarget,
  };
  await updateDoc(doc(db, 'households', householdId), {
    gymWeeklyTargets: nextTargets,
    updatedAt: serverTimestamp(),
  });
}

export async function updateHouseholdSupplements(
  householdId: string,
  supplements: SupplementItem[]
): Promise<void> {
  const source = supplements.length > 0 ? supplements : DEFAULT_SUPPLEMENTS;
  const clean = source.slice(0, 20).map((item, idx) => ({
    id:
      item.id && /^[a-zA-Z0-9_-]{1,64}$/.test(item.id)
        ? item.id
        : `sup_${idx + 1}`,
    name: item.name.trim().slice(0, 80) || 'Suplement',
    lowStock: Boolean(item.lowStock),
  }));

  await updateDoc(doc(db, 'households', householdId), {
    supplements: clean,
    updatedAt: serverTimestamp(),
  });
}

export async function updateHouseholdWeeklyBriefing(
  householdId: string,
  briefing: WeeklyBriefingCache
): Promise<void> {
  await updateDoc(doc(db, 'households', householdId), {
    weeklyBriefing: {
      updatedAtLabel: briefing.updatedAtLabel.trim().slice(0, 60) || 'Teraz',
      generatedByName: briefing.generatedByName.trim().slice(0, 40) || 'Domownik',
      bestDayForShoppingAndChores:
        briefing.bestDayForShoppingAndChores.trim().slice(0, 600) || '—',
      moneyAndWishlist: briefing.moneyAndWishlist.trim().slice(0, 600) || '—',
      fridgeAndDinners: briefing.fridgeAndDinners.trim().slice(0, 600) || '—',
      catAndDeadlines: briefing.catAndDeadlines.trim().slice(0, 600) || '—',
    },
    updatedAt: serverTimestamp(),
  });
}

// ---------------------------------------------------------------------------
// Direct Pantry Upsert (`pantry_items`) & Expense Logging (`expenses`)
// ---------------------------------------------------------------------------

export interface DirectPantryInput {
  name: string;
  quantityValue: number;
  unit: ShoppingUnit | 'l';
  category?: ShoppingCategory;
  zone?: PantryZone;
  stockLevel?: PantryStockLevel;
  expiryDate?: string | null;
}

export interface PantryItemPatch {
  name?: string;
  quantity?: number;
  unit?: string;
  zone?: PantryZone;
  stockLevel?: PantryStockLevel;
  expiryDate?: string | null;
}

/**
 * Live real-time listener on the top-level `pantry_items` collection (shared with PulseForge)
 * scoped to the active household.
 */
export function subscribeToPantryItems(
  householdId: string,
  onData: (items: PantryItem[]) => void,
  onError: (error: Error) => void
): Unsubscribe {
  const pantryQuery = query(
    collection(db, 'pantry_items'),
    where('householdId', '==', householdId)
  );

  return onSnapshot(
    pantryQuery,
    (snapshot) => {
      const items: PantryItem[] = snapshot.docs.map((docSnap) => {
        const data = docSnap.data();
        const stockLevel = normalizePantryStockLevel(data.stockLevel);
        const zone = normalizePantryZone(data.zone);
        const expiryDate =
          typeof data.expiryDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(data.expiryDate)
            ? data.expiryDate
            : null;
        const qty =
          typeof data.quantity === 'number' && Number.isFinite(data.quantity)
            ? data.quantity
            : 0;

        return {
          id: docSnap.id,
          householdId:
            typeof data.householdId === 'string' ? data.householdId : householdId,
          ownerId: typeof data.ownerId === 'string' ? data.ownerId : undefined,
          name: typeof data.name === 'string' ? data.name : 'Produkt',
          quantity: qty,
          unit: typeof data.unit === 'string' ? data.unit : 'szt',
          zone,
          stockLevel,
          level: stockLevelToLegacyLevel(stockLevel),
          expiryDate,
          updatedAt: formatFirestoreTimestamp(data.updatedAt),
        };
      });

      // Sort: expiring soonest first, then brak/konczy_sie, then alphabetical
      items.sort((a, b) => {
        if (a.expiryDate && b.expiryDate && a.expiryDate !== b.expiryDate) {
          return a.expiryDate.localeCompare(b.expiryDate);
        }
        if (a.expiryDate && !b.expiryDate) return -1;
        if (!a.expiryDate && b.expiryDate) return 1;
        return a.name.localeCompare(b.name, 'pl');
      });

      onData(items);
    },
    (err) => onError(err)
  );
}

/**
 * Upserts one or more items directly into the shared `pantry_items` collection
 * (shared with PulseForge) using deterministic household + slug IDs.
 */
export async function upsertDirectPantryItems(
  householdId: string,
  ownerUid: string,
  items: DirectPantryInput[]
): Promise<number> {
  if (items.length === 0) return 0;

  const batch = writeBatch(db);
  let count = 0;

  for (const item of items) {
    const cleanName = item.name.trim().slice(0, 80);
    if (!cleanName) continue;

    const pantryDocId = buildPantryDocId(householdId, cleanName);
    const pantryRef = doc(db, 'pantry_items', pantryDocId);
    const safeQty =
      Number.isFinite(item.quantityValue) && item.quantityValue >= 0
        ? Math.min(100000, Math.round(item.quantityValue * 100) / 100)
        : 1;
    const stockLevel: PantryStockLevel = item.stockLevel ?? 'duzo';
    const zone: PantryZone =
      item.zone ?? inferPantryZone(item.category ?? 'Inne', cleanName);
    const expiryDate =
      item.expiryDate && /^\d{4}-\d{2}-\d{2}$/.test(item.expiryDate)
        ? item.expiryDate
        : null;

    batch.set(
      pantryRef,
      {
        householdId,
        ownerId: ownerUid,
        name: cleanName,
        quantity: safeQty,
        unit: normalizePantryUnitForFirestore(item.unit),
        zone,
        stockLevel,
        expiryDate,
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
    count += 1;
  }

  if (count > 0) {
    await batch.commit();
  }
  return count;
}

/**
 * Updates an existing `pantry_items/{itemId}` document with all 9 schema-validated keys.
 */
export async function updatePantryItemDoc(
  itemId: string,
  currentItem: PantryItem,
  ownerUid: string,
  patch: PantryItemPatch
): Promise<void> {
  const pantryRef = doc(db, 'pantry_items', itemId);
  const nextName = (patch.name ?? currentItem.name).trim().slice(0, 80) || 'Produkt';
  const nextStockLevel: PantryStockLevel = patch.stockLevel ?? currentItem.stockLevel;
  const rawQty = patch.quantity ?? currentItem.quantity;
  const nextQty =
    Number.isFinite(rawQty) && rawQty >= 0
      ? Math.min(100000, Math.round(rawQty * 100) / 100)
      : 0;
  const nextUnit = normalizePantryUnitForFirestore(patch.unit ?? currentItem.unit);
  const nextZone = patch.zone ?? currentItem.zone;
  const nextExpiry =
    patch.expiryDate !== undefined
      ? patch.expiryDate && /^\d{4}-\d{2}-\d{2}$/.test(patch.expiryDate)
        ? patch.expiryDate
        : null
      : currentItem.expiryDate;

  await setDoc(pantryRef, {
    householdId: currentItem.householdId,
    ownerId: currentItem.ownerId || ownerUid,
    name: nextName,
    quantity: nextQty,
    unit: nextUnit,
    zone: nextZone,
    stockLevel: nextStockLevel,
    expiryDate: nextExpiry,
    updatedAt: serverTimestamp(),
  });
}

export async function deletePantryItemDoc(itemId: string): Promise<void> {
  await deleteDoc(doc(db, 'pantry_items', itemId));
}

export interface AddHouseholdExpensePayload {
  title: string;
  amount: number;
  category: ExpenseCategory;
  date?: string;
  split?: ExpenseSplitMode;
  splitRatio?: number;
  customPartnerSharePln?: number | null;
  isRecurringBill?: boolean;
  isPaid?: boolean;
  dueDay?: number | null;
  settled?: boolean;
  isSettlement?: boolean;
}

/**
 * Writes an expense directly into `households/{householdId}/expenses/{expenseId}`
 * strictly matching `firestore.rules` `isValidExpense`.
 */
export async function addHouseholdExpense(
  householdId: string,
  paidByUid: string,
  payload: AddHouseholdExpensePayload,
  notifyContext?: {
    household: Household;
    senderUid: string;
    senderName: string;
  }
): Promise<string> {
  const expenseId = generateId('exp');
  const expenseRef = doc(db, 'households', householdId, 'expenses', expenseId);
  const safeAmount = Math.max(0, Math.min(1000000, Math.round(payload.amount * 100) / 100));
  const safeDate =
    payload.date && /^\d{4}-\d{2}-\d{2}$/.test(payload.date.trim())
      ? payload.date.trim()
      : getTodayDateKey();
  const split: ExpenseSplitMode = payload.split ?? 'po_polowie';
  const splitRatio =
    typeof payload.splitRatio === 'number' &&
    payload.splitRatio >= 0 &&
    payload.splitRatio <= 1
      ? Math.round(payload.splitRatio * 100) / 100
      : split === 'tylko_partner'
        ? 1
        : split === 'tylko_ja'
          ? 0
          : 0.5;
  const customPartnerSharePln =
    split === 'wlasny' &&
    typeof payload.customPartnerSharePln === 'number' &&
    Number.isFinite(payload.customPartnerSharePln)
      ? Math.max(0, Math.min(safeAmount, Math.round(payload.customPartnerSharePln * 100) / 100))
      : null;
  const isRecurringBill = Boolean(payload.isRecurringBill);
  const isPaid = payload.isPaid ?? !isRecurringBill;
  const dueDay =
    isRecurringBill &&
    typeof payload.dueDay === 'number' &&
    payload.dueDay >= 1 &&
    payload.dueDay <= 31
      ? Math.round(payload.dueDay)
      : null;

  await setDoc(expenseRef, {
    householdId,
    title: payload.title.trim().slice(0, 120) || 'Zakupy',
    amount: safeAmount,
    category: payload.category,
    paidByUid,
    split,
    splitRatio,
    customPartnerSharePln,
    settled: Boolean(payload.settled),
    isSettlement: Boolean(payload.isSettlement),
    date: safeDate,
    isRecurringBill,
    isPaid,
    paidMonth: isRecurringBill && isPaid ? getCurrentMonthKey() : null,
    dueDay,
    createdAt: serverTimestamp(),
  });

  if (notifyContext && !isRecurringBill && !payload.isSettlement) {
    const partnerUid =
      notifyContext.household.memberIds.find(
        (id) => id !== notifyContext.senderUid
      ) ?? null;
    const partnerName =
      (partnerUid && notifyContext.household.members?.[partnerUid]?.firstName) ||
      'Partner';

    await createHouseholdNotification(householdId, {
      type: 'expense_added',
      title: `Nowy wydatek · ${payload.title.trim().slice(0, 80)}`,
      body: `${notifyContext.senderName} dodał(a) wydatek ${safeAmount.toLocaleString('pl-PL', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} zł (${payload.category}).`,
      senderUid: notifyContext.senderUid,
      senderName: notifyContext.senderName,
      recipientUid: partnerUid,
      recipientName: partnerName,
    });
  }

  return expenseId;
}

export function subscribeToExpenses(
  householdId: string,
  onData: (expenses: Expense[]) => void,
  onError: (error: Error) => void
): Unsubscribe {
  const expensesQuery = query(
    collection(db, 'households', householdId, 'expenses'),
    orderBy('createdAt', 'desc'),
    limit(200)
  );

  return onSnapshot(
    expensesQuery,
    (snapshot) => {
      const currentMonth = getCurrentMonthKey();
      const items: Expense[] = snapshot.docs.map((docSnap) => {
        const data = docSnap.data();
        const dateKey =
          typeof data.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(data.date)
            ? data.date
            : getTodayDateKey();
        const [, mm, dd] = dateKey.split('-');
        const displayDate = dd && mm ? `${dd}.${mm}` : dateKey;
        const isRecurringBill = Boolean(data.isRecurringBill);
        const paidMonth =
          typeof data.paidMonth === 'string' ? data.paidMonth : null;
        // For monthly recurring bills, treat as paid if paidMonth matches current month (or legacy isPaid when no paidMonth)
        const isPaid = isRecurringBill
          ? paidMonth
            ? paidMonth === currentMonth && Boolean(data.isPaid)
            : Boolean(data.isPaid)
          : Boolean(data.isPaid);

        return {
          id: docSnap.id,
          householdId,
          title: typeof data.title === 'string' ? data.title : 'Wydatek',
          amount:
            typeof data.amount === 'number' && Number.isFinite(data.amount)
              ? data.amount
              : 0,
          category: (typeof data.category === 'string'
            ? data.category
            : 'Zakupy') as ExpenseCategory,
          paidById:
            typeof data.paidByUid === 'string' ? data.paidByUid : '',
          date: displayDate,
          dateKey,
          split: (typeof data.split === 'string'
            ? data.split
            : 'po_polowie') as ExpenseSplitMode,
          splitRatio:
            typeof data.splitRatio === 'number' ? data.splitRatio : 0.5,
          customPartnerSharePln:
            typeof data.customPartnerSharePln === 'number'
              ? data.customPartnerSharePln
              : null,
          settled: Boolean(data.settled),
          isSettlement: Boolean(data.isSettlement),
          isRecurringBill,
          isPaid,
          paidMonth,
          dueDay:
            typeof data.dueDay === 'number' ? data.dueDay : undefined,
          createdAtIso: extractTimestampIso(data.createdAt),
        };
      });

      onData(items);
    },
    (err) => onError(err)
  );
}

export async function toggleRecurringBillPaid(
  householdId: string,
  bill: Expense
): Promise<void> {
  const nextPaid = !bill.isPaid;
  const billRef = doc(db, 'households', householdId, 'expenses', bill.id);
  await updateDoc(billRef, {
    isPaid: nextPaid,
    paidMonth: nextPaid ? getCurrentMonthKey() : null,
  });
}

export async function deleteHouseholdExpense(
  householdId: string,
  expenseId: string
): Promise<void> {
  await deleteDoc(doc(db, 'households', householdId, 'expenses', expenseId));
}

export async function settleCoupleExpenses(params: {
  household: Household;
  user: User;
  senderFirstName: string;
  unsettledExpenses: Expense[];
  creditorName: string;
  debtorName: string;
  amountPln: number;
}): Promise<void> {
  const {
    household,
    user,
    senderFirstName,
    unsettledExpenses,
    creditorName,
    debtorName,
    amountPln,
  } = params;

  const batch = writeBatch(db);
  for (const exp of unsettledExpenses) {
    const expRef = doc(db, 'households', household.id, 'expenses', exp.id);
    batch.update(expRef, { settled: true });
  }

  const settlementId = generateId('settle');
  const settlementRef = doc(db, 'households', household.id, 'expenses', settlementId);
  batch.set(settlementRef, {
    householdId: household.id,
    title: `Wyrównanie: ${debtorName} → ${creditorName}`,
    amount: Math.max(0, Math.round(amountPln * 100) / 100),
    category: 'Rozliczenie',
    paidByUid: user.uid,
    split: 'po_polowie',
    splitRatio: 0,
    customPartnerSharePln: null,
    settled: true,
    isSettlement: true,
    date: getTodayDateKey(),
    isRecurringBill: false,
    isPaid: true,
    paidMonth: null,
    dueDay: null,
    createdAt: serverTimestamp(),
  });

  await batch.commit();

  const partnerUid =
    household.memberIds.find((id) => id !== user.uid) ?? null;
  const partnerName =
    (partnerUid && household.members?.[partnerUid]?.firstName) || 'Partner';

  await createHouseholdNotification(household.id, {
    type: 'finance',
    title: 'Rachunki wyrównane! (0,00 zł)',
    body: `${senderFirstName} oznaczył(a) rozliczenie ${amountPln.toLocaleString('pl-PL', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} zł jako uregulowane.`,
    senderUid: user.uid,
    senderName: senderFirstName,
    recipientUid: partnerUid,
    recipientName: partnerName,
  });
}

export async function updateHouseholdWeeklyBudget(
  householdId: string,
  weeklyBudgetLimit: number
): Promise<void> {
  const safeLimit = Math.max(
    50,
    Math.min(100000, Math.round(weeklyBudgetLimit * 100) / 100)
  );
  await updateDoc(doc(db, 'households', householdId), {
    weeklyBudgetLimit: safeLimit,
    updatedAt: serverTimestamp(),
  });
}

// ---------------------------------------------------------------------------
// Step 14: Shared Savings Goals (`households/{householdId}/savingsGoals`)
// ---------------------------------------------------------------------------

export function subscribeToSavingsGoals(
  householdId: string,
  onData: (goals: SavingsGoal[]) => void,
  onError: (error: Error) => void
): Unsubscribe {
  const goalsQuery = query(
    collection(db, 'households', householdId, 'savingsGoals'),
    orderBy('createdAt', 'asc'),
    limit(40)
  );

  return onSnapshot(
    goalsQuery,
    (snapshot) => {
      const goals: SavingsGoal[] = snapshot.docs.map((docSnap) => {
        const data = docSnap.data();
        return {
          id: docSnap.id,
          householdId,
          title: typeof data.title === 'string' ? data.title : 'Skarbonka',
          targetAmount:
            typeof data.targetAmount === 'number' && data.targetAmount > 0
              ? data.targetAmount
              : 1000,
          currentAmount:
            typeof data.currentAmount === 'number' && data.currentAmount >= 0
              ? data.currentAmount
              : 0,
          deadline: typeof data.deadline === 'string' ? data.deadline : null,
          syncWithWishlistUrgent: Boolean(data.syncWithWishlistUrgent),
        };
      });
      onData(goals);
    },
    (err) => onError(err)
  );
}

export async function seedDefaultSavingsGoals(householdId: string): Promise<void> {
  const batch = writeBatch(db);
  DEFAULT_SAVINGS_GOALS_SEED.forEach((seed, idx) => {
    const ref = doc(db, 'households', householdId, 'savingsGoals', `goal_seed_${idx + 1}`);
    batch.set(ref, {
      householdId,
      title: seed.title,
      targetAmount: seed.targetAmount,
      currentAmount: seed.currentAmount,
      deadline: seed.deadline,
      syncWithWishlistUrgent: Boolean(seed.syncWithWishlistUrgent),
      createdAt: serverTimestamp(),
    });
  });
  await batch.commit();
}

export async function addSavingsGoal(
  householdId: string,
  payload: {
    title: string;
    targetAmount: number;
    currentAmount?: number;
    syncWithWishlistUrgent?: boolean;
  }
): Promise<string> {
  const goalId = generateId('goal');
  const ref = doc(db, 'households', householdId, 'savingsGoals', goalId);
  await setDoc(ref, {
    householdId,
    title: payload.title.trim().slice(0, 120) || 'Wspólny cel',
    targetAmount: Math.max(1, Math.min(10000000, Math.round(payload.targetAmount * 100) / 100)),
    currentAmount: Math.max(0, Math.min(10000000, Math.round((payload.currentAmount ?? 0) * 100) / 100)),
    deadline: null,
    syncWithWishlistUrgent: Boolean(payload.syncWithWishlistUrgent),
    createdAt: serverTimestamp(),
  });
  return goalId;
}

export async function depositToSavingsGoal(
  householdId: string,
  goal: SavingsGoal,
  deltaPln: number
): Promise<void> {
  const nextAmount = Math.max(
    0,
    Math.min(10000000, Math.round((goal.currentAmount + deltaPln) * 100) / 100)
  );
  await updateDoc(doc(db, 'households', householdId, 'savingsGoals', goal.id), {
    currentAmount: nextAmount,
  });
}

export async function toggleSavingsGoalWishlistSync(
  householdId: string,
  goal: SavingsGoal
): Promise<void> {
  await updateDoc(doc(db, 'households', householdId, 'savingsGoals', goal.id), {
    syncWithWishlistUrgent: !goal.syncWithWishlistUrgent,
  });
}

export async function deleteSavingsGoal(
  householdId: string,
  goalId: string
): Promise<void> {
  await deleteDoc(doc(db, 'households', householdId, 'savingsGoals', goalId));
}

// ---------------------------------------------------------------------------
// Live Apartment Wishlist (`households/{householdId}/apartment_wishlist/{itemId}`)
// ---------------------------------------------------------------------------

function normalizeWishlistPriority(raw: unknown): WishlistPriority {
  if (raw === 'Pilne' || raw === 'pilny') return 'Pilne';
  if (raw === 'Na później' || raw === 'niski') return 'Na później';
  return 'Średnie';
}

function normalizeWishlistStatus(raw: unknown): WishlistStatus {
  if (raw === 'Kupione' || raw === 'kupione') return 'Kupione';
  if (raw === 'Szukamy okazji' || raw === 'planowane') return 'Szukamy okazji';
  return 'Do kupienia';
}

function normalizeApartmentRoom(raw: unknown): ApartmentRoom {
  const valid: ApartmentRoom[] = [
    'Kuchnia',
    'Salon',
    'Łazienka',
    'Sypialnia',
    'Biurko / Elektronika',
    'AGD i Sprzątanie',
    'Przedpokój',
    'Balkon',
  ];
  if (typeof raw === 'string' && (valid as string[]).includes(raw)) {
    return raw as ApartmentRoom;
  }
  return 'Salon';
}

function sanitizeWishlistLinks(raw: unknown): WishlistStoreLink[] {
  if (!Array.isArray(raw)) return [];
  const links: WishlistStoreLink[] = [];

  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    const label = typeof obj.label === 'string' ? obj.label.trim().slice(0, 80) : '';
    const url = typeof obj.url === 'string' ? obj.url.trim().slice(0, 512) : '';
    if (!label || !url) continue;

    const priceNum = Number(obj.pricePln);
    const hasPrice =
      obj.pricePln !== null &&
      obj.pricePln !== undefined &&
      Number.isFinite(priceNum) &&
      priceNum >= 0;

    links.push(
      hasPrice
        ? { label, url, pricePln: Math.round(priceNum * 100) / 100 }
        : { label, url }
    );
  }

  return links.slice(0, 15);
}

export function subscribeToApartmentWishlist(
  householdId: string,
  membersMap: Record<string, HouseholdMember> | undefined,
  onData: (items: WishlistItem[]) => void,
  onError: (error: Error) => void
): Unsubscribe {
  const colRef = collection(db, 'households', householdId, 'apartment_wishlist');

  return onSnapshot(
    colRef,
    (snapshot) => {
      const list: WishlistItem[] = snapshot.docs.map((docSnap) => {
        const data = docSnap.data();
        const addedByUid =
          typeof data.addedByUid === 'string' ? data.addedByUid : '';
        const addedByName =
          (typeof data.addedByName === 'string' && data.addedByName.trim()) ||
          (addedByUid && membersMap?.[addedByUid]?.firstName) ||
          'Domownik';

        return {
          id: docSnap.id,
          householdId,
          name: typeof data.name === 'string' ? data.name : 'Produkt do domu',
          room: normalizeApartmentRoom(data.room),
          estimatedPrice:
            typeof data.estimatedPrice === 'number' &&
            Number.isFinite(data.estimatedPrice)
              ? Math.max(0, data.estimatedPrice)
              : 0,
          links: sanitizeWishlistLinks(data.links),
          priority: normalizeWishlistPriority(data.priority),
          status: normalizeWishlistStatus(data.status),
          notes: typeof data.notes === 'string' ? data.notes : '',
          addedByUid,
          addedByName,
        };
      });

      // Sort unbought first, then by priority (Pilne -> Średnie -> Na później)
      const priorityRank: Record<WishlistPriority, number> = {
        Pilne: 0,
        Średnie: 1,
        'Na później': 2,
      };
      list.sort((a, b) => {
        const aBought = a.status === 'Kupione' ? 1 : 0;
        const bBought = b.status === 'Kupione' ? 1 : 0;
        if (aBought !== bBought) return aBought - bBought;
        return priorityRank[a.priority] - priorityRank[b.priority];
      });

      onData(list);
    },
    (err) => onError(err)
  );
}

export async function addApartmentWishlistItem(
  householdId: string,
  user: { uid: string; firstName: string },
  payload: {
    name: string;
    room: ApartmentRoom;
    estimatedPrice: number;
    priority: WishlistPriority;
    status?: WishlistStatus;
    notes?: string;
    links?: WishlistStoreLink[];
  }
): Promise<string> {
  const itemId = generateId('wish');
  const itemRef = doc(db, 'households', householdId, 'apartment_wishlist', itemId);
  const safePrice =
    Number.isFinite(payload.estimatedPrice) && payload.estimatedPrice >= 0
      ? Math.min(1000000, Math.round(payload.estimatedPrice * 100) / 100)
      : 0;

  await setDoc(itemRef, {
    householdId,
    name: payload.name.trim().slice(0, 120),
    room: payload.room,
    estimatedPrice: safePrice,
    links: sanitizeWishlistLinks(payload.links ?? []),
    priority: payload.priority,
    status: payload.status ?? 'Do kupienia',
    notes: (payload.notes ?? '').trim().slice(0, 600),
    addedByUid: user.uid,
    addedByName: user.firstName.slice(0, 40),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  return itemId;
}

export async function updateApartmentWishlistItem(
  householdId: string,
  itemId: string,
  patch: Partial<{
    name: string;
    room: ApartmentRoom;
    estimatedPrice: number;
    links: WishlistStoreLink[];
    priority: WishlistPriority;
    status: WishlistStatus;
    notes: string;
  }>
): Promise<void> {
  const itemRef = doc(db, 'households', householdId, 'apartment_wishlist', itemId);
  const cleanPatch: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  };

  if (patch.name !== undefined) {
    cleanPatch.name = patch.name.trim().slice(0, 120);
  }
  if (patch.room !== undefined) {
    cleanPatch.room = patch.room;
  }
  if (patch.estimatedPrice !== undefined) {
    cleanPatch.estimatedPrice = Math.max(
      0,
      Math.min(1000000, Math.round(patch.estimatedPrice * 100) / 100)
    );
  }
  if (patch.links !== undefined) {
    cleanPatch.links = sanitizeWishlistLinks(patch.links);
  }
  if (patch.priority !== undefined) {
    cleanPatch.priority = patch.priority;
  }
  if (patch.status !== undefined) {
    cleanPatch.status = patch.status;
  }
  if (patch.notes !== undefined) {
    cleanPatch.notes = patch.notes.trim().slice(0, 600);
  }

  await updateDoc(itemRef, cleanPatch);
}

export async function deleteApartmentWishlistItem(
  householdId: string,
  itemId: string
): Promise<void> {
  const itemRef = doc(db, 'households', householdId, 'apartment_wishlist', itemId);
  const batch = writeBatch(db);
  batch.delete(itemRef);
  await batch.commit();
}

// ---------------------------------------------------------------------------
// Step 7: Promo Deal Upsert on Shopping List & Shared Product Comparisons
// ---------------------------------------------------------------------------

export async function upsertPromoDealToShoppingList(params: {
  householdId: string;
  user: { uid: string; firstName: string };
  existingItems: ShoppingItem[];
  deal: {
    productName: string;
    storeName: string;
    promoPricePln: number | null;
    quantityValue: number;
    unit: ShoppingUnit;
    category: ShoppingCategory;
    isFood: boolean;
  };
}): Promise<'updated' | 'added'> {
  const { householdId, user, existingItems, deal } = params;
  const normalizedTarget = deal.productName.trim().toLowerCase();

  const match = existingItems.find(
    (item) =>
      !item.checked &&
      (item.name.trim().toLowerCase() === normalizedTarget ||
        normalizedTarget.includes(item.name.trim().toLowerCase()) ||
        item.name.trim().toLowerCase().includes(normalizedTarget))
  );

  const safePromo =
    typeof deal.promoPricePln === 'number' &&
    Number.isFinite(deal.promoPricePln) &&
    deal.promoPricePln >= 0
      ? Math.round(deal.promoPricePln * 100) / 100
      : null;

  if (match) {
    const itemRef = doc(db, 'households', householdId, 'shoppingItems', match.id);
    await updateDoc(itemRef, {
      storeHint: deal.storeName.trim().slice(0, 40),
      promoPrice: safePromo,
      updatedAt: serverTimestamp(),
    });
    return 'updated';
  }

  await addShoppingItem(householdId, user, {
    name: deal.productName,
    quantity: `${deal.quantityValue} ${deal.unit}`,
    quantityValue: deal.quantityValue,
    unit: deal.unit,
    category: deal.category,
    storeHint: deal.storeName,
    priority: 'Przy okazji',
    isFood: deal.isFood,
    promoPrice: safePromo,
  });
  return 'added';
}

export function subscribeToProductComparisons(
  householdId: string,
  onData: (comparisons: ProductComparison[]) => void,
  onError: (error: Error) => void
): Unsubscribe {
  const colRef = collection(db, 'households', householdId, 'comparisons');
  const q = query(colRef, orderBy('createdAt', 'desc'), limit(15));

  return onSnapshot(
    q,
    (snapshot) => {
      const list: ProductComparison[] = snapshot.docs.map((docSnap) => {
        const data = docSnap.data();
        const rawOptions = Array.isArray(data.options) ? data.options : [];
        const options: ComparedProductOption[] = rawOptions
          .filter((o): o is Record<string, unknown> => Boolean(o && typeof o === 'object'))
          .map((o) => ({
            title: typeof o.title === 'string' ? o.title : 'Produkt',
            estimatedPricePln:
              typeof o.estimatedPricePln === 'number' &&
              Number.isFinite(o.estimatedPricePln)
                ? o.estimatedPricePln
                : null,
            storeLabel: typeof o.storeLabel === 'string' ? o.storeLabel : '',
            sourceUrl:
              typeof o.sourceUrl === 'string' && o.sourceUrl.trim()
                ? o.sourceUrl
                : null,
            pros: Array.isArray(o.pros)
              ? o.pros.filter((p): p is string => typeof p === 'string')
              : [],
            cons: Array.isArray(o.cons)
              ? o.cons.filter((c): c is string => typeof c === 'string')
              : [],
            isWinner: Boolean(o.isWinner),
          }));

        const rawSources = Array.isArray(data.sources) ? data.sources : [];
        const sources: ComparisonGroundedSource[] = rawSources
          .filter((s): s is Record<string, unknown> => Boolean(s && typeof s === 'object'))
          .map((s) => ({
            title: typeof s.title === 'string' ? s.title : 'Źródło',
            url: typeof s.url === 'string' ? s.url : '',
          }))
          .filter((s) => Boolean(s.url));

        return {
          id: docSnap.id,
          householdId,
          queryTitle:
            typeof data.queryTitle === 'string' ? data.queryTitle : 'Porównanie',
          criteriaNote:
            typeof data.criteriaNote === 'string' ? data.criteriaNote : '',
          room: normalizeApartmentRoom(data.room),
          verdict: typeof data.verdict === 'string' ? data.verdict : '',
          options,
          sources,
          createdByUid:
            typeof data.createdByUid === 'string' ? data.createdByUid : '',
          createdByName:
            typeof data.createdByName === 'string'
              ? data.createdByName
              : 'Domownik',
          createdAt: formatFirestoreTimestamp(data.createdAt),
        };
      });
      onData(list);
    },
    (err) => onError(err)
  );
}

export async function saveProductComparison(
  householdId: string,
  user: { uid: string; firstName: string },
  payload: {
    queryTitle: string;
    criteriaNote: string;
    room: ApartmentRoom;
    verdict: string;
    options: ComparedProductOption[];
    sources: ComparisonGroundedSource[];
  }
): Promise<string> {
  const compId = generateId('cmp');
  const compRef = doc(db, 'households', householdId, 'comparisons', compId);

  const cleanOptions = payload.options.slice(0, 3).map((opt) => ({
    title: opt.title.trim().slice(0, 120) || 'Opcja',
    estimatedPricePln:
      typeof opt.estimatedPricePln === 'number' &&
      Number.isFinite(opt.estimatedPricePln) &&
      opt.estimatedPricePln >= 0
        ? Math.round(opt.estimatedPricePln * 100) / 100
        : null,
    storeLabel: (opt.storeLabel ?? '').trim().slice(0, 80),
    sourceUrl:
      opt.sourceUrl && /^https?:\/\//i.test(opt.sourceUrl.trim())
        ? opt.sourceUrl.trim().slice(0, 512)
        : null,
    pros: opt.pros.map((p) => p.trim().slice(0, 160)).filter(Boolean).slice(0, 8),
    cons: opt.cons.map((c) => c.trim().slice(0, 160)).filter(Boolean).slice(0, 8),
    isWinner: Boolean(opt.isWinner),
  }));

  const cleanSources = payload.sources
    .filter((s) => /^https?:\/\//i.test(s.url))
    .slice(0, 10)
    .map((s) => ({
      title: s.title.trim().slice(0, 90) || 'Źródło',
      url: s.url.trim().slice(0, 512),
    }));

  await setDoc(compRef, {
    householdId,
    queryTitle: payload.queryTitle.trim().slice(0, 160) || 'Porównanie produktów',
    criteriaNote: payload.criteriaNote.trim().slice(0, 240),
    room: payload.room,
    verdict: payload.verdict.trim().slice(0, 1200) || 'Porównanie zapisane.',
    options: cleanOptions,
    sources: cleanSources,
    createdByUid: user.uid,
    createdByName: user.firstName.slice(0, 40),
    createdAt: serverTimestamp(),
  });

  return compId;
}

export async function deleteProductComparison(
  householdId: string,
  comparisonId: string
): Promise<void> {
  const compRef = doc(db, 'households', householdId, 'comparisons', comparisonId);
  const batch = writeBatch(db);
  batch.delete(compRef);
  await batch.commit();
}

// ---------------------------------------------------------------------------
// Step 10: Live Recurring Chores (`households/{householdId}/chores/{choreId}`)
// ---------------------------------------------------------------------------

function normalizeChoreRoom(raw: unknown): ChoreRoom {
  if (typeof raw === 'string' && (CHORE_ROOMS as readonly string[]).includes(raw)) {
    return raw as ChoreRoom;
  }
  return 'Inne';
}

function normalizeChoreEffortPoints(raw: unknown): ChoreEffortPoints {
  if (raw === 5 || raw === 10 || raw === 20 || raw === 30) return raw;
  return 10;
}

function normalizeChoreRotationMode(raw: unknown): ChoreRotationMode {
  if (
    raw === 'Na zmianę' ||
    raw === 'Ty' ||
    raw === 'Partner' ||
    raw === 'Ktokolwiek'
  ) {
    return raw;
  }
  return 'Na zmianę';
}

function parseCompletionHistory(raw: unknown): ChoreCompletionEntry[] {
  if (!Array.isArray(raw)) return [];
  const out: ChoreCompletionEntry[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    const byUid = typeof obj.byUid === 'string' ? obj.byUid : '';
    const byName = typeof obj.byName === 'string' ? obj.byName : '';
    const points = typeof obj.points === 'number' ? Math.round(obj.points) : 0;
    const dateKey =
      typeof obj.dateKey === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(obj.dateKey)
        ? obj.dateKey
        : '';
    if (!byUid || !byName || points <= 0 || !dateKey) continue;
    out.push({ byUid, byName, points, dateKey });
  }
  return out.slice(-30);
}

export function subscribeToChores(
  householdId: string,
  membersMap: Record<string, HouseholdMember> | undefined,
  onData: (chores: Chore[]) => void,
  onError: (error: Error) => void
): Unsubscribe {
  const choresRef = collection(db, 'households', householdId, 'chores');

  return onSnapshot(
    choresRef,
    (snapshot) => {
      const todayKey = getTodayDateKey();
      const items: Chore[] = snapshot.docs.map((docSnap) => {
        const data = docSnap.data();
        const frequencyDays =
          typeof data.frequencyDays === 'number' && data.frequencyDays >= 1
            ? Math.min(365, Math.round(data.frequencyDays))
            : firestoreEnumToFrequencyDays(data.frequency);
        const assignedToUid =
          typeof data.assignedToUid === 'string' && data.assignedToUid.trim()
            ? data.assignedToUid
            : null;
        const assignedToName =
          (assignedToUid && membersMap?.[assignedToUid]?.firstName) ||
          (assignedToUid ? 'Domownik' : 'Ktokolwiek');
        const nextDueDate =
          typeof data.nextDueDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(data.nextDueDate)
            ? data.nextDueDate
            : todayKey;
        const due = getChoreDueCountdown(nextDueDate, todayKey);
        const lastDoneByUid =
          typeof data.lastDoneByUid === 'string' && data.lastDoneByUid
            ? data.lastDoneByUid
            : null;
        const lastCompletedByName =
          (typeof data.lastCompletedByName === 'string' &&
            data.lastCompletedByName.trim()) ||
          (lastDoneByUid && membersMap?.[lastDoneByUid]?.firstName) ||
          null;
        const lastDoneLabel = data.lastDoneAt
          ? formatFirestoreTimestamp(data.lastDoneAt)
          : undefined;

        return {
          id: docSnap.id,
          householdId,
          title: typeof data.title === 'string' ? data.title : 'Zadanie domowe',
          room: normalizeChoreRoom(data.room),
          frequency: formatFrequencyDaysLabel(frequencyDays),
          frequencyDays,
          effortPoints: normalizeChoreEffortPoints(data.effortPoints),
          rotationMode: normalizeChoreRotationMode(data.rotationMode),
          assignedToUid,
          assignedToName,
          nextDueDate,
          completed: !due.isDueOrOverdue,
          lastDoneAt: lastDoneLabel,
          lastCompletedAt: lastDoneLabel ?? null,
          lastCompletedByUid: lastDoneByUid,
          lastCompletedByName,
          completionHistory: parseCompletionHistory(data.completionHistory),
        };
      });

      items.sort((a, b) => a.nextDueDate.localeCompare(b.nextDueDate));
      onData(items);
    },
    (err) => onError(err)
  );
}

export async function seedDefaultHouseholdChores(
  householdId: string,
  primaryUid: string,
  partnerUid: string | null
): Promise<void> {
  const todayKey = getTodayDateKey();
  const batch = writeBatch(db);

  DEFAULT_CHORE_SEEDS.forEach((seed, idx) => {
    const choreId = `chore_seed_${idx + 1}`;
    const ref = doc(db, 'households', householdId, 'chores', choreId);
    const assignedToUid = idx % 2 === 0 ? primaryUid : partnerUid ?? primaryUid;

    batch.set(ref, {
      householdId,
      title: seed.title,
      room: seed.room,
      frequency: frequencyDaysToFirestoreEnum(seed.frequencyDays),
      frequencyDays: seed.frequencyDays,
      effortPoints: seed.effortPoints,
      rotationMode: seed.rotationMode,
      assignedToUid,
      lastDoneAt: null,
      lastDoneByUid: null,
      lastCompletedByName: null,
      nextDueDate: todayKey,
      completionHistory: [],
    });
  });

  await batch.commit();
}

export interface NewChorePayload {
  title: string;
  room: ChoreRoom;
  frequencyDays: number;
  effortPoints: ChoreEffortPoints;
  rotationMode: ChoreRotationMode;
  assignedToUid: string | null;
}

export async function addHouseholdChore(
  householdId: string,
  payload: NewChorePayload
): Promise<string> {
  const choreId = generateId('chore');
  const ref = doc(db, 'households', householdId, 'chores', choreId);
  const safeDays = Math.max(1, Math.min(365, Math.round(payload.frequencyDays)));

  await setDoc(ref, {
    householdId,
    title: payload.title.trim().slice(0, 120) || 'Zadanie domowe',
    room: payload.room,
    frequency: frequencyDaysToFirestoreEnum(safeDays),
    frequencyDays: safeDays,
    effortPoints: payload.effortPoints,
    rotationMode: payload.rotationMode,
    assignedToUid: payload.assignedToUid,
    lastDoneAt: null,
    lastDoneByUid: null,
    lastCompletedByName: null,
    nextDueDate: getTodayDateKey(),
    completionHistory: [],
  });

  return choreId;
}

export async function completeHouseholdChore(params: {
  householdId: string;
  chore: Chore;
  completedByUid: string;
  completedByName: string;
  partnerUid: string | null;
}): Promise<void> {
  const { householdId, chore, completedByUid, completedByName, partnerUid } = params;
  const todayKey = getTodayDateKey();
  const nextDueDate = calculateNextDueDateKey(chore.frequencyDays, todayKey);
  const nextAssigneeUid = resolveNextChoreAssigneeUid({
    rotationMode: chore.rotationMode,
    currentAssignedUid: chore.assignedToUid,
    completedByUid,
    partnerUid,
  });

  const nextHistory: ChoreCompletionEntry[] = [
    ...(chore.completionHistory ?? []),
    {
      byUid: completedByUid,
      byName: completedByName.slice(0, 40) || 'Domownik',
      points: chore.effortPoints,
      dateKey: todayKey,
    },
  ].slice(-30);

  const ref = doc(db, 'households', householdId, 'chores', chore.id);
  await setDoc(ref, {
    householdId,
    title: chore.title.trim().slice(0, 120),
    room: chore.room,
    frequency: frequencyDaysToFirestoreEnum(chore.frequencyDays),
    frequencyDays: chore.frequencyDays,
    effortPoints: chore.effortPoints,
    rotationMode: chore.rotationMode,
    assignedToUid: nextAssigneeUid,
    lastDoneAt: serverTimestamp(),
    lastDoneByUid: completedByUid,
    lastCompletedByName: completedByName.slice(0, 40),
    nextDueDate,
    completionHistory: nextHistory,
  });
}

export async function takeoverPartnerChore(params: {
  householdId: string;
  chore: Chore;
  newAssigneeUid: string;
  newAssigneeName: string;
  previousPartnerUid: string | null;
  previousPartnerName: string;
}): Promise<void> {
  const {
    householdId,
    chore,
    newAssigneeUid,
    newAssigneeName,
    previousPartnerUid,
    previousPartnerName,
  } = params;
  const todayKey = getTodayDateKey();

  const nextHistory: ChoreCompletionEntry[] = [
    ...(chore.completionHistory ?? []),
    {
      byUid: newAssigneeUid,
      byName: newAssigneeName.slice(0, 40) || 'Domownik',
      points: 5,
      dateKey: todayKey,
    },
  ].slice(-30);

  const ref = doc(db, 'households', householdId, 'chores', chore.id);
  await setDoc(ref, {
    householdId,
    title: chore.title.trim().slice(0, 120),
    room: chore.room,
    frequency: frequencyDaysToFirestoreEnum(chore.frequencyDays),
    frequencyDays: chore.frequencyDays,
    effortPoints: chore.effortPoints,
    rotationMode: chore.rotationMode,
    assignedToUid: newAssigneeUid,
    lastDoneAt: null,
    lastDoneByUid: chore.lastCompletedByUid ?? null,
    lastCompletedByName: chore.lastCompletedByName ?? null,
    nextDueDate: chore.nextDueDate,
    completionHistory: nextHistory,
  });

  if (previousPartnerUid && previousPartnerUid !== newAssigneeUid) {
    await createHouseholdNotification(householdId, {
      type: 'signal',
      title: `Bilans dnia · ${newAssigneeName} przejął(a) zadanie`,
      body: `${newAssigneeName} przejął(a) dziś za Ciebie „${chore.title}” (+5 pkt). Odpocznij!`,
      senderUid: newAssigneeUid,
      senderName: newAssigneeName,
      recipientUid: previousPartnerUid,
      recipientName: previousPartnerName,
    });
  }
}

export async function deleteHouseholdChore(
  householdId: string,
  choreId: string
): Promise<void> {
  await deleteDoc(doc(db, 'households', householdId, 'chores', choreId));
}

// ---------------------------------------------------------------------------
// Step 11: Monthly Meter Readings (`households/{householdId}/meterReadings`)
//          + Configurable Utility Rates (`households/{householdId}.utilityRates`)
//          + Firebase Storage Photo Upload
// ---------------------------------------------------------------------------

export async function updateHouseholdUtilityRates(
  householdId: string,
  rates: UtilityRates
): Promise<void> {
  const clampRate = (v: number, fallback: number) =>
    Number.isFinite(v) && v >= 0 && v <= 1000
      ? Math.round(v * 100) / 100
      : fallback;

  await updateDoc(doc(db, 'households', householdId), {
    utilityRates: {
      electricityPln: clampRate(rates.electricityPln, DEFAULT_UTILITY_RATES.electricityPln),
      coldWaterPln: clampRate(rates.coldWaterPln, DEFAULT_UTILITY_RATES.coldWaterPln),
      hotWaterPln: clampRate(rates.hotWaterPln, DEFAULT_UTILITY_RATES.hotWaterPln),
      heatingPln: clampRate(rates.heatingPln, DEFAULT_UTILITY_RATES.heatingPln),
    },
    updatedAt: serverTimestamp(),
  });
}

function base64ToUint8Array(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

/**
 * Compresses a meter photo client-side (JPEG) and uploads it to Firebase Storage at
 * `households/{householdId}/meters/{month}_{timestamp}.jpg`.
 */
export async function uploadMeterPhotoToStorage(
  householdId: string,
  month: string,
  file: File
): Promise<string> {
  const compressed = await compressImageForVision(file, 1280, 0.78);
  const bytes = base64ToUint8Array(compressed.base64Data);
  const safeMonth = /^\d{4}-\d{2}$/.test(month) ? month : 'odczyt';
  const path = `households/${householdId}/meters/${safeMonth}_${Date.now()}.jpg`;
  const fileRef = storageRef(storage, path);

  await uploadBytes(fileRef, bytes, {
    contentType: 'image/jpeg',
    cacheControl: 'public,max-age=31536000',
  });

  return getDownloadURL(fileRef);
}

export function subscribeToMonthlyMeterReadings(
  householdId: string,
  membersMap: Record<string, HouseholdMember> | undefined,
  onData: (readings: MonthlyMeterReading[]) => void,
  onError: (error: Error) => void
): Unsubscribe {
  const metersRef = collection(db, 'households', householdId, 'meterReadings');

  return onSnapshot(
    metersRef,
    (snapshot) => {
      const readings: MonthlyMeterReading[] = [];

      for (const docSnap of snapshot.docs) {
        const data = docSnap.data();
        if (typeof data.month !== 'string' || !/^\d{4}-\d{2}$/.test(data.month)) {
          continue;
        }
        const recordedByUid =
          typeof data.recordedByUid === 'string' ? data.recordedByUid : undefined;
        const recordedByName =
          (typeof data.recordedByName === 'string' && data.recordedByName.trim()) ||
          (recordedByUid && membersMap?.[recordedByUid]?.firstName) ||
          'Domownik';

        readings.push({
          id: docSnap.id,
          householdId,
          month: data.month,
          electricityKwh:
            typeof data.electricityKwh === 'number' && Number.isFinite(data.electricityKwh)
              ? data.electricityKwh
              : null,
          coldWaterM3:
            typeof data.coldWaterM3 === 'number' && Number.isFinite(data.coldWaterM3)
              ? data.coldWaterM3
              : null,
          hotWaterM3:
            typeof data.hotWaterM3 === 'number' && Number.isFinite(data.hotWaterM3)
              ? data.hotWaterM3
              : null,
          heatingGj:
            typeof data.heatingGj === 'number' && Number.isFinite(data.heatingGj)
              ? data.heatingGj
              : null,
          photoUrl:
            typeof data.photoUrl === 'string' && data.photoUrl.trim()
              ? data.photoUrl.trim()
              : null,
          recordedByUid,
          recordedByName,
          recordedAt: formatFirestoreTimestamp(data.recordedAt),
        });
      }

      readings.sort((a, b) => b.month.localeCompare(a.month));
      onData(readings);
    },
    (err) => onError(err)
  );
}

export interface SaveMonthlyMeterPayload {
  month: string; // YYYY-MM
  electricityKwh: number | null;
  coldWaterM3: number | null;
  hotWaterM3: number | null;
  heatingGj: number | null;
  photoUrl: string | null;
}

export async function saveMonthlyMeterReading(
  householdId: string,
  user: { uid: string; firstName: string },
  payload: SaveMonthlyMeterPayload
): Promise<string> {
  const safeMonth = /^\d{4}-(0[1-9]|1[0-2])$/.test(payload.month)
    ? payload.month
    : getTodayDateKey().slice(0, 7);
  const meterRef = doc(db, 'households', householdId, 'meterReadings', safeMonth);

  const cleanNum = (v: number | null): number | null =>
    typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 100000000
      ? Math.round(v * 100) / 100
      : null;

  await setDoc(meterRef, {
    householdId,
    month: safeMonth,
    electricityKwh: cleanNum(payload.electricityKwh),
    coldWaterM3: cleanNum(payload.coldWaterM3),
    hotWaterM3: cleanNum(payload.hotWaterM3),
    heatingGj: cleanNum(payload.heatingGj),
    photoUrl:
      payload.photoUrl && /^https?:\/\//i.test(payload.photoUrl)
        ? payload.photoUrl.slice(0, 1024)
        : null,
    recordedByUid: user.uid,
    recordedByName: user.firstName.trim().slice(0, 40) || 'Domownik',
    recordedAt: serverTimestamp(),
  });

  return safeMonth;
}

export async function deleteMonthlyMeterReading(
  householdId: string,
  monthId: string
): Promise<void> {
  await deleteDoc(doc(db, 'households', householdId, 'meterReadings', monthId));
}

// ---------------------------------------------------------------------------
// Step 12: Tryb Wyjazd, Wyjazd do domu rodzinnego, Karta Awaryjna
//          (`households/{householdId}` + `away_mode` notification)
// ---------------------------------------------------------------------------

function sanitizeShortId(raw: string, prefix: string): string {
  const clean = raw.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
  return clean || `${prefix}_${Date.now()}`;
}

export async function updateHouseholdAwayState(
  householdId: string,
  payload: {
    awayModeActive?: boolean;
    awayChecklist?: AwayChecklistItem[];
  }
): Promise<void> {
  const patch: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  };
  if (typeof payload.awayModeActive === 'boolean') {
    patch.awayModeActive = payload.awayModeActive;
  }
  if (Array.isArray(payload.awayChecklist)) {
    patch.awayChecklist = payload.awayChecklist.slice(0, 40).map((item) => ({
      id: sanitizeShortId(item.id, 'away'),
      label: item.label.trim().slice(0, 160) || 'Punkt wyjazdowy',
      checked: Boolean(item.checked),
    }));
  }
  await updateDoc(doc(db, 'households', householdId), patch);
}

export async function confirmSafeDeparture(params: {
  household: Household;
  user: User;
  senderFirstName: string;
  awayChecklist: AwayChecklistItem[];
}): Promise<void> {
  const { household, user, senderFirstName, awayChecklist } = params;

  await updateHouseholdAwayState(household.id, {
    awayModeActive: true,
    awayChecklist,
  });

  const partnerUid =
    household.memberIds.find((memberId) => memberId !== user.uid) ?? null;
  const partnerName =
    (partnerUid && household.members?.[partnerUid]?.firstName) || 'Partner';

  await createHouseholdNotification(household.id, {
    type: 'away_mode',
    title: 'Mieszkanie bezpiecznie zamknięte!',
    body: `${senderFirstName} potwierdził(a) wszystkie ${awayChecklist.length} punktów checklisty wyjazdowej. Udanej podróży!`,
    senderUid: user.uid,
    senderName: senderFirstName,
    recipientUid: partnerUid,
    recipientName: partnerName,
  });
}

export async function updateHouseholdFamilyTrip(
  householdId: string,
  trip: FamilyTripState
): Promise<void> {
  const cleanTrip: FamilyTripState = {
    title: trip.title.trim().slice(0, 100) || 'Weekend w domu rodzinnym',
    packingItems: trip.packingItems.slice(0, 60).map((item) => ({
      id: sanitizeShortId(item.id, 'pack'),
      label: item.label.trim().slice(0, 120) || 'Rzecz do spakowania',
      ownerUid: item.ownerUid.trim() || 'shared',
      checked: Boolean(item.checked),
    })),
    jarItems: trip.jarItems.slice(0, 60).map((jar) => ({
      id: sanitizeShortId(jar.id, 'jar'),
      name: jar.name.trim().slice(0, 100) || 'Słoik z domu',
      zone: jar.zone === 'zamrazarka' ? 'zamrazarka' : 'lodowka',
      checked: Boolean(jar.checked),
      syncedToPantry: Boolean(jar.syncedToPantry),
    })),
  };

  await updateDoc(doc(db, 'households', householdId), {
    familyTrip: cleanTrip,
    updatedAt: serverTimestamp(),
  });
}

export async function updateHouseholdEmergencyInfo(
  householdId: string,
  info: HouseholdEmergencyInfo
): Promise<void> {
  const cleanInfo: HouseholdEmergencyInfo = {
    contacts: info.contacts.slice(0, 15).map((c) => ({
      id: sanitizeShortId(c.id, 'em'),
      role: c.role.trim().slice(0, 80) || 'Kontakt awaryjny',
      name: c.name.trim().slice(0, 120),
      phone: c.phone.trim().slice(0, 40),
      note: c.note.trim().slice(0, 240),
    })),
    waterValveLocation: info.waterValveLocation.trim().slice(0, 240),
    fuseBoxLocation: info.fuseBoxLocation.trim().slice(0, 240),
    insurancePolicyNumber: info.insurancePolicyNumber.trim().slice(0, 160),
  };

  await updateDoc(doc(db, 'households', householdId), {
    emergencyInfo: cleanInfo,
    updatedAt: serverTimestamp(),
  });
}

// ---------------------------------------------------------------------------
// Step 13: Przeprowadzka i Wnętrze (`moveInChecklist` + `moveInEntries` + Storage)
// ---------------------------------------------------------------------------

export async function updateHouseholdMoveInChecklist(
  householdId: string,
  checklist: MoveInChecklistItem[]
): Promise<void> {
  const cleanList = checklist.slice(0, 40).map((item) => ({
    id: sanitizeShortId(item.id, 'mi'),
    label: item.label.trim().slice(0, 160) || 'Punkt odbioru',
    done: Boolean(item.done),
  }));

  await updateDoc(doc(db, 'households', householdId), {
    moveInChecklist: cleanList,
    updatedAt: serverTimestamp(),
  });
}

/**
 * Uploads a compressed deposit-proof photo to Firebase Storage at
 * `households/{householdId}/movein/{timestamp}_{rand}.jpg`.
 */
export async function uploadMoveInPhotoToStorage(
  householdId: string,
  file: File
): Promise<string> {
  const compressed = await compressImageForVision(file, 1440, 0.8);
  const bytes = base64ToUint8Array(compressed.base64Data);
  const rand = Math.random().toString(36).slice(2, 7);
  const path = `households/${householdId}/movein/${Date.now()}_${rand}.jpg`;
  const fileRef = storageRef(storage, path);

  await uploadBytes(fileRef, bytes, {
    contentType: 'image/jpeg',
    cacheControl: 'public,max-age=31536000',
  });

  return getDownloadURL(fileRef);
}

export function subscribeToMoveInEntries(
  householdId: string,
  membersMap: Record<string, HouseholdMember> | undefined,
  onData: (entries: MoveInIssueEntry[]) => void,
  onError: (error: Error) => void
): Unsubscribe {
  const entriesQuery = query(
    collection(db, 'households', householdId, 'moveInEntries'),
    orderBy('createdAt', 'desc'),
    limit(100)
  );

  return onSnapshot(
    entriesQuery,
    (snapshot) => {
      const entries: MoveInIssueEntry[] = snapshot.docs.map((docSnap) => {
        const data = docSnap.data();
        const recordedByUid =
          typeof data.recordedByUid === 'string' ? data.recordedByUid : undefined;
        const recordedByName =
          (typeof data.recordedByName === 'string' && data.recordedByName.trim()) ||
          (recordedByUid && membersMap?.[recordedByUid]?.firstName) ||
          'Domownik';

        return {
          id: docSnap.id,
          householdId,
          room:
            typeof data.room === 'string'
              ? (data.room as ApartmentRoom)
              : 'Salon',
          description:
            typeof data.description === 'string' ? data.description : 'Wpis odbioru',
          photoUrl:
            typeof data.photoUrl === 'string' && data.photoUrl.trim()
              ? data.photoUrl.trim()
              : null,
          recordedDateKey:
            typeof data.recordedDateKey === 'string'
              ? data.recordedDateKey
              : getTodayDateKey(),
          recordedAt: formatFirestoreTimestamp(data.createdAt),
          recordedByUid,
          recordedByName,
        };
      });

      onData(entries);
    },
    (err) => onError(err)
  );
}

export interface AddMoveInEntryPayload {
  room: ApartmentRoom;
  description: string;
  photoUrl: string | null;
}

export async function addMoveInIssueEntry(
  householdId: string,
  user: { uid: string; firstName: string },
  payload: AddMoveInEntryPayload
): Promise<string> {
  const entryId = generateId('movein');
  const ref = doc(db, 'households', householdId, 'moveInEntries', entryId);

  await setDoc(ref, {
    householdId,
    room: payload.room,
    description: payload.description.trim().slice(0, 400) || 'Wpis odbioru',
    photoUrl:
      payload.photoUrl && /^https?:\/\//i.test(payload.photoUrl)
        ? payload.photoUrl.slice(0, 1024)
        : null,
    recordedDateKey: getTodayDateKey(),
    recordedByUid: user.uid,
    recordedByName: user.firstName.trim().slice(0, 40) || 'Domownik',
    createdAt: serverTimestamp(),
  });

  return entryId;
}

export async function deleteMoveInIssueEntry(
  householdId: string,
  entryId: string
): Promise<void> {
  await deleteDoc(doc(db, 'households', householdId, 'moveInEntries', entryId));
}

// ---------------------------------------------------------------------------
// Live Vault Documents (`households/{householdId}/vaultDocuments/{docId}`)
// & Shared Notes (`households/{householdId}/sharedNotes/{noteId}`) — Step 15
// ---------------------------------------------------------------------------

export interface UploadedVaultFileResult {
  storagePath: string;
  fileUrl: string;
  fileName: string;
  fileSizeLabel: string;
  mimeType: string;
}

export interface AddVaultDocumentPayload {
  title: string;
  category: VaultDocumentCategory;
  issuer?: string;
  expiresAt?: string | null;
  notes?: string;
  storagePath?: string | null;
  fileUrl?: string | null;
  fileName?: string | null;
  fileSizeLabel?: string;
  mimeType?: string | null;
}

/**
 * Uploads a document (image compressed to JPEG or PDF <= 15 MB) to Firebase Storage
 * under `households/{householdId}/vault/{timestamp}_{safeName}`.
 */
export async function uploadVaultFileToStorage(
  householdId: string,
  file: File
): Promise<UploadedVaultFileResult> {
  const isPdf =
    file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
  const isImage = file.type.startsWith('image/');

  if (!isPdf && !isImage) {
    throw new Error('Obsługiwane formaty to PDF oraz zdjęcia (JPG, PNG, WebP).');
  }

  const maxBytes = 15 * 1024 * 1024;
  if (file.size > maxBytes) {
    throw new Error('Plik jest za duży — maksymalny rozmiar to 15 MB.');
  }

  const baseName = file.name
    .replace(/\.[^.]+$/, '')
    .replace(/[^a-zA-Z0-9._-]+/g, '_')
    .replace(/\.+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 48) || 'dokument';

  const rand = Math.random().toString(36).slice(2, 6);

  if (isPdf) {
    const safeFileName = `${baseName}.pdf`;
    const storagePath = `households/${householdId}/vault/${Date.now()}_${rand}_${safeFileName}`;
    const fileRef = storageRef(storage, storagePath);
    const buffer = await file.arrayBuffer();
    await uploadBytes(fileRef, new Uint8Array(buffer), {
      contentType: 'application/pdf',
      cacheControl: 'public,max-age=31536000',
    });
    const fileUrl = await getDownloadURL(fileRef);
    return {
      storagePath,
      fileUrl,
      fileName: file.name.slice(0, 120) || safeFileName,
      fileSizeLabel: formatFileSizeLabel(file.size, 'application/pdf'),
      mimeType: 'application/pdf',
    };
  }

  // Image: compress for fast mobile viewing & Storage quota efficiency
  const compressed = await compressImageForVision(file, 1600, 0.84);
  const bytes = base64ToUint8Array(compressed.base64Data);
  const safeFileName = `${baseName}.jpg`;
  const storagePath = `households/${householdId}/vault/${Date.now()}_${rand}_${safeFileName}`;
  const fileRef = storageRef(storage, storagePath);
  await uploadBytes(fileRef, bytes, {
    contentType: 'image/jpeg',
    cacheControl: 'public,max-age=31536000',
  });
  const fileUrl = await getDownloadURL(fileRef);
  return {
    storagePath,
    fileUrl,
    fileName: file.name.slice(0, 120) || safeFileName,
    fileSizeLabel: formatFileSizeLabel(bytes.byteLength, 'image/jpeg'),
    mimeType: 'image/jpeg',
  };
}

export function subscribeToVaultDocuments(
  householdId: string,
  onData: (docs: VaultDocument[]) => void,
  onError: (error: Error) => void
): Unsubscribe {
  const docsQuery = query(
    collection(db, 'households', householdId, 'vaultDocuments'),
    orderBy('createdAt', 'desc'),
    limit(120)
  );

  return onSnapshot(
    docsQuery,
    (snapshot) => {
      const docs: VaultDocument[] = snapshot.docs.map((docSnap) => {
        const data = docSnap.data();
        return {
          id: docSnap.id,
          householdId,
          title: typeof data.title === 'string' ? data.title : 'Dokument',
          category: normalizeVaultCategory(data.category),
          issuer: typeof data.issuer === 'string' ? data.issuer : '',
          expiresAt:
            typeof data.expiresAt === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(data.expiresAt)
              ? data.expiresAt
              : null,
          storagePath:
            typeof data.storagePath === 'string' && data.storagePath.trim()
              ? data.storagePath.trim()
              : null,
          fileUrl:
            typeof data.fileUrl === 'string' && data.fileUrl.trim()
              ? data.fileUrl.trim()
              : null,
          fileName:
            typeof data.fileName === 'string' && data.fileName.trim()
              ? data.fileName.trim()
              : null,
          mimeType:
            typeof data.mimeType === 'string' && data.mimeType.trim()
              ? data.mimeType.trim()
              : null,
          fileSizeLabel:
            typeof data.fileSizeLabel === 'string' && data.fileSizeLabel.trim()
              ? data.fileSizeLabel.trim()
              : data.fileUrl
                ? 'Plik'
                : 'Wpis tekstowy',
          notes: typeof data.notes === 'string' ? data.notes : '',
          uploadedByUid:
            typeof data.uploadedByUid === 'string' ? data.uploadedByUid : undefined,
          createdAt: formatFirestoreTimestamp(data.createdAt),
        };
      });
      onData(docs);
    },
    (err) => onError(err)
  );
}

export async function addVaultDocument(
  householdId: string,
  uploadedByUid: string,
  payload: AddVaultDocumentPayload
): Promise<string> {
  const docId = generateId('vault');
  const ref = doc(db, 'households', householdId, 'vaultDocuments', docId);
  const validExpiry =
    payload.expiresAt && /^\d{4}-\d{2}-\d{2}$/.test(payload.expiresAt)
      ? payload.expiresAt
      : null;

  await setDoc(ref, {
    householdId,
    title: payload.title.trim().slice(0, 120) || 'Dokument',
    category: payload.category,
    issuer: (payload.issuer ?? '').trim().slice(0, 120),
    expiresAt: validExpiry,
    storagePath:
      payload.storagePath && payload.storagePath.startsWith(`households/${householdId}/vault/`)
        ? payload.storagePath.slice(0, 300)
        : null,
    fileUrl:
      payload.fileUrl && /^https?:\/\//i.test(payload.fileUrl)
        ? payload.fileUrl.slice(0, 1024)
        : null,
    fileName: payload.fileName ? payload.fileName.trim().slice(0, 120) : null,
    fileSizeLabel: (payload.fileSizeLabel ?? (payload.fileUrl ? 'Plik' : 'Wpis tekstowy')).slice(0, 40),
    mimeType: payload.mimeType ? payload.mimeType.trim().slice(0, 80) : null,
    notes: (payload.notes ?? '').trim().slice(0, 1000),
    uploadedByUid,
    createdAt: serverTimestamp(),
  });

  return docId;
}

export async function deleteVaultDocument(
  householdId: string,
  docId: string
): Promise<void> {
  await deleteDoc(doc(db, 'households', householdId, 'vaultDocuments', docId));
}

function sanitizeNoteChecklist(raw: unknown): SharedNoteChecklistItem[] {
  if (!Array.isArray(raw)) return [];
  const items: SharedNoteChecklistItem[] = [];
  for (const entry of raw) {
    if (!entry || typeof entry !== 'object') continue;
    const obj = entry as Record<string, unknown>;
    const text = typeof obj.text === 'string' ? obj.text.trim().slice(0, 200) : '';
    if (!text) continue;
    const id =
      typeof obj.id === 'string' && obj.id.trim()
        ? obj.id.trim().slice(0, 64)
        : `chk_${items.length + 1}`;
    items.push({ id, text, done: Boolean(obj.done) });
    if (items.length >= 60) break;
  }
  return items;
}

export function subscribeToSharedNotes(
  householdId: string,
  membersMap: Record<string, HouseholdMember> | undefined,
  onData: (notes: SharedNote[]) => void,
  onError: (error: Error) => void
): Unsubscribe {
  const notesQuery = query(
    collection(db, 'households', householdId, 'sharedNotes'),
    orderBy('updatedAt', 'desc'),
    limit(120)
  );

  return onSnapshot(
    notesQuery,
    (snapshot) => {
      const notes: SharedNote[] = snapshot.docs.map((docSnap) => {
        const data = docSnap.data();
        const authorUid =
          typeof data.authorUid === 'string' ? data.authorUid : undefined;
        const authorName =
          (typeof data.authorName === 'string' && data.authorName.trim()) ||
          (authorUid && membersMap?.[authorUid]?.firstName) ||
          'Domownik';

        return {
          id: docSnap.id,
          householdId,
          title: typeof data.title === 'string' ? data.title : 'Notatka',
          category: normalizeSharedNoteCategory(data.category),
          content: typeof data.content === 'string' ? data.content : '',
          checklist: sanitizeNoteChecklist(data.checklist),
          isPinned: Boolean(data.isPinned),
          authorUid,
          authorName,
          updatedAt: formatFirestoreTimestamp(data.updatedAt),
        };
      });
      onData(notes);
    },
    (err) => onError(err)
  );
}

export interface SaveSharedNotePayload {
  title: string;
  category: SharedNoteCategory;
  content: string;
  checklist: SharedNoteChecklistItem[];
  isPinned: boolean;
}

export async function addSharedNote(
  householdId: string,
  user: { uid: string; firstName: string },
  payload: SaveSharedNotePayload
): Promise<string> {
  const noteId = generateId('note');
  const ref = doc(db, 'households', householdId, 'sharedNotes', noteId);

  await setDoc(ref, {
    householdId,
    title: payload.title.trim().slice(0, 120) || 'Notatka',
    category: payload.category,
    content: payload.content.trim().slice(0, 5000),
    checklist: sanitizeNoteChecklist(payload.checklist),
    isPinned: Boolean(payload.isPinned),
    color: 'domyslny',
    authorUid: user.uid,
    authorName: user.firstName.trim().slice(0, 40) || 'Domownik',
    updatedAt: serverTimestamp(),
  });

  return noteId;
}

export async function updateSharedNote(
  householdId: string,
  note: SharedNote,
  patch: Partial<SaveSharedNotePayload>
): Promise<void> {
  const ref = doc(db, 'households', householdId, 'sharedNotes', note.id);
  const cleanPatch: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  };

  if (patch.title !== undefined) {
    cleanPatch.title = patch.title.trim().slice(0, 120) || 'Notatka';
  }
  if (patch.category !== undefined) {
    cleanPatch.category = patch.category;
  }
  if (patch.content !== undefined) {
    cleanPatch.content = patch.content.trim().slice(0, 5000);
  }
  if (patch.checklist !== undefined) {
    cleanPatch.checklist = sanitizeNoteChecklist(patch.checklist);
  }
  if (patch.isPinned !== undefined) {
    cleanPatch.isPinned = Boolean(patch.isPinned);
  }

  // Note: `authorUid` and `householdId` are intentionally untouched (immutable per firestore.rules)
  await updateDoc(ref, cleanPatch);
}

export async function deleteSharedNote(
  householdId: string,
  noteId: string
): Promise<void> {
  await deleteDoc(doc(db, 'households', householdId, 'sharedNotes', noteId));
}

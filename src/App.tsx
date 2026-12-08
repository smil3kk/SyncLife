import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { AlertCircle, X } from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';
import { ThemeProvider, useTheme } from './context/ThemeContext';
import { AuthProvider, useAuth } from './context/AuthContext';
import { OnboardingPage } from './pages/OnboardingPage';
import { AppShell } from './components/layout/AppShell';
import { NotificationsDrawer } from './components/notifications/NotificationsDrawer';
import { NotificationToastBanner } from './components/notifications/NotificationToastBanner';
import { SettingsModal } from './components/overlays/SettingsModal';
import {
  QuickAddModal,
  type QuickAddMode,
} from './components/overlays/QuickAddModal';
import type { ScannerTab } from './components/scanner/CameraScannerModal';
import { TodayPage } from './pages/TodayPage';
import type { AddShoppingOptions } from './pages/ShoppingPage';
import type {
  NewWishlistItemPayload,
  WishlistItemPatch,
} from './components/shopping/ApartmentWishlistView';
import type { SaveComparisonPayload } from './components/shopping/ProductComparatorModal';
import type { PromoDealUpsertPayload } from './components/shopping/PromoHunterView';
import type { HubSectionId } from './pages/HomePetPage';
import type { PlanAddEventPayload } from './pages/PlanPage';
import {
  ModalSkeletonFallback,
  ViewSkeleton,
} from './components/common/ViewSkeleton';

const ShoppingPage = lazy(() =>
  import('./pages/ShoppingPage').then((m) => ({ default: m.ShoppingPage }))
);
const HomePetPage = lazy(() =>
  import('./pages/HomePetPage').then((m) => ({ default: m.HomePetPage }))
);
const FinancePage = lazy(() =>
  import('./pages/FinancePage').then((m) => ({ default: m.FinancePage }))
);
const PlanPage = lazy(() =>
  import('./pages/PlanPage').then((m) => ({ default: m.PlanPage }))
);
const CameraScannerModal = lazy(() =>
  import('./components/scanner/CameraScannerModal').then((m) => ({
    default: m.CameraScannerModal,
  }))
);
const VoiceAssistantModal = lazy(() =>
  import('./components/ai/VoiceAssistantModal').then((m) => ({
    default: m.VoiceAssistantModal,
  }))
);
import { useSyncLifeData } from './hooks/useSyncLifeData';
import {
  computeInitials,
  getTodayDateKey,
  syncUserProfileMergeSafe,
  type AddHouseholdExpensePayload,
  type AddMoveInEntryPayload,
  type AddStudyExamPayload,
  type AddTodoItemPayload,
  type AddVaultDocumentPayload,
  type DirectPantryInput,
  type FinishShoppingResult,
  type NewChorePayload,
  type PantryItemPatch,
  type SaveMonthlyMeterPayload,
  type SaveSharedNotePayload,
  type UploadedVaultFileResult,
} from './services/syncLifeFirestore';
import {
  compressImageForVision,
  generateWeeklyBriefingWithGemini,
} from './lib/gemini';
import {
  MOCK_CHORES,
  MOCK_EXPENSES,
  MOCK_FAVORITE_STORES,
  MOCK_HOUSEHOLD,
  MOCK_MONTHLY_METER_READINGS,
  MOCK_NOTIFICATIONS,
  MOCK_PANTRY_ITEMS,
  MOCK_PARTNERS,
  MOCK_PET_CARE,
  MOCK_SCHEDULE_EVENTS,
  MOCK_SHARED_TODOS,
  MOCK_SHOPPING_ITEMS,
  MOCK_VAULT_DOCUMENTS,
  MOCK_WISHLIST_ITEMS,
} from './data/mockData';
import type {
  AppNotification,
  AwayChecklistItem,
  Chore,
  Expense,
  FamilyTripState,
  GymLog,
  GymWorkoutTag,
  HouseholdEmergencyInfo,
  MonthlyMeterReading,
  MoveInChecklistItem,
  MoveInIssueEntry,
  NavTabId,
  PantryItem,
  PartnerStatus,
  PetCare,
  PetCareTaskKey,
  PetHealthRecord,
  PetSupplyItem,
  PetVetInfo,
  ProductComparison,
  PulseForgeQuickProductDraft,
  QuickSignal,
  SavingsGoal,
  ScheduleEvent,
  SharedNote,
  SharedTodo,
  ShiftTemplate,
  ShoppingCategory,
  ShoppingItem,
  StudyExam,
  SupplementItem,
  UserProfile,
  UtilityRates,
  VaultDocument,
  WeeklyBriefingCache,
  WishlistItem,
} from './types/synclife';
import {
  calculateStudentWeeklyBudget,
  DEFAULT_SAVINGS_GOALS_SEED,
} from './utils/financeHelpers';
import { DEFAULT_FAVORITE_STORES } from './utils/promoHelpers';
import { formatShoppingQuantity, inferPantryZone } from './utils/shoppingHelpers';
import { stockLevelToLegacyLevel } from './utils/pantryHelpers';
import {
  calculateNextDueDateKey,
  DEFAULT_CHORE_SEEDS,
  formatFrequencyDaysLabel,
  resolveNextChoreAssigneeUid,
} from './utils/choresHelpers';
import { DEFAULT_UTILITY_RATES } from './utils/metersHelpers';
import {
  buildDefaultAwayChecklist,
  buildDefaultFamilyTrip,
  DEFAULT_EMERGENCY_INFO,
} from './utils/awayHelpers';
import {
  buildDefaultMoveInChecklist,
  DEMO_MOVEIN_ISSUES,
} from './utils/moveInHelpers';
import {
  DEMO_SHARED_NOTES,
  formatFileSizeLabel,
} from './utils/vaultHelpers';
import {
  buildDefaultShiftTemplates,
  getDayOfWeekIndex,
  getEventsForDate,
} from './utils/planHelpers';
import {
  buildDemoGymLogs,
  buildDemoStudyExams,
  DEFAULT_SUPPLEMENTS,
} from './utils/studentLifestyleHelpers';
import {
  buildHouseholdAiSnapshot,
  type AssistantParsedAction,
} from './utils/aiAssistantHelpers';
import { findNewlyArrivedUnreadNotification } from './utils/notificationHelpers';
import { subscribeForegroundPushMessages } from './lib/fcmPush';

function formatCurrentTime(): string {
  const now = new Date();
  return now.toLocaleTimeString('pl-PL', { hour: '2-digit', minute: '2-digit' });
}

const INITIAL_DEMO_PET_CARE: PetCare = {
  ...MOCK_PET_CARE,
  dateKey: getTodayDateKey(),
};

function SyncLifeContent() {
  const { theme } = useTheme();
  const {
    user,
    loading: authLoading,
    signingIn,
    error: authError,
    demoMode,
    signInWithGoogle,
    signOutUser,
    enterDemoMode,
  } = useAuth();

  const {
    household,
    householdLoading,
    partners: livePartners,
    currentUserProfile: liveCurrentUser,
    partnerProfile: livePartner,
    shoppingItems: liveShoppingItems,
    pantryItems: livePantryItems,
    chores: liveChores,
    choresLoaded: liveChoresLoaded,
    monthlyMeters: liveMonthlyMeters,
    moveInEntries: liveMoveInEntries,
    expenses: liveExpenses,
    savingsGoals: liveSavingsGoals,
    savingsGoalsLoaded: liveSavingsGoalsLoaded,
    vaultDocuments: liveVaultDocuments,
    sharedNotes: liveSharedNotes,
    wishlistItems: liveWishlistItems,
    comparisons: liveComparisons,
    notifications: liveNotifications,
    unreadNotifications: liveUnreadNotifications,
    petCare: livePetCare,
    scheduleEvents: liveScheduleEvents,
    todoItems: liveTodoItems,
    studyExams: liveStudyExams,
    gymLogs: liveGymLogs,
    firestoreError,
    clearFirestoreError,
    createHousehold,
    joinHousehold,
    leaveHousehold,
    updateStatus: liveUpdateStatus,
    updateReturnHint: liveUpdateReturnHint,
    updatePinnedNote: liveUpdatePinnedNote,
    updateNickname: liveUpdateNickname,
    togglePetTask: liveTogglePetTask,
    updatePetProfile: liveUpdatePetProfile,
    updatePetSupplies: liveUpdatePetSupplies,
    upsertPetHealthRecord: liveUpsertPetHealthRecord,
    deletePetHealthRecord: liveDeletePetHealthRecord,
    updatePetVetInfo: liveUpdatePetVetInfo,
    addScheduleEvent: liveAddScheduleEvent,
    deleteScheduleEvent: liveDeleteScheduleEvent,
    updateShiftTemplates: liveUpdateShiftTemplates,
    stampShiftEvents: liveStampShiftEvents,
    addTodoItem: liveAddTodoItem,
    toggleTodoItem: liveToggleTodoItem,
    deleteTodoItem: liveDeleteTodoItem,
    addStudyExam: liveAddStudyExam,
    toggleStudyExamPassed: liveToggleStudyExamPassed,
    deleteStudyExam: liveDeleteStudyExam,
    addGymLog: liveAddGymLog,
    deleteGymLog: liveDeleteGymLog,
    updateGymWeeklyTarget: liveUpdateGymWeeklyTarget,
    updateSupplements: liveUpdateSupplements,
    updateWeeklyBriefing: liveUpdateWeeklyBriefing,
    addShoppingItem: liveAddShoppingItem,
    toggleShoppingItem: liveToggleShoppingItem,
    removeShoppingItem: liveRemoveShoppingItem,
    finishShopping: liveFinishShopping,
    claimMissingItems: liveClaimMissingItems,
    upsertDirectPantry: liveUpsertDirectPantry,
    updatePantryItem: liveUpdatePantryItem,
    deletePantryItem: liveDeletePantryItem,
    seedDefaultChores: liveSeedDefaultChores,
    addChore: liveAddChore,
    completeChore: liveCompleteChore,
    takeoverChore: liveTakeoverChore,
    deleteChore: liveDeleteChore,
    saveMonthlyMeter: liveSaveMonthlyMeter,
    deleteMonthlyMeter: liveDeleteMonthlyMeter,
    uploadMeterPhoto: liveUploadMeterPhoto,
    updateUtilityRates: liveUpdateUtilityRates,
    updateAwayState: liveUpdateAwayState,
    confirmSafeDeparture: liveConfirmSafeDeparture,
    updateFamilyTrip: liveUpdateFamilyTrip,
    updateEmergencyInfo: liveUpdateEmergencyInfo,
    updateMoveInChecklist: liveUpdateMoveInChecklist,
    addMoveInEntry: liveAddMoveInEntry,
    deleteMoveInEntry: liveDeleteMoveInEntry,
    uploadMoveInPhoto: liveUploadMoveInPhoto,
    addHouseholdExpense: liveAddHouseholdExpense,
    toggleBillPaid: liveToggleBillPaid,
    deleteExpense: liveDeleteExpense,
    settleCoupleExpenses: liveSettleCoupleExpenses,
    updateWeeklyBudget: liveUpdateWeeklyBudget,
    seedSavingsGoals: liveSeedSavingsGoals,
    addSavingsGoal: liveAddSavingsGoal,
    depositSavingsGoal: liveDepositSavingsGoal,
    toggleSavingsGoalSync: liveToggleSavingsGoalSync,
    deleteSavingsGoal: liveDeleteSavingsGoal,
    uploadVaultFile: liveUploadVaultFile,
    addVaultDocument: liveAddVaultDocument,
    deleteVaultDocument: liveDeleteVaultDocument,
    addSharedNote: liveAddSharedNote,
    updateSharedNote: liveUpdateSharedNote,
    deleteSharedNote: liveDeleteSharedNote,
    addWishlistItem: liveAddWishlistItem,
    updateWishlistItem: liveUpdateWishlistItem,
    deleteWishlistItem: liveDeleteWishlistItem,
    updateFavoriteStores: liveUpdateFavoriteStores,
    upsertPromoDeal: liveUpsertPromoDeal,
    saveComparison: liveSaveComparison,
    deleteComparison: liveDeleteComparison,
    sendSignal: liveSendSignal,
    markNotificationRead: liveMarkNotificationRead,
    markAllNotificationsRead: liveMarkAllNotificationsRead,
  } = useSyncLifeData(demoMode ? null : user);

  // Persist theme preference into users/{uid} via PulseForge-safe { merge: true }
  useEffect(() => {
    if (!user || demoMode) return;
    void syncUserProfileMergeSafe(user.uid, { theme });
  }, [user, demoMode, theme]);

  const [activeTab, setActiveTab] = useState<NavTabId>('today');
  const [homePetInitialSection, setHomePetInitialSection] =
    useState<HubSectionId | null>(null);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [quickAddOpen, setQuickAddOpen] = useState(false);
  const [quickAddMode, setQuickAddMode] = useState<QuickAddMode>('menu');
  const [scannerOpen, setScannerOpen] = useState(false);
  const [scannerTab, setScannerTab] = useState<ScannerTab>('barcode');
  const [voiceAssistantOpen, setVoiceAssistantOpen] = useState(false);
  const [liveToastNotification, setLiveToastNotification] =
    useState<AppNotification | null>(null);
  const seenNotificationIdsRef = useRef<Set<string> | null>(null);

  // Demo Mode interactive local state
  const [demoPartners, setDemoPartners] = useState<UserProfile[]>(MOCK_PARTNERS);
  const [demoShoppingItems, setDemoShoppingItems] = useState<ShoppingItem[]>(MOCK_SHOPPING_ITEMS);
  const [demoNotifications, setDemoNotifications] = useState<AppNotification[]>(MOCK_NOTIFICATIONS);
  const [demoPetCare, setDemoPetCare] = useState<PetCare>(INITIAL_DEMO_PET_CARE);
  const [demoScheduleEvents, setDemoScheduleEvents] =
    useState<ScheduleEvent[]>(MOCK_SCHEDULE_EVENTS);
  const [demoPinnedNote, setDemoPinnedNote] = useState<{
    text: string;
    by?: string;
    at?: string;
  }>({
    text: 'Obiad o 18, klucz zapasowy w skrzynce',
    by: 'Maja',
    at: '12:30',
  });

  // Secondary modules (local state until wired to Firestore in subsequent steps)
  const [demoWishlist, setDemoWishlist] = useState<WishlistItem[]>(MOCK_WISHLIST_ITEMS);
  const [demoFavoriteStores, setDemoFavoriteStores] = useState<string[]>(
    MOCK_FAVORITE_STORES.length > 0 ? MOCK_FAVORITE_STORES : DEFAULT_FAVORITE_STORES
  );
  const [demoComparisons, setDemoComparisons] = useState<ProductComparison[]>([]);
  const [demoPantryItems, setDemoPantryItems] = useState<PantryItem[]>(MOCK_PANTRY_ITEMS);
  const [demoChores, setDemoChores] = useState<Chore[]>(MOCK_CHORES);
  const [demoMonthlyMeters, setDemoMonthlyMeters] = useState<MonthlyMeterReading[]>(
    MOCK_MONTHLY_METER_READINGS
  );
  const [demoUtilityRates, setDemoUtilityRates] = useState<UtilityRates>(
    DEFAULT_UTILITY_RATES
  );
  const [demoAwayModeActive, setDemoAwayModeActive] = useState<boolean>(false);
  const [demoAwayChecklist, setDemoAwayChecklist] = useState<AwayChecklistItem[]>(
    () => buildDefaultAwayChecklist()
  );
  const [demoFamilyTrip, setDemoFamilyTrip] = useState<FamilyTripState>(() =>
    buildDefaultFamilyTrip('user-szymon', 'user-maja', true)
  );
  const [demoEmergencyInfo, setDemoEmergencyInfo] =
    useState<HouseholdEmergencyInfo>(DEFAULT_EMERGENCY_INFO);
  const [demoMoveInChecklist, setDemoMoveInChecklist] = useState<
    MoveInChecklistItem[]
  >(() => buildDefaultMoveInChecklist());
  const [demoMoveInEntries, setDemoMoveInEntries] =
    useState<MoveInIssueEntry[]>(DEMO_MOVEIN_ISSUES);
  const [demoWeeklyBudgetLimit, setDemoWeeklyBudgetLimit] = useState<number>(
    MOCK_HOUSEHOLD.weeklyBudgetLimit
  );
  const [demoExpenses, setDemoExpenses] = useState<Expense[]>(MOCK_EXPENSES);
  const [demoSavingsGoals, setDemoSavingsGoals] = useState<SavingsGoal[]>(() =>
    DEFAULT_SAVINGS_GOALS_SEED.map((seed, idx) => ({
      id: `demo-goal-${idx + 1}`,
      householdId: MOCK_HOUSEHOLD.id,
      ...seed,
    }))
  );
  const [demoVaultDocuments, setDemoVaultDocuments] =
    useState<VaultDocument[]>(MOCK_VAULT_DOCUMENTS);
  const [demoSharedNotes, setDemoSharedNotes] =
    useState<SharedNote[]>(DEMO_SHARED_NOTES);
  const [demoShiftTemplates, setDemoShiftTemplates] = useState<ShiftTemplate[]>(
    () => buildDefaultShiftTemplates('user-szymon')
  );
  const [demoTodos, setDemoTodos] = useState<SharedTodo[]>(MOCK_SHARED_TODOS);
  const [demoStudyExams, setDemoStudyExams] = useState<StudyExam[]>(() =>
    buildDemoStudyExams(MOCK_HOUSEHOLD.id)
  );
  const [demoGymLogs, setDemoGymLogs] = useState<GymLog[]>(() =>
    buildDemoGymLogs(MOCK_HOUSEHOLD.id)
  );
  const [demoGymTargets, setDemoGymTargets] = useState<Record<string, number>>({
    'user-szymon': 4,
    'user-maja': 3,
  });
  const [demoSupplements, setDemoSupplements] =
    useState<SupplementItem[]>(DEFAULT_SUPPLEMENTS);
  const [demoWeeklyBriefing, setDemoWeeklyBriefing] =
    useState<WeeklyBriefingCache | null>(null);

  const todayKey = getTodayDateKey();

  // Compute today's events cleanly for both Live Firestore and Demo Mode (including recurring uni classes!)
  const allScheduleEvents = demoMode ? demoScheduleEvents : liveScheduleEvents;
  const todayEvents = useMemo(() => {
    return getEventsForDate(allScheduleEvents, todayKey);
  }, [allScheduleEvents, todayKey]);

  // Detect brand-new incoming unread notifications while the app is open -> show in-app toast banner
  const observedNotifications = demoMode ? demoNotifications : liveNotifications;
  const observedUid = demoMode ? 'user-szymon' : user?.uid ?? '';

  useEffect(() => {
    if (!observedUid) return;
    if (seenNotificationIdsRef.current === null) {
      seenNotificationIdsRef.current = new Set(
        observedNotifications.map((n) => n.id)
      );
      return;
    }

    const newlyArrived = findNewlyArrivedUnreadNotification(
      observedNotifications,
      seenNotificationIdsRef.current,
      observedUid
    );

    observedNotifications.forEach((n) =>
      seenNotificationIdsRef.current?.add(n.id)
    );

    if (newlyArrived) {
      setLiveToastNotification(newlyArrived);
    }
  }, [observedNotifications, observedUid]);

  // Auto-dismiss live in-app notification toast after 5.5s
  useEffect(() => {
    if (!liveToastNotification) return;
    const timer = window.setTimeout(() => {
      setLiveToastNotification(null);
    }, 5500);
    return () => window.clearTimeout(timer);
  }, [liveToastNotification]);

  // Foreground FCM push listener -> surface as in-app toast
  useEffect(() => {
    if (demoMode || !user) return;
    let unsub: (() => void) | null = null;
    let cancelled = false;
    void subscribeForegroundPushMessages(({ title, body }) => {
      if (cancelled) return;
      setLiveToastNotification({
        id: `fcm-${Date.now()}`,
        householdId: household?.id ?? '',
        type: 'signal',
        title,
        body,
        createdAt: 'Przed chwilą',
        read: false,
        senderName: 'SyncLife',
      });
    }).then((fn) => {
      if (cancelled) fn();
      else unsub = fn;
    });
    return () => {
      cancelled = true;
      unsub?.();
    };
  }, [demoMode, user, household?.id]);

  // Gate: Require Google Sign-In + Household pairing (unless Demo Mode is active)
  if (!demoMode && (authLoading || !user || householdLoading || !household || !liveCurrentUser)) {
    return (
      <OnboardingPage
        user={user}
        authLoading={authLoading}
        signingIn={signingIn}
        authError={authError}
        householdLoading={householdLoading}
        firestoreError={firestoreError}
        onSignInWithGoogle={signInWithGoogle}
        onSignOut={signOutUser}
        onEnterDemoMode={enterDemoMode}
        onCreateHousehold={createHousehold}
        onJoinHousehold={joinHousehold}
      />
    );
  }

  // Unified data selectors for Live Firebase vs Demo Mode
  const activeHousehold = demoMode
    ? {
        ...MOCK_HOUSEHOLD,
        inviteCode: 'K7M9P2',
        pinnedNote: demoPinnedNote.text,
        pinnedNoteBy: demoPinnedNote.by,
        pinnedNoteAt: demoPinnedNote.at,
      }
    : household!;
  const partners = demoMode ? demoPartners : livePartners;
  const currentUserProfile = demoMode ? demoPartners[0] : liveCurrentUser!;
  const partnerProfile = demoMode ? demoPartners[1] ?? null : livePartner;
  const currentUserId = currentUserProfile.id;
  const shoppingItems = demoMode ? demoShoppingItems : liveShoppingItems;
  const pantryItems = demoMode ? demoPantryItems : livePantryItems;
  const chores = demoMode ? demoChores : liveChores;
  const choresLoaded = demoMode ? true : liveChoresLoaded;
  const monthlyMeters = demoMode ? demoMonthlyMeters : liveMonthlyMeters;
  const activeUtilityRates = demoMode
    ? demoUtilityRates
    : activeHousehold.utilityRates ?? DEFAULT_UTILITY_RATES;
  const activeAwayMode = demoMode
    ? demoAwayModeActive
    : activeHousehold.awayModeActive;
  const activeAwayChecklist = demoMode
    ? demoAwayChecklist
    : activeHousehold.awayChecklist && activeHousehold.awayChecklist.length > 0
      ? activeHousehold.awayChecklist
      : buildDefaultAwayChecklist();
  const activeFamilyTrip = demoMode
    ? demoFamilyTrip
    : activeHousehold.familyTrip ??
      buildDefaultFamilyTrip(currentUserId, partnerProfile?.id ?? null, false);
  const activeEmergencyInfo = demoMode
    ? demoEmergencyInfo
    : activeHousehold.emergencyInfo ?? DEFAULT_EMERGENCY_INFO;
  const activeMoveInChecklist = demoMode
    ? demoMoveInChecklist
    : activeHousehold.moveInChecklist && activeHousehold.moveInChecklist.length > 0
      ? activeHousehold.moveInChecklist
      : buildDefaultMoveInChecklist();
  const activeMoveInEntries = demoMode ? demoMoveInEntries : liveMoveInEntries;
  const activeExpenses = demoMode ? demoExpenses : liveExpenses;
  const activeWeeklyBudgetLimit = demoMode
    ? demoWeeklyBudgetLimit
    : activeHousehold.weeklyBudgetLimit;
  const activeSavingsGoals = demoMode ? demoSavingsGoals : liveSavingsGoals;
  const activeSavingsGoalsLoaded = demoMode ? true : liveSavingsGoalsLoaded;
  const activeVaultDocuments = demoMode ? demoVaultDocuments : liveVaultDocuments;
  const activeSharedNotes = demoMode ? demoSharedNotes : liveSharedNotes;
  const activeShiftTemplates = demoMode
    ? demoShiftTemplates
    : activeHousehold.shiftTemplates ?? [];
  const activeTodos = demoMode ? demoTodos : liveTodoItems;
  const activeStudyExams = demoMode ? demoStudyExams : liveStudyExams;
  const activeGymLogs = demoMode ? demoGymLogs : liveGymLogs;
  const activeGymTargets = demoMode
    ? demoGymTargets
    : activeHousehold.gymWeeklyTargets;
  const activeSupplements = demoMode
    ? demoSupplements
    : activeHousehold.supplements && activeHousehold.supplements.length > 0
      ? activeHousehold.supplements
      : DEFAULT_SUPPLEMENTS;
  const activeWeeklyBriefing = demoMode
    ? demoWeeklyBriefing
    : activeHousehold.weeklyBriefing ?? null;
  const wishlist = demoMode ? demoWishlist : liveWishlistItems;
  const comparisons = demoMode ? demoComparisons : liveComparisons;
  const activeFavoriteStores = demoMode
    ? demoFavoriteStores
    : activeHousehold.favoriteStores && activeHousehold.favoriteStores.length > 0
      ? activeHousehold.favoriteStores
      : DEFAULT_FAVORITE_STORES;
  const remainingWeeklyBudgetPln = calculateStudentWeeklyBudget(
    activeExpenses,
    activeWeeklyBudgetLimit
  ).remaining;
  const notifications = demoMode ? demoNotifications : liveNotifications;
  const activePetCare = demoMode
    ? demoPetCare
    : livePetCare ?? { ...INITIAL_DEMO_PET_CARE, petName: activeHousehold.petName };

  const unreadListForCurrentUser = notifications.filter((n) => {
    if (n.read) return false;
    if (demoMode) return true;
    if (n.recipientUid) return n.recipientUid === currentUserId;
    return n.senderUid !== currentUserId;
  });

  const unreadNotificationsCount = demoMode
    ? unreadListForCurrentUser.length
    : liveUnreadNotifications;

  const openQuickAddWithMode = (mode: QuickAddMode = 'menu') => {
    setQuickAddMode(mode);
    setQuickAddOpen(true);
  };

  const openScanner = (initial: ScannerTab = 'barcode') => {
    setScannerTab(initial);
    setScannerOpen(true);
  };

  const handleUpsertDirectPantry = async (items: DirectPantryInput[]): Promise<number> => {
    if (items.length === 0) return 0;

    if (demoMode) {
      setDemoPantryItems((prev) => {
        const next = [...prev];
        for (const item of items) {
          const cleanName = item.name.trim();
          if (!cleanName) continue;
          const idx = next.findIndex(
            (p) => p.name.toLowerCase() === cleanName.toLowerCase()
          );
          const stockLevel = item.stockLevel ?? 'duzo';
          const zone =
            item.zone ?? inferPantryZone(item.category ?? 'Inne', cleanName);

          if (idx >= 0) {
            next[idx] = {
              ...next[idx],
              quantity: Math.round((next[idx].quantity + item.quantityValue) * 100) / 100,
              zone,
              stockLevel,
              level: stockLevelToLegacyLevel(stockLevel),
              expiryDate:
                item.expiryDate !== undefined ? item.expiryDate : next[idx].expiryDate,
              updatedAt: 'Przed chwilą',
            };
          } else {
            next.unshift({
              id: `pan-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
              householdId: activeHousehold.id,
              name: cleanName,
              quantity: item.quantityValue,
              unit: item.unit,
              zone,
              stockLevel,
              level: stockLevelToLegacyLevel(stockLevel),
              expiryDate: item.expiryDate ?? null,
              updatedAt: 'Przed chwilą',
            });
          }
        }
        return next;
      });
      return items.length;
    }

    return liveUpsertDirectPantry(items);
  };

  const handleUpdatePantryItem = async (id: string, patch: PantryItemPatch) => {
    if (demoMode) {
      setDemoPantryItems((prev) =>
        prev.map((item) => {
          if (item.id !== id) return item;
          const nextStock = patch.stockLevel ?? item.stockLevel;
          return {
            ...item,
            ...patch,
            stockLevel: nextStock,
            level: stockLevelToLegacyLevel(nextStock),
            updatedAt: 'Przed chwilą',
          };
        })
      );
      return;
    }
    await liveUpdatePantryItem(id, patch);
  };

  const handleDeletePantryItem = async (id: string) => {
    if (demoMode) {
      setDemoPantryItems((prev) => prev.filter((item) => item.id !== id));
      return;
    }
    await liveDeletePantryItem(id);
  };

  const handleUpdateStatus = async (status: PartnerStatus) => {
    if (demoMode) {
      const time = formatCurrentTime();
      setDemoPartners((prev) =>
        prev.map((p) =>
          p.id === currentUserId ? { ...p, status, statusUpdatedAt: time } : p
        )
      );
      return;
    }
    await liveUpdateStatus(status);
  };

  const handleUpdateReturnHint = async (returnHint: string | null) => {
    if (demoMode) {
      const time = formatCurrentTime();
      setDemoPartners((prev) =>
        prev.map((p) =>
          p.id === currentUserId
            ? { ...p, returnHint, statusUpdatedAt: time }
            : p
        )
      );
      return;
    }
    await liveUpdateReturnHint(returnHint);
  };

  const handleSavePinnedNote = async (note: string) => {
    if (demoMode) {
      setDemoPinnedNote({
        text: note.trim().slice(0, 200),
        by: currentUserProfile.firstName,
        at: formatCurrentTime(),
      });
      return;
    }
    await liveUpdatePinnedNote(note);
  };

  const handleUpdateNickname = async (nickname: string) => {
    if (demoMode) {
      const trimmed = nickname.trim().slice(0, 40);
      setDemoPartners((prev) =>
        prev.map((p) =>
          p.id === currentUserId
            ? { ...p, firstName: trimmed, initials: computeInitials(trimmed) }
            : p
        )
      );
      return;
    }
    await liveUpdateNickname(nickname);
  };

  const handleTogglePetTask = async (key: PetCareTaskKey) => {
    if (demoMode) {
      const time = formatCurrentTime();
      let completedTaskLabel: string | null = null;

      setDemoPetCare((prev) => ({
        ...prev,
        dateKey: todayKey,
        tasks: prev.tasks.map((task) => {
          if (task.key !== key) return task;
          const nextCompleted = !task.completed;
          if (nextCompleted) completedTaskLabel = task.label;
          return {
            ...task,
            completed: nextCompleted,
            completedBy: nextCompleted ? currentUserProfile.firstName : undefined,
            completedAt: nextCompleted ? time : undefined,
          };
        }),
      }));

      if (completedTaskLabel) {
        const notif: AppNotification = {
          id: `notif-${Date.now()}`,
          householdId: activeHousehold.id,
          type: 'pet',
          title: `${demoPetCare.petName} · ${completedTaskLabel}`,
          body: `${currentUserProfile.firstName} odhaczył(a) „${completedTaskLabel}” o ${time}.`,
          createdAt: `Dzisiaj, ${time}`,
          read: false,
          senderName: currentUserProfile.firstName,
          senderUid: currentUserId,
          recipientUid: partnerProfile?.id ?? null,
          recipientName: partnerProfile?.firstName ?? 'Partner',
        };
        setDemoNotifications((prev) => [notif, ...prev]);
      }
      return;
    }

    await liveTogglePetTask(key);
  };

  const handleUpdatePetProfile = async (patch: {
    catName: string;
    weightKg: number;
  }) => {
    if (demoMode) {
      setDemoPetCare((prev) => ({
        ...prev,
        petName: patch.catName,
        weightKg: patch.weightKg,
      }));
      return;
    }
    await liveUpdatePetProfile(patch);
  };

  const handleUpdatePetSupplies = async (supplies: PetSupplyItem[]) => {
    if (demoMode) {
      setDemoPetCare((prev) => ({
        ...prev,
        supplies,
      }));
      return;
    }
    await liveUpdatePetSupplies(supplies);
  };

  const handleUpsertPetHealthRecord = async (record: PetHealthRecord) => {
    if (demoMode) {
      setDemoPetCare((prev) => {
        const exists = prev.healthRecords.some((r) => r.id === record.id);
        const nextRecords = exists
          ? prev.healthRecords.map((r) => (r.id === record.id ? record : r))
          : [record, ...prev.healthRecords];
        nextRecords.sort((a, b) => b.date.localeCompare(a.date));
        return {
          ...prev,
          healthRecords: nextRecords,
        };
      });
      return;
    }
    await liveUpsertPetHealthRecord(record);
  };

  const handleDeletePetHealthRecord = async (recordId: string) => {
    if (demoMode) {
      setDemoPetCare((prev) => ({
        ...prev,
        healthRecords: prev.healthRecords.filter((r) => r.id !== recordId),
      }));
      return;
    }
    await liveDeletePetHealthRecord(recordId);
  };

  const handleUpdatePetVetInfo = async (vetInfo: PetVetInfo) => {
    if (demoMode) {
      setDemoPetCare((prev) => ({
        ...prev,
        vetPhone: vetInfo.phone,
        vetInfo,
      }));
      return;
    }
    await liveUpdatePetVetInfo(vetInfo);
  };

  const handleAddEvent = async (payload: PlanAddEventPayload) => {
    const targetDate = payload.date || todayKey;
    const targetDow =
      typeof payload.dayOfWeek === 'number'
        ? payload.dayOfWeek
        : getDayOfWeekIndex(targetDate);

    if (demoMode) {
      const nextEvent: ScheduleEvent = {
        id: `ev-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        householdId: activeHousehold.id,
        dayIndex: targetDow,
        date: targetDate,
        title: payload.title,
        startTime: payload.startTime,
        endTime: payload.endTime,
        category: payload.category,
        ownerName: payload.isShared ? 'Razem' : currentUserProfile.firstName,
        ownerUid: payload.isShared ? 'shared' : currentUserId,
        location: payload.location,
        recurrence: payload.recurrence ?? 'brak',
        dayOfWeek: targetDow,
        privacyMode: payload.isShared ? 'details' : payload.privacyMode ?? 'details',
        shiftTemplateId: payload.shiftTemplateId ?? null,
      };
      setDemoScheduleEvents((prev) => [nextEvent, ...prev]);
      return;
    }

    await liveAddScheduleEvent({
      ...payload,
      date: targetDate,
      dayOfWeek: targetDow,
    });
  };

  const handleDeleteScheduleEvent = async (eventId: string) => {
    if (demoMode) {
      setDemoScheduleEvents((prev) => prev.filter((e) => e.id !== eventId));
      return;
    }
    await liveDeleteScheduleEvent(eventId);
  };

  const handleUpdateShiftTemplates = async (templates: ShiftTemplate[]) => {
    if (demoMode) {
      setDemoShiftTemplates(templates);
      return;
    }
    await liveUpdateShiftTemplates(templates);
  };

  const handleStampShiftEvents = async (params: {
    template: ShiftTemplate;
    datesToAdd: string[];
    eventIdsToRemove: string[];
  }) => {
    if (demoMode) {
      const removeSet = new Set(params.eventIdsToRemove);
      const addedEvents: ScheduleEvent[] = params.datesToAdd.map((dk, idx) => ({
        id: `shift-${Date.now()}-${idx}`,
        householdId: activeHousehold.id,
        dayIndex: getDayOfWeekIndex(dk),
        date: dk,
        title: params.template.label,
        startTime: params.template.startTime,
        endTime: params.template.endTime,
        category: 'Praca',
        ownerUid: currentUserId,
        ownerName: currentUserProfile.firstName,
        recurrence: 'brak',
        dayOfWeek: getDayOfWeekIndex(dk),
        privacyMode: 'details',
        shiftTemplateId: params.template.id,
      }));
      setDemoScheduleEvents((prev) => [
        ...addedEvents,
        ...prev.filter((e) => !removeSet.has(e.id)),
      ]);
      return;
    }
    await liveStampShiftEvents(params);
  };

  const handleAddShoppingItem = async (
    name: string,
    quantity: string,
    category: ShoppingCategory,
    options?: AddShoppingOptions
  ) => {
    if (demoMode) {
      const nextItem: ShoppingItem = {
        id: `shop-${Date.now()}`,
        householdId: activeHousehold.id,
        name,
        quantity,
        quantityValue: options?.quantityValue,
        unit: options?.unit,
        category,
        priority: options?.priority ?? 'Przy okazji',
        isFood: options?.isFood,
        storeHint: options?.storeHint,
        promoPrice:
          typeof options?.promoPrice === 'number' && options.promoPrice > 0
            ? options.promoPrice
            : undefined,
        checked: false,
        addedBy: currentUserProfile.firstName,
        addedByInitials: currentUserProfile.initials,
      };
      setDemoShoppingItems((prev) => [nextItem, ...prev]);
      return;
    }
    await liveAddShoppingItem(name, quantity, category, options);
  };

  const handleToggleShoppingItem = async (id: string) => {
    if (demoMode) {
      setDemoShoppingItems((prev) =>
        prev.map((item) => (item.id === id ? { ...item, checked: !item.checked } : item))
      );
      return;
    }
    await liveToggleShoppingItem(id);
  };

  const handleRemoveShoppingItem = async (id: string) => {
    if (demoMode) {
      setDemoShoppingItems((prev) => prev.filter((item) => item.id !== id));
      return;
    }
    await liveRemoveShoppingItem(id);
  };

  const handleFinishShopping = async (
    boughtItems: ShoppingItem[],
    foodDraftsToSync: PulseForgeQuickProductDraft[],
    missingItems: ShoppingItem[],
    receiptAmountPln?: number | null
  ): Promise<FinishShoppingResult> => {
    if (demoMode) {
      const boughtIds = new Set(boughtItems.map((i) => i.id));
      setDemoShoppingItems((prev) => prev.filter((i) => !boughtIds.has(i.id)));

      // Update local demo pantry with bought food items
      if (foodDraftsToSync.length > 0) {
        setDemoPantryItems((prev) => {
          const next = [...prev];
          for (const draft of foodDraftsToSync) {
            const idx = next.findIndex(
              (p) => p.name.toLowerCase() === draft.name.toLowerCase()
            );
            if (idx >= 0) {
              next[idx] = {
                ...next[idx],
                quantity: next[idx].quantity + 1,
                stockLevel: 'duzo',
                level: 'dużo',
                updatedAt: 'Przed chwilą',
              };
            } else {
              next.unshift({
                id: `pan-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                householdId: activeHousehold.id,
                name: draft.name,
                quantity: 1,
                unit: 'opak.',
                zone: inferPantryZone('Nabiał i jajka', draft.name),
                stockLevel: 'duzo',
                level: 'dużo',
                expiryDate: null,
                updatedAt: 'Przed chwilą',
              });
            }
          }
          return next;
        });
      }

      const validAmount =
        typeof receiptAmountPln === 'number' &&
        Number.isFinite(receiptAmountPln) &&
        receiptAmountPln > 0
          ? Math.round(receiptAmountPln * 100) / 100
          : null;

      if (validAmount !== null) {
        handleAddExpense('Zakupy spożywcze', validAmount, 'Zakupy');
      }

      const missingNames = missingItems.map((i) => i.name);
      const report: AppNotification = {
        id: `notif-${Date.now()}`,
        householdId: activeHousehold.id,
        type: 'shopping_report',
        title:
          missingItems.length > 0
            ? `Raport z zakupów · Nie kupiono (${missingItems.length})`
            : 'Raport z zakupów · Wszystko kupione!',
        body:
          missingItems.length > 0
            ? `Kupiono ${boughtItems.length} produktów. NIE KUPIONO (${missingItems.length}): ${missingNames.join(', ')}`
            : `${currentUserProfile.firstName} kupił(a) wszystkie ${boughtItems.length} produktów z listy!`,
        missingItems: missingNames.length > 0 ? missingNames : undefined,
        missingItemIds: missingItems.length > 0 ? missingItems.map((i) => i.id) : undefined,
        createdAt: `Dzisiaj, ${formatCurrentTime()}`,
        read: false,
        senderName: currentUserProfile.firstName,
        senderUid: currentUserId,
        recipientUid: partnerProfile?.id ?? null,
        recipientName: partnerProfile?.firstName ?? 'Partner',
        boughtCount: boughtItems.length,
        syncedToPulseForgeCount: foodDraftsToSync.length,
      };
      setDemoNotifications((prev) => [report, ...prev]);

      return {
        removedBoughtCount: boughtItems.length,
        syncedPantryCount: foodDraftsToSync.length,
        syncedPulseForgeIds: foodDraftsToSync.map((_, i) => `demo_cqp_${i}`),
        loggedExpenseAmount: validAmount,
        pulseForgeWarning:
          foodDraftsToSync.length > 0
            ? 'Tryb Demo — zaloguj się przez Google, aby zapisywać produkty bezpośrednio w bazie PulseForge.'
            : null,
        notificationCreated: true,
        missingCount: missingItems.length,
      };
    }

    return liveFinishShopping(
      boughtItems,
      foodDraftsToSync,
      missingItems,
      receiptAmountPln
    );
  };

  const handleClaimMissingItems = async (notification: AppNotification) => {
    if (demoMode) {
      const targetIds = new Set(notification.missingItemIds ?? []);
      const normalizedNames = new Set(
        (notification.missingItems ?? []).map((n) =>
          n.replace(/\s*\([^)]*\)\s*$/, '').trim().toLowerCase()
        )
      );

      setDemoShoppingItems((prev) =>
        prev.map((item) => {
          const matchesId = targetIds.size > 0 && targetIds.has(item.id);
          const matchesName =
            targetIds.size === 0 &&
            !item.checked &&
            normalizedNames.has(item.name.trim().toLowerCase());
          if (!matchesId && !matchesName) return item;
          return {
            ...item,
            assignedToUid: currentUserId,
            assignedToName: currentUserProfile.firstName,
          };
        })
      );
      setDemoNotifications((prev) =>
        prev.map((n) => (n.id === notification.id ? { ...n, read: true } : n))
      );
      return;
    }

    await liveClaimMissingItems(notification);
  };

  const handleSendSignal = async (signal: QuickSignal) => {
    if (demoMode) {
      const nextNotification: AppNotification = {
        id: `notif-${Date.now()}`,
        householdId: activeHousehold.id,
        type: 'signal',
        title: `Szybki sygnał · ${signal.label}`,
        body: `${currentUserProfile.firstName}: „${signal.message}”`,
        createdAt: `Dzisiaj, ${formatCurrentTime()}`,
        read: false,
        senderName: currentUserProfile.firstName,
        senderUid: currentUserId,
        recipientUid: partnerProfile?.id ?? null,
        recipientName: partnerProfile?.firstName ?? 'Partner',
      };
      setDemoNotifications((prev) => [nextNotification, ...prev]);
      return;
    }
    await liveSendSignal(signal);
  };

  const handleMarkNotificationRead = async (id: string) => {
    if (demoMode) {
      setDemoNotifications((prev) =>
        prev.map((n) => (n.id === id ? { ...n, read: true } : n))
      );
      return;
    }
    await liveMarkNotificationRead(id);
  };

  const handleMarkAllNotificationsRead = async () => {
    if (demoMode) {
      setDemoNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
      return;
    }
    await liveMarkAllNotificationsRead();
  };

  const handleQuickReplyPing = async (
    incomingNotification: AppNotification,
    replyText: string
  ) => {
    await handleSendSignal({
      id: `reply-${Date.now()}`,
      label: `Odpowiedź · ${replyText}`,
      message: replyText,
    });
    await handleMarkNotificationRead(incomingNotification.id);
  };

  const handleAddWishlistItem = async (payload: NewWishlistItemPayload) => {
    if (demoMode) {
      const next: WishlistItem = {
        id: `wish-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        householdId: activeHousehold.id,
        name: payload.name,
        room: payload.room,
        estimatedPrice: payload.estimatedPrice,
        links: payload.links ?? [],
        priority: payload.priority,
        status: payload.status ?? 'Do kupienia',
        notes: payload.notes ?? '',
        addedByUid: currentUserId,
        addedByName: currentUserProfile.firstName,
      };
      setDemoWishlist((prev) => [next, ...prev]);
      return;
    }
    await liveAddWishlistItem(payload);
  };

  const handleUpdateWishlistItem = async (id: string, patch: WishlistItemPatch) => {
    if (demoMode) {
      setDemoWishlist((prev) =>
        prev.map((item) => (item.id === id ? { ...item, ...patch } : item))
      );
      return;
    }
    await liveUpdateWishlistItem(id, patch);
  };

  const handleDeleteWishlistItem = async (id: string) => {
    if (demoMode) {
      setDemoWishlist((prev) => prev.filter((item) => item.id !== id));
      return;
    }
    await liveDeleteWishlistItem(id);
  };

  const handleUpdateFavoriteStores = async (stores: string[]) => {
    if (demoMode) {
      setDemoFavoriteStores(stores);
      return;
    }
    await liveUpdateFavoriteStores(stores);
  };

  const handleUpsertPromoDeal = async (
    deal: PromoDealUpsertPayload
  ): Promise<'updated' | 'added'> => {
    if (demoMode) {
      const normalized = deal.productName.trim().toLowerCase();
      const existing = demoShoppingItems.find(
        (i) => !i.checked && i.name.trim().toLowerCase() === normalized
      );
      if (existing) {
        setDemoShoppingItems((prev) =>
          prev.map((item) =>
            item.id === existing.id
              ? {
                  ...item,
                  storeHint: deal.storeName,
                  promoPrice: deal.promoPricePln ?? item.promoPrice,
                }
              : item
          )
        );
        return 'updated';
      }

      const nextItem: ShoppingItem = {
        id: `shop-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        householdId: activeHousehold.id,
        name: deal.productName.trim(),
        quantity: formatShoppingQuantity(deal.quantityValue, deal.unit),
        quantityValue: deal.quantityValue,
        unit: deal.unit,
        category: deal.category,
        priority: 'Przy okazji',
        isFood: deal.isFood,
        storeHint: deal.storeName,
        promoPrice: deal.promoPricePln ?? undefined,
        checked: false,
        addedBy: currentUserProfile.firstName,
        addedByInitials: currentUserProfile.initials,
      };
      setDemoShoppingItems((prev) => [nextItem, ...prev]);
      return 'added';
    }

    return liveUpsertPromoDeal(deal);
  };

  const handleSaveComparison = async (payload: SaveComparisonPayload) => {
    if (demoMode) {
      const next: ProductComparison = {
        id: `cmp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        householdId: activeHousehold.id,
        queryTitle: payload.queryTitle,
        criteriaNote: payload.criteriaNote,
        room: payload.room,
        verdict: payload.verdict,
        options: payload.options,
        sources: payload.sources,
        createdByUid: currentUserId,
        createdByName: currentUserProfile.firstName,
        createdAt: `Dzisiaj, ${formatCurrentTime()}`,
      };
      setDemoComparisons((prev) => [next, ...prev]);
      return;
    }
    await liveSaveComparison(payload);
  };

  const handleDeleteComparison = async (id: string) => {
    if (demoMode) {
      setDemoComparisons((prev) => prev.filter((c) => c.id !== id));
      return;
    }
    await liveDeleteComparison(id);
  };

  const handleCompleteChore = async (id: string) => {
    if (demoMode) {
      setDemoChores((prev) =>
        prev.map((c) => {
          if (c.id !== id) return c;
          const nextDueDate = calculateNextDueDateKey(c.frequencyDays, todayKey);
          const nextAssigneeUid = resolveNextChoreAssigneeUid({
            rotationMode: c.rotationMode,
            currentAssignedUid: c.assignedToUid,
            completedByUid: currentUserId,
            partnerUid: partnerProfile?.id ?? null,
          });
          const nextAssigneeName =
            nextAssigneeUid === null
              ? 'Ktokolwiek'
              : nextAssigneeUid === currentUserId
                ? currentUserProfile.firstName
                : partnerProfile?.firstName ?? c.assignedToName;
          return {
            ...c,
            assignedToUid: nextAssigneeUid,
            assignedToName: nextAssigneeName,
            nextDueDate,
            completed: true,
            lastDoneAt: 'Przed chwilą',
            lastCompletedAt: 'Przed chwilą',
            lastCompletedByUid: currentUserId,
            lastCompletedByName: currentUserProfile.firstName,
            completionHistory: [
              ...(c.completionHistory ?? []),
              {
                byUid: currentUserId,
                byName: currentUserProfile.firstName,
                points: c.effortPoints,
                dateKey: todayKey,
              },
            ].slice(-30),
          };
        })
      );
      return;
    }
    await liveCompleteChore(id);
  };

  const handleAddChore = async (payload: NewChorePayload) => {
    if (demoMode) {
      const assignedName =
        payload.assignedToUid === null
          ? 'Ktokolwiek'
          : payload.assignedToUid === currentUserId
            ? currentUserProfile.firstName
            : partnerProfile?.firstName ?? 'Partner';
      const next: Chore = {
        id: `ch-${Date.now()}`,
        householdId: activeHousehold.id,
        title: payload.title,
        room: payload.room,
        frequency: formatFrequencyDaysLabel(payload.frequencyDays),
        frequencyDays: payload.frequencyDays,
        effortPoints: payload.effortPoints,
        rotationMode: payload.rotationMode,
        assignedToUid: payload.assignedToUid,
        assignedToName: assignedName,
        nextDueDate: todayKey,
        completed: false,
        completionHistory: [],
      };
      setDemoChores((prev) => [next, ...prev]);
      return;
    }
    await liveAddChore(payload);
  };

  const handleDeleteChore = async (id: string) => {
    if (demoMode) {
      setDemoChores((prev) => prev.filter((c) => c.id !== id));
      return;
    }
    await liveDeleteChore(id);
  };

  const handleSeedDefaultChores = async () => {
    if (demoMode) {
      setDemoChores(
        DEFAULT_CHORE_SEEDS.map((seed, idx) => {
          const isMe = idx % 2 === 0;
          return {
            id: `ch-seed-${idx + 1}`,
            householdId: activeHousehold.id,
            title: seed.title,
            room: seed.room,
            frequency: formatFrequencyDaysLabel(seed.frequencyDays),
            frequencyDays: seed.frequencyDays,
            effortPoints: seed.effortPoints,
            rotationMode: seed.rotationMode,
            assignedToUid: isMe ? currentUserId : partnerProfile?.id ?? currentUserId,
            assignedToName: isMe
              ? currentUserProfile.firstName
              : partnerProfile?.firstName ?? currentUserProfile.firstName,
            nextDueDate: todayKey,
            completed: false,
            completionHistory: [],
          };
        })
      );
      return;
    }
    await liveSeedDefaultChores();
  };

  const handleTakeoverChore = async (choreId: string) => {
    if (demoMode) {
      const target = demoChores.find((c) => c.id === choreId);
      if (!target) return;
      setDemoChores((prev) =>
        prev.map((c) =>
          c.id === choreId
            ? {
                ...c,
                assignedToUid: currentUserId,
                assignedToName: currentUserProfile.firstName,
                completionHistory: [
                  ...(c.completionHistory ?? []),
                  {
                    byUid: currentUserId,
                    byName: currentUserProfile.firstName,
                    points: 5,
                    dateKey: todayKey,
                  },
                ].slice(-30),
              }
            : c
        )
      );
      setDemoNotifications((prev) => [
        {
          id: `notif-${Date.now()}`,
          householdId: activeHousehold.id,
          type: 'signal',
          title: `Bilans dnia · ${currentUserProfile.firstName} przejął(a) zadanie`,
          body: `${currentUserProfile.firstName} przejął(a) dziś za Ciebie „${target.title}” (+5 pkt). Odpocznij!`,
          createdAt: `Dzisiaj, ${formatCurrentTime()}`,
          read: false,
          senderName: currentUserProfile.firstName,
          senderUid: currentUserId,
          recipientUid: partnerProfile?.id ?? null,
          recipientName: partnerProfile?.firstName ?? 'Partner',
        },
        ...prev,
      ]);
      return;
    }
    await liveTakeoverChore(choreId);
  };

  const handleSaveMonthlyMeter = async (payload: SaveMonthlyMeterPayload) => {
    if (demoMode) {
      const next: MonthlyMeterReading = {
        id: payload.month,
        householdId: activeHousehold.id,
        month: payload.month,
        electricityKwh: payload.electricityKwh,
        coldWaterM3: payload.coldWaterM3,
        hotWaterM3: payload.hotWaterM3,
        heatingGj: payload.heatingGj,
        photoUrl: payload.photoUrl,
        recordedByUid: currentUserId,
        recordedByName: currentUserProfile.firstName,
        recordedAt: new Date().toLocaleDateString('pl-PL'),
      };
      setDemoMonthlyMeters((prev) => {
        const filtered = prev.filter((r) => r.month !== payload.month);
        return [next, ...filtered].sort((a, b) => b.month.localeCompare(a.month));
      });
      return;
    }
    await liveSaveMonthlyMeter(payload);
  };

  const handleDeleteMonthlyMeter = async (monthId: string) => {
    if (demoMode) {
      setDemoMonthlyMeters((prev) => prev.filter((r) => r.id !== monthId));
      return;
    }
    await liveDeleteMonthlyMeter(monthId);
  };

  const handleUploadMeterPhoto = async (month: string, file: File): Promise<string> => {
    if (demoMode) {
      const compressed = await compressImageForVision(file, 1280, 0.78);
      return compressed.previewDataUrl;
    }
    return liveUploadMeterPhoto(month, file);
  };

  const handleUpdateUtilityRates = async (rates: UtilityRates) => {
    if (demoMode) {
      setDemoUtilityRates(rates);
      return;
    }
    await liveUpdateUtilityRates(rates);
  };

  const handleUpdateAwayState = async (payload: {
    awayModeActive?: boolean;
    awayChecklist?: AwayChecklistItem[];
  }) => {
    if (demoMode) {
      if (typeof payload.awayModeActive === 'boolean') {
        setDemoAwayModeActive(payload.awayModeActive);
      }
      if (payload.awayChecklist) {
        setDemoAwayChecklist(payload.awayChecklist);
      }
      return;
    }
    await liveUpdateAwayState(payload);
  };

  const handleConfirmSafeDeparture = async (checklist: AwayChecklistItem[]) => {
    if (demoMode) {
      setDemoAwayModeActive(true);
      setDemoAwayChecklist(checklist);
      setDemoNotifications((prev) => [
        {
          id: `notif-${Date.now()}`,
          householdId: activeHousehold.id,
          type: 'away_mode',
          title: 'Mieszkanie bezpiecznie zamknięte!',
          body: `${currentUserProfile.firstName} potwierdził(a) wszystkie ${checklist.length} punktów checklisty wyjazdowej. Udanej podróży!`,
          createdAt: `Dzisiaj, ${formatCurrentTime()}`,
          read: false,
          senderName: currentUserProfile.firstName,
          senderUid: currentUserId,
          recipientUid: partnerProfile?.id ?? null,
          recipientName: partnerProfile?.firstName ?? 'Partner',
        },
        ...prev,
      ]);
      return;
    }
    await liveConfirmSafeDeparture(checklist);
  };

  const handleUpdateFamilyTrip = async (trip: FamilyTripState) => {
    if (demoMode) {
      setDemoFamilyTrip(trip);
      return;
    }
    await liveUpdateFamilyTrip(trip);
  };

  const handleUpdateEmergencyInfo = async (info: HouseholdEmergencyInfo) => {
    if (demoMode) {
      setDemoEmergencyInfo(info);
      return;
    }
    await liveUpdateEmergencyInfo(info);
  };

  const handleUpdateMoveInChecklist = async (
    checklist: MoveInChecklistItem[]
  ) => {
    if (demoMode) {
      setDemoMoveInChecklist(checklist);
      return;
    }
    await liveUpdateMoveInChecklist(checklist);
  };

  const handleAddMoveInEntry = async (payload: AddMoveInEntryPayload) => {
    if (demoMode) {
      const now = new Date();
      const recordedAt = `${now.toLocaleDateString('pl-PL')}, ${formatCurrentTime()}`;
      const next: MoveInIssueEntry = {
        id: `movein-${Date.now()}`,
        householdId: activeHousehold.id,
        room: payload.room,
        description: payload.description,
        photoUrl: payload.photoUrl,
        recordedDateKey: todayKey,
        recordedAt,
        recordedByUid: currentUserId,
        recordedByName: currentUserProfile.firstName,
      };
      setDemoMoveInEntries((prev) => [next, ...prev]);
      return;
    }
    await liveAddMoveInEntry(payload);
  };

  const handleDeleteMoveInEntry = async (entryId: string) => {
    if (demoMode) {
      setDemoMoveInEntries((prev) => prev.filter((e) => e.id !== entryId));
      return;
    }
    await liveDeleteMoveInEntry(entryId);
  };

  const handleUploadMoveInPhoto = async (file: File): Promise<string> => {
    if (demoMode) {
      const compressed = await compressImageForVision(file, 1440, 0.8);
      return compressed.previewDataUrl;
    }
    return liveUploadMoveInPhoto(file);
  };

  const handleToggleBillPaid = async (id: string) => {
    if (demoMode) {
      setDemoExpenses((prev) =>
        prev.map((exp) => (exp.id === id ? { ...exp, isPaid: !exp.isPaid } : exp))
      );
      return;
    }
    await liveToggleBillPaid(id);
  };

  const handleAddRichExpense = async (
    payload: AddHouseholdExpensePayload & { paidByUid?: string }
  ) => {
    const safeDateKey =
      payload.date && /^\d{4}-\d{2}-\d{2}$/.test(payload.date)
        ? payload.date
        : todayKey;
    const displayDate = new Date(`${safeDateKey}T12:00:00`).toLocaleDateString(
      'pl-PL',
      { day: '2-digit', month: '2-digit' }
    );

    if (demoMode) {
      const nextExpense: Expense = {
        id: `exp-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        householdId: activeHousehold.id,
        title: payload.title,
        amount: payload.amount,
        category: payload.category,
        paidById: payload.paidByUid ?? currentUserId,
        date: displayDate,
        dateKey: safeDateKey,
        split: payload.split ?? 'po_polowie',
        splitRatio: payload.splitRatio ?? 0.5,
        customPartnerSharePln: payload.customPartnerSharePln ?? null,
        settled: Boolean(payload.settled),
        isSettlement: Boolean(payload.isSettlement),
        isRecurringBill: Boolean(payload.isRecurringBill),
        isPaid: payload.isPaid ?? !payload.isRecurringBill,
        dueDay: payload.dueDay ?? undefined,
      };
      setDemoExpenses((prev) => [nextExpense, ...prev]);

      if (!payload.isRecurringBill && !payload.isSettlement) {
        setDemoNotifications((prev) => [
          {
            id: `notif-${Date.now()}`,
            householdId: activeHousehold.id,
            type: 'expense_added',
            title: `Nowy wydatek · ${payload.title}`,
            body: `${currentUserProfile.firstName} dodał(a) wydatek ${payload.amount.toLocaleString('pl-PL', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} zł (${payload.category}).`,
            createdAt: `Dzisiaj, ${formatCurrentTime()}`,
            read: false,
            senderName: currentUserProfile.firstName,
            senderUid: currentUserId,
            recipientUid: partnerProfile?.id ?? null,
            recipientName: partnerProfile?.firstName ?? 'Partner',
          },
          ...prev,
        ]);
      }
      return;
    }

    await liveAddHouseholdExpense(payload);
  };

  const handleAddExpense = async (
    title: string,
    amount: number,
    category: Expense['category'],
    date?: string
  ) => {
    await handleAddRichExpense({ title, amount, category, date });
  };

  const handleDeleteExpense = async (id: string) => {
    if (demoMode) {
      setDemoExpenses((prev) => prev.filter((e) => e.id !== id));
      return;
    }
    await liveDeleteExpense(id);
  };

  const handleSettleCouple = async (params: {
    creditorName: string;
    debtorName: string;
    amountPln: number;
  }) => {
    if (demoMode) {
      setDemoExpenses((prev) => [
        {
          id: `settle-${Date.now()}`,
          householdId: activeHousehold.id,
          title: `Wyrównanie: ${params.debtorName} → ${params.creditorName}`,
          amount: params.amountPln,
          category: 'Rozliczenie',
          paidById: currentUserId,
          date: new Date().toLocaleDateString('pl-PL', {
            day: '2-digit',
            month: '2-digit',
          }),
          dateKey: todayKey,
          split: 'po_polowie',
          splitRatio: 0,
          settled: true,
          isSettlement: true,
          isRecurringBill: false,
          isPaid: true,
        },
        ...prev.map((e) =>
          !e.settled && !e.isSettlement && (!e.isRecurringBill || e.isPaid)
            ? { ...e, settled: true }
            : e
        ),
      ]);
      return;
    }
    await liveSettleCoupleExpenses(params);
  };

  const handleUpdateWeeklyBudget = async (limitPln: number) => {
    if (demoMode) {
      setDemoWeeklyBudgetLimit(limitPln);
      return;
    }
    await liveUpdateWeeklyBudget(limitPln);
  };

  const handleSeedSavingsGoals = async () => {
    if (demoMode) {
      setDemoSavingsGoals(
        DEFAULT_SAVINGS_GOALS_SEED.map((seed, idx) => ({
          id: `demo-goal-${idx + 1}`,
          householdId: activeHousehold.id,
          ...seed,
        }))
      );
      return;
    }
    await liveSeedSavingsGoals();
  };

  const handleAddSavingsGoal = async (payload: {
    title: string;
    targetAmount: number;
    currentAmount?: number;
    syncWithWishlistUrgent?: boolean;
  }) => {
    if (demoMode) {
      const next: SavingsGoal = {
        id: `goal-${Date.now()}`,
        householdId: activeHousehold.id,
        title: payload.title,
        targetAmount: payload.targetAmount,
        currentAmount: payload.currentAmount ?? 0,
        deadline: null,
        syncWithWishlistUrgent: Boolean(payload.syncWithWishlistUrgent),
      };
      setDemoSavingsGoals((prev) => [...prev, next]);
      return;
    }
    await liveAddSavingsGoal(payload);
  };

  const handleDepositSavingsGoal = async (goalId: string, deltaPln: number) => {
    if (demoMode) {
      setDemoSavingsGoals((prev) =>
        prev.map((g) =>
          g.id === goalId
            ? { ...g, currentAmount: Math.max(0, g.currentAmount + deltaPln) }
            : g
        )
      );
      return;
    }
    await liveDepositSavingsGoal(goalId, deltaPln);
  };

  const handleToggleSavingsGoalSync = async (goalId: string) => {
    if (demoMode) {
      setDemoSavingsGoals((prev) =>
        prev.map((g) =>
          g.id === goalId
            ? { ...g, syncWithWishlistUrgent: !g.syncWithWishlistUrgent }
            : g
        )
      );
      return;
    }
    await liveToggleSavingsGoalSync(goalId);
  };

  const handleDeleteSavingsGoal = async (goalId: string) => {
    if (demoMode) {
      setDemoSavingsGoals((prev) => prev.filter((g) => g.id !== goalId));
      return;
    }
    await liveDeleteSavingsGoal(goalId);
  };

  const handleUploadVaultFile = async (
    file: File
  ): Promise<UploadedVaultFileResult> => {
    if (demoMode) {
      const isPdf =
        file.type === 'application/pdf' ||
        file.name.toLowerCase().endsWith('.pdf');
      if (isPdf) {
        const blobUrl = URL.createObjectURL(file);
        return {
          storagePath: `households/${activeHousehold.id}/vault/demo_${Date.now()}.pdf`,
          fileUrl: blobUrl,
          fileName: file.name,
          fileSizeLabel: formatFileSizeLabel(file.size, 'application/pdf'),
          mimeType: 'application/pdf',
        };
      }
      const compressed = await compressImageForVision(file, 1400, 0.82);
      const dataUrl = `data:${compressed.mimeType};base64,${compressed.base64Data}`;
      return {
        storagePath: `households/${activeHousehold.id}/vault/demo_${Date.now()}.jpg`,
        fileUrl: dataUrl,
        fileName: file.name,
        fileSizeLabel: formatFileSizeLabel(
          Math.round((compressed.base64Data.length * 3) / 4),
          'image/jpeg'
        ),
        mimeType: 'image/jpeg',
      };
    }
    return liveUploadVaultFile(file);
  };

  const handleAddVaultDocument = async (payload: AddVaultDocumentPayload) => {
    if (demoMode) {
      const next: VaultDocument = {
        id: `doc-${Date.now()}`,
        householdId: activeHousehold.id,
        title: payload.title,
        category: payload.category,
        issuer: payload.issuer ?? '',
        expiresAt: payload.expiresAt ?? null,
        storagePath: payload.storagePath ?? null,
        fileUrl: payload.fileUrl ?? null,
        fileName: payload.fileName ?? null,
        mimeType: payload.mimeType ?? null,
        fileSizeLabel: payload.fileSizeLabel ?? 'Wpis tekstowy',
        notes: payload.notes ?? '',
        uploadedByUid: currentUserId,
        createdAt: `Dzisiaj, ${formatCurrentTime()}`,
      };
      setDemoVaultDocuments((prev) => [next, ...prev]);
      return;
    }
    await liveAddVaultDocument(payload);
  };

  const handleDeleteVaultDocument = async (docId: string) => {
    if (demoMode) {
      setDemoVaultDocuments((prev) => prev.filter((d) => d.id !== docId));
      return;
    }
    await liveDeleteVaultDocument(docId);
  };

  const handleAddSharedNote = async (payload: SaveSharedNotePayload) => {
    if (demoMode) {
      const next: SharedNote = {
        id: `note-${Date.now()}`,
        householdId: activeHousehold.id,
        title: payload.title,
        category: payload.category,
        content: payload.content,
        checklist: payload.checklist,
        isPinned: payload.isPinned,
        authorUid: currentUserId,
        authorName: currentUserProfile.firstName,
        updatedAt: `Dzisiaj, ${formatCurrentTime()}`,
      };
      setDemoSharedNotes((prev) => [next, ...prev]);
      return;
    }
    await liveAddSharedNote(payload);
  };

  const handleUpdateSharedNote = async (
    noteId: string,
    patch: Partial<SaveSharedNotePayload>
  ) => {
    if (demoMode) {
      setDemoSharedNotes((prev) =>
        prev.map((n) =>
          n.id === noteId
            ? { ...n, ...patch, updatedAt: `Dzisiaj, ${formatCurrentTime()}` }
            : n
        )
      );
      return;
    }
    await liveUpdateSharedNote(noteId, patch);
  };

  const handleDeleteSharedNote = async (noteId: string) => {
    if (demoMode) {
      setDemoSharedNotes((prev) => prev.filter((n) => n.id !== noteId));
      return;
    }
    await liveDeleteSharedNote(noteId);
  };

  const handleToggleTodo = async (id: string) => {
    if (demoMode) {
      setDemoTodos((prev) =>
        prev.map((t) => (t.id === id ? { ...t, completed: !t.completed } : t))
      );
      return;
    }
    await liveToggleTodoItem(id);
  };

  const handleAddTodo = async (payload: AddTodoItemPayload) => {
    if (demoMode) {
      const assignedPartner = payload.assignedToUid
        ? partners.find((p) => p.id === payload.assignedToUid)
        : null;
      const nextTodo: SharedTodo = {
        id: `td-${Date.now()}`,
        householdId: activeHousehold.id,
        title: payload.title,
        completed: false,
        assigneeName:
          payload.scope === 'private'
            ? 'Tylko moje'
            : assignedPartner?.firstName ?? 'Wspólne',
        assignedToUid:
          payload.scope === 'private'
            ? currentUserId
            : payload.assignedToUid ?? null,
        dueDate: payload.dueDate ?? null,
        scope: payload.scope,
        createdByUid: currentUserId,
      };
      setDemoTodos((prev) => [nextTodo, ...prev]);
      return;
    }
    await liveAddTodoItem(payload);
  };

  const handleDeleteTodo = async (id: string) => {
    if (demoMode) {
      setDemoTodos((prev) => prev.filter((t) => t.id !== id));
      return;
    }
    await liveDeleteTodoItem(id);
  };

  const handleAddStudyExam = async (payload: AddStudyExamPayload) => {
    if (demoMode) {
      const owner = partners.find((p) => p.id === payload.ownerUid);
      const next: StudyExam = {
        id: `exam-${Date.now()}`,
        householdId: activeHousehold.id,
        ownerUid: payload.ownerUid,
        ownerName: owner?.firstName || currentUserProfile.firstName,
        subject: payload.subject,
        examType: payload.examType,
        date: payload.date,
        notes: payload.notes ?? '',
        stressLevel: payload.stressLevel,
        passed: false,
      };
      setDemoStudyExams((prev) => [next, ...prev]);
      return;
    }
    await liveAddStudyExam(payload);
  };

  const handleToggleStudyExamPassed = async (examId: string) => {
    if (demoMode) {
      setDemoStudyExams((prev) =>
        prev.map((ex) =>
          ex.id === examId ? { ...ex, passed: !ex.passed } : ex
        )
      );
      return;
    }
    await liveToggleStudyExamPassed(examId);
  };

  const handleDeleteStudyExam = async (examId: string) => {
    if (demoMode) {
      setDemoStudyExams((prev) => prev.filter((ex) => ex.id !== examId));
      return;
    }
    await liveDeleteStudyExam(examId);
  };

  const handleLogGymWorkout = async (payload: {
    tag: GymWorkoutTag;
    addCalendarBlock: boolean;
  }) => {
    if (demoMode) {
      const nextLog: GymLog = {
        id: `gym-${Date.now()}`,
        householdId: activeHousehold.id,
        ownerUid: currentUserId,
        ownerName: currentUserProfile.firstName,
        date: todayKey,
        workoutName: `Trening — ${payload.tag}`,
        tag: payload.tag,
        durationMinutes: 60,
        notes: '',
      };
      setDemoGymLogs((prev) => [nextLog, ...prev]);
    } else {
      await liveAddGymLog({ tag: payload.tag, date: todayKey, durationMinutes: 60 });
    }

    if (payload.addCalendarBlock) {
      const now = new Date();
      const startH = Math.max(6, Math.min(22, now.getHours()));
      const endH = Math.min(23, startH + 1);
      const pad = (n: number) => String(n).padStart(2, '0');
      await handleAddEvent({
        title: `Siłownia (${payload.tag})`,
        category: 'Siłownia',
        date: todayKey,
        startTime: `${pad(startH)}:00`,
        endTime: `${pad(endH)}:00`,
        isShared: false,
      });
    }
  };

  const handleDeleteGymLog = async (logId: string) => {
    if (demoMode) {
      setDemoGymLogs((prev) => prev.filter((l) => l.id !== logId));
      return;
    }
    await liveDeleteGymLog(logId);
  };

  const handleUpdateMyGymTarget = async (target: number) => {
    if (demoMode) {
      setDemoGymTargets((prev) => ({ ...prev, [currentUserId]: target }));
      return;
    }
    await liveUpdateGymWeeklyTarget(target);
  };

  const handleSendSupplementToShopping = async (supplement: SupplementItem) => {
    await handleAddShoppingItem(supplement.name, '1 opak.', 'Inne', {
      quantityValue: 1,
      unit: 'opak.',
      priority: 'Pilne na dziś',
      isFood: false,
    });
    const nextSupplements = activeSupplements.map((s) =>
      s.id === supplement.id ? { ...s, lowStock: true } : s
    );
    if (demoMode) {
      setDemoSupplements(nextSupplements);
    } else {
      await liveUpdateSupplements(nextSupplements);
    }
  };

  // Concise live household snapshot for Step 18 AI Assistant Q&A and Weekly Briefing
  const householdAiSnapshot = buildHouseholdAiSnapshot({
    householdName: activeHousehold.name,
    partners,
    scheduleEvents: allScheduleEvents,
    expenses: activeExpenses,
    weeklyBudgetLimit: activeWeeklyBudgetLimit,
    petCare: activePetCare,
    pantryItems,
    chores,
    studyExams: activeStudyExams,
    wishlist,
    shoppingItems,
    todayKey,
  });

  const handleRefreshWeeklyBriefing = async () => {
    const generated = await generateWeeklyBriefingWithGemini(
      householdAiSnapshot,
      currentUserProfile.firstName
    );
    if (demoMode) {
      setDemoWeeklyBriefing(generated);
      return;
    }
    await liveUpdateWeeklyBriefing(generated);
  };

  const handleExecuteAssistantActions = async (
    actions: AssistantParsedAction[]
  ): Promise<number> => {
    const tasks = actions.map(async (action) => {
      switch (action.type) {
        case 'shopping_add':
          await handleAddShoppingItem(
            action.name,
            action.quantity || '1 szt.',
            action.category,
            { isFood: action.isFood }
          );
          break;
        case 'expense_add':
          await handleAddRichExpense({
            title: action.title,
            amount: action.amount,
            category: action.category,
            paidByUid: currentUserId,
          });
          break;
        case 'schedule_add':
          await handleAddEvent({
            title: action.title,
            category: action.category,
            date: action.date,
            startTime: action.startTime,
            endTime: action.endTime,
            isShared: action.isShared,
          });
          break;
        case 'pet_update': {
          const existingTask = activePetCare.tasks.find(
            (t) => t.key === action.taskKey
          );
          const alreadyMatches = Boolean(existingTask?.completed) === action.done;
          if (!alreadyMatches) {
            await handleTogglePetTask(action.taskKey);
          }
          break;
        }
        case 'chore_add':
          await handleAddChore({
            title: action.title,
            room: action.room,
            frequencyDays: action.frequencyDays,
            effortPoints: action.effortPoints,
            rotationMode: 'Na zmianę',
            assignedToUid: currentUserId,
          });
          break;
        case 'exam_add':
          await handleAddStudyExam({
            ownerUid: currentUserId,
            subject: action.subject,
            examType: action.examType,
            date: action.date,
            stressLevel: action.stressLevel,
            notes: action.notes,
          });
          break;
        case 'wishlist_add':
          await handleAddWishlistItem({
            name: action.name,
            room: action.room,
            estimatedPrice: action.estimatedPrice,
            priority: action.priority,
            status: 'Do kupienia',
          });
          break;
      }
    });

    await Promise.all(tasks);
    return actions.length;
  };

  return (
    <AppShell
      activeTab={activeTab}
      onSelectTab={setActiveTab}
      currentUserName={currentUserProfile.firstName}
      householdName={activeHousehold.name}
      petName={activePetCare.petName}
      partners={partners}
      unreadNotifications={unreadNotificationsCount}
      demoMode={demoMode}
      onOpenNotifications={() => setNotificationsOpen(true)}
      onOpenSettings={() => setSettingsOpen(true)}
      onOpenScanner={() => openScanner('barcode')}
    >
      {firestoreError && !demoMode && (
        <div
          role="alert"
          className="mb-4 flex items-start justify-between gap-3 rounded-2xl border border-rose-500/30 bg-rose-500/10 p-3.5 text-xs text-rose-200"
        >
          <div className="flex items-start gap-2.5">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
            <span>{firestoreError}</span>
          </div>
          <button
            type="button"
            onClick={clearFirestoreError}
            aria-label="Zamknij komunikat błędu"
            className="shrink-0 text-rose-300 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      <AnimatePresence mode="wait">
        <motion.div
          key={activeTab}
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -4 }}
          transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
        >
          {activeTab === 'today' && (
            <TodayPage
              partners={partners}
              currentUserId={currentUserId}
              onUpdateStatus={handleUpdateStatus}
              onUpdateReturnHint={handleUpdateReturnHint}
              petCare={activePetCare}
              onTogglePetTask={handleTogglePetTask}
              pantryItems={pantryItems}
              chores={chores}
              onTakeoverChore={handleTakeoverChore}
              todayEvents={todayEvents}
              studyExams={activeStudyExams}
              pinnedNote={activeHousehold.pinnedNote ?? ''}
              pinnedNoteBy={activeHousehold.pinnedNoteBy}
              pinnedNoteAt={activeHousehold.pinnedNoteAt}
              onSavePinnedNote={handleSavePinnedNote}
              unreadNotifications={unreadListForCurrentUser}
              onMarkNotificationRead={handleMarkNotificationRead}
              onClaimMissingItems={handleClaimMissingItems}
              onOpenNotifications={() => setNotificationsOpen(true)}
              onQuickAddShopItem={handleAddShoppingItem}
              onSendSignal={handleSendSignal}
              onNavigateShopping={() => setActiveTab('shopping')}
              onNavigateHomePet={() => {
                setHomePetInitialSection('syncpet');
                setActiveTab('home-pet');
              }}
              onNavigatePantry={() => {
                setHomePetInitialSection('pantry-ai');
                setActiveTab('home-pet');
              }}
              onNavigateChores={() => {
                setHomePetInitialSection('cleaning');
                setActiveTab('home-pet');
              }}
              onNavigatePlan={() => setActiveTab('plan')}
              onOpenQuickAdd={(mode) => openQuickAddWithMode(mode ?? 'menu')}
              weeklyBriefing={activeWeeklyBriefing}
              onRefreshWeeklyBriefing={handleRefreshWeeklyBriefing}
              onOpenVoiceAssistant={() => setVoiceAssistantOpen(true)}
            />
          )}

          {activeTab === 'shopping' && (
            <Suspense fallback={<ViewSkeleton label="Wczytywanie zakładki Zakupy..." />}>
              <ShoppingPage
                items={shoppingItems}
                partnerName={partnerProfile?.firstName ?? null}
                onToggleItem={handleToggleShoppingItem}
                onRemoveItem={handleRemoveShoppingItem}
                onAddItem={handleAddShoppingItem}
                onFinishShopping={handleFinishShopping}
                wishlist={wishlist}
                comparisons={comparisons}
                onAddWishlistItem={handleAddWishlistItem}
                onUpdateWishlistItem={handleUpdateWishlistItem}
                onDeleteWishlistItem={handleDeleteWishlistItem}
                onSaveComparison={handleSaveComparison}
                onDeleteComparison={handleDeleteComparison}
                onAddExpense={handleAddExpense}
                favoriteStores={activeFavoriteStores}
                onUpdateFavoriteStores={handleUpdateFavoriteStores}
                remainingWeeklyBudgetPln={remainingWeeklyBudgetPln}
                onAddPromoDealToList={handleUpsertPromoDeal}
                onOpenScanner={() => openScanner('barcode')}
              />
            </Suspense>
          )}

          {activeTab === 'home-pet' && (
            <Suspense fallback={<ViewSkeleton label="Wczytywanie zakładki Dom i Kot..." />}>
              <HomePetPage
              petCare={activePetCare}
              onTogglePetTask={handleTogglePetTask}
              onUpdatePetProfile={handleUpdatePetProfile}
              onUpdatePetSupplies={handleUpdatePetSupplies}
              onUpsertHealthRecord={handleUpsertPetHealthRecord}
              onDeleteHealthRecord={handleDeletePetHealthRecord}
              onUpdateVetInfo={handleUpdatePetVetInfo}
              onAddShoppingItem={handleAddShoppingItem}
              pantryItems={pantryItems}
              onAddPantryItem={(item) => handleUpsertDirectPantry([item])}
              onUpdatePantryItem={handleUpdatePantryItem}
              onDeletePantryItem={handleDeletePantryItem}
              onOpenBarcodeScanner={() => openScanner('barcode')}
              initialSection={homePetInitialSection}
              onConsumeInitialSection={() => setHomePetInitialSection(null)}
              chores={chores}
              choresLoaded={choresLoaded}
              partners={partners}
              currentUserId={currentUserId}
              onCompleteChore={handleCompleteChore}
              onAddChore={handleAddChore}
              onDeleteChore={handleDeleteChore}
              onSeedDefaultChores={handleSeedDefaultChores}
              monthlyMeters={monthlyMeters}
              utilityRates={activeUtilityRates}
              onSaveMonthlyMeter={handleSaveMonthlyMeter}
              onDeleteMonthlyMeter={handleDeleteMonthlyMeter}
              onUploadMeterPhoto={handleUploadMeterPhoto}
              onUpdateUtilityRates={handleUpdateUtilityRates}
              awayModeActive={activeAwayMode}
              awayChecklist={activeAwayChecklist}
              onUpdateAwayState={handleUpdateAwayState}
              onConfirmSafeDeparture={handleConfirmSafeDeparture}
              familyTrip={activeFamilyTrip}
              onUpdateFamilyTrip={handleUpdateFamilyTrip}
              onUpsertPantryItems={handleUpsertDirectPantry}
              emergencyInfo={activeEmergencyInfo}
              onUpdateEmergencyInfo={handleUpdateEmergencyInfo}
              moveInChecklist={activeMoveInChecklist}
              onUpdateMoveInChecklist={handleUpdateMoveInChecklist}
              moveInEntries={activeMoveInEntries}
              onAddMoveInEntry={handleAddMoveInEntry}
              onDeleteMoveInEntry={handleDeleteMoveInEntry}
              onUploadMoveInPhoto={handleUploadMoveInPhoto}
              onAddWishlistItem={handleAddWishlistItem}
              onNavigateShopping={() => setActiveTab('shopping')}
            />
            </Suspense>
          )}

          {activeTab === 'finance' && (
            <Suspense fallback={<ViewSkeleton label="Wczytywanie zakładki Finanse..." />}>
              <FinancePage
              expenses={activeExpenses}
              weeklyBudgetLimit={activeWeeklyBudgetLimit}
              onUpdateWeeklyBudget={handleUpdateWeeklyBudget}
              partners={partners}
              currentUserId={currentUserId}
              onToggleBillPaid={handleToggleBillPaid}
              onAddExpense={handleAddRichExpense}
              onDeleteExpense={handleDeleteExpense}
              onSettleCouple={handleSettleCouple}
              savingsGoals={activeSavingsGoals}
              savingsGoalsLoaded={activeSavingsGoalsLoaded}
              wishlist={wishlist}
              onSeedSavingsGoals={handleSeedSavingsGoals}
              onAddSavingsGoal={handleAddSavingsGoal}
              onDepositSavingsGoal={handleDepositSavingsGoal}
              onToggleSavingsGoalSync={handleToggleSavingsGoalSync}
              onDeleteSavingsGoal={handleDeleteSavingsGoal}
              documents={activeVaultDocuments}
              sharedNotes={activeSharedNotes}
              onUploadVaultFile={handleUploadVaultFile}
              onAddVaultDocument={handleAddVaultDocument}
              onDeleteVaultDocument={handleDeleteVaultDocument}
              onAddSharedNote={handleAddSharedNote}
              onUpdateSharedNote={handleUpdateSharedNote}
              onDeleteSharedNote={handleDeleteSharedNote}
            />
            </Suspense>
          )}

          {activeTab === 'plan' && (
            <Suspense fallback={<ViewSkeleton label="Wczytywanie zakładki Plan..." />}>
              <PlanPage
              events={allScheduleEvents}
              partners={partners}
              currentUserId={currentUserId}
              shiftTemplates={activeShiftTemplates}
              todos={activeTodos}
              onAddEvent={handleAddEvent}
              onDeleteEvent={handleDeleteScheduleEvent}
              onUpdateShiftTemplates={handleUpdateShiftTemplates}
              onStampShiftEvents={handleStampShiftEvents}
              onAddTodo={handleAddTodo}
              onToggleTodo={handleToggleTodo}
              onDeleteTodo={handleDeleteTodo}
              studyExams={activeStudyExams}
              onAddStudyExam={handleAddStudyExam}
              onToggleStudyExamPassed={handleToggleStudyExamPassed}
              onDeleteStudyExam={handleDeleteStudyExam}
              gymLogs={activeGymLogs}
              gymWeeklyTargets={activeGymTargets}
              supplements={activeSupplements}
              onLogGymWorkout={handleLogGymWorkout}
              onDeleteGymLog={handleDeleteGymLog}
              onUpdateMyGymTarget={handleUpdateMyGymTarget}
              onSendSupplementToShopping={handleSendSupplementToShopping}
            />
            </Suspense>
          )}
        </motion.div>
      </AnimatePresence>

      <NotificationsDrawer
        open={notificationsOpen}
        onClose={() => setNotificationsOpen(false)}
        notifications={notifications}
        currentUserId={currentUserId}
        onMarkAllRead={() => void handleMarkAllNotificationsRead()}
        onMarkRead={(id) => void handleMarkNotificationRead(id)}
        onClaimMissingItems={handleClaimMissingItems}
        onQuickReplyPing={handleQuickReplyPing}
        onNavigateFinance={() => setActiveTab('finance')}
      />

      <NotificationToastBanner
        notification={liveToastNotification}
        onDismiss={() => setLiveToastNotification(null)}
        onOpenDrawer={() => setNotificationsOpen(true)}
      />

      <SettingsModal
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        user={user}
        demoMode={demoMode}
        currentUserId={currentUserId}
        currentUserName={currentUserProfile.firstName}
        householdName={activeHousehold.name}
        inviteCode={activeHousehold.inviteCode}
        partners={partners}
        onUpdateNickname={handleUpdateNickname}
        onJoinHouseholdByCode={joinHousehold}
        onLeaveHousehold={leaveHousehold}
        onSignOut={signOutUser}
      />

      <QuickAddModal
        open={quickAddOpen}
        initialMode={quickAddMode}
        onClose={() => setQuickAddOpen(false)}
        onAddShopping={handleAddShoppingItem}
        onAddExpense={(t, a, c) => void handleAddExpense(t, a, c)}
        onAddEvent={handleAddEvent}
        onNavigateShopping={() => setActiveTab('shopping')}
        onOpenScanner={() => openScanner('barcode')}
        onOpenVoiceAssistant={() => setVoiceAssistantOpen(true)}
      />

      {voiceAssistantOpen && (
        <Suspense fallback={<ModalSkeletonFallback />}>
          <VoiceAssistantModal
            open={voiceAssistantOpen}
            onClose={() => setVoiceAssistantOpen(false)}
            snapshot={householdAiSnapshot}
            onExecuteActions={handleExecuteAssistantActions}
          />
        </Suspense>
      )}

      {scannerOpen && (
        <Suspense fallback={<ModalSkeletonFallback />}>
          <CameraScannerModal
            open={scannerOpen}
            initialTab={scannerTab}
            onClose={() => setScannerOpen(false)}
            onAddShoppingItem={handleAddShoppingItem}
            onUpsertPantryItems={handleUpsertDirectPantry}
            onAddExpense={handleAddExpense}
          />
        </Suspense>
      )}
    </AppShell>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <SyncLifeContent />
      </AuthProvider>
    </ThemeProvider>
  );
}

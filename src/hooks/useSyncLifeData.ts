import { useCallback, useEffect, useMemo, useState } from 'react';
import type { User } from 'firebase/auth';
import type {
  ApartmentRoom,
  AppNotification,
  AwayChecklistItem,
  Chore,
  ComparedProductOption,
  ComparisonGroundedSource,
  Expense,
  FamilyTripState,
  GymLog,
  GymWorkoutTag,
  Household,
  HouseholdEmergencyInfo,
  MonthlyMeterReading,
  MoveInChecklistItem,
  MoveInIssueEntry,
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
  ScheduleCategory,
  ScheduleEvent,
  SchedulePrivacyMode,
  ScheduleRecurrence,
  SharedNote,
  SharedTodo,
  ShiftTemplate,
  ShoppingCategory,
  ShoppingItem,
  ShoppingPriority,
  ShoppingUnit,
  StudyExam,
  SupplementItem,
  UserProfile,
  UtilityRates,
  VaultDocument,
  WeeklyBriefingCache,
  WishlistItem,
  WishlistPriority,
  WishlistStatus,
  WishlistStoreLink,
} from '../types/synclife';
import {
  addApartmentWishlistItem,
  addGymLog,
  addHouseholdChore,
  addHouseholdExpense,
  addMoveInIssueEntry,
  addSavingsGoal,
  addScheduleEvent,
  addSharedNote,
  addShoppingItem,
  addStudyExam,
  addTodoItem,
  addVaultDocument,
  buildDefaultPetCare,
  buildMemberFromAuthUser,
  claimMissingShoppingItems,
  completeHouseholdChore,
  confirmSafeDeparture,
  createHousehold,
  createHouseholdNotification,
  deleteApartmentWishlistItem,
  deleteGymLog,
  deleteHouseholdChore,
  deleteHouseholdExpense,
  deleteMonthlyMeterReading,
  deleteMoveInIssueEntry,
  deletePantryItemDoc,
  deletePetHealthRecord,
  deleteProductComparison,
  deleteSavingsGoal,
  deleteScheduleEvent,
  deleteSharedNote,
  deleteStudyExam,
  deleteTodoItem,
  deleteVaultDocument,
  depositToSavingsGoal,
  finishShoppingSession,
  joinHouseholdByCode,
  leaveHousehold,
  markNotificationRead,
  markNotificationsRead,
  removeShoppingItem,
  saveMonthlyMeterReading,
  saveProductComparison,
  seedDefaultHouseholdChores,
  seedDefaultSavingsGoals,
  settleCoupleExpenses,
  stampShiftEventsBatch,
  subscribeToApartmentWishlist,
  subscribeToChores,
  subscribeToExpenses,
  subscribeToGymLogs,
  subscribeToMonthlyMeterReadings,
  subscribeToMoveInEntries,
  subscribeToNotifications,
  subscribeToPantryItems,
  subscribeToPetCare,
  subscribeToProductComparisons,
  subscribeToSavingsGoals,
  subscribeToScheduleEvents,
  subscribeToSharedNotes,
  subscribeToShoppingItems,
  subscribeToStudyExams,
  subscribeToTodoItems,
  subscribeToUserHousehold,
  subscribeToVaultDocuments,
  takeoverPartnerChore,
  togglePetCareTask,
  toggleRecurringBillPaid,
  toggleSavingsGoalWishlistSync,
  toggleShoppingItem,
  toggleStudyExamPassed,
  toggleTodoItem,
  updateApartmentWishlistItem,
  updateHouseholdAwayState,
  updateHouseholdEmergencyInfo,
  updateHouseholdFamilyTrip,
  updateHouseholdFavoriteStores,
  updateHouseholdGymWeeklyTarget,
  updateHouseholdMoveInChecklist,
  updateHouseholdPinnedNote,
  updateHouseholdShiftTemplates,
  updateHouseholdSupplements,
  updateHouseholdUtilityRates,
  updateHouseholdWeeklyBriefing,
  updateHouseholdWeeklyBudget,
  updateMemberNickname,
  updateMemberReturnHint,
  updateMemberStatus,
  updatePantryItemDoc,
  updatePetProfile,
  updatePetSupplies,
  updatePetVetInfo,
  updateSharedNote,
  upsertDirectPantryItems,
  upsertPetHealthRecord,
  upsertPromoDealToShoppingList,
  uploadMeterPhotoToStorage,
  uploadMoveInPhotoToStorage,
  uploadVaultFileToStorage,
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
} from '../services/syncLifeFirestore';

export function useSyncLifeData(user: User | null) {
  const [household, setHousehold] = useState<Household | null>(null);
  const [householdLoading, setHouseholdLoading] = useState(false);
  const [shoppingItems, setShoppingItems] = useState<ShoppingItem[]>([]);
  const [pantryItems, setPantryItems] = useState<PantryItem[]>([]);
  const [chores, setChores] = useState<Chore[]>([]);
  const [choresLoaded, setChoresLoaded] = useState(false);
  const [monthlyMeters, setMonthlyMeters] = useState<MonthlyMeterReading[]>([]);
  const [moveInEntries, setMoveInEntries] = useState<MoveInIssueEntry[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [savingsGoals, setSavingsGoals] = useState<SavingsGoal[]>([]);
  const [savingsGoalsLoaded, setSavingsGoalsLoaded] = useState(false);
  const [vaultDocuments, setVaultDocuments] = useState<VaultDocument[]>([]);
  const [sharedNotes, setSharedNotes] = useState<SharedNote[]>([]);
  const [wishlistItems, setWishlistItems] = useState<WishlistItem[]>([]);
  const [comparisons, setComparisons] = useState<ProductComparison[]>([]);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [petCare, setPetCare] = useState<PetCare | null>(null);
  const [scheduleEvents, setScheduleEvents] = useState<ScheduleEvent[]>([]);
  const [todoItems, setTodoItems] = useState<SharedTodo[]>([]);
  const [studyExams, setStudyExams] = useState<StudyExam[]>([]);
  const [gymLogs, setGymLogs] = useState<GymLog[]>([]);
  const [firestoreError, setFirestoreError] = useState<string | null>(null);

  // Subscribe to user's household
  useEffect(() => {
    if (!user) {
      setHousehold(null);
      setShoppingItems([]);
      setWishlistItems([]);
      setComparisons([]);
      setNotifications([]);
      setPetCare(null);
      setScheduleEvents([]);
      setTodoItems([]);
      setStudyExams([]);
      setGymLogs([]);
      setHouseholdLoading(false);
      setFirestoreError(null);
      return;
    }

    setHouseholdLoading(true);
    setFirestoreError(null);

    const unsubscribe = subscribeToUserHousehold(
      user.uid,
      (nextHousehold) => {
        setHousehold(nextHousehold);
        setHouseholdLoading(false);
      },
      (err) => {
        setHouseholdLoading(false);
        setFirestoreError(
          err.message.includes('permission-denied') ||
            err.message.includes('PERMISSION_DENIED')
            ? 'Brak uprawnień do odczytu kolekcji households w Firestore. Upewnij się, że reguły z pliku firestore.rules zostały wdrożone w projekcie operating-platform-jk4jk.'
            : `Błąd połączenia z Firestore: ${err.message}`
        );
      }
    );

    return unsubscribe;
  }, [user]);

  // Subscribe to real-time shopping list, notifications, pet care & schedule for active household
  useEffect(() => {
    if (!household?.id) {
      setShoppingItems([]);
      setPantryItems([]);
      setChores([]);
      setChoresLoaded(false);
      setMonthlyMeters([]);
      setMoveInEntries([]);
      setExpenses([]);
      setSavingsGoals([]);
      setSavingsGoalsLoaded(false);
      setVaultDocuments([]);
      setSharedNotes([]);
      setWishlistItems([]);
      setComparisons([]);
      setNotifications([]);
      setPetCare(null);
      setScheduleEvents([]);
      setTodoItems([]);
      setStudyExams([]);
      setGymLogs([]);
      return;
    }

    const unsubShopping = subscribeToShoppingItems(
      household.id,
      (items) => setShoppingItems(items),
      (err) => setFirestoreError(`Błąd synchronizacji listy zakupów: ${err.message}`)
    );

    const unsubWishlist = subscribeToApartmentWishlist(
      household.id,
      household.members,
      (items) => setWishlistItems(items),
      (err) => setFirestoreError(`Błąd synchronizacji listy Do Mieszkania: ${err.message}`)
    );

    const unsubNotifications = subscribeToNotifications(
      household.id,
      user?.uid ?? null,
      (notifs) => setNotifications(notifs),
      (err) => setFirestoreError(`Błąd synchronizacji powiadomień: ${err.message}`)
    );

    const unsubPetCare = subscribeToPetCare(
      household.id,
      household.petName,
      household.members,
      (nextPet) => setPetCare(nextPet),
      (err) => setFirestoreError(`Błąd synchronizacji Strefy Kota: ${err.message}`)
    );

    const unsubSchedule = subscribeToScheduleEvents(
      household.id,
      household.members,
      (nextEvents) => setScheduleEvents(nextEvents),
      (err) => setFirestoreError(`Błąd synchronizacji planu dnia: ${err.message}`)
    );

    const unsubComparisons = subscribeToProductComparisons(
      household.id,
      (nextComparisons) => setComparisons(nextComparisons),
      (err) => setFirestoreError(`Błąd synchronizacji porównań AI: ${err.message}`)
    );

    const unsubPantry = subscribeToPantryItems(
      household.id,
      (nextPantry) => setPantryItems(nextPantry),
      (err) => setFirestoreError(`Błąd synchronizacji spiżarni: ${err.message}`)
    );

    const unsubChores = subscribeToChores(
      household.id,
      household.members,
      (nextChores) => {
        setChores(nextChores);
        setChoresLoaded(true);
      },
      (err) => setFirestoreError(`Błąd synchronizacji sprzątania: ${err.message}`)
    );

    const unsubMeters = subscribeToMonthlyMeterReadings(
      household.id,
      household.members,
      (nextMeters) => setMonthlyMeters(nextMeters),
      (err) => setFirestoreError(`Błąd synchronizacji liczników: ${err.message}`)
    );

    const unsubMoveIn = subscribeToMoveInEntries(
      household.id,
      household.members,
      (nextEntries) => setMoveInEntries(nextEntries),
      (err) => setFirestoreError(`Błąd synchronizacji dziennika odbioru: ${err.message}`)
    );

    const unsubExpenses = subscribeToExpenses(
      household.id,
      (nextExpenses) => setExpenses(nextExpenses),
      (err) => setFirestoreError(`Błąd synchronizacji wydatków: ${err.message}`)
    );

    const unsubGoals = subscribeToSavingsGoals(
      household.id,
      (nextGoals) => {
        setSavingsGoals(nextGoals);
        setSavingsGoalsLoaded(true);
      },
      (err) => setFirestoreError(`Błąd synchronizacji skarbonek: ${err.message}`)
    );

    const unsubVault = subscribeToVaultDocuments(
      household.id,
      (nextDocs) => setVaultDocuments(nextDocs),
      (err) => setFirestoreError(`Błąd synchronizacji Teczki dokumentów: ${err.message}`)
    );

    const unsubNotes = subscribeToSharedNotes(
      household.id,
      household.members,
      (nextNotes) => setSharedNotes(nextNotes),
      (err) => setFirestoreError(`Błąd synchronizacji wspólnych notatek: ${err.message}`)
    );

    const unsubTodos = user
      ? subscribeToTodoItems(
          household.id,
          user.uid,
          household.members,
          (nextTodos) => setTodoItems(nextTodos),
          (err) => setFirestoreError(`Błąd synchronizacji zadań To-Do: ${err.message}`)
        )
      : () => {};

    const unsubExams = subscribeToStudyExams(
      household.id,
      household.members,
      (nextExams) => setStudyExams(nextExams),
      (err) => setFirestoreError(`Błąd synchronizacji zaliczeń: ${err.message}`)
    );

    const unsubGym = subscribeToGymLogs(
      household.id,
      household.members,
      (nextLogs) => setGymLogs(nextLogs),
      (err) => setFirestoreError(`Błąd synchronizacji treningów: ${err.message}`)
    );

    return () => {
      unsubShopping();
      unsubWishlist();
      unsubNotifications();
      unsubPetCare();
      unsubSchedule();
      unsubComparisons();
      unsubPantry();
      unsubChores();
      unsubMeters();
      unsubMoveIn();
      unsubExpenses();
      unsubGoals();
      unsubVault();
      unsubNotes();
      unsubTodos();
      unsubExams();
      unsubGym();
    };
  }, [household?.id, household?.petName, household?.members, user]);

  // Build partners array from household members map
  const partners: UserProfile[] = useMemo(() => {
    if (!user || !household) return [];

    const membersMap = household.members ?? {};
    const orderedIds = [
      user.uid,
      ...household.memberIds.filter((id) => id !== user.uid),
    ];

    return orderedIds.map((uid, index) => {
      const m = membersMap[uid];
      if (m) {
        return {
          id: m.uid || uid,
          householdId: household.id,
          firstName: m.firstName || 'Domownik',
          initials: m.initials || 'DM',
          role: 'partner' as const,
          status: m.status || 'W domu',
          statusUpdatedAt: m.statusUpdatedAt || 'teraz',
          returnHint: m.returnHint ?? null,
          photoURL: m.photoURL ?? null,
          accentHex: m.accentHex || (index === 0 ? '#60A5FA' : '#F472B6'),
        };
      }
      if (uid === user.uid) {
        const fallback = buildMemberFromAuthUser(user, '#60A5FA');
        return {
          id: user.uid,
          householdId: household.id,
          firstName: fallback.firstName,
          initials: fallback.initials,
          role: 'partner' as const,
          status: fallback.status,
          statusUpdatedAt: fallback.statusUpdatedAt,
          returnHint: null,
          photoURL: fallback.photoURL,
          accentHex: fallback.accentHex,
        };
      }
      return {
        id: uid,
        householdId: household.id,
        firstName: 'Partner',
        initials: 'PR',
        role: 'partner' as const,
        status: 'W domu' as PartnerStatus,
        statusUpdatedAt: 'teraz',
        returnHint: null,
        photoURL: null,
        accentHex: '#F472B6',
      };
    });
  }, [user, household]);

  const currentUserProfile = useMemo(() => {
    if (!user) return null;
    const found = partners.find((p) => p.id === user.uid);
    if (found) return found;
    const fallback = buildMemberFromAuthUser(user, '#60A5FA');
    return {
      id: user.uid,
      householdId: household?.id ?? '',
      firstName: fallback.firstName,
      initials: fallback.initials,
      role: 'partner' as const,
      status: fallback.status,
      statusUpdatedAt: fallback.statusUpdatedAt,
      returnHint: null,
      photoURL: fallback.photoURL,
      accentHex: fallback.accentHex,
    };
  }, [user, partners, household?.id]);

  const partnerProfile = useMemo(() => {
    if (!user) return null;
    return partners.find((p) => p.id !== user.uid) ?? null;
  }, [user, partners]);

  const effectivePetCare = useMemo(() => {
    if (petCare) return petCare;
    if (household) return buildDefaultPetCare(household.id, household.petName);
    return null;
  }, [petCare, household]);

  const unreadNotifications = useMemo(() => {
    if (!user) return 0;
    return notifications.filter((n) => {
      if (n.read) return false;
      if (n.recipientUid) return n.recipientUid === user.uid;
      return n.senderUid !== user.uid;
    }).length;
  }, [notifications, user]);

  const handleCreateHousehold = useCallback(
    async (name: string, petName: string) => {
      if (!user) throw new Error('Zaloguj się przez Google.');
      setFirestoreError(null);
      return createHousehold(user, { name, petName });
    },
    [user]
  );

  const handleJoinHousehold = useCallback(
    async (code: string) => {
      if (!user) throw new Error('Zaloguj się przez Google.');
      setFirestoreError(null);
      return joinHouseholdByCode(user, code, household?.id ?? null);
    },
    [user, household?.id]
  );

  const handleLeaveHousehold = useCallback(async () => {
    if (!user || !household) return;
    setFirestoreError(null);
    await leaveHousehold(household.id, user.uid);
  }, [user, household]);

  const handleUpdateStatus = useCallback(
    async (status: PartnerStatus) => {
      if (!user || !household) return;
      await updateMemberStatus(household.id, user.uid, status);
    },
    [user, household]
  );

  const handleUpdateReturnHint = useCallback(
    async (returnHint: string | null) => {
      if (!user || !household) return;
      await updateMemberReturnHint(household.id, user.uid, returnHint);
    },
    [user, household]
  );

  const handleUpdatePinnedNote = useCallback(
    async (note: string) => {
      if (!household || !currentUserProfile) return;
      await updateHouseholdPinnedNote(
        household.id,
        note,
        currentUserProfile.firstName
      );
    },
    [household, currentUserProfile]
  );

  const handleUpdateNickname = useCallback(
    async (nickname: string) => {
      if (!user || !household) return;
      await updateMemberNickname(household.id, user.uid, nickname);
    },
    [user, household]
  );

  const handleTogglePetTask = useCallback(
    async (taskKey: PetCareTaskKey) => {
      if (!user || !household || !currentUserProfile) return;
      await togglePetCareTask({
        household,
        user,
        senderFirstName: currentUserProfile.firstName,
        taskKey,
      });
    },
    [user, household, currentUserProfile]
  );

  const handleUpdatePetProfile = useCallback(
    async (patch: { catName: string; weightKg: number }) => {
      if (!household) return;
      await updatePetProfile(household, patch);
    },
    [household]
  );

  const handleUpdatePetSupplies = useCallback(
    async (supplies: PetSupplyItem[]) => {
      if (!household) return;
      await updatePetSupplies(household, supplies);
    },
    [household]
  );

  const handleUpsertPetHealthRecord = useCallback(
    async (record: PetHealthRecord) => {
      if (!household) return;
      await upsertPetHealthRecord(household, record);
    },
    [household]
  );

  const handleDeletePetHealthRecord = useCallback(
    async (recordId: string) => {
      if (!household) return;
      await deletePetHealthRecord(household, recordId);
    },
    [household]
  );

  const handleUpdatePetVetInfo = useCallback(
    async (vetInfo: PetVetInfo) => {
      if (!household) return;
      await updatePetVetInfo(household, vetInfo);
    },
    [household]
  );

  const handleAddScheduleEvent = useCallback(
    async (payload: {
      title: string;
      startTime: string;
      endTime: string;
      category: ScheduleCategory;
      isShared?: boolean;
      date?: string;
      location?: string;
      recurrence?: ScheduleRecurrence;
      dayOfWeek?: number | null;
      privacyMode?: SchedulePrivacyMode;
      shiftTemplateId?: string | null;
    }) => {
      if (!user || !household) return;
      await addScheduleEvent(household.id, {
        ownerUid: payload.isShared ? 'shared' : user.uid,
        title: payload.title,
        category: payload.category,
        date: payload.date,
        startTime: payload.startTime,
        endTime: payload.endTime,
        location: payload.location,
        recurrence: payload.recurrence,
        dayOfWeek: payload.dayOfWeek,
        privacyMode: payload.privacyMode,
        shiftTemplateId: payload.shiftTemplateId,
      });
    },
    [user, household]
  );

  const handleDeleteScheduleEvent = useCallback(
    async (eventId: string) => {
      if (!household) return;
      await deleteScheduleEvent(household.id, eventId);
    },
    [household]
  );

  const handleUpdateShiftTemplates = useCallback(
    async (templates: ShiftTemplate[]) => {
      if (!household) return;
      await updateHouseholdShiftTemplates(household.id, templates);
    },
    [household]
  );

  const handleStampShiftEvents = useCallback(
    async (params: {
      template: ShiftTemplate;
      datesToAdd: string[];
      eventIdsToRemove: string[];
    }) => {
      if (!user || !household) return;
      await stampShiftEventsBatch({
        householdId: household.id,
        ownerUid: user.uid,
        ...params,
      });
    },
    [user, household]
  );

  const handleAddTodoItem = useCallback(
    async (payload: AddTodoItemPayload) => {
      if (!user || !household) return;
      await addTodoItem(household.id, user.uid, payload);
    },
    [user, household]
  );

  const handleToggleTodoItem = useCallback(
    async (todoId: string) => {
      if (!household) return;
      const existing = todoItems.find((t) => t.id === todoId);
      if (!existing) return;
      await toggleTodoItem(household.id, todoId, !existing.completed);
    },
    [household, todoItems]
  );

  const handleDeleteTodoItem = useCallback(
    async (todoId: string) => {
      if (!household) return;
      await deleteTodoItem(household.id, todoId);
    },
    [household]
  );

  const handleAddStudyExam = useCallback(
    async (payload: AddStudyExamPayload) => {
      if (!household) return;
      await addStudyExam(household.id, payload);
    },
    [household]
  );

  const handleToggleStudyExamPassed = useCallback(
    async (examId: string) => {
      if (!household) return;
      const existing = studyExams.find((e) => e.id === examId);
      if (!existing) return;
      await toggleStudyExamPassed(household.id, examId, !existing.passed);
    },
    [household, studyExams]
  );

  const handleDeleteStudyExam = useCallback(
    async (examId: string) => {
      if (!household) return;
      await deleteStudyExam(household.id, examId);
    },
    [household]
  );

  const handleAddGymLog = useCallback(
    async (payload: { tag: GymWorkoutTag; date?: string; durationMinutes?: number }) => {
      if (!user || !household) return;
      await addGymLog(household.id, user.uid, payload);
    },
    [user, household]
  );

  const handleDeleteGymLog = useCallback(
    async (logId: string) => {
      if (!household) return;
      await deleteGymLog(household.id, logId);
    },
    [household]
  );

  const handleUpdateGymWeeklyTarget = useCallback(
    async (target: number) => {
      if (!user || !household) return;
      await updateHouseholdGymWeeklyTarget(
        household.id,
        household.gymWeeklyTargets,
        user.uid,
        target
      );
    },
    [user, household]
  );

  const handleUpdateSupplements = useCallback(
    async (supplements: SupplementItem[]) => {
      if (!household) return;
      await updateHouseholdSupplements(household.id, supplements);
    },
    [household]
  );

  const handleUpdateWeeklyBriefing = useCallback(
    async (briefing: WeeklyBriefingCache) => {
      if (!household) return;
      await updateHouseholdWeeklyBriefing(household.id, briefing);
    },
    [household]
  );

  const handleAddShoppingItem = useCallback(
    async (
      name: string,
      quantity: string,
      category: ShoppingCategory,
      options?: {
        quantityValue?: number;
        unit?: ShoppingUnit;
        storeHint?: string;
        priority?: ShoppingPriority;
        isFood?: boolean;
        promoPrice?: number | null;
      }
    ) => {
      if (!user || !household || !currentUserProfile) return;
      await addShoppingItem(
        household.id,
        { uid: user.uid, firstName: currentUserProfile.firstName },
        {
          name,
          quantity,
          category,
          quantityValue: options?.quantityValue,
          unit: options?.unit,
          storeHint: options?.storeHint,
          priority: options?.priority,
          isFood: options?.isFood,
          promoPrice: options?.promoPrice,
        }
      );
    },
    [user, household, currentUserProfile]
  );

  const handleToggleShoppingItem = useCallback(
    async (id: string) => {
      if (!user || !household || !currentUserProfile) return;
      const item = shoppingItems.find((i) => i.id === id);
      if (!item) return;
      await toggleShoppingItem(household.id, id, !item.checked, {
        uid: user.uid,
        firstName: currentUserProfile.firstName,
      });
    },
    [user, household, currentUserProfile, shoppingItems]
  );

  const handleRemoveShoppingItem = useCallback(
    async (id: string) => {
      if (!household) return;
      await removeShoppingItem(household.id, id);
    },
    [household]
  );

  const handleFinishShopping = useCallback(
    async (
      boughtItems: ShoppingItem[],
      foodDraftsToSync: PulseForgeQuickProductDraft[],
      missingItems: ShoppingItem[],
      receiptAmountPln?: number | null
    ): Promise<FinishShoppingResult> => {
      if (!user || !household || !currentUserProfile) {
        throw new Error('Brak aktywnego gospodarstwa lub sesji użytkownika.');
      }
      return finishShoppingSession({
        household,
        user,
        senderFirstName: currentUserProfile.firstName,
        boughtItems,
        foodDraftsToSync,
        missingItems,
        receiptAmountPln,
      });
    },
    [user, household, currentUserProfile]
  );

  const handleClaimMissingItems = useCallback(
    async (notification: AppNotification) => {
      if (!user || !household || !currentUserProfile) return 0;
      return claimMissingShoppingItems({
        householdId: household.id,
        notification,
        claimer: { uid: user.uid, firstName: currentUserProfile.firstName },
        currentShoppingItems: shoppingItems,
      });
    },
    [user, household, currentUserProfile, shoppingItems]
  );

  const handleUpsertDirectPantry = useCallback(
    async (items: DirectPantryInput[]) => {
      if (!user || !household) return 0;
      return upsertDirectPantryItems(household.id, user.uid, items);
    },
    [user, household]
  );

  const handleUpdatePantryItem = useCallback(
    async (itemId: string, patch: PantryItemPatch) => {
      if (!user) return;
      const existing = pantryItems.find((p) => p.id === itemId);
      if (!existing) return;
      await updatePantryItemDoc(itemId, existing, user.uid, patch);
    },
    [user, pantryItems]
  );

  const handleDeletePantryItem = useCallback(async (itemId: string) => {
    await deletePantryItemDoc(itemId);
  }, []);

  const handleSeedDefaultChores = useCallback(async () => {
    if (!user || !household) return;
    const partnerUid =
      household.memberIds.find((id) => id !== user.uid) ?? null;
    await seedDefaultHouseholdChores(household.id, user.uid, partnerUid);
  }, [user, household]);

  const handleAddChore = useCallback(
    async (payload: NewChorePayload) => {
      if (!household) return;
      await addHouseholdChore(household.id, payload);
    },
    [household]
  );

  const handleCompleteChore = useCallback(
    async (choreId: string) => {
      if (!user || !household || !currentUserProfile) return;
      const chore = chores.find((c) => c.id === choreId);
      if (!chore) return;
      const partnerUid =
        household.memberIds.find((id) => id !== user.uid) ?? null;
      await completeHouseholdChore({
        householdId: household.id,
        chore,
        completedByUid: user.uid,
        completedByName: currentUserProfile.firstName,
        partnerUid,
      });
    },
    [user, household, currentUserProfile, chores]
  );

  const handleTakeoverChore = useCallback(
    async (choreId: string) => {
      if (!user || !household || !currentUserProfile) return;
      const chore = chores.find((c) => c.id === choreId);
      if (!chore) return;
      await takeoverPartnerChore({
        householdId: household.id,
        chore,
        newAssigneeUid: user.uid,
        newAssigneeName: currentUserProfile.firstName,
        previousPartnerUid: partnerProfile?.id ?? null,
        previousPartnerName: partnerProfile?.firstName ?? 'Partner',
      });
    },
    [user, household, currentUserProfile, chores, partnerProfile]
  );

  const handleDeleteChore = useCallback(
    async (choreId: string) => {
      if (!household) return;
      await deleteHouseholdChore(household.id, choreId);
    },
    [household]
  );

  const handleSaveMonthlyMeter = useCallback(
    async (payload: SaveMonthlyMeterPayload) => {
      if (!user || !household || !currentUserProfile) return;
      await saveMonthlyMeterReading(
        household.id,
        { uid: user.uid, firstName: currentUserProfile.firstName },
        payload
      );
    },
    [user, household, currentUserProfile]
  );

  const handleDeleteMonthlyMeter = useCallback(
    async (monthId: string) => {
      if (!household) return;
      await deleteMonthlyMeterReading(household.id, monthId);
    },
    [household]
  );

  const handleUploadMeterPhoto = useCallback(
    async (month: string, file: File): Promise<string> => {
      if (!household) {
        throw new Error('Brak aktywnego gospodarstwa.');
      }
      return uploadMeterPhotoToStorage(household.id, month, file);
    },
    [household]
  );

  const handleUpdateUtilityRates = useCallback(
    async (rates: UtilityRates) => {
      if (!household) return;
      await updateHouseholdUtilityRates(household.id, rates);
    },
    [household]
  );

  const handleUpdateAwayState = useCallback(
    async (payload: {
      awayModeActive?: boolean;
      awayChecklist?: AwayChecklistItem[];
    }) => {
      if (!household) return;
      await updateHouseholdAwayState(household.id, payload);
    },
    [household]
  );

  const handleConfirmSafeDeparture = useCallback(
    async (awayChecklist: AwayChecklistItem[]) => {
      if (!user || !household || !currentUserProfile) return;
      await confirmSafeDeparture({
        household,
        user,
        senderFirstName: currentUserProfile.firstName,
        awayChecklist,
      });
    },
    [user, household, currentUserProfile]
  );

  const handleUpdateFamilyTrip = useCallback(
    async (trip: FamilyTripState) => {
      if (!household) return;
      await updateHouseholdFamilyTrip(household.id, trip);
    },
    [household]
  );

  const handleUpdateEmergencyInfo = useCallback(
    async (info: HouseholdEmergencyInfo) => {
      if (!household) return;
      await updateHouseholdEmergencyInfo(household.id, info);
    },
    [household]
  );

  const handleUpdateMoveInChecklist = useCallback(
    async (checklist: MoveInChecklistItem[]) => {
      if (!household) return;
      await updateHouseholdMoveInChecklist(household.id, checklist);
    },
    [household]
  );

  const handleAddMoveInEntry = useCallback(
    async (payload: AddMoveInEntryPayload) => {
      if (!user || !household || !currentUserProfile) return;
      await addMoveInIssueEntry(
        household.id,
        { uid: user.uid, firstName: currentUserProfile.firstName },
        payload
      );
    },
    [user, household, currentUserProfile]
  );

  const handleDeleteMoveInEntry = useCallback(
    async (entryId: string) => {
      if (!household) return;
      await deleteMoveInIssueEntry(household.id, entryId);
    },
    [household]
  );

  const handleUploadMoveInPhoto = useCallback(
    async (file: File): Promise<string> => {
      if (!household) {
        throw new Error('Brak aktywnego gospodarstwa.');
      }
      return uploadMoveInPhotoToStorage(household.id, file);
    },
    [household]
  );

  const handleAddHouseholdExpense = useCallback(
    async (
      payload: AddHouseholdExpensePayload & { paidByUid?: string }
    ) => {
      if (!user || !household || !currentUserProfile) return;
      await addHouseholdExpense(
        household.id,
        payload.paidByUid ?? user.uid,
        payload,
        {
          household,
          senderUid: user.uid,
          senderName: currentUserProfile.firstName,
        }
      );
    },
    [user, household, currentUserProfile]
  );

  const handleToggleBillPaid = useCallback(
    async (billId: string) => {
      if (!household) return;
      const bill = expenses.find((e) => e.id === billId);
      if (!bill) return;
      await toggleRecurringBillPaid(household.id, bill);
    },
    [household, expenses]
  );

  const handleDeleteExpense = useCallback(
    async (expenseId: string) => {
      if (!household) return;
      await deleteHouseholdExpense(household.id, expenseId);
    },
    [household]
  );

  const handleSettleCoupleExpenses = useCallback(
    async (params: {
      creditorName: string;
      debtorName: string;
      amountPln: number;
    }) => {
      if (!user || !household || !currentUserProfile) return;
      const unsettled = expenses.filter(
        (e) => !e.settled && !e.isSettlement && (!e.isRecurringBill || e.isPaid)
      );
      await settleCoupleExpenses({
        household,
        user,
        senderFirstName: currentUserProfile.firstName,
        unsettledExpenses: unsettled,
        ...params,
      });
    },
    [user, household, currentUserProfile, expenses]
  );

  const handleUpdateWeeklyBudget = useCallback(
    async (limitPln: number) => {
      if (!household) return;
      await updateHouseholdWeeklyBudget(household.id, limitPln);
    },
    [household]
  );

  const handleSeedSavingsGoals = useCallback(async () => {
    if (!household) return;
    await seedDefaultSavingsGoals(household.id);
  }, [household]);

  const handleAddSavingsGoal = useCallback(
    async (payload: {
      title: string;
      targetAmount: number;
      currentAmount?: number;
      syncWithWishlistUrgent?: boolean;
    }) => {
      if (!household) return;
      await addSavingsGoal(household.id, payload);
    },
    [household]
  );

  const handleDepositSavingsGoal = useCallback(
    async (goalId: string, deltaPln: number) => {
      if (!household) return;
      const goal = savingsGoals.find((g) => g.id === goalId);
      if (!goal) return;
      await depositToSavingsGoal(household.id, goal, deltaPln);
    },
    [household, savingsGoals]
  );

  const handleToggleSavingsGoalSync = useCallback(
    async (goalId: string) => {
      if (!household) return;
      const goal = savingsGoals.find((g) => g.id === goalId);
      if (!goal) return;
      await toggleSavingsGoalWishlistSync(household.id, goal);
    },
    [household, savingsGoals]
  );

  const handleDeleteSavingsGoal = useCallback(
    async (goalId: string) => {
      if (!household) return;
      await deleteSavingsGoal(household.id, goalId);
    },
    [household]
  );

  const handleUploadVaultFile = useCallback(
    async (file: File): Promise<UploadedVaultFileResult> => {
      if (!household) {
        throw new Error('Brak aktywnego gospodarstwa.');
      }
      return uploadVaultFileToStorage(household.id, file);
    },
    [household]
  );

  const handleAddVaultDocument = useCallback(
    async (payload: AddVaultDocumentPayload) => {
      if (!user || !household) return;
      await addVaultDocument(household.id, user.uid, payload);
    },
    [user, household]
  );

  const handleDeleteVaultDocument = useCallback(
    async (docId: string) => {
      if (!household) return;
      await deleteVaultDocument(household.id, docId);
    },
    [household]
  );

  const handleAddSharedNote = useCallback(
    async (payload: SaveSharedNotePayload) => {
      if (!user || !household || !currentUserProfile) return;
      await addSharedNote(
        household.id,
        { uid: user.uid, firstName: currentUserProfile.firstName },
        payload
      );
    },
    [user, household, currentUserProfile]
  );

  const handleUpdateSharedNote = useCallback(
    async (noteId: string, patch: Partial<SaveSharedNotePayload>) => {
      if (!household) return;
      const existing = sharedNotes.find((n) => n.id === noteId);
      if (!existing) return;
      await updateSharedNote(household.id, existing, patch);
    },
    [household, sharedNotes]
  );

  const handleDeleteSharedNote = useCallback(
    async (noteId: string) => {
      if (!household) return;
      await deleteSharedNote(household.id, noteId);
    },
    [household]
  );

  const handleAddWishlistItem = useCallback(
    async (payload: {
      name: string;
      room: ApartmentRoom;
      estimatedPrice: number;
      priority: WishlistPriority;
      status?: WishlistStatus;
      notes?: string;
      links?: WishlistStoreLink[];
    }) => {
      if (!user || !household || !currentUserProfile) return;
      await addApartmentWishlistItem(
        household.id,
        { uid: user.uid, firstName: currentUserProfile.firstName },
        payload
      );
    },
    [user, household, currentUserProfile]
  );

  const handleUpdateWishlistItem = useCallback(
    async (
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
    ) => {
      if (!household) return;
      await updateApartmentWishlistItem(household.id, itemId, patch);
    },
    [household]
  );

  const handleDeleteWishlistItem = useCallback(
    async (itemId: string) => {
      if (!household) return;
      await deleteApartmentWishlistItem(household.id, itemId);
    },
    [household]
  );

  const handleUpdateFavoriteStores = useCallback(
    async (stores: string[]) => {
      if (!household) return;
      await updateHouseholdFavoriteStores(household.id, stores);
    },
    [household]
  );

  const handleUpsertPromoDeal = useCallback(
    async (deal: {
      productName: string;
      storeName: string;
      promoPricePln: number | null;
      quantityValue: number;
      unit: ShoppingUnit;
      category: ShoppingCategory;
      isFood: boolean;
    }) => {
      if (!user || !household || !currentUserProfile) return 'added' as const;
      return upsertPromoDealToShoppingList({
        householdId: household.id,
        user: { uid: user.uid, firstName: currentUserProfile.firstName },
        existingItems: shoppingItems,
        deal,
      });
    },
    [user, household, currentUserProfile, shoppingItems]
  );

  const handleSaveComparison = useCallback(
    async (payload: {
      queryTitle: string;
      criteriaNote: string;
      room: ApartmentRoom;
      verdict: string;
      options: ComparedProductOption[];
      sources: ComparisonGroundedSource[];
    }) => {
      if (!user || !household || !currentUserProfile) return;
      await saveProductComparison(
        household.id,
        { uid: user.uid, firstName: currentUserProfile.firstName },
        payload
      );
    },
    [user, household, currentUserProfile]
  );

  const handleDeleteComparison = useCallback(
    async (comparisonId: string) => {
      if (!household) return;
      await deleteProductComparison(household.id, comparisonId);
    },
    [household]
  );

  const handleSendSignal = useCallback(
    async (signal: QuickSignal) => {
      if (!user || !household || !currentUserProfile) return;
      await createHouseholdNotification(household.id, {
        type: 'signal',
        title: `Szybki sygnał · ${signal.label}`,
        body: `${currentUserProfile.firstName}: „${signal.message}”`,
        senderUid: user.uid,
        senderName: currentUserProfile.firstName,
        recipientUid: partnerProfile?.id ?? null,
        recipientName: partnerProfile?.firstName ?? 'Partner',
      });
    },
    [user, household, currentUserProfile, partnerProfile]
  );

  const handleMarkNotificationRead = useCallback(
    async (id: string) => {
      if (!household) return;
      await markNotificationRead(household.id, id);
    },
    [household]
  );

  const handleMarkAllNotificationsRead = useCallback(async () => {
    if (!household || !user) return;
    const idsToMark = notifications
      .filter((n) => !n.read && (!n.recipientUid || n.recipientUid === user.uid))
      .map((n) => n.id);
    await markNotificationsRead(household.id, idsToMark);
  }, [household, user, notifications]);

  return {
    household,
    householdLoading,
    partners,
    currentUserProfile,
    partnerProfile,
    shoppingItems,
    pantryItems,
    chores,
    choresLoaded,
    monthlyMeters,
    moveInEntries,
    expenses,
    savingsGoals,
    savingsGoalsLoaded,
    vaultDocuments,
    sharedNotes,
    wishlistItems,
    comparisons,
    notifications,
    unreadNotifications,
    petCare: effectivePetCare,
    scheduleEvents,
    todoItems,
    studyExams,
    gymLogs,
    firestoreError,
    clearFirestoreError: () => setFirestoreError(null),
    createHousehold: handleCreateHousehold,
    joinHousehold: handleJoinHousehold,
    leaveHousehold: handleLeaveHousehold,
    updateStatus: handleUpdateStatus,
    updateReturnHint: handleUpdateReturnHint,
    updatePinnedNote: handleUpdatePinnedNote,
    updateNickname: handleUpdateNickname,
    togglePetTask: handleTogglePetTask,
    updatePetProfile: handleUpdatePetProfile,
    updatePetSupplies: handleUpdatePetSupplies,
    upsertPetHealthRecord: handleUpsertPetHealthRecord,
    deletePetHealthRecord: handleDeletePetHealthRecord,
    updatePetVetInfo: handleUpdatePetVetInfo,
    addScheduleEvent: handleAddScheduleEvent,
    deleteScheduleEvent: handleDeleteScheduleEvent,
    updateShiftTemplates: handleUpdateShiftTemplates,
    stampShiftEvents: handleStampShiftEvents,
    addTodoItem: handleAddTodoItem,
    toggleTodoItem: handleToggleTodoItem,
    deleteTodoItem: handleDeleteTodoItem,
    addStudyExam: handleAddStudyExam,
    toggleStudyExamPassed: handleToggleStudyExamPassed,
    deleteStudyExam: handleDeleteStudyExam,
    addGymLog: handleAddGymLog,
    deleteGymLog: handleDeleteGymLog,
    updateGymWeeklyTarget: handleUpdateGymWeeklyTarget,
    updateSupplements: handleUpdateSupplements,
    updateWeeklyBriefing: handleUpdateWeeklyBriefing,
    addShoppingItem: handleAddShoppingItem,
    toggleShoppingItem: handleToggleShoppingItem,
    removeShoppingItem: handleRemoveShoppingItem,
    finishShopping: handleFinishShopping,
    claimMissingItems: handleClaimMissingItems,
    upsertDirectPantry: handleUpsertDirectPantry,
    updatePantryItem: handleUpdatePantryItem,
    deletePantryItem: handleDeletePantryItem,
    seedDefaultChores: handleSeedDefaultChores,
    addChore: handleAddChore,
    completeChore: handleCompleteChore,
    takeoverChore: handleTakeoverChore,
    deleteChore: handleDeleteChore,
    saveMonthlyMeter: handleSaveMonthlyMeter,
    deleteMonthlyMeter: handleDeleteMonthlyMeter,
    uploadMeterPhoto: handleUploadMeterPhoto,
    updateUtilityRates: handleUpdateUtilityRates,
    updateAwayState: handleUpdateAwayState,
    confirmSafeDeparture: handleConfirmSafeDeparture,
    updateFamilyTrip: handleUpdateFamilyTrip,
    updateEmergencyInfo: handleUpdateEmergencyInfo,
    updateMoveInChecklist: handleUpdateMoveInChecklist,
    addMoveInEntry: handleAddMoveInEntry,
    deleteMoveInEntry: handleDeleteMoveInEntry,
    uploadMoveInPhoto: handleUploadMoveInPhoto,
    addHouseholdExpense: handleAddHouseholdExpense,
    toggleBillPaid: handleToggleBillPaid,
    deleteExpense: handleDeleteExpense,
    settleCoupleExpenses: handleSettleCoupleExpenses,
    updateWeeklyBudget: handleUpdateWeeklyBudget,
    seedSavingsGoals: handleSeedSavingsGoals,
    addSavingsGoal: handleAddSavingsGoal,
    depositSavingsGoal: handleDepositSavingsGoal,
    toggleSavingsGoalSync: handleToggleSavingsGoalSync,
    deleteSavingsGoal: handleDeleteSavingsGoal,
    uploadVaultFile: handleUploadVaultFile,
    addVaultDocument: handleAddVaultDocument,
    deleteVaultDocument: handleDeleteVaultDocument,
    addSharedNote: handleAddSharedNote,
    updateSharedNote: handleUpdateSharedNote,
    deleteSharedNote: handleDeleteSharedNote,
    addWishlistItem: handleAddWishlistItem,
    updateWishlistItem: handleUpdateWishlistItem,
    deleteWishlistItem: handleDeleteWishlistItem,
    updateFavoriteStores: handleUpdateFavoriteStores,
    upsertPromoDeal: handleUpsertPromoDeal,
    saveComparison: handleSaveComparison,
    deleteComparison: handleDeleteComparison,
    sendSignal: handleSendSignal,
    markNotificationRead: handleMarkNotificationRead,
    markAllNotificationsRead: handleMarkAllNotificationsRead,
  };
}

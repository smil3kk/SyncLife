import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  Bell,
  BookOpen,
  Calendar,
  Cat,
  Check,
  CheckSquare,
  ChefHat,
  ChevronRight,
  Clock,
  Command,
  Droplets,
  HeartHandshake,
  Lock,
  Mic,
  Moon,
  Pencil,
  Pin,
  Plus,
  Receipt,
  Scale,
  Send,
  ShoppingBag,
  Sparkles,
  Sun,
  Target,
  Wallet,
} from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';
import type {
  AppNotification,
  Chore,
  Expense,
  PantryItem,
  PartnerStatus,
  PetCare,
  PetCareTaskKey,
  PetSupplyItem,
  QuickSignal,
  ReturnHintOption,
  SavingsGoal,
  ScheduleEvent,
  SharedTodo,
  ShoppingCategory,
  ShoppingItem,
  StudyExam,
  UserProfile,
  WeeklyBriefingCache,
} from '../types/synclife';
import type { AddShoppingOptions } from './ShoppingPage';
import { formatPln, getPetCareProgress } from '../utils/householdLogic';
import {
  getLowPetSupplies,
  getShoppingPayloadForPetSupply,
  getTodayLocalDateKey,
  normalizePetDailyTasks,
} from '../utils/petCareHelpers';
import { getExpiringSoonPantryItems } from '../utils/pantryHelpers';
import {
  getDisplayEventForViewer,
  SCHEDULE_CATEGORY_META,
} from '../utils/planHelpers';
import { getPartnerStudyModeSupportBanner } from '../utils/studentLifestyleHelpers';
import { WeeklyBriefingCard } from '../components/ai/WeeklyBriefingCard';
import { DailyBriefingCard } from '../components/ai/DailyBriefingCard';
import { HouseholdAnalyticsPanel } from '../components/analytics/HouseholdAnalyticsPanel';
import { ActivityHeatmapCard } from '../components/analytics/ActivityHeatmapCard';
import { EmptyState } from '../components/common/EmptyState';
import { ErrorBoundary } from '../components/common/ErrorBoundary';
import { SpotlightCard } from '../components/common/SpotlightCard';
import { useAnimatedNumber } from '../hooks/useAnimatedNumber';
import { formatPolishCount, PL_NOUNS } from '../utils/polishPlurals';
import {
  calculatePartnerDayWorkload,
  getChoreDueCountdown,
} from '../utils/choresHelpers';
import { calculateStudentWeeklyBudget } from '../utils/financeHelpers';
import {
  calculateMonthlySpentPln,
  type DailyBriefingInput,
} from '../utils/aiCommandHelpers';

interface TodayPageProps {
  householdId: string;
  householdName: string;
  partners: UserProfile[];
  currentUserId: string;
  onUpdateStatus: (status: PartnerStatus) => void | Promise<void>;
  onUpdateReturnHint: (returnHint: string | null) => void | Promise<void>;
  petCare: PetCare;
  onTogglePetTask: (key: PetCareTaskKey) => void | Promise<void>;
  pantryItems?: PantryItem[];
  chores?: Chore[];
  onTakeoverChore?: (choreId: string) => void | Promise<void>;
  todayEvents: ScheduleEvent[];
  todos?: SharedTodo[];
  expenses?: Expense[];
  weeklyBudgetLimit?: number;
  shoppingItems?: ShoppingItem[];
  savingsGoals?: SavingsGoal[];
  studyExams?: StudyExam[];
  pinnedNote: string;
  pinnedNoteBy?: string;
  pinnedNoteAt?: string;
  onSavePinnedNote: (note: string) => void | Promise<void>;
  unreadNotifications: AppNotification[];
  onMarkNotificationRead: (id: string) => void | Promise<void>;
  onClaimMissingItems: (notification: AppNotification) => void | Promise<unknown>;
  onOpenNotifications: () => void;
  onQuickAddShopItem: (
    name: string,
    quantity: string,
    category: ShoppingCategory,
    options?: AddShoppingOptions
  ) => void | Promise<void>;
  onSendSignal: (signal: QuickSignal) => void | Promise<void>;
  onNavigateShopping: () => void;
  onNavigateFinance: () => void;
  onNavigateHomePet?: () => void;
  onNavigatePantry?: () => void;
  onNavigateChores?: () => void;
  onNavigatePlan: () => void;
  onOpenQuickAdd: (initialMode?: 'menu' | 'event') => void;
  onOpenCommandPalette: (initialPrompt?: string) => void;
  weeklyBriefing?: WeeklyBriefingCache | null;
  onRefreshWeeklyBriefing?: () => Promise<void>;
  onOpenVoiceAssistant?: () => void;
}

const STATUS_OPTIONS: PartnerStatus[] = [
  'W domu',
  'Na uczelni',
  'W pracy',
  'W sklepie',
  'Na siłowni',
  'Dom rodzinny',
  'W trasie',
  'Uczę się (nie przeszkadzać)',
];

const RETURN_HINT_OPTIONS: ReturnHintOption[] = [
  'Za 15 min',
  'Za 30 min',
  'Za 1h',
  'Do 16:00',
  'Wieczorem',
];

const QUICK_PINGS: QuickSignal[] = [
  {
    id: 'ping-15m',
    label: 'Wracam za 15 min',
    message: 'Wychodzę już, będę w domu za ok. 15 minut.',
  },
  {
    id: 'ping-coffee',
    label: 'Zrobić kawę/jedzenie?',
    message: 'Zrobić Ci kawę albo coś do jedzenia, jak wrócisz?',
  },
  {
    id: 'ping-shop',
    label: 'Potrzebujesz coś ze sklepu?',
    message: 'Jestem blisko sklepu — dorzucić coś na szybko do listy?',
  },
  {
    id: 'ping-home',
    label: 'Jestem już w domu',
    message: 'Dotarłem(-am) już do mieszkania.',
  },
];

const PET_ICON_MAP: Record<PetCareTaskKey, typeof Sun> = {
  foodMorning: Sun,
  foodEvening: Moon,
  water: Droplets,
  litter: Sparkles,
};

export function TodayPage({
  householdId,
  householdName,
  partners,
  currentUserId,
  onUpdateStatus,
  onUpdateReturnHint,
  petCare,
  onTogglePetTask,
  pantryItems = [],
  chores = [],
  onTakeoverChore,
  todayEvents,
  todos = [],
  expenses = [],
  weeklyBudgetLimit = 600,
  shoppingItems = [],
  savingsGoals = [],
  studyExams = [],
  pinnedNote,
  pinnedNoteBy,
  pinnedNoteAt,
  onSavePinnedNote,
  unreadNotifications,
  onMarkNotificationRead,
  onClaimMissingItems,
  onOpenNotifications,
  onQuickAddShopItem,
  onSendSignal,
  onNavigateShopping,
  onNavigateFinance,
  onNavigateHomePet,
  onNavigatePantry,
  onNavigateChores,
  onNavigatePlan,
  onOpenQuickAdd,
  onOpenCommandPalette,
  weeklyBriefing,
  onRefreshWeeklyBriefing,
  onOpenVoiceAssistant,
}: TodayPageProps) {
  const [recentSignalId, setRecentSignalId] = useState<string | null>(null);
  const [addedLowSupplyKeys, setAddedLowSupplyKeys] = useState<Record<string, boolean>>({});
  const [takenOverToast, setTakenOverToast] = useState<string | null>(null);

  // Live "W sklepie" quick-add bar state
  const [shopQuickItem, setShopQuickItem] = useState('');
  const [shopAddedFeedback, setShopAddedFeedback] = useState<string | null>(null);

  // 1-line pinned live couple note state
  const [editingNote, setEditingNote] = useState(false);
  const [noteDraft, setNoteDraft] = useState(pinnedNote);
  const [savingNote, setSavingNote] = useState(false);

  useEffect(() => {
    if (!editingNote) {
      setNoteDraft(pinnedNote);
    }
  }, [pinnedNote, editingNote]);

  const todayKey = getTodayLocalDateKey();
  const currentUser = partners.find((p) => p.id === currentUserId) ?? partners[0];
  const partner = partners.find((p) => p.id !== currentUserId) ?? null;
  const partnerIsShopping = partner?.status === 'W sklepie';
  const normalizedPetTasks = normalizePetDailyTasks(petCare);
  const petProgress = getPetCareProgress(normalizedPetTasks);
  const lowPetSupplies = getLowPetSupplies(petCare.supplies ?? []);
  const expiringPantryItems = getExpiringSoonPantryItems(pantryItems);
  const studyModeBanner = getPartnerStudyModeSupportBanner(
    studyExams,
    partners,
    currentUserId
  );

  // Live Firestore KPI derivations for Bento Grid tiles (zero hardcoded placeholders)
  const weeklyBudget = useMemo(
    () => calculateStudentWeeklyBudget(expenses, weeklyBudgetLimit),
    [expenses, weeklyBudgetLimit]
  );
  const monthlySpentPln = useMemo(
    () => calculateMonthlySpentPln(expenses, todayKey),
    [expenses, todayKey]
  );

  const openTodos = useMemo(() => todos.filter((t) => !t.completed), [todos]);
  const dueTodayOrOverdueTodos = useMemo(
    () => openTodos.filter((t) => t.dueDate && t.dueDate <= todayKey),
    [openTodos, todayKey]
  );

  const activeShoppingItems = useMemo(
    () => shoppingItems.filter((item) => !item.checked),
    [shoppingItems]
  );
  const urgentShoppingCount = useMemo(
    () => activeShoppingItems.filter((i) => i.priority === 'Pilne na dziś').length,
    [activeShoppingItems]
  );

  const primaryGoal = savingsGoals[0] ?? null;
  const primaryGoalPct = primaryGoal
    ? Math.min(
        100,
        Math.round(
          (primaryGoal.currentAmount / Math.max(1, primaryGoal.targetAmount)) * 100
        )
      )
    : 0;

  // Smooth ease-out cubic animated KPI counters (zero horizontal jitter with tabular-nums)
  const animatedMonthlySpent = useAnimatedNumber(monthlySpentPln);
  const animatedWeeklyRemaining = useAnimatedNumber(weeklyBudget.remaining);
  const animatedOpenTodosCount = Math.round(useAnimatedNumber(openTodos.length));
  const animatedActiveShoppingCount = Math.round(
    useAnimatedNumber(activeShoppingItems.length)
  );
  const animatedPrimaryGoalPct = Math.round(useAnimatedNumber(primaryGoalPct));
  const animatedPrimaryGoalCurrent = useAnimatedNumber(
    primaryGoal?.currentAmount ?? 0
  );

  const dailyBriefingInput = useMemo<DailyBriefingInput>(
    () => ({
      householdId,
      householdName,
      currentUserName: currentUser?.firstName ?? 'Domownik',
      partnerName: partner?.firstName ?? null,
      partnerStatus: partner?.status ?? null,
      todayKey,
      todos,
      todayEvents,
      expenses,
      weeklyBudgetLimit,
      shoppingItems,
      savingsGoals,
    }),
    [
      householdId,
      householdName,
      currentUser?.firstName,
      partner?.firstName,
      partner?.status,
      todayKey,
      todos,
      todayEvents,
      expenses,
      weeklyBudgetLimit,
      shoppingItems,
      savingsGoals,
    ]
  );

  // "Bilans dnia" Fair Workload calculations
  const partnerWorkloads = partners.map((person) =>
    calculatePartnerDayWorkload(person, todayEvents)
  );
  const otherPartnerWorkload = partner
    ? partnerWorkloads.find((w) => w.uid === partner.id) ?? null
    : null;
  const partnerHeavyDay = otherPartnerWorkload?.label === 'Ciężki dzień';
  const partnerTakeoverChores =
    partnerHeavyDay && partner
      ? chores
          .filter(
            (c) =>
              c.assignedToUid === partner.id &&
              getChoreDueCountdown(c.nextDueDate).isDueOrOverdue
          )
          .slice(0, 3)
      : [];

  const handleTakeoverPartnerChore = async (chore: Chore) => {
    if (!onTakeoverChore) return;
    await onTakeoverChore(chore.id);
    setTakenOverToast(
      `Przejęto „${chore.title}” (+5 pkt)! ${partner?.firstName ?? 'Partner'} dostanie ciepłe powiadomienie.`
    );
    window.setTimeout(() => setTakenOverToast(null), 3500);
  };

  const handleQuickAddLowPetSupply = async (supply: PetSupplyItem) => {
    const payload = getShoppingPayloadForPetSupply(supply);
    await onQuickAddShopItem(payload.name, payload.quantity, payload.category, {
      quantityValue: payload.quantityValue,
      unit: payload.unit,
      storeHint: payload.storeHint,
      priority: payload.priority,
      isFood: payload.isFood,
    });
    setAddedLowSupplyKeys((prev) => ({ ...prev, [supply.key]: true }));
    window.setTimeout(() => {
      setAddedLowSupplyKeys((prev) => ({ ...prev, [supply.key]: false }));
    }, 3000);
  };

  // Prioritize unread shopping_report (missing items), then newest unread notification
  const featuredNotification =
    unreadNotifications.find(
      (n) => n.type === 'shopping_report' && n.missingItems && n.missingItems.length > 0
    ) ??
    unreadNotifications[0] ??
    null;

  const handleQuickShopSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = shopQuickItem.trim();
    if (!trimmed) return;
    await onQuickAddShopItem(trimmed, '1 szt.', 'Warzywa i owoce');
    setShopQuickItem('');
    setShopAddedFeedback(`Dopisano „${trimmed}” do listy zakupów!`);
    window.setTimeout(() => setShopAddedFeedback(null), 2800);
  };

  const handleSignalTap = (signal: QuickSignal) => {
    void onSendSignal(signal);
    setRecentSignalId(signal.id);
    window.setTimeout(() => {
      setRecentSignalId((prev) => (prev === signal.id ? null : prev));
    }, 2400);
  };

  const handleNoteSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingNote(true);
    try {
      await onSavePinnedNote(noteDraft);
      setEditingNote(false);
    } finally {
      setSavingNote(false);
    }
  };

  const budgetBarTone =
    weeklyBudget.tone === 'red'
      ? 'bg-rose-400'
      : weeklyBudget.tone === 'amber'
        ? 'bg-amber-400'
        : 'bg-emerald-400';

  const budgetTextTone =
    weeklyBudget.tone === 'red'
      ? 'text-rose-300'
      : weeklyBudget.tone === 'amber'
        ? 'text-amber-300'
        : 'text-emerald-300';

  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-6 lg:grid-cols-12">
      {/* ================================================================= */}
      {/* CONDITIONAL LIVE ALERTS (Partner Shopping / Study Support / Expiring) */}
      {/* ================================================================= */}
      <AnimatePresence>
        {partnerIsShopping && partner && (
          <motion.section
            initial={{ opacity: 0, y: -10, scale: 0.99 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -8, scale: 0.99 }}
            transition={{ duration: 0.2 }}
            aria-label="Partner jest teraz w sklepie"
            className="md:col-span-6 lg:col-span-12 rounded-2xl border border-[var(--accent-border)] bg-[var(--accent-soft)] p-4 shadow-lg shadow-black/20"
          >
            <div className="flex items-center gap-2.5">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--accent)] text-[#09090B]">
                <ShoppingBag className="h-4 w-4" strokeWidth={1.75} />
              </span>
              <div className="min-w-0">
                <p className="text-sm font-semibold text-[var(--text-primary)]">
                  {partner.firstName} jest teraz w sklepie! Dopisz coś na szybko:
                </p>
                {partner.returnHint && (
                  <p className="text-xs text-[var(--text-secondary)]">
                    Powrót: {partner.returnHint}
                  </p>
                )}
              </div>
            </div>

            <form onSubmit={(e) => void handleQuickShopSubmit(e)} className="mt-3 flex gap-2">
              <label htmlFor="partner-shop-quick-add" className="sr-only">
                Produkt do dopisania
              </label>
              <input
                id="partner-shop-quick-add"
                type="text"
                value={shopQuickItem}
                onChange={(e) => setShopQuickItem(e.target.value)}
                placeholder="np. Mleko, Chleb, Banany..."
                className="min-h-[44px] min-w-0 flex-1 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-canvas)]/90 px-3.5 py-2 text-base text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] focus:outline-none"
              />
              <button
                type="submit"
                disabled={!shopQuickItem.trim()}
                className="inline-flex min-h-[44px] shrink-0 items-center justify-center rounded-xl bg-[var(--accent-solid)] px-4 py-2 text-sm font-semibold text-[var(--accent-solid-text)] transition-opacity hover:opacity-90 disabled:opacity-40"
              >
                Dodaj
              </button>
            </form>

            {shopAddedFeedback && (
              <p
                role="status"
                className="mt-2 inline-flex items-center gap-1.5 text-xs font-medium text-emerald-300"
              >
                <Check className="h-4 w-4 shrink-0 text-emerald-400" strokeWidth={1.75} />
                <span>{shopAddedFeedback}</span>
              </p>
            )}
          </motion.section>
        )}
      </AnimatePresence>

      {studyModeBanner && (
        <section
          aria-label="Tryb Nauki — wsparcie dla partnera"
          className="md:col-span-6 lg:col-span-12 rounded-2xl border border-rose-400/40 bg-rose-500/12 p-4 sm:p-5"
        >
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-rose-500/20 text-rose-300">
              <BookOpen className="h-5 w-5" strokeWidth={1.75} />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-full border border-rose-400/40 bg-rose-500/20 px-2 py-0.5 text-[11px] font-semibold text-rose-200">
                  Tryb Nauki · Wsparcie
                </span>
                <span className="text-[11px] text-rose-200/80">
                  {studyModeBanner.exam.examType} · {studyModeBanner.exam.stressLevel}
                </span>
              </div>
              <p className="mt-1.5 text-sm font-medium leading-snug text-rose-50">
                {studyModeBanner.message}
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={onNavigateShopping}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-rose-500 px-3 text-xs font-semibold text-white hover:bg-rose-400"
                >
                  <ShoppingBag className="h-3.5 w-3.5" strokeWidth={1.75} />
                  Ogarnę zakupy
                </button>
                <button
                  type="button"
                  onClick={onNavigatePlan}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-rose-400/35 bg-black/20 px-3 text-xs font-semibold text-rose-100 hover:bg-black/30"
                >
                  Zobacz zaliczenia
                </button>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* ================================================================= */}
      {/* BENTO ROW 1: AI DAILY BRIEFING HERO (8 cols) + AI COMMAND BAR (4 cols) */}
      {/* ================================================================= */}
      <div className="md:col-span-6 lg:col-span-8">
        <ErrorBoundary variant="widget" widgetName="Podsumowanie dnia AI">
          <DailyBriefingCard input={dailyBriefingInput} />
        </ErrorBoundary>
      </div>

      <SpotlightCard
        as="section"
        aria-label="Szybkie polecenie AI"
        className="md:col-span-6 lg:col-span-4 flex flex-col justify-between rounded-2xl p-5 space-y-4"
      >
        <div className="space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--text-primary)]">
              <Sparkles className="h-4 w-4 text-[var(--accent)]" strokeWidth={1.75} />
              <span>Polecenie AI</span>
            </span>
            <span className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-white/[0.04] px-2 py-0.5 font-mono text-[10px] text-[var(--text-muted)]">
              <Command className="h-2.5 w-2.5" strokeWidth={1.75} />K
            </span>
          </div>

          <button
            type="button"
            onClick={() => onOpenCommandPalette()}
            className="group flex min-h-[52px] w-full items-center justify-between gap-2.5 rounded-xl border border-[var(--accent-border)] bg-[var(--bg-canvas)]/85 px-3.5 py-2.5 text-left transition-colors hover:border-[var(--accent)] hover:bg-[var(--bg-elevated)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring-focus)]"
          >
            <span className="truncate text-xs text-[var(--text-secondary)] group-hover:text-[var(--text-primary)]">
              Wpisz po polsku wydatek, zakupy lub zadanie...
            </span>
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[var(--accent-soft)] text-[var(--accent)]">
              <ArrowUpRight className="h-4 w-4" strokeWidth={1.75} />
            </span>
          </button>
        </div>

        {/* Fast 1-tap AI shortcuts & quick actions */}
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() =>
              onOpenCommandPalette('Kupiłem mleko i chleb za 24,50 zł w Biedronce')
            }
            className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-white/[0.03] px-2.5 py-2 text-xs font-medium text-[var(--text-primary)] transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--bg-elevated)]"
          >
            <Receipt className="h-3.5 w-3.5 text-rose-400" strokeWidth={1.75} />
            <span>Wydatek AI</span>
          </button>

          <button
            type="button"
            onClick={() =>
              onOpenCommandPalette(
                'Dodaj do zakupów kawę ziarnistą, awokado i ręcznik papierowy'
              )
            }
            className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-white/[0.03] px-2.5 py-2 text-xs font-medium text-[var(--text-primary)] transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--bg-elevated)]"
          >
            <ShoppingBag className="h-3.5 w-3.5 text-emerald-400" strokeWidth={1.75} />
            <span>Zakupy AI</span>
          </button>

          <button
            type="button"
            onClick={() => onOpenQuickAdd('menu')}
            className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-white/[0.03] px-2.5 py-2 text-xs font-medium text-[var(--text-secondary)] transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
          >
            <Plus className="h-3.5 w-3.5 text-[var(--accent)]" strokeWidth={1.75} />
            <span>Dodaj ręcznie</span>
          </button>

          {onOpenVoiceAssistant ? (
            <button
              type="button"
              onClick={onOpenVoiceAssistant}
              className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-white/[0.03] px-2.5 py-2 text-xs font-medium text-[var(--text-secondary)] transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
            >
              <Mic className="h-3.5 w-3.5 text-[var(--accent)]" strokeWidth={1.75} />
              <span>Głosowo</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() =>
                onOpenCommandPalette('Przypomnij żeby jutro opłacić rachunek za prąd')
              }
              className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-white/[0.03] px-2.5 py-2 text-xs font-medium text-[var(--text-secondary)] transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
            >
              <CheckSquare className="h-3.5 w-3.5 text-amber-300" strokeWidth={1.75} />
              <span>Zadanie AI</span>
            </button>
          )}
        </div>
      </SpotlightCard>

      {/* ================================================================= */}
      {/* BENTO ROW 2: 4 LIVE GLANCEABLE METRIC TILES (Click -> Full View)  */}
      {/* ================================================================= */}

      {/* Tile 1: Monthly Budget Pulse -> Finanse */}
      <SpotlightCard
        as="button"
        type="button"
        onClick={onNavigateFinance}
        className="group md:col-span-3 lg:col-span-3 flex flex-col justify-between rounded-2xl p-4 text-left transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--bg-elevated)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring-focus)]"
      >
        <div className="flex items-center justify-between gap-2">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/[0.05] text-emerald-400">
            <Wallet className="h-4 w-4" strokeWidth={1.75} />
          </span>
          <ArrowUpRight
            className="h-4 w-4 text-[var(--text-muted)] transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-[var(--text-primary)]"
            strokeWidth={1.75}
          />
        </div>

        <div className="mt-3.5 space-y-1">
          <p className="text-xs font-medium text-[var(--text-secondary)]">
            Puls budżetu · Miesiąc
          </p>
          <p className="font-mono text-xl font-bold tracking-tight text-[var(--text-primary)] tabular-nums">
            {formatPln(animatedMonthlySpent)}
          </p>
        </div>

        <div className="mt-3 space-y-1.5">
          <div className="flex items-center justify-between text-[11px] tabular-nums">
            <span className="text-[var(--text-muted)]">Tydzień pozostało</span>
            <span className={`font-mono font-semibold ${budgetTextTone}`}>
              {formatPln(animatedWeeklyRemaining)}
            </span>
          </div>
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/[0.06]">
            <div
              className={`h-full rounded-full transition-all ${budgetBarTone}`}
              style={{ width: `${weeklyBudget.percentUsed}%` }}
            />
          </div>
        </div>
      </SpotlightCard>

      {/* Tile 2: Today's Tasks -> Plan */}
      <SpotlightCard
        as="button"
        type="button"
        onClick={onNavigatePlan}
        className="group md:col-span-3 lg:col-span-3 flex flex-col justify-between rounded-2xl p-4 text-left transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--bg-elevated)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring-focus)]"
      >
        <div className="flex items-center justify-between gap-2">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/[0.05] text-amber-300">
            <CheckSquare className="h-4 w-4" strokeWidth={1.75} />
          </span>
          {dueTodayOrOverdueTodos.length > 0 ? (
            <span className="rounded-full border border-amber-400/30 bg-amber-500/12 px-2 py-0.5 font-mono text-[10px] font-semibold text-amber-200 tabular-nums">
              {dueTodayOrOverdueTodos.length} na dziś
            </span>
          ) : (
            <ArrowUpRight
              className="h-4 w-4 text-[var(--text-muted)] transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-[var(--text-primary)]"
              strokeWidth={1.75}
            />
          )}
        </div>

        <div className="mt-3.5 space-y-1">
          <p className="text-xs font-medium text-[var(--text-secondary)]">
            Zadania i Plan dziś
          </p>
          <p className="font-mono text-lg font-bold tracking-tight text-[var(--text-primary)] tabular-nums">
            {formatPolishCount(animatedOpenTodosCount, PL_NOUNS.openTask)}
          </p>
        </div>

        <p className="mt-3 truncate text-[11px] text-[var(--text-secondary)] tabular-nums">
          {dueTodayOrOverdueTodos[0]
            ? `Pilne: ${dueTodayOrOverdueTodos[0].title}`
            : openTodos[0]
              ? `Następne: ${openTodos[0].title}`
              : `Dziś: ${formatPolishCount(todayEvents.length, PL_NOUNS.event)}`}
        </p>
      </SpotlightCard>

      {/* Tile 3: Active Shopping List -> Zakupy */}
      <SpotlightCard
        as="button"
        type="button"
        onClick={onNavigateShopping}
        className="group md:col-span-3 lg:col-span-3 flex flex-col justify-between rounded-2xl p-4 text-left transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--bg-elevated)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring-focus)]"
      >
        <div className="flex items-center justify-between gap-2">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/[0.05] text-indigo-300">
            <ShoppingBag className="h-4 w-4" strokeWidth={1.75} />
          </span>
          {urgentShoppingCount > 0 ? (
            <span className="rounded-full border border-rose-400/30 bg-rose-500/12 px-2 py-0.5 font-mono text-[10px] font-semibold text-rose-200 tabular-nums">
              {urgentShoppingCount} pilne
            </span>
          ) : (
            <ArrowUpRight
              className="h-4 w-4 text-[var(--text-muted)] transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-[var(--text-primary)]"
              strokeWidth={1.75}
            />
          )}
        </div>

        <div className="mt-3.5 space-y-1">
          <p className="text-xs font-medium text-[var(--text-secondary)]">
            Lista zakupów
          </p>
          <p className="font-mono text-lg font-bold tracking-tight text-[var(--text-primary)] tabular-nums">
            {formatPolishCount(animatedActiveShoppingCount, PL_NOUNS.product)}
          </p>
        </div>

        <p className="mt-3 truncate text-[11px] text-[var(--text-secondary)]">
          {activeShoppingItems.length > 0
            ? activeShoppingItems
                .slice(0, 2)
                .map((i) => i.name)
                .join(', ')
            : 'Lista zakupów jest pusta'}
        </p>
      </SpotlightCard>

      {/* Tile 4: Partner Sync & Goals -> Finanse */}
      <SpotlightCard
        as="button"
        type="button"
        onClick={onNavigateFinance}
        className="group md:col-span-3 lg:col-span-3 flex flex-col justify-between rounded-2xl p-4 text-left transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--bg-elevated)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring-focus)]"
      >
        <div className="flex items-center justify-between gap-2">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/[0.05] text-indigo-400">
            <Target className="h-4 w-4" strokeWidth={1.75} />
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/25 bg-emerald-500/10 px-2 py-0.5 text-[10px] font-medium text-emerald-300">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
            {partner ? `${partner.firstName}: ${partner.status}` : 'Na żywo'}
          </span>
        </div>

        <div className="mt-3.5 space-y-1">
          <p className="truncate text-xs font-medium text-[var(--text-secondary)]">
            {primaryGoal ? `Cel: ${primaryGoal.title}` : 'Wspólne cele'}
          </p>
          <p className="font-mono text-xl font-bold tracking-tight text-[var(--text-primary)] tabular-nums">
            {primaryGoal
              ? `${animatedPrimaryGoalPct}%`
              : formatPolishCount(savingsGoals.length, PL_NOUNS.goal)}
            {primaryGoal && (
              <span className="ml-1.5 font-sans text-xs font-medium text-[var(--text-muted)]">
                ({formatPln(animatedPrimaryGoalCurrent)})
              </span>
            )}
          </p>
        </div>

        <div className="mt-3 space-y-1.5">
          {primaryGoal ? (
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/[0.06]">
              <div
                className="h-full rounded-full bg-[var(--accent)] transition-all"
                style={{ width: `${primaryGoalPct}%` }}
              />
            </div>
          ) : (
            <p className="truncate text-[11px] text-[var(--text-secondary)]">
              Dodaj wspólny cel oszczędnościowy
            </p>
          )}
        </div>
      </SpotlightCard>

      {/* ================================================================= */}
      {/* ACTIVITY STRIPS (Unread Partner Alert + Expiring Food Strip)      */}
      {/* ================================================================= */}
      {featuredNotification ? (
        <section
          aria-labelledby="unread-alert-heading"
          className="md:col-span-6 lg:col-span-12 rounded-2xl border border-[var(--accent-border)] bg-[var(--bg-elevated)]/80 p-4"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-3 min-w-0">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--accent-soft)] text-[var(--accent)]">
                {featuredNotification.type === 'shopping_report' ? (
                  <ShoppingBag className="h-4 w-4" strokeWidth={1.75} />
                ) : (
                  <Bell className="h-4 w-4" strokeWidth={1.75} />
                )}
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                  <h2
                    id="unread-alert-heading"
                    className="text-sm font-semibold text-[var(--text-primary)]"
                  >
                    {featuredNotification.title}
                  </h2>
                  <span className="text-[11px] text-[var(--text-muted)] tabular-nums">
                    {featuredNotification.senderName} · {featuredNotification.createdAt}
                  </span>
                </div>
                <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">
                  {featuredNotification.body}
                </p>

                {featuredNotification.missingItems &&
                  featuredNotification.missingItems.length > 0 && (
                    <div className="mt-2.5 flex flex-wrap gap-1.5">
                      {featuredNotification.missingItems.map((missing, idx) => (
                        <span
                          key={`${missing}-${idx}`}
                          className="rounded-lg border border-amber-400/25 bg-amber-500/10 px-2 py-1 text-xs text-amber-200"
                        >
                          {missing}
                        </span>
                      ))}
                    </div>
                  )}

                <div className="mt-3 flex flex-wrap items-center gap-2">
                  {featuredNotification.type === 'shopping_report' &&
                  featuredNotification.missingItems &&
                  featuredNotification.missingItems.length > 0 ? (
                    <>
                      <button
                        type="button"
                        onClick={() => void onClaimMissingItems(featuredNotification)}
                        className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-[var(--accent-solid)] px-3 py-1.5 text-xs font-semibold text-[var(--accent-solid-text)] transition-opacity hover:opacity-90"
                      >
                        <ShoppingBag className="h-3.5 w-3.5" strokeWidth={1.75} />
                        <span>Ja dokupię po drodze</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void onMarkNotificationRead(featuredNotification.id)}
                        className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/70 px-3 py-1.5 text-xs font-medium text-[var(--text-primary)] hover:border-[var(--border-strong)]"
                      >
                        <Check className="h-3.5 w-3.5 text-[var(--accent)]" strokeWidth={1.75} />
                        <span>Zostaw na liście</span>
                      </button>
                    </>
                  ) : (
                    <>
                      {featuredNotification.type === 'shopping_report' && (
                        <button
                          type="button"
                          onClick={onNavigateShopping}
                          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-[var(--accent-solid)] px-3 py-1.5 text-xs font-semibold text-[var(--accent-solid-text)]"
                        >
                          <ShoppingBag className="h-3.5 w-3.5" strokeWidth={1.75} />
                          <span>Otwórz listę zakupów</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => void onMarkNotificationRead(featuredNotification.id)}
                        className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/70 px-3 py-1.5 text-xs font-medium text-[var(--text-primary)] hover:border-[var(--border-strong)]"
                      >
                        <Check className="h-3.5 w-3.5 text-[var(--accent)]" strokeWidth={1.75} />
                        <span>Przeczytane</span>
                      </button>
                    </>
                  )}
                  {unreadNotifications.length > 1 && (
                    <button
                      type="button"
                      onClick={onOpenNotifications}
                      className="min-h-[38px] px-2 text-xs font-medium text-[var(--accent)] hover:underline tabular-nums"
                    >
                      Wszystkie ({unreadNotifications.length})
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>
        </section>
      ) : (
        <button
          type="button"
          onClick={onOpenNotifications}
          className="md:col-span-6 lg:col-span-12 flex w-full min-h-[44px] items-center justify-between gap-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)]/70 px-4 py-3 text-left text-xs text-[var(--text-secondary)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
        >
          <span className="flex items-center gap-2">
            <Bell className="h-3.5 w-3.5 text-[var(--text-muted)]" strokeWidth={1.75} />
            <span>Brak nieprzeczytanych powiadomień od partnera</span>
          </span>
          <span className="shrink-0 font-medium text-[var(--accent)]">Historia</span>
        </button>
      )}

      {expiringPantryItems.length > 0 && (
        <section
          aria-label="Produkty z krótkim terminem ważności"
          className="md:col-span-6 lg:col-span-12 flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border border-amber-500/35 bg-amber-500/10 px-4 py-3"
        >
          <div className="flex items-start gap-2.5 min-w-0">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" strokeWidth={1.75} />
            <div className="min-w-0">
              <p className="text-xs font-semibold text-amber-200 tabular-nums">
                Zużyj z lodówki ({expiringPantryItems.length}):
              </p>
              <p className="mt-0.5 text-xs text-amber-100/85">
                {expiringPantryItems
                  .slice(0, 3)
                  .map(({ item, warning }) => `${item.name} (${warning.label})`)
                  .join(' · ')}
              </p>
            </div>
          </div>
          {onNavigatePantry && (
            <button
              type="button"
              onClick={onNavigatePantry}
              className="inline-flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-xl bg-amber-400 px-3 py-1 text-xs font-semibold text-[#09090B] transition-opacity hover:opacity-90"
            >
              <ChefHat className="h-3.5 w-3.5" strokeWidth={1.75} />
              <span>Lodówka AI</span>
            </button>
          )}
        </section>
      )}

      {/* ================================================================= */}
      {/* BENTO ROW 3: PARTNER STATUS (7 cols) + PLAN NA DZIŚ (5 cols)      */}
      {/* ================================================================= */}
      <section
        aria-labelledby="statusy-heading"
        className="obsidian-card md:col-span-6 lg:col-span-7 rounded-2xl p-4 sm:p-5"
      >
        <div className="flex items-center justify-between gap-2">
          <h2 id="statusy-heading" className="text-sm font-semibold text-[var(--text-primary)]">
            Gdzie jesteśmy
          </h2>
          <span className="inline-flex items-center gap-1.5 text-xs text-[var(--text-muted)]">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
            Na żywo
          </span>
        </div>

        <div className="mt-3.5 grid gap-3 sm:grid-cols-2">
          {partners.map((person) => {
            const isSelf = person.id === currentUser?.id;
            return (
              <div
                key={person.id}
                className="flex items-center justify-between gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/65 px-3.5 py-3"
              >
                <div className="flex items-center gap-3 min-w-0">
                  {person.photoURL ? (
                    <img
                      src={person.photoURL}
                      alt={person.firstName}
                      referrerPolicy="no-referrer"
                      className="h-10 w-10 shrink-0 rounded-full border border-[var(--border-strong)] object-cover"
                    />
                  ) : (
                    <div
                      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-xs font-semibold text-[#09090B]"
                      style={{ backgroundColor: person.accentHex }}
                    >
                      {person.initials}
                    </div>
                  )}
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-[var(--text-primary)]">
                      {person.firstName}
                      {isSelf ? ' (Ty)' : ''}
                    </p>
                    <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-[var(--text-secondary)]">
                      <span className="font-medium text-[var(--text-primary)]">
                        {person.status}
                      </span>
                      {person.returnHint && (
                        <span className="inline-flex items-center gap-1 rounded-md bg-[var(--accent-soft)] px-1.5 py-0.5 text-[11px] font-medium text-[var(--accent)] tabular-nums">
                          <Clock className="h-2.5 w-2.5" strokeWidth={1.75} />
                          {person.returnHint}
                        </span>
                      )}
                      <span className="text-[11px] text-[var(--text-muted)] tabular-nums">
                        · {person.statusUpdatedAt}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        <div className="mt-4">
          <p className="mb-2 text-xs text-[var(--text-secondary)]">Twój status</p>
          <div
            className="flex flex-wrap gap-2"
            role="group"
            aria-label="Zmień swój status"
          >
            {STATUS_OPTIONS.map((status) => {
              const isSelected = currentUser?.status === status;
              return (
                <button
                  key={status}
                  type="button"
                  onClick={() => void onUpdateStatus(status)}
                  aria-pressed={isSelected}
                  className={`min-h-[38px] rounded-xl px-3 py-1.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring-focus)] ${
                    isSelected
                      ? 'bg-[var(--accent-solid)] text-[var(--accent-solid-text)]'
                      : 'border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/70 text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {status}
                </button>
              );
            })}
          </div>
        </div>

        <div className="mt-3.5 border-t border-[var(--border-subtle)] pt-3">
          <div className="mb-2 flex items-center justify-between gap-2">
            <p className="text-xs text-[var(--text-secondary)]">
              Kiedy wrócisz? <span className="text-[var(--text-muted)]">(opcjonalnie)</span>
            </p>
            {currentUser?.returnHint && (
              <button
                type="button"
                onClick={() => void onUpdateReturnHint(null)}
                className="text-[11px] font-medium text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              >
                Wyczyść
              </button>
            )}
          </div>
          <div
            className="flex gap-2 overflow-x-auto pb-0.5 no-scrollbar"
            role="group"
            aria-label="Ustaw czas powrotu"
          >
            {RETURN_HINT_OPTIONS.map((hint) => {
              const isSelected = currentUser?.returnHint === hint;
              return (
                <button
                  key={hint}
                  type="button"
                  onClick={() => void onUpdateReturnHint(isSelected ? null : hint)}
                  aria-pressed={isSelected}
                  className={`inline-flex min-h-[36px] shrink-0 items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-medium whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring-focus)] ${
                    isSelected
                      ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent)]'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)]/50 text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <Clock className="h-3 w-3" strokeWidth={1.75} />
                  <span>{hint}</span>
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* Plan na dziś */}
      <section
        aria-labelledby="plan-today-heading"
        className="obsidian-card md:col-span-6 lg:col-span-5 flex flex-col justify-between rounded-2xl p-4 sm:p-5"
      >
        <div>
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Calendar className="h-4 w-4 text-[var(--accent)]" strokeWidth={1.75} />
              <h2
                id="plan-today-heading"
                className="text-sm font-semibold text-[var(--text-primary)]"
              >
                Plan na dziś
              </h2>
            </div>
            <button
              type="button"
              onClick={onNavigatePlan}
              className="inline-flex min-h-[38px] items-center gap-1 rounded-lg px-2 text-xs font-medium text-[var(--accent)] transition-opacity hover:opacity-80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring-focus)]"
            >
              <span>Cały tydzień</span>
              <ChevronRight className="h-3.5 w-3.5" strokeWidth={1.75} />
            </button>
          </div>

          {todayEvents.length === 0 ? (
            <EmptyState
              icon={Calendar}
              tone="indigo"
              compact
              className="mt-4"
              title="Brak zaplanowanych wydarzeń na dzisiaj"
              description="Dodaj wspólny plan, zajęcia na uczelni lub zmianę w pracy, aby partner widział Twój dzień."
              action={{
                label: 'Dodaj wydarzenie',
                icon: Plus,
                onClick: () => onOpenQuickAdd('event'),
              }}
            />
          ) : (
            <ul className="mt-3 divide-y divide-[var(--border-subtle)]">
              {todayEvents.slice(0, 5).map((ev) => {
                const display = getDisplayEventForViewer(ev, currentUserId);
                const meta =
                  SCHEDULE_CATEGORY_META[ev.category] ??
                  SCHEDULE_CATEGORY_META['Wspólne'];
                return (
                  <li
                    key={ev.id}
                    className="flex items-start justify-between gap-3 py-3 first:pt-1 last:pb-0"
                  >
                    <div className="min-w-0">
                      <p className="flex items-center gap-1.5 truncate text-sm font-medium text-[var(--text-primary)]">
                        {display.isMasked ? (
                          <Lock className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" strokeWidth={1.75} />
                        ) : (
                          <span
                            className={`h-2 w-2 shrink-0 rounded-full ${meta.dotBg}`}
                          />
                        )}
                        <span className="truncate">{display.title}</span>
                      </p>
                      <p className="mt-0.5 truncate text-xs text-[var(--text-secondary)]">
                        {display.isMasked ? 'Zajęty' : meta.label} · {ev.ownerName}
                        {display.location ? ` · ${display.location}` : ''}
                      </p>
                    </div>
                    <span className="shrink-0 font-mono text-xs text-[var(--text-secondary)] tabular-nums">
                      {ev.startTime}–{ev.endTime}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </section>

      {/* ================================================================= */}
      {/* BENTO ROW 4: STREFA KOTA (7 cols) + BILANS DNIA & NOTATKA (5 cols) */}
      {/* ================================================================= */}
      <div className="md:col-span-6 lg:col-span-7 space-y-4">
        <section
          aria-labelledby="cat-widget-heading"
          className="obsidian-card rounded-2xl p-4 sm:p-5"
        >
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--accent-soft)] text-[var(--accent)]">
                <Cat className="h-5 w-5" strokeWidth={1.75} />
              </div>
              <div className="min-w-0">
                <h2
                  id="cat-widget-heading"
                  className="truncate text-sm font-semibold text-[var(--text-primary)]"
                >
                  Strefa Kota – Dziś · {petCare.petName}
                </h2>
                <p className="text-xs text-[var(--text-secondary)]">
                  Dotknij kafelek — partner dostanie powiadomienie
                </p>
              </div>
            </div>
            <span className="shrink-0 font-mono text-sm font-semibold text-[var(--accent)] tabular-nums">
              {petProgress.completed}/{petProgress.total}
            </span>
          </div>

          {lowPetSupplies.length > 0 && (
            <div
              role="alert"
              className="mt-3.5 rounded-2xl border border-rose-500/40 bg-rose-500/12 p-3 space-y-2.5"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-start gap-2 min-w-0">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" strokeWidth={1.75} />
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-rose-200">
                      Kończą się zapasy dla {petCare.petName}!
                    </p>
                    <p className="mt-0.5 text-xs text-rose-200/80 tabular-nums">
                      {lowPetSupplies
                        .map((s) => `${s.name} (${s.percent}%)`)
                        .join(', ')}
                    </p>
                  </div>
                </div>
                {onNavigateHomePet && (
                  <button
                    type="button"
                    onClick={onNavigateHomePet}
                    className="shrink-0 text-[11px] font-medium text-rose-200 underline hover:text-white"
                  >
                    SyncPet
                  </button>
                )}
              </div>

              <div className="flex flex-wrap gap-2">
                {lowPetSupplies.map((supply) => {
                  const isAdded = Boolean(addedLowSupplyKeys[supply.key]);
                  return (
                    <button
                      key={supply.key}
                      type="button"
                      onClick={() => void handleQuickAddLowPetSupply(supply)}
                      className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors ${
                        isAdded
                          ? 'border border-emerald-400/35 bg-emerald-500/20 text-emerald-200'
                          : 'bg-rose-500 text-white hover:bg-rose-400'
                      }`}
                    >
                      {isAdded ? (
                        <>
                          <Check className="h-3.5 w-3.5" strokeWidth={1.75} />
                          <span>Dodano „{supply.name}” na listę!</span>
                        </>
                      ) : (
                        <>
                          <ShoppingBag className="h-3.5 w-3.5" strokeWidth={1.75} />
                          <span>Dodaj „{supply.name}” do listy zakupów</span>
                        </>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div className="mt-4 grid grid-cols-2 gap-3">
            {normalizedPetTasks.map((task) => {
              const Icon = PET_ICON_MAP[task.key];
              return (
                <motion.button
                  key={task.key}
                  type="button"
                  whileTap={{ scale: 0.98 }}
                  onClick={() => void onTogglePetTask(task.key)}
                  aria-pressed={task.completed}
                  className={`flex min-h-[108px] flex-col justify-between rounded-2xl border p-4 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring-focus)] ${
                    task.completed
                      ? 'border-[var(--accent-border)] bg-[var(--accent-soft)]'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 hover:border-[var(--border-strong)]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <Icon
                      className={`h-5 w-5 ${
                        task.completed
                          ? 'text-[var(--accent)]'
                          : 'text-[var(--text-secondary)]'
                      }`}
                      strokeWidth={1.75}
                    />
                    <span
                      className={`flex h-6 w-6 items-center justify-center rounded-full border text-xs ${
                        task.completed
                          ? 'border-[var(--accent)] bg-[var(--accent)] text-[#09090B]'
                          : 'border-[var(--border-strong)] text-transparent'
                      }`}
                    >
                      <Check className="h-3.5 w-3.5" strokeWidth={1.75} />
                    </span>
                  </div>

                  <div className="mt-3">
                    <p className="text-sm font-semibold text-[var(--text-primary)]">
                      {task.label}
                    </p>
                    <p className="mt-0.5 truncate text-xs text-[var(--text-secondary)]">
                      {task.completed
                        ? `${task.completedBy ?? 'Zrobione'} · ${task.completedAt ?? 'teraz'}`
                        : task.subtitle}
                    </p>
                  </div>
                </motion.button>
              );
            })}
          </div>
        </section>

        {/* Szybkie sygnały */}
        <section
          aria-labelledby="signals-heading"
          className="obsidian-card rounded-2xl p-4 sm:p-5"
        >
          <div className="flex items-center justify-between gap-2">
            <h2 id="signals-heading" className="text-sm font-semibold text-[var(--text-primary)]">
              Szybkie sygnały
            </h2>
            <span className="text-xs text-[var(--text-muted)]">1 dotknięcie</span>
          </div>

          <div className="mt-3 flex gap-2.5 overflow-x-auto pb-1 no-scrollbar">
            {QUICK_PINGS.map((signal) => {
              const isSent = recentSignalId === signal.id;
              return (
                <motion.button
                  key={signal.id}
                  type="button"
                  whileTap={{ scale: 0.97 }}
                  onClick={() => handleSignalTap(signal)}
                  className={`inline-flex min-h-[44px] shrink-0 items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-medium whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring-focus)] ${
                    isSent
                      ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--text-primary)]'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 text-[var(--text-primary)] hover:border-[var(--border-strong)]'
                  }`}
                >
                  <span>{isSent ? 'Wysłano!' : signal.label}</span>
                  {isSent ? (
                    <Check className="h-3.5 w-3.5 shrink-0 text-[var(--accent)]" strokeWidth={1.75} />
                  ) : (
                    <Send className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" strokeWidth={1.75} />
                  )}
                </motion.button>
              );
            })}
          </div>
        </section>
      </div>

      {/* Right Column: Bilans dnia + Szybka notatka */}
      <div className="md:col-span-6 lg:col-span-5 space-y-4">
        {partnerWorkloads.length > 0 && (
          <section
            aria-labelledby="day-balance-heading"
            className="obsidian-card rounded-2xl p-4 sm:p-5 space-y-3.5"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Scale className="h-4 w-4 text-[var(--accent)]" strokeWidth={1.75} />
                <h2
                  id="day-balance-heading"
                  className="text-sm font-semibold text-[var(--text-primary)]"
                >
                  Bilans dnia
                </h2>
              </div>
              {onNavigateChores && (
                <button
                  type="button"
                  onClick={onNavigateChores}
                  className="text-xs font-medium text-[var(--accent)] hover:underline"
                >
                  Sprzątanie
                </button>
              )}
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              {partnerWorkloads.map((wl) => {
                const badgeStyle =
                  wl.label === 'Ciężki dzień'
                    ? 'border-rose-400/35 bg-rose-500/15 text-rose-200'
                    : wl.label === 'Normalny'
                      ? 'border-sky-400/35 bg-sky-500/15 text-sky-200'
                      : 'border-emerald-400/35 bg-emerald-500/15 text-emerald-200';
                return (
                  <div
                    key={wl.uid}
                    className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/70 p-3 space-y-1.5"
                  >
                    <p className="truncate text-xs font-semibold text-[var(--text-primary)]">
                      {wl.firstName}
                      {wl.uid === currentUser?.id ? ' (Ty)' : ''}
                    </p>
                    <span
                      className={`inline-block rounded-md border px-2 py-0.5 text-[11px] font-semibold ${badgeStyle}`}
                    >
                      {wl.label}
                    </span>
                    <p className="text-[11px] leading-snug text-[var(--text-muted)]">
                      {wl.summary}
                    </p>
                  </div>
                );
              })}
            </div>

            {takenOverToast && (
              <div
                role="status"
                className="flex items-center gap-2 rounded-xl border border-emerald-400/35 bg-emerald-500/15 px-3 py-2 text-xs font-medium text-emerald-200"
              >
                <Check className="h-3.5 w-3.5 shrink-0 text-emerald-400" strokeWidth={1.75} />
                <span>{takenOverToast}</span>
              </div>
            )}

            {partnerHeavyDay && partner && partnerTakeoverChores.length > 0 && onTakeoverChore && (
              <div className="rounded-2xl border border-rose-500/30 bg-rose-500/8 p-3 space-y-2.5">
                <div className="flex items-start gap-2">
                  <HeartHandshake className="mt-0.5 h-4 w-4 shrink-0 text-rose-300" strokeWidth={1.75} />
                  <p className="text-xs leading-relaxed text-[var(--text-primary)]">
                    <span className="font-semibold">{partner.firstName}</span> ma dziś ciężki dzień — możesz odciążyć ją/go 1 kliknięciem:
                  </p>
                </div>

                <div className="space-y-2">
                  {partnerTakeoverChores.map((chore) => (
                    <div
                      key={chore.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)]/90 px-3 py-2"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-xs font-semibold text-[var(--text-primary)]">
                          {chore.title}
                        </p>
                        <p className="text-[11px] text-[var(--text-muted)]">
                          {chore.room} · {chore.frequency}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => void handleTakeoverPartnerChore(chore)}
                        className="inline-flex min-h-[36px] shrink-0 items-center gap-1 rounded-xl bg-[var(--accent-solid)] px-3 py-1 text-[11px] font-semibold text-[var(--accent-solid-text)] transition-opacity hover:opacity-90"
                      >
                        <HeartHandshake className="h-3 w-3" strokeWidth={1.75} />
                        <span>Przejmę to dziś za Ciebie (+5 pkt)</span>
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </section>
        )}

        {/* Szybka notatka */}
        <section
          aria-labelledby="pinned-note-heading"
          className="obsidian-card rounded-2xl p-4 sm:p-5"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Pin className="h-4 w-4 text-[var(--accent)]" strokeWidth={1.75} />
              <h2
                id="pinned-note-heading"
                className="text-sm font-semibold text-[var(--text-primary)]"
              >
                Szybka notatka
              </h2>
            </div>
            {!editingNote && (
              <button
                type="button"
                onClick={() => setEditingNote(true)}
                className="inline-flex min-h-[38px] items-center gap-1 rounded-lg px-2 text-xs font-medium text-[var(--accent)] hover:bg-[var(--accent-soft)]"
              >
                <Pencil className="h-3 w-3" strokeWidth={1.75} />
                <span>Edytuj</span>
              </button>
            )}
          </div>

          {editingNote ? (
            <form onSubmit={(e) => void handleNoteSubmit(e)} className="mt-3 space-y-2.5">
              <input
                type="text"
                value={noteDraft}
                onChange={(e) => setNoteDraft(e.target.value)}
                placeholder="np. Obiad o 18, klucz w skrzynce"
                maxLength={200}
                autoFocus
                className="min-h-[44px] w-full min-w-0 rounded-xl border border-[var(--accent-border)] bg-[var(--bg-canvas)] px-3 py-2 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
              />
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setNoteDraft(pinnedNote);
                    setEditingNote(false);
                  }}
                  className="min-h-[38px] rounded-lg px-3 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                >
                  Anuluj
                </button>
                <button
                  type="submit"
                  disabled={savingNote}
                  className="min-h-[38px] rounded-xl bg-[var(--accent-solid)] px-3.5 text-xs font-semibold text-[var(--accent-solid-text)] disabled:opacity-50"
                >
                  {savingNote ? 'Zapisywanie...' : 'Zapisz'}
                </button>
              </div>
            </form>
          ) : (
            <button
              type="button"
              onClick={() => setEditingNote(true)}
              className="mt-2.5 block w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/60 px-3.5 py-2.5 text-left transition-colors hover:border-[var(--border-strong)]"
            >
              <p
                className={`text-sm ${
                  pinnedNote
                    ? 'text-[var(--text-primary)]'
                    : 'text-[var(--text-muted)] italic'
                }`}
              >
                {pinnedNote || 'Kliknij, aby przypiąć notatkę (np. Obiad o 18, klucz w skrzynce)...'}
              </p>
              {pinnedNote && pinnedNoteBy && (
                <p className="mt-1 text-[11px] text-[var(--text-muted)] tabular-nums">
                  {pinnedNoteBy}
                  {pinnedNoteAt ? ` · ${pinnedNoteAt}` : ''}
                </p>
              )}
            </button>
          )}
        </section>
      </div>

      {/* ================================================================= */}
      {/* BENTO ROW 5: 12-WEEK "MAPA RYTMU DOMU" HEATMAP (full width)       */}
      {/* ================================================================= */}
      <div className="md:col-span-6 lg:col-span-12">
        <ErrorBoundary variant="widget" widgetName="Mapa rytmu domu">
          <ActivityHeatmapCard
            expenses={expenses}
            chores={chores}
            todos={todos}
            shoppingItems={shoppingItems}
          />
        </ErrorBoundary>
      </div>

      {/* ================================================================= */}
      {/* BENTO ROW 6: LIVE ANALYTICS & PROGRESS CHARTS (full width)        */}
      {/* ================================================================= */}
      <div className="md:col-span-6 lg:col-span-12">
        <ErrorBoundary variant="widget" widgetName="Analityka domu i finansów">
          <HouseholdAnalyticsPanel
            idPrefix="dashboard-analytics"
            expenses={expenses}
            weeklyBudgetLimit={weeklyBudgetLimit}
            savingsGoals={savingsGoals}
            chores={chores}
            todos={todos}
            shoppingItems={shoppingItems}
            partners={partners}
          />
        </ErrorBoundary>
      </div>

      {/* ================================================================= */}
      {/* BENTO ROW 6: WEEKLY BRIEFING CARD (full width)                    */}
      {/* ================================================================= */}
      {onRefreshWeeklyBriefing && onOpenVoiceAssistant && (
        <div className="md:col-span-6 lg:col-span-12">
          <WeeklyBriefingCard
            briefing={weeklyBriefing}
            onRefreshBriefing={onRefreshWeeklyBriefing}
            onOpenVoiceAssistant={onOpenVoiceAssistant}
          />
        </div>
      )}
    </div>
  );
}

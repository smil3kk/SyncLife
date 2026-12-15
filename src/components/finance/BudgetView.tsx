import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  Check,
  CheckCircle2,
  Link2,
  Pencil,
  PiggyBank,
  Plus,
  Receipt,
  Scale,
  Trash2,
  Wallet,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';
import type {
  Expense,
  ExpenseCategory,
  ExpenseSplitMode,
  SavingsGoal,
  UserProfile,
  WishlistItem,
} from '../../types/synclife';
import type { AddHouseholdExpensePayload } from '../../services/syncLifeFirestore';
import { formatPln } from '../../utils/householdLogic';
import {
  ALL_EXPENSE_FORM_CATEGORIES,
  calculateLiveCoupleBalance,
  calculateMonthlyCategoryBreakdown,
  calculateStudentWeeklyBudget,
  calculateUrgentWishlistTotalPln,
  getRecurringBillDueAlert,
  STUDENT_EXPENSE_PRESETS,
} from '../../utils/financeHelpers';
import { BudgetGoalsSkeleton } from '../common/ViewSkeleton';
import { EmptyState } from '../common/EmptyState';
import { ErrorBoundary } from '../common/ErrorBoundary';
import { GoalSimulatorCard } from './GoalSimulatorCard';
import { FairSplitSettlementCard } from './FairSplitSettlementCard';

interface BudgetViewProps {
  expenses: Expense[];
  weeklyBudgetLimit: number;
  onUpdateWeeklyBudget: (limitPln: number) => void | Promise<void>;
  partners: UserProfile[];
  currentUserId: string;
  onAddExpense: (
    payload: AddHouseholdExpensePayload & { paidByUid?: string }
  ) => void | Promise<void>;
  onToggleBillPaid: (id: string) => void | Promise<void>;
  onDeleteExpense: (id: string) => void | Promise<void>;
  onSettleCouple: (params: {
    creditorName: string;
    debtorName: string;
    amountPln: number;
  }) => void | Promise<void>;
  savingsGoals: SavingsGoal[];
  savingsGoalsLoaded?: boolean;
  wishlist: WishlistItem[];
  onSeedSavingsGoals: () => void | Promise<void>;
  onAddSavingsGoal: (payload: {
    title: string;
    targetAmount: number;
    currentAmount?: number;
    syncWithWishlistUrgent?: boolean;
  }) => void | Promise<void>;
  onDepositSavingsGoal: (goalId: string, deltaPln: number) => void | Promise<void>;
  onToggleSavingsGoalSync: (goalId: string) => void | Promise<void>;
  onDeleteSavingsGoal: (goalId: string) => void | Promise<void>;
}

const SPLIT_OPTIONS: { value: ExpenseSplitMode; label: string }[] = [
  { value: 'po_polowie', label: '50 / 50' },
  { value: 'tylko_partner', label: '100% za partnera' },
  { value: 'tylko_ja', label: 'Tylko mój' },
  { value: 'wlasny', label: 'Własny (zł)' },
];

export function BudgetView({
  expenses,
  weeklyBudgetLimit,
  onUpdateWeeklyBudget,
  partners,
  currentUserId,
  onAddExpense,
  onToggleBillPaid,
  onDeleteExpense,
  onSettleCouple,
  savingsGoals,
  savingsGoalsLoaded = true,
  wishlist,
  onSeedSavingsGoals,
  onAddSavingsGoal,
  onDepositSavingsGoal,
  onToggleSavingsGoalSync,
  onDeleteSavingsGoal,
}: BudgetViewProps) {
  // Auto-seed default savings goals once if empty
  const seededGoalsRef = useRef(false);
  useEffect(() => {
    if (savingsGoalsLoaded && savingsGoals.length === 0 && !seededGoalsRef.current) {
      seededGoalsRef.current = true;
      void onSeedSavingsGoals();
    }
  }, [savingsGoalsLoaded, savingsGoals.length, onSeedSavingsGoals]);

  // 1. Weekly budget target inline editor
  const [editingLimit, setEditingLimit] = useState(false);
  const [limitDraft, setLimitDraft] = useState(String(weeklyBudgetLimit));
  useEffect(() => {
    if (!editingLimit) setLimitDraft(String(weeklyBudgetLimit));
  }, [weeklyBudgetLimit, editingLimit]);

  // 2. Settlement feedback
  const [settling, setSettling] = useState(false);
  const [settledToast, setSettledToast] = useState<string | null>(null);

  // 3. Fast Expense Form state
  const [expTitle, setExpTitle] = useState('');
  const [expAmount, setExpAmount] = useState('');
  const [expCategory, setExpCategory] = useState<ExpenseCategory>('Zakupy');
  const [expPaidBy, setExpPaidBy] = useState<string>(currentUserId);
  const [expSplit, setExpSplit] = useState<ExpenseSplitMode>('po_polowie');
  const [expCustomShare, setExpCustomShare] = useState('');
  const [expError, setExpError] = useState<string | null>(null);
  const [addingExp, setAddingExp] = useState(false);

  // 4. Add Recurring Bill form state
  const [showAddBill, setShowAddBill] = useState(false);
  const [billTitle, setBillTitle] = useState('');
  const [billAmount, setBillAmount] = useState('');
  const [billDueDay, setBillDueDay] = useState('10');

  // 5. Add Savings Goal form state
  const [showAddGoal, setShowAddGoal] = useState(false);
  const [goalTitle, setGoalTitle] = useState('');
  const [goalTarget, setGoalTarget] = useState('');
  const [goalSyncWishlist, setGoalSyncWishlist] = useState(false);

  const weeklyBudget = useMemo(
    () => calculateStudentWeeklyBudget(expenses, weeklyBudgetLimit),
    [expenses, weeklyBudgetLimit]
  );

  const balance = useMemo(
    () => calculateLiveCoupleBalance(expenses, partners),
    [expenses, partners]
  );

  const recurringBills = useMemo(
    () =>
      expenses
        .filter((e) => e.isRecurringBill)
        .sort((a, b) => (a.dueDay ?? 31) - (b.dueDay ?? 31)),
    [expenses]
  );

  const recentEveryday = useMemo(
    () => expenses.filter((e) => !e.isRecurringBill).slice(0, 20),
    [expenses]
  );

  const urgentWishlistTotal = useMemo(
    () => calculateUrgentWishlistTotalPln(wishlist),
    [wishlist]
  );

  const categoryBreakdown = useMemo(
    () => calculateMonthlyCategoryBreakdown(expenses),
    [expenses]
  );

  const getPartnerName = (uid: string) =>
    partners.find((p) => p.id === uid)?.firstName ?? 'Domownik';

  const handleSaveWeeklyLimit = async (e: React.FormEvent) => {
    e.preventDefault();
    const num = Number(limitDraft.replace(',', '.'));
    if (!Number.isFinite(num) || num < 50) return;
    await onUpdateWeeklyBudget(Math.round(num * 100) / 100);
    setEditingLimit(false);
  };

  const handleSettleTap = async () => {
    if (balance.isSettled) return;
    setSettling(true);
    try {
      await onSettleCouple({
        creditorName: balance.creditorName,
        debtorName: balance.debtorName,
        amountPln: balance.amountPln,
      });
      setSettledToast('Rachunki wyrównane! Jesteście na zero.');
      window.setTimeout(() => setSettledToast(null), 3500);
    } finally {
      setSettling(false);
    }
  };

  const handleAddExpenseSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = expTitle.trim();
    const amountNum = Number(expAmount.replace(',', '.'));
    if (!trimmed) {
      setExpError('Wpisz opis wydatku (np. Biedronka, Kawa).');
      return;
    }
    if (!Number.isFinite(amountNum) || amountNum <= 0) {
      setExpError('Podaj poprawną kwotę w zł.');
      return;
    }

    let customShareNum: number | null = null;
    if (expSplit === 'wlasny') {
      const parsed = Number(expCustomShare.replace(',', '.'));
      if (!Number.isFinite(parsed) || parsed < 0 || parsed > amountNum) {
        setExpError('Podaj poprawny udział drugiej osoby (od 0 do pełnej kwoty).');
        return;
      }
      customShareNum = Math.round(parsed * 100) / 100;
    }

    setExpError(null);
    setAddingExp(true);
    try {
      await onAddExpense({
        title: trimmed,
        amount: Math.round(amountNum * 100) / 100,
        category: expCategory,
        paidByUid: expPaidBy,
        split: expSplit,
        splitRatio:
          expSplit === 'tylko_partner' ? 1 : expSplit === 'tylko_ja' ? 0 : 0.5,
        customPartnerSharePln: customShareNum,
      });
      setExpTitle('');
      setExpAmount('');
      setExpCustomShare('');
      setExpSplit('po_polowie');
    } finally {
      setAddingExp(false);
    }
  };

  const handleAddBillSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = billTitle.trim();
    const amountNum = Number(billAmount.replace(',', '.'));
    const dayNum = Number(billDueDay);
    if (!trimmed || !Number.isFinite(amountNum) || amountNum <= 0) return;

    await onAddExpense({
      title: trimmed,
      amount: Math.round(amountNum * 100) / 100,
      category: 'Rachunki',
      paidByUid: currentUserId,
      split: 'po_polowie',
      splitRatio: 0.5,
      isRecurringBill: true,
      isPaid: false,
      dueDay:
        Number.isFinite(dayNum) && dayNum >= 1 && dayNum <= 31
          ? Math.round(dayNum)
          : 10,
    });
    setBillTitle('');
    setBillAmount('');
    setBillDueDay('10');
    setShowAddBill(false);
  };

  const handleAddGoalSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = goalTitle.trim();
    const targetNum = Number(goalTarget.replace(',', '.'));
    if (!trimmed || !Number.isFinite(targetNum) || targetNum <= 0) return;

    await onAddSavingsGoal({
      title: trimmed,
      targetAmount: Math.round(targetNum * 100) / 100,
      currentAmount: 0,
      syncWithWishlistUrgent: goalSyncWishlist,
    });
    setGoalTitle('');
    setGoalTarget('');
    setGoalSyncWishlist(false);
    setShowAddGoal(false);
  };

  const budgetBarColor =
    weeklyBudget.tone === 'emerald'
      ? 'bg-emerald-400'
      : weeklyBudget.tone === 'amber'
        ? 'bg-amber-400'
        : 'bg-rose-500';

  const budgetHeadlineColor =
    weeklyBudget.tone === 'emerald'
      ? 'text-emerald-300'
      : weeklyBudget.tone === 'amber'
        ? 'text-amber-200'
        : 'text-rose-300';

  return (
    <div className="space-y-5">
      {/* ================================================================= */}
      {/* 1. WEEKLY STUDENT LIVING BUDGET & 2. LIVE COUPLE BALANCE          */}
      {/* ================================================================= */}
      <div className="grid gap-4 lg:grid-cols-2">
        {/* Card 1: Budżet na ten tydzień */}
        <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-5 space-y-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                Budżet na ten tydzień
              </h2>
              <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                Tylko bieżące życie (bez czynszu i rachunków stałych)
              </p>
            </div>
            {!editingLimit && (
              <button
                type="button"
                onClick={() => setEditingLimit(true)}
                className="inline-flex min-h-[32px] items-center gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              >
                <Pencil className="h-3 w-3 text-[var(--accent)]" />
                <span>Limit: {formatPln(weeklyBudget.limit)}</span>
              </button>
            )}
          </div>

          {editingLimit && (
            <form onSubmit={(e) => void handleSaveWeeklyLimit(e)} className="flex gap-2">
              <input
                type="text"
                inputMode="decimal"
                value={limitDraft}
                onChange={(e) => setLimitDraft(e.target.value)}
                placeholder="np. 350"
                className="min-h-[38px] min-w-0 flex-1 rounded-xl border border-[var(--accent-border)] bg-[var(--bg-canvas)] px-3 py-1 font-mono text-sm text-[var(--text-primary)]"
              />
              <button
                type="submit"
                className="min-h-[38px] rounded-xl bg-[var(--accent-solid)] px-3.5 text-xs font-semibold text-[var(--accent-solid-text)]"
              >
                Zapisz
              </button>
              <button
                type="button"
                onClick={() => setEditingLimit(false)}
                className="min-h-[38px] rounded-xl border border-[var(--border-subtle)] px-2.5 text-xs text-[var(--text-secondary)]"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </form>
          )}

          <div>
            <p className={`text-xl font-bold tabular-nums sm:text-2xl ${budgetHeadlineColor}`}>
              {weeklyBudget.isOverBudget
                ? `Przekroczono o ${formatPln(Math.abs(weeklyBudget.remaining))}`
                : `Zostało ${formatPln(weeklyBudget.remaining)} do niedzieli`}
            </p>
            <p className="mt-1 text-xs text-[var(--text-secondary)] tabular-nums">
              {weeklyBudget.isOverBudget
                ? `Wydano ${formatPln(weeklyBudget.spent)} z ${formatPln(weeklyBudget.limit)} w tym tygodniu`
                : `Czyli ok. ${formatPln(weeklyBudget.dailySafeAllowancePln)} dziennie (${weeklyBudget.daysLeftIncludingToday} ${weeklyBudget.daysLeftIncludingToday === 1 ? 'dzień' : 'dni'})`}
            </p>
          </div>

          <div
            className="h-3 w-full overflow-hidden rounded-full bg-[var(--bg-canvas)]"
            role="progressbar"
            aria-valuenow={weeklyBudget.percentUsed}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label="Wykorzystanie budżetu na ten tydzień"
          >
            <motion.div
              initial={{ width: 0 }}
              animate={{ width: `${weeklyBudget.percentUsed}%` }}
              transition={{ duration: 0.35 }}
              className={`h-full rounded-full ${budgetBarColor}`}
            />
          </div>

          <div className="flex items-center justify-between text-[11px] font-mono text-[var(--text-muted)] tabular-nums">
            <span>Wydano: {formatPln(weeklyBudget.spent)}</span>
            <span>Cel: {formatPln(weeklyBudget.limit)}</span>
          </div>
        </section>

        {/* Card 2: Live Couple Balance ("Rozliczenie") */}
        <section className="flex flex-col justify-between rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-5 space-y-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--accent-soft)] text-[var(--accent)]">
              <Scale className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                Rozliczenie pary
              </h2>
              <p className="text-xs text-[var(--text-secondary)]">
                Nierozliczone wydatki (50/50, 100% i własny podział)
              </p>
            </div>
          </div>

          <div
            className={`rounded-2xl border p-4 ${
              balance.isSettled
                ? 'border-emerald-500/30 bg-emerald-500/10'
                : 'border-[var(--accent-border)] bg-[var(--accent-soft)]'
            }`}
          >
            {balance.isSettled ? (
              <p className="flex items-center gap-2 text-sm font-semibold text-emerald-200">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
                <span>Jesteście na zero!</span>
              </p>
            ) : (
              <p className="text-sm leading-relaxed text-[var(--text-primary)]">
                <span className="font-semibold">{balance.creditorName}</span> jest na plusie o{' '}
                <span className="font-mono font-bold text-[var(--accent)] tabular-nums">
                  {formatPln(balance.amountPln)}
                </span>{' '}
                względem <span className="font-semibold">{balance.debtorName}</span>
              </p>
            )}
          </div>

          {settledToast && (
            <p
              role="status"
              className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-300"
            >
              <Check className="h-4 w-4 shrink-0 text-emerald-400" strokeWidth={1.75} />
              <span>{settledToast}</span>
            </p>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-3 text-xs text-[var(--text-secondary)] tabular-nums">
              {partners.map((p) => (
                <span key={p.id}>
                  {p.firstName}: {formatPln(balance.paidByPartner[p.id] ?? 0)}
                </span>
              ))}
            </div>

            {!balance.isSettled && (
              <button
                type="button"
                disabled={settling}
                onClick={() => void handleSettleTap()}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[var(--accent-solid)] px-4 py-2 text-xs font-semibold text-[var(--accent-solid-text)] transition-opacity hover:opacity-90 disabled:opacity-50"
              >
                <Check className="h-3.5 w-3.5" />
                <span>{settling ? 'Rozliczanie...' : 'Wyrównaj rachunki'}</span>
              </button>
            )}
          </div>
        </section>
      </div>

      {/* ================================================================= */}
      {/* 3. FAST EXPENSE ENTRY + STUDENT PRESETS                           */}
      {/* ================================================================= */}
      <form
        onSubmit={(e) => void handleAddExpenseSubmit(e)}
        className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4 sm:p-5 space-y-3.5"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="flex items-center gap-2 text-sm font-semibold text-[var(--text-primary)]">
            <Wallet className="h-4 w-4 text-[var(--accent)]" />
            <span>Szybki wydatek</span>
          </h3>
          <span className="text-[11px] text-[var(--text-muted)]">
            Partner dostanie powiadomienie
          </span>
        </div>

        {/* 1-tap Student Quick Chips */}
        <div className="flex gap-2 overflow-x-auto pb-0.5 no-scrollbar">
          {STUDENT_EXPENSE_PRESETS.map((preset) => (
            <button
              key={preset.label}
              type="button"
              onClick={() => {
                setExpTitle(preset.title);
                setExpCategory(preset.category);
                setExpError(null);
              }}
              className="inline-flex min-h-[34px] shrink-0 items-center gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/75 px-3 py-1 text-xs font-medium text-[var(--text-primary)] whitespace-nowrap hover:border-[var(--accent-border)] hover:text-[var(--accent)]"
            >
              <Plus className="h-3 w-3 text-[var(--accent)]" />
              <span>{preset.label}</span>
            </button>
          ))}
        </div>

        <div className="grid gap-2.5 sm:grid-cols-12">
          <div className="sm:col-span-3">
            <label htmlFor="fin-exp-amount" className="sr-only">
              Kwota w zł
            </label>
            <input
              id="fin-exp-amount"
              type="text"
              inputMode="decimal"
              value={expAmount}
              onChange={(e) => {
                setExpAmount(e.target.value);
                if (expError) setExpError(null);
              }}
              placeholder="Kwota (zł)"
              className="min-h-[44px] w-full min-w-0 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 font-mono text-base text-[var(--text-primary)] placeholder:font-sans placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] focus:outline-none"
            />
          </div>

          <div className="sm:col-span-4">
            <label htmlFor="fin-exp-title" className="sr-only">
              Opis wydatku
            </label>
            <input
              id="fin-exp-title"
              type="text"
              maxLength={120}
              value={expTitle}
              onChange={(e) => {
                setExpTitle(e.target.value);
                if (expError) setExpError(null);
              }}
              placeholder="Na co? (np. Biedronka, Rossmann)"
              className="min-h-[44px] w-full min-w-0 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 text-base text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] focus:outline-none"
            />
          </div>

          <div className="sm:col-span-3">
            <label htmlFor="fin-exp-cat" className="sr-only">
              Kategoria
            </label>
            <select
              id="fin-exp-cat"
              value={expCategory}
              onChange={(e) => setExpCategory(e.target.value as ExpenseCategory)}
              className="min-h-[44px] w-full min-w-0 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-2 text-base text-[var(--text-primary)]"
            >
              {ALL_EXPENSE_FORM_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>

          <button
            type="submit"
            disabled={addingExp}
            className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-[var(--accent-solid)] px-4 py-2 text-sm font-semibold text-[var(--accent-solid-text)] transition-opacity hover:opacity-90 disabled:opacity-50 sm:col-span-2"
          >
            <Plus className="h-4 w-4" />
            <span>Dodaj</span>
          </button>
        </div>

        {/* Who paid & Split mode row */}
        <div className="flex flex-wrap items-center gap-2.5 pt-0.5 text-xs">
          <div className="flex items-center gap-1.5">
            <span className="text-[var(--text-secondary)]">Płacił(a):</span>
            {partners.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => setExpPaidBy(p.id)}
                className={`min-h-[32px] rounded-lg border px-2.5 py-1 font-medium ${
                  expPaidBy === p.id
                    ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent)]'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)]/60 text-[var(--text-secondary)]'
                }`}
              >
                {p.firstName}
                {p.id === currentUserId ? ' (Ty)' : ''}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[var(--text-secondary)]">Podział:</span>
            {SPLIT_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => setExpSplit(opt.value)}
                className={`min-h-[32px] rounded-lg border px-2.5 py-1 font-medium ${
                  expSplit === opt.value
                    ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent)]'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)]/60 text-[var(--text-secondary)]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {expSplit === 'wlasny' && (
            <input
              type="text"
              inputMode="decimal"
              value={expCustomShare}
              onChange={(e) => setExpCustomShare(e.target.value)}
              placeholder="Część partnera (zł)"
              className="min-h-[34px] w-36 rounded-lg border border-[var(--accent-border)] bg-[var(--bg-canvas)] px-2.5 font-mono text-xs text-[var(--text-primary)]"
            />
          )}
        </div>

        {expError && (
          <p role="alert" className="text-xs text-rose-400">
            {expError}
          </p>
        )}
      </form>

      {/* ================================================================= */}
      {/* 4. FIXED MONTHLY BILLS & RECENT EXPENSES                          */}
      {/* ================================================================= */}
      <div className="grid gap-4 lg:grid-cols-2">
        {/* Stałe opłaty mieszkaniowe */}
        <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4 sm:p-5 space-y-3.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Receipt className="h-4 w-4 text-[var(--accent)]" />
              <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                Stałe opłaty mieszkaniowe
              </h3>
            </div>
            <button
              type="button"
              onClick={() => setShowAddBill((v) => !v)}
              className="inline-flex min-h-[32px] items-center gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-1 text-xs font-medium text-[var(--text-primary)]"
            >
              <Plus className="h-3 w-3 text-[var(--accent)]" />
              <span>Dodaj opłatę</span>
            </button>
          </div>

          {showAddBill && (
            <form
              onSubmit={(e) => void handleAddBillSubmit(e)}
              className="grid gap-2 rounded-xl border border-[var(--accent-border)] bg-[var(--bg-canvas)]/80 p-3 sm:grid-cols-12"
            >
              <input
                type="text"
                value={billTitle}
                onChange={(e) => setBillTitle(e.target.value)}
                placeholder="np. Czynsz, Internet, Spotify"
                className="min-h-[38px] min-w-0 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2.5 text-xs text-[var(--text-primary)] sm:col-span-5"
              />
              <input
                type="text"
                inputMode="decimal"
                value={billAmount}
                onChange={(e) => setBillAmount(e.target.value)}
                placeholder="Kwota zł"
                className="min-h-[38px] min-w-0 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2.5 font-mono text-xs text-[var(--text-primary)] sm:col-span-3"
              />
              <input
                type="number"
                min={1}
                max={31}
                value={billDueDay}
                onChange={(e) => setBillDueDay(e.target.value)}
                placeholder="Dzień"
                className="min-h-[38px] min-w-0 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2 font-mono text-xs text-[var(--text-primary)] sm:col-span-2"
              />
              <button
                type="submit"
                className="min-h-[38px] rounded-lg bg-[var(--accent-solid)] px-2 text-xs font-semibold text-[var(--accent-solid-text)] sm:col-span-2"
              >
                OK
              </button>
            </form>
          )}

          {recurringBills.length === 0 ? (
            <p className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/50 p-4 text-center text-xs text-[var(--text-secondary)]">
              Dodaj stałe opłaty (Czynsz, Prąd, Internet, Subskrypcje), aby pilnować terminów.
            </p>
          ) : (
            <ul className="divide-y divide-[var(--border-subtle)]">
              {recurringBills.map((bill) => {
                const dueAlert = getRecurringBillDueAlert(bill);
                return (
                  <li key={bill.id} className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void onToggleBillPaid(bill.id)}
                      aria-pressed={Boolean(bill.isPaid)}
                      className="flex min-h-[56px] flex-1 items-center justify-between gap-3 py-2.5 text-left min-w-0"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span
                          className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-lg border ${
                            bill.isPaid
                              ? 'border-emerald-400 bg-emerald-400 text-[#0A0A0C]'
                              : 'border-[var(--border-strong)] bg-[var(--bg-canvas)] text-transparent'
                          }`}
                        >
                          <Check className="h-3.5 w-3.5" strokeWidth={1.75} />
                        </span>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <p className="truncate text-sm font-medium text-[var(--text-primary)]">
                              {bill.title}
                            </p>
                            {dueAlert?.isWarning && (
                              <span
                                className={`inline-flex items-center gap-0.5 rounded-md px-1.5 py-0.5 text-[10px] font-semibold ${
                                  dueAlert.tone === 'overdue'
                                    ? 'bg-rose-500/20 text-rose-300'
                                    : 'bg-amber-500/20 text-amber-200'
                                }`}
                              >
                                <AlertTriangle className="h-2.5 w-2.5" />
                                {dueAlert.label}
                              </span>
                            )}
                          </div>
                          <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                            {bill.isPaid
                              ? 'Opłacone w tym miesiącu'
                              : `Do zapłaty · ${bill.dueDay ?? 10}. dzień miesiąca`}
                          </p>
                        </div>
                      </div>
                      <span className="shrink-0 font-mono text-sm font-semibold text-[var(--text-primary)] tabular-nums">
                        {formatPln(bill.amount)}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => void onDeleteExpense(bill.id)}
                      aria-label={`Usuń opłatę ${bill.title}`}
                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-rose-500/10 hover:text-rose-400"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        {/* Ostatnie wydatki bieżące */}
        <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4 sm:p-5 space-y-3">
          <h3 className="text-sm font-semibold text-[var(--text-primary)]">
            Ostatnie wydatki ({recentEveryday.length})
          </h3>
          {recentEveryday.length === 0 ? (
            <EmptyState
              icon={Receipt}
              tone="indigo"
              compact
              title="Brak zapisanych wydatków bieżących"
              description="Dodaj pierwszy wydatek, aby na żywo śledzić tygodniowy budżet i wspólne rozliczenia."
              action={{
                label: 'Dodaj pierwszy wydatek',
                icon: Plus,
                onClick: () => {
                  const input = document.getElementById('fin-exp-title');
                  input?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                  input?.focus();
                },
              }}
            />
          ) : (
            <ul className="max-h-[340px] divide-y divide-[var(--border-subtle)] overflow-y-auto pr-0.5">
              <AnimatePresence initial={false}>
                {recentEveryday.map((item) => (
                  <motion.li
                    key={item.id}
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, scale: 0.98 }}
                    transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                    className="flex min-h-[54px] items-center justify-between gap-2 py-2.5"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <p className="truncate text-sm font-medium text-[var(--text-primary)]">
                          {item.title}
                        </p>
                        {item.settled && !item.isSettlement && (
                          <span className="rounded-md bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-medium text-emerald-300">
                            Rozliczone
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-[var(--text-secondary)]">
                        {item.category} · {getPartnerName(item.paidById)}
                        {item.paidById === currentUserId ? ' (Ty)' : ''} · {item.date}
                      </p>
                    </div>

                    <div className="flex shrink-0 items-center gap-1.5">
                      <span className="font-mono text-sm font-semibold text-[var(--text-primary)] tabular-nums">
                        {formatPln(item.amount)}
                      </span>
                      <button
                        type="button"
                        onClick={() => void onDeleteExpense(item.id)}
                        aria-label={`Usuń wydatek ${item.title}`}
                        className="flex h-11 w-11 sm:h-8 sm:w-8 items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-rose-500/10 hover:text-rose-400"
                      >
                        <Trash2 className="h-4 w-4 sm:h-3.5 sm:w-3.5" strokeWidth={1.75} />
                      </button>
                    </div>
                  </motion.li>
                ))}
              </AnimatePresence>
            </ul>
          )}
        </section>
      </div>

      {/* ================================================================= */}
      {/* 5. SHARED SAVINGS GOALS ("Wspólne Skarbonki") + CATEGORY CHART    */}
      {/* ================================================================= */}
      <div className="grid gap-4 lg:grid-cols-12">
        {/* Wspólne Skarbonki (7 cols) */}
        <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4 sm:p-5 space-y-4 lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <PiggyBank className="h-4 w-4 text-[var(--accent)]" />
              <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                Wspólne Skarbonki
              </h3>
            </div>
            <button
              type="button"
              onClick={() => setShowAddGoal((v) => !v)}
              className="inline-flex min-h-[44px] sm:min-h-[34px] items-center gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-1 text-xs font-medium text-[var(--text-primary)]"
            >
              <Plus className="h-3 w-3 text-[var(--accent)]" />
              <span>Nowa skarbonka</span>
            </button>
          </div>

          {showAddGoal && (
            <form
              onSubmit={(e) => void handleAddGoalSubmit(e)}
              className="rounded-2xl border border-[var(--accent-border)] bg-[var(--bg-canvas)]/80 p-3.5 space-y-2.5"
            >
              <div className="grid gap-2 sm:grid-cols-2">
                <input
                  type="text"
                  value={goalTitle}
                  onChange={(e) => setGoalTitle(e.target.value)}
                  placeholder="Nazwa celu (np. Zmywarka, Wyjazd)"
                  className="min-h-[38px] min-w-0 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 text-xs text-[var(--text-primary)]"
                />
                <input
                  type="text"
                  inputMode="decimal"
                  value={goalTarget}
                  onChange={(e) => setGoalTarget(e.target.value)}
                  placeholder="Cel w zł (np. 2000)"
                  className="min-h-[38px] min-w-0 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 font-mono text-xs text-[var(--text-primary)]"
                />
              </div>
              <label className="flex items-center gap-2 text-xs text-[var(--text-secondary)]">
                <input
                  type="checkbox"
                  checked={goalSyncWishlist}
                  onChange={(e) => setGoalSyncWishlist(e.target.checked)}
                  className="rounded accent-[var(--accent)]"
                />
                <span>
                  Synchronizuj cel z pilnymi rzeczami w „Do Mieszkania” (aktualnie{' '}
                  {formatPln(urgentWishlistTotal)})
                </span>
              </label>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowAddGoal(false)}
                  className="min-h-[34px] rounded-lg border border-[var(--border-subtle)] px-3 text-xs text-[var(--text-secondary)]"
                >
                  Anuluj
                </button>
                <button
                  type="submit"
                  className="min-h-[34px] rounded-lg bg-[var(--accent-solid)] px-3.5 text-xs font-semibold text-[var(--accent-solid-text)]"
                >
                  Utwórz
                </button>
              </div>
            </form>
          )}

          {!savingsGoalsLoaded ? (
            <BudgetGoalsSkeleton />
          ) : savingsGoals.length === 0 ? (
            <EmptyState
              icon={PiggyBank}
              tone="emerald"
              compact
              title="Brak wspólnych celów oszczędnościowych"
              description="Załóż pierwszą skarbonkę na mieszkanie, wyjazd lub poduszkę finansową."
              action={{
                label: 'Utwórz pierwszy cel',
                icon: Plus,
                onClick: () => setShowAddGoal(true),
              }}
            />
          ) : (
            <div className="space-y-3">
              {savingsGoals.map((goal) => {
                const effectiveTarget =
                  goal.syncWithWishlistUrgent && urgentWishlistTotal > 0
                    ? urgentWishlistTotal
                    : goal.targetAmount;
                const pct = Math.min(
                  100,
                  Math.round((goal.currentAmount / Math.max(1, effectiveTarget)) * 100)
                );

                return (
                  <article
                    key={goal.id}
                    className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/70 p-3.5 space-y-2.5"
                  >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <h4 className="text-sm font-semibold text-[var(--text-primary)]">
                          {goal.title}
                        </h4>
                        {goal.syncWithWishlistUrgent && (
                          <span className="inline-flex items-center gap-0.5 rounded-md bg-[var(--accent-soft)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--accent)]">
                            <Link2 className="h-2.5 w-2.5" />
                            Auto z listy mieszkaniowej
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 font-mono text-xs text-[var(--text-secondary)] tabular-nums">
                        {formatPln(goal.currentAmount)} z {formatPln(effectiveTarget)}{' '}
                        ({pct}%)
                      </p>
                    </div>

                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        onClick={() => void onToggleSavingsGoalSync(goal.id)}
                        title="Przełącz synchronizację celu z pilnymi pozycjami Do Mieszkania"
                        className={`flex h-8 w-8 items-center justify-center rounded-lg border text-xs ${
                          goal.syncWithWishlistUrgent
                            ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent)]'
                            : 'border-[var(--border-subtle)] text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                        }`}
                      >
                        <Link2 className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void onDeleteSavingsGoal(goal.id)}
                        aria-label={`Usuń skarbonkę ${goal.title}`}
                        className="flex h-8 w-8 items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-rose-500/10 hover:text-rose-400"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--bg-elevated)]">
                    <motion.div
                      initial={{ width: 0 }}
                      animate={{ width: `${pct}%` }}
                      transition={{ duration: 0.35 }}
                      className={`h-full rounded-full ${
                        pct >= 100 ? 'bg-emerald-400' : 'bg-[var(--accent)]'
                      }`}
                    />
                  </div>

                  <div className="flex flex-wrap items-center gap-2 pt-0.5">
                    <button
                      type="button"
                      onClick={() => void onDepositSavingsGoal(goal.id, 50)}
                      className="min-h-[34px] rounded-xl border border-[var(--accent-border)] bg-[var(--accent-soft)] px-3 py-1 font-mono text-xs font-semibold text-[var(--accent)] hover:opacity-90"
                    >
                      +50 zł
                    </button>
                    <button
                      type="button"
                      onClick={() => void onDepositSavingsGoal(goal.id, 100)}
                      className="min-h-[34px] rounded-xl bg-[var(--accent-solid)] px-3 py-1 font-mono text-xs font-semibold text-[var(--accent-solid-text)] hover:opacity-90"
                    >
                      +100 zł
                    </button>
                  </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>

        {/* Monthly Category Breakdown Chart (5 cols) */}
        <section className="h-fit rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4 sm:p-5 space-y-4 lg:col-span-5">
          <div className="flex items-center gap-2">
            <BarChart3 className="h-4 w-4 text-[var(--accent)]" />
            <h3 className="text-sm font-semibold text-[var(--text-primary)]">
              Wydatki miesiąca wg kategorii
            </h3>
          </div>

          {categoryBreakdown.length === 0 ? (
            <EmptyState
              icon={BarChart3}
              tone="neutral"
              compact
              title="Brak wydatków w tym miesiącu"
              description="Podział według kategorii pojawi się automatycznie po dodaniu pierwszego wydatku."
            />
          ) : (
            <div className="space-y-3">
              {categoryBreakdown.map((entry) => (
                <div key={entry.category} className="space-y-1">
                  <div className="flex items-baseline justify-between gap-2 text-xs">
                    <span className="font-medium text-[var(--text-primary)]">
                      {entry.category}
                    </span>
                    <span className="font-mono text-[var(--text-secondary)] tabular-nums">
                      {formatPln(entry.totalPln)} ({entry.percent}%)
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--bg-canvas)]">
                    <motion.div
                      initial={{ width: 0 }}
                      animate={{ width: `${Math.max(4, entry.percent)}%` }}
                      transition={{ duration: 0.35 }}
                      className="h-full rounded-full bg-[var(--accent)]"
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* ================================================================= */}
      {/* 6. READ-ONLY FINTECH TOOLS: GOAL SIMULATOR & LIVE FAIR SPLIT      */}
      {/* ================================================================= */}
      <div className="grid gap-4 lg:grid-cols-12">
        <div className="lg:col-span-7">
          <ErrorBoundary
            variant="widget"
            widgetName="Symulator celów — Co jeśli?"
          >
            <GoalSimulatorCard
              expenses={expenses}
              weeklyBudgetLimit={weeklyBudgetLimit}
              savingsGoals={savingsGoals}
              urgentWishlistTotal={urgentWishlistTotal}
            />
          </ErrorBoundary>
        </div>

        <div className="lg:col-span-5">
          <ErrorBoundary
            variant="widget"
            widgetName="Rozliczenie miesiąca — Fair Split"
          >
            <FairSplitSettlementCard
              expenses={expenses}
              partners={partners}
            />
          </ErrorBoundary>
        </div>
      </div>
    </div>
  );
}

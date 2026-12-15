import type {
  Chore,
  Expense,
  ExpenseCategory,
  SavingsGoal,
  SharedTodo,
  ShoppingItem,
  UserProfile,
} from '../types/synclife';
import { isEverydayLivingExpense } from './financeHelpers';

export type AnalyticsTimeframe = 'week' | 'month';

export interface FirestoreTimestampLike {
  toDate?: () => Date;
  seconds?: number;
  nanoseconds?: number;
}

export type DateInputLike =
  | Date
  | string
  | number
  | FirestoreTimestampLike
  | null
  | undefined;

const PLN_NUMBER_FORMATTER = new Intl.NumberFormat('pl-PL', {
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
});

const PLN_DECIMAL_FORMATTER = new Intl.NumberFormat('pl-PL', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

export function formatAnalyticsPln(
  amount: number,
  opts: { decimals?: boolean } = {}
): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  const formatted = opts.decimals
    ? PLN_DECIMAL_FORMATTER.format(safe)
    : PLN_NUMBER_FORMATTER.format(Math.round(safe * 100) / 100);
  return `${formatted} zł`;
}

/**
 * Safely normalizes Firestore Timestamp, ISO strings, YYYY-MM-DD, DD.MM(.YYYY),
 * JS Date, or epoch ms into a valid Date instance (local timezone for date-only strings).
 */
export function toDateSafe(
  input: DateInputLike,
  referenceNow: Date = new Date()
): Date | null {
  if (input === null || input === undefined) return null;

  if (input instanceof Date) {
    return Number.isNaN(input.getTime()) ? null : input;
  }

  if (typeof input === 'number') {
    if (!Number.isFinite(input)) return null;
    const d = new Date(input);
    return Number.isNaN(d.getTime()) ? null : d;
  }

  if (typeof input === 'object') {
    const maybeTs = input as FirestoreTimestampLike;
    if (typeof maybeTs.toDate === 'function') {
      try {
        const d = maybeTs.toDate();
        return d instanceof Date && !Number.isNaN(d.getTime()) ? d : null;
      } catch {
        return null;
      }
    }
    if (typeof maybeTs.seconds === 'number' && Number.isFinite(maybeTs.seconds)) {
      const ms =
        maybeTs.seconds * 1000 +
        Math.floor((Number(maybeTs.nanoseconds) || 0) / 1_000_000);
      const d = new Date(ms);
      return Number.isNaN(d.getTime()) ? null : d;
    }
    return null;
  }

  if (typeof input === 'string') {
    const trimmed = input.trim();
    if (!trimmed) return null;

    // YYYY-MM-DD (local calendar date)
    const isoDateMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
    if (isoDateMatch) {
      const y = Number(isoDateMatch[1]);
      const m = Number(isoDateMatch[2]);
      const d = Number(isoDateMatch[3]);
      const dt = new Date(y, m - 1, d, 12, 0, 0, 0);
      if (
        dt.getFullYear() === y &&
        dt.getMonth() === m - 1 &&
        dt.getDate() === d
      ) {
        return dt;
      }
      return null;
    }

    // DD.MM or DD.MM.YYYY
    const plDateMatch = /^(\d{1,2})\.(\d{1,2})(?:\.(\d{4}))?$/.exec(trimmed);
    if (plDateMatch) {
      const d = Number(plDateMatch[1]);
      const m = Number(plDateMatch[2]);
      const y = plDateMatch[3]
        ? Number(plDateMatch[3])
        : referenceNow.getFullYear();
      const dt = new Date(y, m - 1, d, 12, 0, 0, 0);
      if (
        dt.getFullYear() === y &&
        dt.getMonth() === m - 1 &&
        dt.getDate() === d
      ) {
        return dt;
      }
      return null;
    }

    // Full ISO timestamp or standard date string
    const parsed = new Date(trimmed);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
  }

  return null;
}

export function formatLocalDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getTimeframeBounds(
  timeframe: AnalyticsTimeframe,
  now: Date = new Date()
): { start: Date; end: Date } {
  const end = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate(),
    23,
    59,
    59,
    999
  );
  if (timeframe === 'week') {
    const start = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate() - 6,
      0,
      0,
      0,
      0
    );
    return { start, end };
  }
  const start = new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0, 0);
  return { start, end };
}

export function isDateInTimeframe(
  date: Date | null,
  timeframe: AnalyticsTimeframe,
  now: Date = new Date()
): boolean {
  if (!date) return false;
  const { start, end } = getTimeframeBounds(timeframe, now);
  const t = date.getTime();
  return t >= start.getTime() && t <= end.getTime();
}

function resolveExpenseDate(expense: Expense, now: Date): Date | null {
  return (
    toDateSafe(expense.dateKey, now) ??
    toDateSafe(expense.createdAtIso, now) ??
    toDateSafe(expense.date, now)
  );
}

// ---------------------------------------------------------------------------
// 1. Expenses Breakdown by Category (Obsidian Dark Mode Semantic Palette)
// ---------------------------------------------------------------------------

const CATEGORY_COLOR_MAP: Partial<Record<ExpenseCategory, string>> = {
  Zakupy: '#818CF8', // Indigo
  'Jedzenie na mieście': '#F59E0B', // Amber
  Rachunki: '#F43F5E', // Rose
  Dom: '#38BDF8', // Sky
  Chemia: '#2DD4BF', // Teal
  'Dla Kota': '#34D399', // Emerald
  Kot: '#34D399',
  Rozrywka: '#A78BFA', // Violet
  Wyjścia: '#A78BFA',
  Transport: '#FB7185', // Soft Rose
  Inne: '#94A3B8', // Slate
};

const FALLBACK_PALETTE = [
  '#818CF8',
  '#34D399',
  '#F59E0B',
  '#F43F5E',
  '#38BDF8',
  '#A78BFA',
  '#2DD4BF',
  '#94A3B8',
];

export interface CategoryBreakdownDatum {
  category: ExpenseCategory;
  totalPln: number;
  count: number;
  percent: number;
  color: string;
}

export interface ExpensesBreakdownResult {
  totalPln: number;
  transactionCount: number;
  items: CategoryBreakdownDatum[];
}

export function aggregateExpensesByCategory(
  expenses: Expense[],
  timeframe: AnalyticsTimeframe,
  now: Date = new Date()
): ExpensesBreakdownResult {
  const map = new Map<ExpenseCategory, { total: number; count: number }>();
  let totalPln = 0;
  let transactionCount = 0;

  for (const exp of expenses) {
    if (exp.isSettlement) continue;
    if (exp.isRecurringBill && !exp.isPaid) continue;
    if (!Number.isFinite(exp.amount) || exp.amount <= 0) continue;

    const dt = resolveExpenseDate(exp, now);
    if (!isDateInTimeframe(dt, timeframe, now)) continue;

    const prev = map.get(exp.category) ?? { total: 0, count: 0 };
    map.set(exp.category, {
      total: prev.total + exp.amount,
      count: prev.count + 1,
    });
    totalPln += exp.amount;
    transactionCount += 1;
  }

  const roundedTotal = Math.round(totalPln * 100) / 100;

  const items: CategoryBreakdownDatum[] = Array.from(map.entries())
    .sort((a, b) => b[1].total - a[1].total)
    .map(([category, stats], idx) => {
      const catTotal = Math.round(stats.total * 100) / 100;
      const percent =
        roundedTotal > 0 ? Math.round((catTotal / roundedTotal) * 100) : 0;
      return {
        category,
        totalPln: catTotal,
        count: stats.count,
        percent,
        color:
          CATEGORY_COLOR_MAP[category] ??
          FALLBACK_PALETTE[idx % FALLBACK_PALETTE.length],
      };
    });

  return {
    totalPln: roundedTotal,
    transactionCount,
    items,
  };
}

// ---------------------------------------------------------------------------
// 2. Goals & Budget Progress Rings
// ---------------------------------------------------------------------------

export type RingTone = 'indigo' | 'emerald' | 'amber' | 'rose';

export interface ProgressRingDatum {
  id: string;
  label: string;
  subtitle: string;
  percent: number; // Clamped 0..100 for ring arc
  rawPercent: number; // May exceed 100 for budget overrun display
  currentPln: number;
  targetPln: number;
  remainingPln: number;
  tone: RingTone;
  kind: 'budget' | 'goal';
}

export function computeGoalsAndBudgetRings(
  expenses: Expense[],
  weeklyBudgetLimit: number,
  savingsGoals: SavingsGoal[],
  timeframe: AnalyticsTimeframe,
  now: Date = new Date()
): ProgressRingDatum[] {
  const rings: ProgressRingDatum[] = [];

  // 1) Budget Utilization Ring for selected timeframe (everyday living spend)
  const safeWeeklyLimit = Math.max(1, Number(weeklyBudgetLimit) || 600);
  const periodTarget =
    timeframe === 'week'
      ? safeWeeklyLimit
      : Math.round(safeWeeklyLimit * 4.33);

  let periodEverydaySpent = 0;
  for (const exp of expenses) {
    if (!isEverydayLivingExpense(exp)) continue;
    const dt = resolveExpenseDate(exp, now);
    if (!isDateInTimeframe(dt, timeframe, now)) continue;
    periodEverydaySpent += exp.amount;
  }

  const spentRounded = Math.round(periodEverydaySpent * 100) / 100;
  const remainingRounded = Math.round((periodTarget - spentRounded) * 100) / 100;
  const rawPct = Math.round((spentRounded / Math.max(1, periodTarget)) * 100);
  let budgetTone: RingTone = 'emerald';
  if (rawPct > 100) {
    budgetTone = 'rose';
  } else if (rawPct >= 80) {
    budgetTone = 'amber';
  } else {
    budgetTone = 'emerald';
  }

  rings.push({
    id: `budget-${timeframe}`,
    label: timeframe === 'week' ? 'Budżet tygodniowy' : 'Budżet miesięczny',
    subtitle:
      remainingRounded >= 0
        ? `Zostało ${formatAnalyticsPln(remainingRounded)}`
        : `Przekroczono o ${formatAnalyticsPln(Math.abs(remainingRounded))}`,
    percent: Math.min(100, Math.max(0, rawPct)),
    rawPercent: rawPct,
    currentPln: spentRounded,
    targetPln: periodTarget,
    remainingPln: remainingRounded,
    tone: budgetTone,
    kind: 'budget',
  });

  // 2) Live Savings Goals Rings (up to 3 top goals)
  for (const goal of savingsGoals.slice(0, 3)) {
    const target = Math.max(1, goal.targetAmount);
    const current = Math.max(0, goal.currentAmount);
    const remaining = Math.max(0, Math.round((target - current) * 100) / 100);
    const rawGoalPct = Math.round((current / target) * 100);
    const goalTone: RingTone =
      rawGoalPct >= 100 ? 'emerald' : rawGoalPct >= 80 ? 'indigo' : 'indigo';

    rings.push({
      id: goal.id,
      label: goal.title,
      subtitle:
        remaining > 0
          ? `Brakuje ${formatAnalyticsPln(remaining)}`
          : 'Cel osiągnięty!',
      percent: Math.min(100, Math.max(0, rawGoalPct)),
      rawPercent: rawGoalPct,
      currentPln: current,
      targetPln: target,
      remainingPln: remaining,
      tone: goalTone,
      kind: 'goal',
    });
  }

  return rings;
}

// ---------------------------------------------------------------------------
// 3. Partner Chore & Task Balance
// ---------------------------------------------------------------------------

export interface PartnerBalanceEntry {
  uid: string;
  firstName: string;
  initials: string;
  accentHex: string;
  completedCount: number;
  effortPoints: number;
  percent: number;
}

export interface PartnerChoreBalanceResult {
  totalCompleted: number;
  entries: PartnerBalanceEntry[];
  summaryText: string;
}

export function aggregatePartnerChoreBalance(
  chores: Chore[],
  todos: SharedTodo[],
  partners: UserProfile[],
  timeframe: AnalyticsTimeframe,
  now: Date = new Date()
): PartnerChoreBalanceResult {
  const statsMap = new Map<string, { count: number; points: number }>();
  for (const p of partners) {
    statsMap.set(p.id, { count: 0, points: 0 });
  }

  // Count chore completionHistory entries within timeframe
  for (const chore of chores) {
    const history = chore.completionHistory ?? [];
    for (const entry of history) {
      const dt = toDateSafe(entry.dateKey, now);
      if (!isDateInTimeframe(dt, timeframe, now)) continue;
      const bucket = statsMap.get(entry.byUid);
      if (bucket) {
        bucket.count += 1;
        bucket.points += Number(entry.points) || 0;
      }
    }
  }

  // Also include completed todos with a known partner uid within timeframe
  for (const todo of todos) {
    if (!todo.completed) continue;
    const ownerUid = todo.assignedToUid ?? todo.createdByUid ?? null;
    if (!ownerUid || !statsMap.has(ownerUid)) continue;
    const dt =
      toDateSafe(todo.updatedAtIso, now) ??
      toDateSafe(todo.dueDate, now) ??
      toDateSafe(todo.createdAtIso, now);
    if (!isDateInTimeframe(dt, timeframe, now)) continue;
    const bucket = statsMap.get(ownerUid)!;
    bucket.count += 1;
    bucket.points += 5;
  }

  const totalCompleted = Array.from(statsMap.values()).reduce(
    (sum, s) => sum + s.count,
    0
  );

  const entries: PartnerBalanceEntry[] = partners.slice(0, 2).map((p, idx) => {
    const stats = statsMap.get(p.id) ?? { count: 0, points: 0 };
    const percent =
      totalCompleted > 0
        ? Math.round((stats.count / totalCompleted) * 100)
        : 0;
    return {
      uid: p.id,
      firstName: p.firstName,
      initials: p.initials,
      accentHex: idx === 0 ? '#818CF8' : '#34D399',
      completedCount: stats.count,
      effortPoints: stats.points,
      percent,
    };
  });

  // Ensure percentages sum cleanly to 100 when 2 partners and total > 0
  if (entries.length === 2 && totalCompleted > 0) {
    entries[1].percent = Math.max(0, 100 - entries[0].percent);
  }

  let summaryText = 'Brak ukończonych zadań w wybranym okresie.';
  if (totalCompleted > 0 && entries.length === 2) {
    const diff = Math.abs(entries[0].percent - entries[1].percent);
    if (diff <= 14) {
      summaryText = 'Świetny balans! Idziecie ramię w ramię.';
    } else {
      const leader =
        entries[0].completedCount >= entries[1].completedCount
          ? entries[0].firstName
          : entries[1].firstName;
      summaryText = `${leader} prowadzi w tym okresie — świetny wkład w dom!`;
    }
  } else if (totalCompleted > 0 && entries.length === 1) {
    summaryText = `${entries[0].firstName} ma na koncie ${totalCompleted} ukończonych zadań.`;
  }

  return {
    totalCompleted,
    entries,
    summaryText,
  };
}

// ---------------------------------------------------------------------------
// 4. Last 7 Days Combined Household Activity (Pn, Wt, Śr, Cz, Pt, Sb, Nd)
// ---------------------------------------------------------------------------

const POLISH_WEEKDAYS_SHORT = ['Nd', 'Pn', 'Wt', 'Śr', 'Cz', 'Pt', 'Sb'] as const;

export interface DailyActivityDatum {
  dateKey: string;
  weekdayLabel: string;
  shortDateLabel: string;
  isToday: boolean;
  tasks: number;
  shopping: number;
  expenses: number;
  total: number;
}

export interface WeeklyActivityResult {
  days: DailyActivityDatum[];
  totalActions: number;
  maxDaily: number;
}

export function aggregateLast7DaysActivity(
  expenses: Expense[],
  chores: Chore[],
  todos: SharedTodo[],
  shoppingItems: ShoppingItem[],
  now: Date = new Date()
): WeeklyActivityResult {
  const days: DailyActivityDatum[] = [];
  const dayByKey = new Map<string, DailyActivityDatum>();

  for (let offset = 6; offset >= 0; offset -= 1) {
    const d = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate() - offset,
      12,
      0,
      0,
      0
    );
    const dateKey = formatLocalDateKey(d);
    const dd = String(d.getDate()).padStart(2, '0');
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const datum: DailyActivityDatum = {
      dateKey,
      weekdayLabel: POLISH_WEEKDAYS_SHORT[d.getDay()],
      shortDateLabel: `${dd}.${mm}`,
      isToday: offset === 0,
      tasks: 0,
      shopping: 0,
      expenses: 0,
      total: 0,
    };
    days.push(datum);
    dayByKey.set(dateKey, datum);
  }

  // 1) Expenses logged per day
  for (const exp of expenses) {
    if (exp.isSettlement) continue;
    const dt = resolveExpenseDate(exp, now);
    if (!dt) continue;
    const bucket = dayByKey.get(formatLocalDateKey(dt));
    if (bucket) {
      bucket.expenses += 1;
    }
  }

  // 2) Chores completed per day
  for (const chore of chores) {
    for (const entry of chore.completionHistory ?? []) {
      const dt = toDateSafe(entry.dateKey, now);
      if (!dt) continue;
      const bucket = dayByKey.get(formatLocalDateKey(dt));
      if (bucket) {
        bucket.tasks += 1;
      }
    }
  }

  // 3) Completed todos per day
  for (const todo of todos) {
    if (!todo.completed) continue;
    const dt =
      toDateSafe(todo.updatedAtIso, now) ??
      toDateSafe(todo.dueDate, now) ??
      toDateSafe(todo.createdAtIso, now);
    if (!dt) continue;
    const bucket = dayByKey.get(formatLocalDateKey(dt));
    if (bucket) {
      bucket.tasks += 1;
    }
  }

  // 4) Shopping items bought (checked) per day
  for (const item of shoppingItems) {
    if (!item.checked) continue;
    const dt =
      toDateSafe(item.updatedAtIso, now) ??
      toDateSafe(item.createdAtIso, now);
    if (!dt) continue;
    const bucket = dayByKey.get(formatLocalDateKey(dt));
    if (bucket) {
      bucket.shopping += 1;
    }
  }

  let totalActions = 0;
  let maxDaily = 0;
  for (const day of days) {
    day.total = day.tasks + day.shopping + day.expenses;
    totalActions += day.total;
    if (day.total > maxDaily) maxDaily = day.total;
  }

  return {
    days,
    totalActions,
    maxDaily,
  };
}

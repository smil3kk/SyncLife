import type {
  Chore,
  Expense,
  SharedTodo,
  ShoppingItem,
} from '../types/synclife';
import {
  formatLocalDateKey,
  toDateSafe,
  type DateInputLike,
} from './analyticsHelpers';
import { formatPolishCount, PL_NOUNS } from './polishPlurals';

export type HeatmapIntensityLevel = 0 | 1 | 2 | 3 | 4;

/**
 * Obsidian Dark Mode 5-step heatmap intensity palette:
 * 0 = empty, 1 = low, 2 = medium, 3 = high, 4 = peak day.
 */
export const HEATMAP_LEVEL_COLORS = [
  '#16161D',
  '#312E81',
  '#4F46E5',
  '#818CF8',
  '#34D399',
] as const;

export const HEATMAP_WEEKDAY_LABELS = [
  'Pn',
  'Wt',
  'Śr',
  'Cz',
  'Pt',
  'Sb',
  'Nd',
] as const;

const POLISH_MONTHS_SHORT = [
  'sty',
  'lut',
  'mar',
  'kwi',
  'maj',
  'cze',
  'lip',
  'sie',
  'wrz',
  'paź',
  'lis',
  'gru',
] as const;

export const HEATMAP_WEEKS = 12;
export const HEATMAP_DAYS_PER_WEEK = 7;

export interface HeatmapCell {
  dateKey: string;
  /** Formatted Polish date, e.g. "14 gru" */
  shortPolishDate: string;
  /** Month label for column header when a new month begins */
  monthShortLabel: string;
  /** 0 = Monday .. 6 = Sunday */
  weekdayIndex: number;
  weekdayLabel: string;
  /** 0 = oldest week .. 11 = current week */
  weekIndex: number;
  tasks: number;
  shopping: number;
  expenses: number;
  total: number;
  level: HeatmapIntensityLevel;
  isToday: boolean;
  isFuture: boolean;
}

export interface HouseholdHeatmapResult {
  /** 12 columns (weeks) × 7 rows (Monday..Sunday) = 84 cells */
  weeks: HeatmapCell[][];
  /** Flat chronological list of all 84 cells */
  flatCells: HeatmapCell[];
  /** Month labels aligned to week column indices (0..11) */
  monthHeaders: Array<{ weekIndex: number; label: string }>;
  totalActivities: number;
  activeDaysCount: number;
  currentStreakDays: number;
  maxDaily: number;
  todayCell: HeatmapCell;
}

interface DayBucket {
  tasks: number;
  shopping: number;
  expenses: number;
}

function createNoonLocalDate(year: number, monthIndex: number, day: number): Date {
  return new Date(year, monthIndex, day, 12, 0, 0, 0);
}

function addLocalDays(base: Date, deltaDays: number): Date {
  return createNoonLocalDate(
    base.getFullYear(),
    base.getMonth(),
    base.getDate() + deltaDays
  );
}

function getMondayBasedWeekday(date: Date): number {
  return (date.getDay() + 6) % 7;
}

export function formatShortPolishDate(date: Date): string {
  return `${date.getDate()} ${POLISH_MONTHS_SHORT[date.getMonth()]}`;
}

export function formatHeatmapTooltipText(cell: Pick<HeatmapCell, 'shortPolishDate' | 'total'>): string {
  if (cell.total === 0) {
    return `${cell.shortPolishDate} · brak aktywności`;
  }
  return `${cell.shortPolishDate} · ${formatPolishCount(cell.total, PL_NOUNS.activity)}`;
}

export function computeHeatmapLevel(
  total: number,
  maxDaily: number
): HeatmapIntensityLevel {
  if (total <= 0) return 0;
  if (maxDaily <= 1) return 1;
  if (maxDaily === 2) return total >= 2 ? 2 : 1;
  if (maxDaily === 3) {
    if (total >= 3) return 3;
    if (total === 2) return 2;
    return 1;
  }

  const peakThreshold =
    maxDaily === 4 ? 4 : Math.max(5, Math.ceil(maxDaily * 0.85));
  const highThreshold = Math.max(3, Math.ceil(maxDaily * 0.55));
  const mediumThreshold = Math.max(2, Math.ceil(maxDaily * 0.3));

  if (total >= peakThreshold) return 4;
  if (total >= highThreshold) return 3;
  if (total >= mediumThreshold) return 2;
  return 1;
}

function getOrCreateBucket(
  map: Map<string, DayBucket>,
  dateKey: string
): DayBucket {
  let bucket = map.get(dateKey);
  if (!bucket) {
    bucket = { tasks: 0, shopping: 0, expenses: 0 };
    map.set(dateKey, bucket);
  }
  return bucket;
}

function resolveFirstValidDate(
  candidates: DateInputLike[],
  referenceNow: Date
): Date | null {
  for (const candidate of candidates) {
    const parsed = toDateSafe(candidate, referenceNow);
    if (parsed) return parsed;
  }
  return null;
}

/**
 * Pure read-only aggregator for the 12-week (84-day) Obsidian "Mapa rytmu domu"
 * activity heatmap. Safely handles Firestore Timestamp, ISO strings, and JS Date.
 */
export function build12WeekHouseholdHeatmap(
  expenses: Expense[],
  chores: Chore[],
  todos: SharedTodo[],
  shoppingItems: ShoppingItem[],
  now: Date = new Date()
): HouseholdHeatmapResult {
  const todayLocal = createNoonLocalDate(
    now.getFullYear(),
    now.getMonth(),
    now.getDate()
  );
  const todayKey = formatLocalDateKey(todayLocal);
  const todayWeekday = getMondayBasedWeekday(todayLocal);
  const currentWeekMonday = addLocalDays(todayLocal, -todayWeekday);
  const windowStartMonday = addLocalDays(
    currentWeekMonday,
    -(HEATMAP_WEEKS - 1) * HEATMAP_DAYS_PER_WEEK
  );

  // Aggregate all dated activity across Firestore collections
  const bucketsByDateKey = new Map<string, DayBucket>();

  // 1) Expenses logged (excluding settlement transfers)
  for (const exp of expenses) {
    if (exp.isSettlement) continue;
    const raw = exp as Expense & {
      createdAt?: DateInputLike;
      updatedAt?: DateInputLike;
    };
    const dt = resolveFirstValidDate(
      [exp.dateKey, exp.createdAtIso, raw.createdAt, exp.date],
      now
    );
    if (!dt) continue;
    getOrCreateBucket(bucketsByDateKey, formatLocalDateKey(dt)).expenses += 1;
  }

  // 2) Chores completed
  for (const chore of chores) {
    for (const entry of chore.completionHistory ?? []) {
      const dt = toDateSafe(entry.dateKey as DateInputLike, now);
      if (!dt) continue;
      getOrCreateBucket(bucketsByDateKey, formatLocalDateKey(dt)).tasks += 1;
    }
  }

  // 3) Completed shared todos
  for (const todo of todos) {
    if (!todo.completed) continue;
    const raw = todo as SharedTodo & {
      updatedAt?: DateInputLike;
      createdAt?: DateInputLike;
    };
    const dt = resolveFirstValidDate(
      [
        todo.updatedAtIso,
        raw.updatedAt,
        todo.dueDate,
        todo.createdAtIso,
        raw.createdAt,
      ],
      now
    );
    if (!dt) continue;
    getOrCreateBucket(bucketsByDateKey, formatLocalDateKey(dt)).tasks += 1;
  }

  // 4) Checked shopping items
  for (const item of shoppingItems) {
    if (!item.checked) continue;
    const raw = item as ShoppingItem & {
      updatedAt?: DateInputLike;
      createdAt?: DateInputLike;
    };
    const dt = resolveFirstValidDate(
      [item.updatedAtIso, raw.updatedAt, item.createdAtIso, raw.createdAt],
      now
    );
    if (!dt) continue;
    getOrCreateBucket(bucketsByDateKey, formatLocalDateKey(dt)).shopping += 1;
  }

  // Build 12 weeks × 7 days matrix (84 cells)
  const weeks: HeatmapCell[][] = [];
  const flatCells: HeatmapCell[] = [];
  const monthHeaders: Array<{ weekIndex: number; label: string }> = [];

  let totalActivities = 0;
  let activeDaysCount = 0;
  let maxDaily = 0;
  let todayCell: HeatmapCell | null = null;
  let lastSeenMonth = -1;

  for (let weekIndex = 0; weekIndex < HEATMAP_WEEKS; weekIndex += 1) {
    const column: HeatmapCell[] = [];
    const weekStart = addLocalDays(
      windowStartMonday,
      weekIndex * HEATMAP_DAYS_PER_WEEK
    );

    // Record compact month label on first week or whenever month changes
    const weekMonth = weekStart.getMonth();
    if (weekIndex === 0 || weekMonth !== lastSeenMonth) {
      monthHeaders.push({
        weekIndex,
        label: POLISH_MONTHS_SHORT[weekMonth],
      });
      lastSeenMonth = weekMonth;
    }

    for (let weekdayIndex = 0; weekdayIndex < HEATMAP_DAYS_PER_WEEK; weekdayIndex += 1) {
      const cellDate = addLocalDays(weekStart, weekdayIndex);
      const dateKey = formatLocalDateKey(cellDate);
      const isFuture = cellDate.getTime() > todayLocal.getTime();
      const isToday = dateKey === todayKey;

      const bucket = isFuture ? undefined : bucketsByDateKey.get(dateKey);
      const tasks = bucket?.tasks ?? 0;
      const shopping = bucket?.shopping ?? 0;
      const expensesCount = bucket?.expenses ?? 0;
      const total = tasks + shopping + expensesCount;

      if (!isFuture) {
        totalActivities += total;
        if (total > 0) activeDaysCount += 1;
        if (total > maxDaily) maxDaily = total;
      }

      const cell: HeatmapCell = {
        dateKey,
        shortPolishDate: formatShortPolishDate(cellDate),
        monthShortLabel: POLISH_MONTHS_SHORT[cellDate.getMonth()],
        weekdayIndex,
        weekdayLabel: HEATMAP_WEEKDAY_LABELS[weekdayIndex],
        weekIndex,
        tasks,
        shopping,
        expenses: expensesCount,
        total,
        level: 0,
        isToday,
        isFuture,
      };

      if (isToday) {
        todayCell = cell;
      }
      column.push(cell);
      flatCells.push(cell);
    }

    weeks.push(column);
  }

  // Second pass: assign normalized intensity levels (0..4)
  for (const cell of flatCells) {
    if (!cell.isFuture) {
      cell.level = computeHeatmapLevel(cell.total, maxDaily);
    }
  }

  // Calculate consecutive active streak ending today (or yesterday if today is still 0)
  const getDayTotal = (date: Date): number => {
    const b = bucketsByDateKey.get(formatLocalDateKey(date));
    return b ? b.tasks + b.shopping + b.expenses : 0;
  };

  let currentStreakDays = 0;
  let cursor = todayLocal;
  if (getDayTotal(cursor) === 0) {
    const yesterday = addLocalDays(todayLocal, -1);
    if (getDayTotal(yesterday) > 0) {
      cursor = yesterday;
    }
  }

  // Cap walk at 365 days for safety
  for (let i = 0; i < 365; i += 1) {
    if (getDayTotal(cursor) > 0) {
      currentStreakDays += 1;
      cursor = addLocalDays(cursor, -1);
    } else {
      break;
    }
  }

  return {
    weeks,
    flatCells,
    monthHeaders,
    totalActivities,
    activeDaysCount,
    currentStreakDays,
    maxDaily,
    todayCell: todayCell ?? flatCells[flatCells.length - 1],
  };
}

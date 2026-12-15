import type {
  Expense,
  ExpenseCategory,
  SavingsGoal,
  ScheduleEvent,
  SharedTodo,
  ShoppingCategory,
  ShoppingItem,
  ShoppingUnit,
  TodoScope,
} from '../types/synclife';
import {
  autoCategorizePolishProduct,
  detectIsFoodItem,
  formatShoppingQuantity,
  SHOPPING_CATEGORIES,
  SHOPPING_UNITS,
} from './shoppingHelpers';
import {
  ALL_EXPENSE_FORM_CATEGORIES,
  calculateStudentWeeklyBudget,
} from './financeHelpers';
import { getTodayLocalDateKey } from './petCareHelpers';

// ---------------------------------------------------------------------------
// Polish Natural Language Command Palette — Types & Defensive Validation
// ---------------------------------------------------------------------------

export type CommandActionType = 'expense' | 'shopping' | 'task';

export interface ParsedExpenseCommandAction {
  id: string;
  type: 'expense';
  selected: boolean;
  title: string;
  amount: number;
  category: ExpenseCategory;
  date: string; // YYYY-MM-DD
}

export interface ParsedShoppingCommandAction {
  id: string;
  type: 'shopping';
  selected: boolean;
  name: string;
  quantity: string;
  quantityValue: number;
  unit: ShoppingUnit;
  category: ShoppingCategory;
  priority: 'Pilne na dziś' | 'Przy okazji';
  isFood: boolean;
  storeHint?: string;
}

export interface ParsedTaskCommandAction {
  id: string;
  type: 'task';
  selected: boolean;
  title: string;
  dueDate: string | null; // YYYY-MM-DD or null
  scope: TodoScope;
}

export type ParsedCommandAction =
  | ParsedExpenseCommandAction
  | ParsedShoppingCommandAction
  | ParsedTaskCommandAction;

export interface ParsedCommandResult {
  summary: string;
  actions: ParsedCommandAction[];
}

export interface CommandPaletteExample {
  label: string;
  prompt: string;
  kind: CommandActionType;
}

export const COMMAND_PALETTE_EXAMPLES: readonly CommandPaletteExample[] = [
  {
    label: 'Wydatek w sklepie',
    prompt: 'Kupiłem mleko i chleb za 24,50 zł w Biedronce',
    kind: 'expense',
  },
  {
    label: 'Lista zakupów (3 produkty)',
    prompt: 'Dodaj do zakupów kawę ziarnistą, awokado i ręcznik papierowy',
    kind: 'shopping',
  },
  {
    label: 'Zadanie z terminem',
    prompt: 'Przypomnij żeby jutro opłacić rachunek za prąd',
    kind: 'task',
  },
  {
    label: 'Wydatek + zakupy naraz',
    prompt: 'Wydaliśmy 64 zł na karmę dla kota i dopisz mleko owsiane do zakupów',
    kind: 'expense',
  },
];

const VALID_EXPENSE_CATEGORY_SET = new Set<string>([
  ...ALL_EXPENSE_FORM_CATEGORIES,
  'Rachunki',
  'Kot',
  'Wyjścia',
]);

const VALID_SHOPPING_CATEGORY_SET = new Set<string>(SHOPPING_CATEGORIES);
const VALID_SHOPPING_UNIT_SET = new Set<string>(SHOPPING_UNITS);

const DATE_KEY_RE = /^\d{4}-\d{2}-\d{2}$/;

export function isValidDateKey(value: unknown): value is string {
  if (typeof value !== 'string' || !DATE_KEY_RE.test(value.trim())) {
    return false;
  }
  const [y, m, d] = value.trim().split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return (
    dt.getUTCFullYear() === y &&
    dt.getUTCMonth() === m - 1 &&
    dt.getUTCDate() === d
  );
}

export function getTomorrowLocalDateKey(todayKey?: string): string {
  const base =
    todayKey && isValidDateKey(todayKey) ? todayKey : getTodayLocalDateKey();
  const [y, m, d] = base.split('-').map(Number);
  const next = new Date(Date.UTC(y, m - 1, d + 1));
  const yy = next.getUTCFullYear();
  const mm = String(next.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(next.getUTCDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

export function sanitizeExpenseCategory(raw: unknown): ExpenseCategory {
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (VALID_EXPENSE_CATEGORY_SET.has(trimmed)) {
      return trimmed as ExpenseCategory;
    }
    const lower = trimmed.toLowerCase();
    if (lower.includes('rachun') || lower.includes('czynsz') || lower.includes('prąd')) {
      return 'Rachunki';
    }
    if (lower.includes('jedzen') || lower.includes('restaur') || lower.includes('kaw')) {
      return 'Jedzenie na mieście';
    }
    if (lower.includes('kot') || lower.includes('zwierz')) {
      return 'Dla Kota';
    }
    if (lower.includes('chem') || lower.includes('dom')) {
      return 'Chemia';
    }
    if (lower.includes('transp') || lower.includes('paliw') || lower.includes('bilet')) {
      return 'Transport';
    }
    if (lower.includes('rozryw') || lower.includes('kino')) {
      return 'Rozrywka';
    }
  }
  return 'Zakupy';
}

export function sanitizeShoppingCategory(
  raw: unknown,
  productName: string
): ShoppingCategory {
  if (typeof raw === 'string' && VALID_SHOPPING_CATEGORY_SET.has(raw.trim())) {
    return raw.trim() as ShoppingCategory;
  }
  return autoCategorizePolishProduct(productName) ?? 'Inne';
}

export function sanitizeShoppingUnit(raw: unknown): ShoppingUnit {
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (VALID_SHOPPING_UNIT_SET.has(trimmed)) {
      return trimmed as ShoppingUnit;
    }
    const lower = trimmed.toLowerCase();
    if (lower === 'szt.' || lower === 'sztuk' || lower === 'sztuki') {
      return 'szt';
    }
    if (lower === 'opak' || lower === 'opakowanie' || lower === 'paczka') {
      return 'opak.';
    }
  }
  return 'szt';
}

export function sanitizeCommandActionForFirestore(
  action: ParsedCommandAction,
  todayKey: string = getTodayLocalDateKey()
): ParsedCommandAction | null {
  if (action.type === 'expense') {
    const title = action.title.trim().slice(0, 120);
    const amount = Math.round(Number(action.amount) * 100) / 100;
    if (!title || !Number.isFinite(amount) || amount <= 0 || amount > 1_000_000) {
      return null;
    }
    return {
      ...action,
      title,
      amount,
      category: sanitizeExpenseCategory(action.category),
      date: isValidDateKey(action.date) ? action.date : todayKey,
    };
  }

  if (action.type === 'shopping') {
    const name = action.name.trim().slice(0, 120);
    if (!name) return null;
    const rawQty = Number(action.quantityValue);
    const quantityValue =
      Number.isFinite(rawQty) && rawQty > 0 && rawQty <= 9999
        ? Math.round(rawQty * 100) / 100
        : 1;
    const unit = sanitizeShoppingUnit(action.unit);
    const category = sanitizeShoppingCategory(action.category, name);
    const isFood =
      category === 'Dla kota' || category === 'Chemia i dom'
        ? false
        : typeof action.isFood === 'boolean'
          ? action.isFood
          : detectIsFoodItem({ category });
    const priority =
      action.priority === 'Pilne na dziś' ? 'Pilne na dziś' : 'Przy okazji';
    const storeHint = action.storeHint?.trim().slice(0, 50) || undefined;
    return {
      ...action,
      name,
      quantityValue,
      unit,
      quantity: formatShoppingQuantity(quantityValue, unit),
      category,
      priority,
      isFood,
      storeHint,
    };
  }

  if (action.type === 'task') {
    const title = action.title.trim().slice(0, 140);
    if (!title) return null;
    const dueDate =
      action.dueDate && isValidDateKey(action.dueDate) ? action.dueDate : null;
    const scope: TodoScope = action.scope === 'private' ? 'private' : 'shared';
    return {
      ...action,
      title,
      dueDate,
      scope,
    };
  }

  return null;
}

/**
 * Defensively parses and validates raw JSON returned by `gemini-4-hydrogen`
 * for the Polish Natural Language Command Palette.
 */
export function sanitizeParsedCommandResponse(
  raw: unknown,
  todayKey: string = getTodayLocalDateKey()
): ParsedCommandResult {
  if (!raw || typeof raw !== 'object') {
    return { summary: 'Nie rozpoznano żadnych akcji.', actions: [] };
  }

  const obj = raw as Record<string, unknown>;
  const rawActions = Array.isArray(obj.actions) ? obj.actions : [];
  const actions: ParsedCommandAction[] = [];

  for (let i = 0; i < rawActions.length && actions.length < 12; i += 1) {
    const entry = rawActions[i];
    if (!entry || typeof entry !== 'object') continue;
    const rec = entry as Record<string, unknown>;
    const type = rec.type;
    const id = `cmd_${Date.now()}_${i}`;

    if (type === 'expense') {
      const candidate: ParsedExpenseCommandAction = {
        id,
        type: 'expense',
        selected: true,
        title: typeof rec.title === 'string' ? rec.title : '',
        amount:
          typeof rec.amount === 'number'
            ? rec.amount
            : Number(String(rec.amount ?? '').replace(',', '.')),
        category: sanitizeExpenseCategory(rec.category),
        date: isValidDateKey(rec.date) ? rec.date : todayKey,
      };
      const clean = sanitizeCommandActionForFirestore(candidate, todayKey);
      if (clean) actions.push(clean);
    } else if (type === 'shopping') {
      const name =
        typeof rec.name === 'string'
          ? rec.name
          : typeof rec.title === 'string'
            ? rec.title
            : '';
      const rawQtyVal =
        typeof rec.quantityValue === 'number'
          ? rec.quantityValue
          : Number(String(rec.quantityValue ?? '1').replace(',', '.'));
      const unit = sanitizeShoppingUnit(rec.unit);
      const category = sanitizeShoppingCategory(rec.category, name);
      const candidate: ParsedShoppingCommandAction = {
        id,
        type: 'shopping',
        selected: true,
        name,
        quantityValue: Number.isFinite(rawQtyVal) && rawQtyVal > 0 ? rawQtyVal : 1,
        unit,
        quantity: formatShoppingQuantity(
          Number.isFinite(rawQtyVal) && rawQtyVal > 0 ? rawQtyVal : 1,
          unit
        ),
        category,
        priority:
          rec.priority === 'Pilne na dziś' ? 'Pilne na dziś' : 'Przy okazji',
        isFood:
          typeof rec.isFood === 'boolean'
            ? rec.isFood
            : detectIsFoodItem({ category }),
        storeHint: typeof rec.storeHint === 'string' ? rec.storeHint : undefined,
      };
      const clean = sanitizeCommandActionForFirestore(candidate, todayKey);
      if (clean) actions.push(clean);
    } else if (type === 'task') {
      const candidate: ParsedTaskCommandAction = {
        id,
        type: 'task',
        selected: true,
        title: typeof rec.title === 'string' ? rec.title : '',
        dueDate: isValidDateKey(rec.dueDate) ? rec.dueDate : null,
        scope: rec.scope === 'private' ? 'private' : 'shared',
      };
      const clean = sanitizeCommandActionForFirestore(candidate, todayKey);
      if (clean) actions.push(clean);
    }
  }

  const rawSummary = typeof obj.summary === 'string' ? obj.summary.trim() : '';
  const summary =
    rawSummary.slice(0, 220) ||
    (actions.length === 1
      ? 'Rozpoznano 1 akcję do zapisu w SyncLife.'
      : actions.length > 1
        ? `Rozpoznano ${actions.length} akcji do zapisu w SyncLife.`
        : 'Nie udało się wyodrębnić konkretnej akcji z tego zdania.');

  return { summary, actions };
}

// ---------------------------------------------------------------------------
// AI Daily Briefing — Snapshot, Fingerprint & Smart localStorage Cache
// ---------------------------------------------------------------------------

export const DAILY_BRIEFING_STORAGE_KEY = 'synclife_daily_briefing_cache_v1';

export type DailyBriefingMood = 'great' | 'steady' | 'attention';

export interface DailyBriefingData {
  headline: string;
  bullets: string[];
  mood: DailyBriefingMood;
  generatedAtIso: string;
  dateKey: string;
  fingerprint: string;
}

export interface DailyBriefingInput {
  householdId: string;
  householdName: string;
  currentUserName: string;
  partnerName: string | null;
  partnerStatus: string | null;
  todayKey: string;
  todos: SharedTodo[];
  todayEvents: ScheduleEvent[];
  expenses: Expense[];
  weeklyBudgetLimit: number;
  shoppingItems: ShoppingItem[];
  savingsGoals: SavingsGoal[];
}

export interface DailyBriefingSnapshot {
  dateKey: string;
  householdName: string;
  currentUserName: string;
  partnerName: string | null;
  partnerStatus: string | null;
  openTasksCount: number;
  dueTodayOrOverdueTasks: string[];
  todayEventsCount: number;
  todayEventsPreview: string[];
  monthlySpentPln: number;
  weeklySpentPln: number;
  weeklyLimitPln: number;
  weeklyRemainingPln: number;
  weeklyPercentUsed: number;
  activeShoppingCount: number;
  urgentShoppingPreview: string[];
  topGoal: {
    title: string;
    currentAmount: number;
    targetAmount: number;
    percent: number;
  } | null;
}

export function calculateMonthlySpentPln(
  expenses: Expense[],
  todayKey: string = getTodayLocalDateKey()
): number {
  const monthPrefix = todayKey.slice(0, 7); // YYYY-MM
  let total = 0;
  for (const exp of expenses) {
    if (exp.isSettlement) continue;
    if (exp.dateKey && exp.dateKey.startsWith(monthPrefix)) {
      total += exp.amount;
    } else if (!exp.dateKey && !exp.isRecurringBill) {
      total += exp.amount;
    }
  }
  return Math.round(total * 100) / 100;
}

export function buildDailyBriefingSnapshot(
  input: DailyBriefingInput
): DailyBriefingSnapshot {
  const openTodos = input.todos.filter((t) => !t.completed);
  const dueSoon = openTodos
    .filter((t) => t.dueDate && t.dueDate <= input.todayKey)
    .map((t) => t.title)
    .slice(0, 4);

  const weekly = calculateStudentWeeklyBudget(
    input.expenses,
    input.weeklyBudgetLimit
  );
  const monthlySpentPln = calculateMonthlySpentPln(
    input.expenses,
    input.todayKey
  );

  const activeShopping = input.shoppingItems.filter((i) => !i.checked);
  const urgentShoppingPreview = activeShopping
    .filter((i) => i.priority === 'Pilne na dziś')
    .concat(activeShopping.filter((i) => i.priority !== 'Pilne na dziś'))
    .slice(0, 4)
    .map((i) => i.name);

  const primaryGoal = input.savingsGoals[0] ?? null;
  const topGoal = primaryGoal
    ? {
        title: primaryGoal.title,
        currentAmount: primaryGoal.currentAmount,
        targetAmount: primaryGoal.targetAmount,
        percent: Math.min(
          100,
          Math.round(
            (primaryGoal.currentAmount / Math.max(1, primaryGoal.targetAmount)) *
              100
          )
        ),
      }
    : null;

  return {
    dateKey: input.todayKey,
    householdName: input.householdName,
    currentUserName: input.currentUserName,
    partnerName: input.partnerName,
    partnerStatus: input.partnerStatus,
    openTasksCount: openTodos.length,
    dueTodayOrOverdueTasks: dueSoon,
    todayEventsCount: input.todayEvents.length,
    todayEventsPreview: input.todayEvents
      .slice(0, 3)
      .map((e) => `${e.startTime} ${e.title}`),
    monthlySpentPln,
    weeklySpentPln: weekly.spent,
    weeklyLimitPln: weekly.limit,
    weeklyRemainingPln: weekly.remaining,
    weeklyPercentUsed: weekly.percentUsed,
    activeShoppingCount: activeShopping.length,
    urgentShoppingPreview,
    topGoal,
  };
}

/**
 * Computes a lightweight deterministic fingerprint for the couple's current day state
 * so the Daily Briefing renders instantaneously from localStorage when unchanged.
 */
export function computeDailyBriefingFingerprint(
  householdId: string,
  snapshot: DailyBriefingSnapshot
): string {
  const parts = [
    householdId,
    snapshot.dateKey,
    `t:${snapshot.openTasksCount}:${snapshot.dueTodayOrOverdueTasks.length}`,
    `e:${snapshot.todayEventsCount}`,
    `m:${Math.round(snapshot.monthlySpentPln)}`,
    `w:${Math.round(snapshot.weeklySpentPln)}/${Math.round(snapshot.weeklyLimitPln)}`,
    `s:${snapshot.activeShoppingCount}`,
    `g:${snapshot.topGoal ? `${snapshot.topGoal.title}:${snapshot.topGoal.percent}` : 'none'}`,
  ];
  return parts.join('|');
}

function getSafeStorage(): Storage | null {
  try {
    if (typeof globalThis !== 'undefined' && 'localStorage' in globalThis) {
      return globalThis.localStorage;
    }
  } catch {
    // Restricted storage environment
  }
  return null;
}

export function readCachedDailyBriefing(
  dateKey: string,
  fingerprint: string
): DailyBriefingData | null {
  const storage = getSafeStorage();
  if (!storage) return null;
  try {
    const raw = storage.getItem(DAILY_BRIEFING_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<DailyBriefingData>;
    if (
      parsed.dateKey !== dateKey ||
      parsed.fingerprint !== fingerprint ||
      typeof parsed.headline !== 'string' ||
      !Array.isArray(parsed.bullets) ||
      parsed.bullets.length === 0
    ) {
      return null;
    }
    const mood: DailyBriefingMood =
      parsed.mood === 'great' || parsed.mood === 'attention'
        ? parsed.mood
        : 'steady';
    return {
      headline: parsed.headline,
      bullets: parsed.bullets
        .filter((b): b is string => typeof b === 'string' && b.trim().length > 0)
        .slice(0, 3),
      mood,
      generatedAtIso:
        typeof parsed.generatedAtIso === 'string'
          ? parsed.generatedAtIso
          : new Date().toISOString(),
      dateKey: parsed.dateKey,
      fingerprint: parsed.fingerprint,
    };
  } catch {
    return null;
  }
}

export function writeCachedDailyBriefing(data: DailyBriefingData): void {
  const storage = getSafeStorage();
  if (!storage) return;
  try {
    storage.setItem(DAILY_BRIEFING_STORAGE_KEY, JSON.stringify(data));
  } catch {
    // Ignore quota errors
  }
}

export function sanitizeDailyBriefingResponse(
  raw: unknown,
  dateKey: string,
  fingerprint: string
): DailyBriefingData {
  const obj = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const headline =
    typeof obj.headline === 'string' && obj.headline.trim()
      ? obj.headline.trim().slice(0, 140)
      : 'Spokojny plan na dziś — wszystko pod kontrolą.';
  const rawBullets = Array.isArray(obj.bullets) ? obj.bullets : [];
  const bullets = rawBullets
    .filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
    .map((item) => item.trim().slice(0, 220))
    .slice(0, 3);

  const mood: DailyBriefingMood =
    obj.mood === 'great' || obj.mood === 'attention' ? obj.mood : 'steady';

  return {
    headline,
    bullets:
      bullets.length > 0
        ? bullets
        : ['Wszystkie najważniejsze obszary domu są zsynchronizowane na żywo.'],
    mood,
    generatedAtIso: new Date().toISOString(),
    dateKey,
    fingerprint,
  };
}

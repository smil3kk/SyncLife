import type {
  Expense,
  PetCareTask,
  ScheduleEvent,
  ShoppingCategory,
  ShoppingItem,
  ThemeId,
  UserProfile,
} from '../types/synclife';

export const VALID_THEMES: readonly ThemeId[] = [
  'apple-dark',
  'violet-dark',
  'emerald-dark',
];

export function isValidTheme(value: string | null | undefined): value is ThemeId {
  return Boolean(value && VALID_THEMES.includes(value as ThemeId));
}

export interface BudgetSummary {
  spent: number;
  limit: number;
  remaining: number;
  percentUsed: number;
  isOverBudget: boolean;
}

/**
 * Calculates weekly spending summary from non-recurring everyday expenses.
 */
export function calculateWeeklyBudget(
  expenses: Expense[],
  weeklyLimit: number
): BudgetSummary {
  const safeLimit = Math.max(0, weeklyLimit);
  const spent = expenses
    .filter((item) => !item.isRecurringBill)
    .reduce((sum, item) => sum + Math.max(0, item.amount), 0);

  const roundedSpent = Math.round(spent * 100) / 100;
  const remaining = Math.round((safeLimit - roundedSpent) * 100) / 100;
  const percentUsed =
    safeLimit > 0 ? Math.min(100, Math.round((roundedSpent / safeLimit) * 100)) : 0;

  return {
    spent: roundedSpent,
    limit: safeLimit,
    remaining,
    percentUsed,
    isOverBudget: roundedSpent > safeLimit && safeLimit > 0,
  };
}

export interface PartnerSettlement {
  debtorName: string | null;
  creditorName: string | null;
  amount: number;
  isSettled: boolean;
  totalsByPartner: Record<string, number>;
}

/**
 * Computes equal 50/50 split balance between two household partners.
 */
export function calculatePartnerSettlement(
  expenses: Expense[],
  partners: UserProfile[]
): PartnerSettlement {
  const totalsByPartner: Record<string, number> = {};
  for (const partner of partners) {
    totalsByPartner[partner.id] = 0;
  }

  for (const exp of expenses) {
    // Only include paid recurring bills or everyday expenses
    if (exp.isRecurringBill && !exp.isPaid) continue;
    if (totalsByPartner[exp.paidById] !== undefined) {
      totalsByPartner[exp.paidById] += Math.max(0, exp.amount);
    }
  }

  if (partners.length < 2) {
    return {
      debtorName: null,
      creditorName: null,
      amount: 0,
      isSettled: true,
      totalsByPartner,
    };
  }

  const [p1, p2] = partners;
  const diff = (totalsByPartner[p1.id] - totalsByPartner[p2.id]) / 2;
  const roundedDiff = Math.round(Math.abs(diff) * 100) / 100;

  if (roundedDiff < 0.01) {
    return {
      debtorName: null,
      creditorName: null,
      amount: 0,
      isSettled: true,
      totalsByPartner,
    };
  }

  return {
    debtorName: diff > 0 ? p2.firstName : p1.firstName,
    creditorName: diff > 0 ? p1.firstName : p2.firstName,
    amount: roundedDiff,
    isSettled: false,
    totalsByPartner,
  };
}

export interface GroupedShoppingSection {
  category: ShoppingCategory;
  items: ShoppingItem[];
  checkedCount: number;
}

const CATEGORY_ORDER: ShoppingCategory[] = [
  'Warzywa i owoce',
  'Nabiał i jajka',
  'Mięso i ryby',
  'Pieczywo i suche',
  'Dla kota',
  'Chemia i dom',
  'Inne',
];

export function groupShoppingItems(items: ShoppingItem[]): GroupedShoppingSection[] {
  const map = new Map<ShoppingCategory, ShoppingItem[]>();

  for (const item of items) {
    const existing = map.get(item.category) ?? [];
    existing.push(item);
    map.set(item.category, existing);
  }

  return CATEGORY_ORDER.filter((cat) => (map.get(cat)?.length ?? 0) > 0).map((cat) => {
    const list = map.get(cat) ?? [];
    // Sort unchecked first so shopping flow stays clean
    const sorted = [...list].sort((a, b) => Number(a.checked) - Number(b.checked));
    return {
      category: cat,
      items: sorted,
      checkedCount: sorted.filter((i) => i.checked).length,
    };
  });
}

export interface ShoppingFinishSummary {
  boughtItems: ShoppingItem[];
  missingItems: ShoppingItem[];
}

export function buildShoppingFinishSummary(
  items: ShoppingItem[]
): ShoppingFinishSummary {
  return {
    boughtItems: items.filter((i) => i.checked),
    missingItems: items.filter((i) => !i.checked),
  };
}

export function getPetCareProgress(tasks: PetCareTask[]): {
  completed: number;
  total: number;
  percent: number;
} {
  const total = tasks.length;
  const completed = tasks.filter((t) => t.completed).length;
  const percent = total > 0 ? Math.round((completed / total) * 100) : 0;
  return { completed, total, percent };
}

export function getEventsForDay(
  events: ScheduleEvent[],
  dayIndex: number
): ScheduleEvent[] {
  return events
    .filter((ev) => ev.dayIndex === dayIndex)
    .sort((a, b) => a.startTime.localeCompare(b.startTime));
}

export function formatPln(amount: number): string {
  return `${amount.toLocaleString('pl-PL', {
    minimumFractionDigits: amount % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  })} zł`;
}

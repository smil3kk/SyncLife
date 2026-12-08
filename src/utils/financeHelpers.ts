import type {
  Expense,
  ExpenseCategory,
  SavingsGoal,
  UserProfile,
  WishlistItem,
} from '../types/synclife';

export const EVERYDAY_EXPENSE_CATEGORIES: readonly ExpenseCategory[] = [
  'Zakupy',
  'Jedzenie na mieście',
  'Chemia',
  'Dla Kota',
  'Rozrywka',
];

const EVERYDAY_CATEGORY_SET = new Set<ExpenseCategory>([
  'Zakupy',
  'Jedzenie na mieście',
  'Chemia',
  'Dla Kota',
  'Rozrywka',
  'Kot',
  'Wyjścia',
]);

export const ALL_EXPENSE_FORM_CATEGORIES: readonly ExpenseCategory[] = [
  'Zakupy',
  'Jedzenie na mieście',
  'Chemia',
  'Dla Kota',
  'Rozrywka',
  'Transport',
  'Dom',
  'Inne',
];

export const STUDENT_EXPENSE_PRESETS: {
  label: string;
  title: string;
  category: ExpenseCategory;
}[] = [
  { label: 'Biedronka/Lidl', title: 'Biedronka / Lidl', category: 'Zakupy' },
  { label: 'Żabka', title: 'Żabka', category: 'Zakupy' },
  { label: 'Dla Kota', title: 'Karma / żwirek dla kota', category: 'Dla Kota' },
  { label: 'Paliwo/Bilet', title: 'Paliwo / bilet', category: 'Transport' },
  { label: 'Kawa', title: 'Kawa na mieście', category: 'Jedzenie na mieście' },
];

export const DEFAULT_SAVINGS_GOALS_SEED: Omit<SavingsGoal, 'id' | 'householdId'>[] = [
  {
    title: 'Wyposażenie mieszkania',
    targetAmount: 1500,
    currentAmount: 650,
    deadline: null,
    syncWithWishlistUrgent: true,
  },
  {
    title: 'Poduszka finansowa',
    targetAmount: 5000,
    currentAmount: 2100,
    deadline: null,
    syncWithWishlistUrgent: false,
  },
  {
    title: 'Wakacje',
    targetAmount: 3000,
    currentAmount: 850,
    deadline: null,
    syncWithWishlistUrgent: false,
  },
];

export function isEverydayLivingExpense(expense: Expense): boolean {
  if (expense.isRecurringBill || expense.isSettlement) return false;
  return EVERYDAY_CATEGORY_SET.has(expense.category);
}

function getMondayStartOfWeekUtc(now: Date): number {
  const day = now.getDay(); // 0 = Sun, 1 = Mon, ...
  const daysSinceMonday = day === 0 ? 6 : day - 1;
  return Date.UTC(
    now.getFullYear(),
    now.getMonth(),
    now.getDate() - daysSinceMonday
  );
}

function parseExpenseDateUtc(expense: Expense, now: Date): number | null {
  if (expense.dateKey && /^\d{4}-\d{2}-\d{2}$/.test(expense.dateKey)) {
    const [y, m, d] = expense.dateKey.split('-').map(Number);
    return Date.UTC(y, m - 1, d);
  }
  const dm = /^(\d{1,2})\.(\d{1,2})(?:\.(\d{4}))?$/.exec(expense.date.trim());
  if (dm) {
    const d = Number(dm[1]);
    const m = Number(dm[2]);
    const y = dm[3] ? Number(dm[3]) : now.getFullYear();
    return Date.UTC(y, m - 1, d);
  }
  return null;
}

export interface StudentWeeklyBudgetSummary {
  spent: number;
  limit: number;
  remaining: number;
  percentUsed: number;
  percentRemaining: number;
  daysLeftIncludingToday: number;
  dailySafeAllowancePln: number;
  tone: 'emerald' | 'amber' | 'red';
  isOverBudget: boolean;
}

/**
 * Calculates weekly student living budget covering ONLY everyday categories
 * (strictly excluding fixed rent/utilities and settlements) for the current Mon-Sun week.
 */
export function calculateStudentWeeklyBudget(
  expenses: Expense[],
  weeklyLimitPln: number,
  now: Date = new Date()
): StudentWeeklyBudgetSummary {
  const safeLimit = Math.max(1, Math.round(weeklyLimitPln * 100) / 100);
  const mondayUtc = getMondayStartOfWeekUtc(now);
  const sundayEndUtc = mondayUtc + 6 * 86_400_000;

  let spentSum = 0;
  for (const exp of expenses) {
    if (!isEverydayLivingExpense(exp)) continue;
    const expUtc = parseExpenseDateUtc(exp, now);
    if (expUtc === null || (expUtc >= mondayUtc && expUtc <= sundayEndUtc)) {
      spentSum += exp.amount;
    }
  }

  const spent = Math.round(spentSum * 100) / 100;
  const remaining = Math.round((safeLimit - spent) * 100) / 100;
  const percentUsed = Math.min(100, Math.max(0, Math.round((spent / safeLimit) * 100)));
  const percentRemaining = Math.round((remaining / safeLimit) * 100);

  const dayOfWeek = now.getDay(); // 0 = Sun -> 1 day left; 1 = Mon -> 7 days left
  const daysLeftIncludingToday = dayOfWeek === 0 ? 1 : 8 - dayOfWeek;
  const dailySafeAllowancePln =
    remaining > 0
      ? Math.round((remaining / daysLeftIncludingToday) * 100) / 100
      : 0;

  const isOverBudget = remaining < 0;
  let tone: 'emerald' | 'amber' | 'red' = 'emerald';
  if (isOverBudget || percentRemaining < 10) {
    tone = 'red';
  } else if (percentRemaining <= 30) {
    tone = 'amber';
  }

  return {
    spent,
    limit: safeLimit,
    remaining,
    percentUsed,
    percentRemaining,
    daysLeftIncludingToday,
    dailySafeAllowancePln,
    tone,
    isOverBudget,
  };
}

export interface LiveCoupleBalanceSummary {
  isSettled: boolean;
  creditorUid: string | null;
  creditorName: string;
  debtorUid: string | null;
  debtorName: string;
  amountPln: number;
  unsettledCount: number;
  paidByPartner: Record<string, number>;
}

/**
 * Computes net couple balance from unsettled expenses using paidById, split mode,
 * splitRatio (0.5 / 1.0), and customPartnerSharePln.
 */
export function calculateLiveCoupleBalance(
  expenses: Expense[],
  partners: UserProfile[]
): LiveCoupleBalanceSummary {
  const paidByPartner: Record<string, number> = {};
  for (const p of partners) {
    paidByPartner[p.id] = 0;
  }

  if (partners.length < 2) {
    return {
      isSettled: true,
      creditorUid: null,
      creditorName: '',
      debtorUid: null,
      debtorName: '',
      amountPln: 0,
      unsettledCount: 0,
      paidByPartner,
    };
  }

  const [partnerA, partnerB] = partners;
  let netOwedToA = 0; // positive => B owes A; negative => A owes B
  let unsettledCount = 0;

  for (const exp of expenses) {
    if (exp.settled || exp.isSettlement) continue;
    if (exp.isRecurringBill && !exp.isPaid) continue;
    if (exp.amount <= 0) continue;

    const isA = exp.paidById === partnerA.id;
    const isB = exp.paidById === partnerB.id;
    if (!isA && !isB) continue;

    unsettledCount += 1;
    paidByPartner[exp.paidById] =
      Math.round(((paidByPartner[exp.paidById] ?? 0) + exp.amount) * 100) / 100;

    let partnerShare = 0;
    if (
      exp.split === 'wlasny' &&
      typeof exp.customPartnerSharePln === 'number' &&
      Number.isFinite(exp.customPartnerSharePln)
    ) {
      partnerShare = Math.max(0, Math.min(exp.amount, exp.customPartnerSharePln));
    } else if (exp.split === 'tylko_ja') {
      partnerShare = 0;
    } else if (exp.split === 'tylko_partner' || exp.splitRatio === 1) {
      partnerShare = exp.amount;
    } else {
      const ratio =
        typeof exp.splitRatio === 'number' &&
        exp.splitRatio >= 0 &&
        exp.splitRatio <= 1
          ? exp.splitRatio
          : 0.5;
      partnerShare = exp.amount * ratio;
    }

    if (isA) {
      netOwedToA += partnerShare;
    } else {
      netOwedToA -= partnerShare;
    }
  }

  const roundedNet = Math.round(netOwedToA * 100) / 100;
  if (Math.abs(roundedNet) < 0.01) {
    return {
      isSettled: true,
      creditorUid: null,
      creditorName: '',
      debtorUid: null,
      debtorName: '',
      amountPln: 0,
      unsettledCount,
      paidByPartner,
    };
  }

  const aIsCreditor = roundedNet > 0;
  return {
    isSettled: false,
    creditorUid: aIsCreditor ? partnerA.id : partnerB.id,
    creditorName: aIsCreditor ? partnerA.firstName : partnerB.firstName,
    debtorUid: aIsCreditor ? partnerB.id : partnerA.id,
    debtorName: aIsCreditor ? partnerB.firstName : partnerA.firstName,
    amountPln: Math.abs(roundedNet),
    unsettledCount,
    paidByPartner,
  };
}

export interface RecurringBillAlert {
  isWarning: boolean;
  label: string;
  tone: 'overdue' | 'soon' | 'normal';
}

export function getRecurringBillDueAlert(
  bill: Expense,
  now: Date = new Date()
): RecurringBillAlert | null {
  if (!bill.isRecurringBill || bill.isPaid) return null;
  const dueDay = bill.dueDay ?? 10;
  const todayDay = now.getDate();
  const daysUntil = dueDay - todayDay;

  if (daysUntil < 0) {
    const overdue = Math.abs(daysUntil);
    return {
      isWarning: true,
      label: overdue === 1 ? 'Po terminie 1 dzień!' : `Po terminie ${overdue} dni!`,
      tone: 'overdue',
    };
  }
  if (daysUntil === 0) {
    return { isWarning: true, label: 'Termin dzisiaj!', tone: 'soon' };
  }
  if (daysUntil <= 3) {
    return {
      isWarning: true,
      label: daysUntil === 1 ? 'Termin jutro!' : `Termin za ${daysUntil} dni!`,
      tone: 'soon',
    };
  }
  return {
    isWarning: false,
    label: `Do ${dueDay}. dnia miesiąca`,
    tone: 'normal',
  };
}

export function calculateUrgentWishlistTotalPln(wishlist: WishlistItem[]): number {
  const sum = wishlist
    .filter((w) => w.status !== 'Kupione' && w.priority === 'Pilne')
    .reduce((acc, w) => acc + (w.estimatedPrice > 0 ? w.estimatedPrice : 0), 0);
  return Math.round(sum * 100) / 100;
}

export interface CategoryBreakdownEntry {
  category: ExpenseCategory;
  totalPln: number;
  percent: number;
}

export function calculateMonthlyCategoryBreakdown(
  expenses: Expense[],
  now: Date = new Date()
): CategoryBreakdownEntry[] {
  const totals = new Map<ExpenseCategory, number>();
  const curMonth = now.getMonth();
  const curYear = now.getFullYear();

  for (const exp of expenses) {
    if (exp.isSettlement || exp.amount <= 0) continue;
    const utc = parseExpenseDateUtc(exp, now);
    if (utc !== null) {
      const dt = new Date(utc);
      if (dt.getUTCMonth() !== curMonth || dt.getUTCFullYear() !== curYear) {
        continue;
      }
    }
    totals.set(exp.category, (totals.get(exp.category) ?? 0) + exp.amount);
  }

  const grandTotal = Array.from(totals.values()).reduce((s, v) => s + v, 0);
  if (grandTotal <= 0) return [];

  return Array.from(totals.entries())
    .map(([category, total]) => ({
      category,
      totalPln: Math.round(total * 100) / 100,
      percent: Math.round((total / grandTotal) * 100),
    }))
    .sort((a, b) => b.totalPln - a.totalPln);
}

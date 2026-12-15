import type {
  Expense,
  ExpenseCategory,
  SavingsGoal,
} from '../types/synclife';
import { formatAnalyticsPln, toDateSafe } from './analyticsHelpers';
import { getMonthKey } from './fairSplitHelpers';
import { formatPolishCount, type PolishPluralForms } from './polishPlurals';

export const POLISH_MONTHS_LOCATIVE = [
  'w styczniu',
  'w lutym',
  'w marcu',
  'w kwietniu',
  'w maju',
  'w czerwcu',
  'w lipcu',
  'w sierpniu',
  'we wrześniu',
  'w październiku',
  'w listopadzie',
  'w grudniu',
] as const;

export const POLISH_MONTHS_SHORT = [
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

export const PL_MONTH_NOUN: PolishPluralForms = {
  one: 'miesiąc',
  few: 'miesiące',
  many: 'miesięcy',
};

export interface TopCategoryStats {
  category: ExpenseCategory | 'Wydatki bieżące';
  monthlyPln: number;
  isEstimated: boolean;
  periodLabel: string;
}

export interface GoalSimulatorBaseline {
  baselineMonthlyPacePln: number;
  paceSourceLabel: string;
  topCategory: TopCategoryStats;
  monthlySpendingPln: number;
}

export interface ProjectionPoint {
  monthIndex: number;
  shortLabel: string;
  baselinePln: number;
  projectedPln: number;
}

export interface GoalProjectionResult {
  targetPln: number;
  currentPln: number;
  remainingPln: number;
  baselineMonthlyPacePln: number;
  extraSliderPln: number;
  categoryCutPercent: number;
  categoryCutSavingsPln: number;
  totalExtraMonthlyPln: number;
  newMonthlyPacePln: number;
  extraYearlyPln: number;
  baselineMonths: number;
  projectedMonths: number;
  monthsSaved: number;
  projectedCompletionPhrase: string;
  baselineCompletionPhrase: string;
  isAlreadyReached: boolean;
  horizonMonths: number;
  points: ProjectionPoint[];
  impactHeadline: string;
}

function clampFinite(value: number, min: number, max: number, fallback = min): number {
  if (!Number.isFinite(value)) return fallback;
  return Math.min(max, Math.max(min, value));
}

function resolveExpenseDate(expense: Expense, now: Date): Date | null {
  return (
    toDateSafe(expense.dateKey, now) ??
    toDateSafe(expense.createdAtIso, now) ??
    toDateSafe(expense.date, now)
  );
}

/**
 * Formats a target date offset by `monthsAhead` in authentic Polish locative case,
 * e.g. "w lipcu", "we wrześniu", or "w marcu 2027" when crossing into another year.
 */
export function formatPolishCompletionPhrase(
  monthsAhead: number,
  now: Date = new Date()
): string {
  const safeMonths = Math.max(0, Math.round(Number.isFinite(monthsAhead) ? monthsAhead : 0));
  if (safeMonths === 0) return 'już teraz';
  const target = new Date(now.getFullYear(), now.getMonth() + safeMonths, 15);
  const monthLoc = POLISH_MONTHS_LOCATIVE[target.getMonth()];
  if (target.getFullYear() !== now.getFullYear()) {
    return `${monthLoc} ${target.getFullYear()}`;
  }
  return monthLoc;
}

/**
 * Derives the couple's baseline monthly savings pace and highest spending category
 * strictly from read-only live Firestore expenses and budget settings.
 */
export function deriveGoalSimulatorBaseline(params: {
  expenses: Expense[];
  weeklyBudgetLimit: number;
  savingsGoals: SavingsGoal[];
  now?: Date;
}): GoalSimulatorBaseline {
  const now = params.now ?? new Date();
  const currentMonthKey = getMonthKey(now);
  const safeWeeklyLimit = clampFinite(params.weeklyBudgetLimit, 100, 50_000, 600);
  const estimatedMonthlyBudget = Math.round(safeWeeklyLimit * 4.33);

  const currentMonthCatMap = new Map<ExpenseCategory, number>();
  const allTimeCatMap = new Map<ExpenseCategory, number>();
  const activeMonths = new Set<string>();
  let currentMonthTotal = 0;
  let allTimeTotal = 0;

  for (const exp of params.expenses) {
    if (exp.isSettlement) continue;
    if (exp.isRecurringBill && !exp.isPaid) continue;
    if (!Number.isFinite(exp.amount) || exp.amount <= 0) continue;

    const dt = resolveExpenseDate(exp, now);
    if (!dt) continue;

    const mk = getMonthKey(dt);
    activeMonths.add(mk);
    allTimeTotal += exp.amount;
    allTimeCatMap.set(exp.category, (allTimeCatMap.get(exp.category) ?? 0) + exp.amount);

    if (mk === currentMonthKey) {
      currentMonthTotal += exp.amount;
      currentMonthCatMap.set(
        exp.category,
        (currentMonthCatMap.get(exp.category) ?? 0) + exp.amount
      );
    }
  }

  // Determine top spending category (preferring current month, then historical average, then interactive starter)
  let topCategory: TopCategoryStats;
  if (currentMonthCatMap.size > 0) {
    let bestCat: ExpenseCategory = 'Zakupy';
    let bestTotal = 0;
    for (const [cat, total] of currentMonthCatMap.entries()) {
      if (total > bestTotal) {
        bestTotal = total;
        bestCat = cat;
      }
    }
    topCategory = {
      category: bestCat,
      monthlyPln: Math.round(bestTotal),
      isEstimated: false,
      periodLabel: 'ten miesiąc',
    };
  } else if (allTimeCatMap.size > 0) {
    const monthDivisor = Math.max(1, activeMonths.size);
    let bestCat: ExpenseCategory = 'Zakupy';
    let bestTotal = 0;
    for (const [cat, total] of allTimeCatMap.entries()) {
      if (total > bestTotal) {
        bestTotal = total;
        bestCat = cat;
      }
    }
    topCategory = {
      category: bestCat,
      monthlyPln: Math.max(50, Math.round(bestTotal / monthDivisor)),
      isEstimated: false,
      periodLabel: 'śr. miesięcznie',
    };
  } else {
    topCategory = {
      category: 'Wydatki bieżące',
      monthlyPln: Math.round(estimatedMonthlyBudget * 0.35),
      isEstimated: true,
      periodLabel: 'szacunek startowy',
    };
  }

  const effectiveMonthlySpending =
    currentMonthTotal > 0
      ? Math.round(currentMonthTotal)
      : activeMonths.size > 0
        ? Math.round(allTimeTotal / Math.max(1, activeMonths.size))
        : 0;

  // Derive realistic baseline monthly savings pace
  let baselineMonthlyPacePln = 400;
  let paceSourceLabel = 'Tempo startowe';

  if (effectiveMonthlySpending > 0) {
    const budgetSurplus = estimatedMonthlyBudget - effectiveMonthlySpending;
    if (budgetSurplus >= 150) {
      baselineMonthlyPacePln = Math.round(budgetSurplus / 10) * 10;
      paceSourceLabel = 'Z nadwyżki Waszego budżetu';
    } else {
      // Spending is close to or above weekly budget — use conservative 12% of budget as baseline pace
      baselineMonthlyPacePln = Math.max(
        150,
        Math.round((estimatedMonthlyBudget * 0.12) / 10) * 10
      );
      paceSourceLabel = 'Ostrożne tempo bazowe';
    }
  } else {
    const totalSavedInGoals = params.savingsGoals.reduce(
      (acc, g) => acc + (Number.isFinite(g.currentAmount) ? Math.max(0, g.currentAmount) : 0),
      0
    );
    if (totalSavedInGoals >= 300) {
      baselineMonthlyPacePln = clampFinite(
        Math.round(totalSavedInGoals / 4 / 10) * 10,
        200,
        2500,
        400
      );
      paceSourceLabel = 'Na podstawie wpłat w skarbonkach';
    } else {
      baselineMonthlyPacePln = clampFinite(
        Math.round((estimatedMonthlyBudget * 0.15) / 10) * 10,
        200,
        1500,
        350
      );
      paceSourceLabel = 'Domyślne tempo startowe';
    }
  }

  return {
    baselineMonthlyPacePln,
    paceSourceLabel,
    topCategory,
    monthlySpendingPln: effectiveMonthlySpending,
  };
}

/**
 * Computes strictly client-side savings projection curves comparing baseline pace
 * vs. boosted pace (extra monthly contribution + top spending category reduction).
 */
export function computeGoalProjection(params: {
  targetPln: number;
  currentPln: number;
  baselineMonthlyPacePln: number;
  extraMonthlyPln: number;
  topCategoryMonthlyPln: number;
  topCategoryCutPercent: number;
  now?: Date;
}): GoalProjectionResult {
  const now = params.now ?? new Date();
  const targetPln = clampFinite(params.targetPln, 100, 1_000_000, 3000);
  const currentPln = clampFinite(params.currentPln, 0, targetPln, 0);
  const remainingPln = Math.max(0, Math.round((targetPln - currentPln) * 100) / 100);

  const baselineMonthlyPacePln = clampFinite(
    params.baselineMonthlyPacePln,
    50,
    100_000,
    350
  );
  const extraSliderPln = clampFinite(params.extraMonthlyPln, 0, 10_000, 0);
  const categoryCutPercent = clampFinite(params.topCategoryCutPercent, 0, 40, 0);
  const safeTopCatPln = clampFinite(params.topCategoryMonthlyPln, 0, 100_000, 0);

  const categoryCutSavingsPln = Math.round((safeTopCatPln * categoryCutPercent) / 100);
  const totalExtraMonthlyPln = Math.round(extraSliderPln + categoryCutSavingsPln);
  const newMonthlyPacePln = baselineMonthlyPacePln + totalExtraMonthlyPln;
  const extraYearlyPln = totalExtraMonthlyPln * 12;

  const isAlreadyReached = remainingPln <= 0.01;
  const baselineMonths = isAlreadyReached
    ? 0
    : Math.max(1, Math.ceil(remainingPln / baselineMonthlyPacePln));
  const projectedMonths = isAlreadyReached
    ? 0
    : Math.max(1, Math.ceil(remainingPln / newMonthlyPacePln));
  const monthsSaved = Math.max(0, baselineMonths - projectedMonths);

  const projectedCompletionPhrase = formatPolishCompletionPhrase(projectedMonths, now);
  const baselineCompletionPhrase = formatPolishCompletionPhrase(baselineMonths, now);

  // Choose clean chart horizon (6..24 months) so both curves are visually legible
  const horizonMonths = isAlreadyReached
    ? 6
    : clampFinite(Math.max(6, Math.min(24, baselineMonths)), 6, 24, 12);

  const points: ProjectionPoint[] = [];
  for (let m = 0; m <= horizonMonths; m += 1) {
    const dt = new Date(now.getFullYear(), now.getMonth() + m, 15);
    const shortLabel = m === 0 ? 'Dziś' : POLISH_MONTHS_SHORT[dt.getMonth()];
    const baselineVal = Math.min(targetPln, Math.round(currentPln + baselineMonthlyPacePln * m));
    const projectedVal = Math.min(targetPln, Math.round(currentPln + newMonthlyPacePln * m));

    points.push({
      monthIndex: m,
      shortLabel,
      baselinePln: baselineVal,
      projectedPln: projectedVal,
    });
  }

  let impactHeadline: string;
  if (isAlreadyReached) {
    impactHeadline = 'Ten cel jest już w pełni osiągnięty! Możesz wybrać kolejny lub przetestować własną kwotę.';
  } else if (monthsSaved > 0) {
    impactHeadline = `Osiągniecie cel o ${formatPolishCount(monthsSaved, PL_MONTH_NOUN)} szybciej — już ${projectedCompletionPhrase}!`;
  } else if (totalExtraMonthlyPln > 0) {
    impactHeadline = `Dodatkowe ${formatAnalyticsPln(totalExtraMonthlyPln)}/mies. przyspiesza odkładanie — cel osiągniecie ${projectedCompletionPhrase}.`;
  } else {
    impactHeadline = `Przy obecnym tempie (${formatAnalyticsPln(baselineMonthlyPacePln)}/mies.) cel osiągniecie ${baselineCompletionPhrase}. Przesuń suwaki, aby sprawdzić szybszą ścieżkę!`;
  }

  return {
    targetPln,
    currentPln,
    remainingPln,
    baselineMonthlyPacePln,
    extraSliderPln,
    categoryCutPercent,
    categoryCutSavingsPln,
    totalExtraMonthlyPln,
    newMonthlyPacePln,
    extraYearlyPln,
    baselineMonths,
    projectedMonths,
    monthsSaved,
    projectedCompletionPhrase,
    baselineCompletionPhrase,
    isAlreadyReached,
    horizonMonths,
    points,
    impactHeadline,
  };
}

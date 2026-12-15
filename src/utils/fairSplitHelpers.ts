import type {
  Expense,
  ExpenseCategory,
  UserProfile,
} from '../types/synclife';
import { formatAnalyticsPln, toDateSafe } from './analyticsHelpers';

export const SPLIT_RATIO_STORAGE_KEY = 'synclife_split_ratio';
export const MONTHLY_AUDIT_STORAGE_KEY = 'synclife_monthly_audit_cache_v1';

export type FairSplitMode = 'equal' | 'proportional';

export interface StoredSplitConfig {
  mode: FairSplitMode;
  partnerAPercent: number; // 10..90
}

export interface PartnerSplitSummary {
  uid: string;
  firstName: string;
  initials: string;
  paidPln: number;
  count: number;
  sharePercent: number;
  fairTargetPln: number;
}

export interface MonthlyCategoryComparison {
  category: ExpenseCategory;
  currentPln: number;
  previousPln: number;
  sharePercent: number;
  deltaPercent: number | null;
  count: number;
}

export interface MonthlyFairSplitResult {
  monthKey: string;
  monthLabel: string;
  totalMonthPln: number;
  assignedTotalPln: number;
  expenseCount: number;
  mode: FairSplitMode;
  partnerA: PartnerSplitSummary | null;
  partnerB: PartnerSplitSummary | null;
  unassignedPaidPln: number;
  unassignedCount: number;
  settlement:
    | { status: 'empty'; label: string }
    | { status: 'single_partner'; label: string }
    | { status: 'even'; label: string }
    | {
        status: 'transfer';
        fromName: string;
        toName: string;
        amountPln: number;
        label: string;
      };
  categoryBreakdown: MonthlyCategoryComparison[];
  previousMonthTotalPln: number;
}

export interface AnonymizedMonthlyAuditPayload {
  monthKey: string;
  currentTotalPln: number;
  previousTotalPln: number;
  deltaPercent: number | null;
  transactionCount: number;
  categories: {
    category: string;
    currentPln: number;
    previousPln: number;
    sharePercent: number;
    deltaPercent: number | null;
  }[];
}

export interface MonthlyAuditTip {
  category: string;
  tip: string;
  estimatedSavingsPln: number;
}

export interface MonthlyAiAuditData {
  headline: string;
  tips: MonthlyAuditTip[];
  totalEstimatedSavingsPln: number;
  generatedAtIso: string;
  monthKey: string;
  fingerprint: string;
}

function round2(n: number): number {
  return Math.round((Number.isFinite(n) ? n : 0) * 100) / 100;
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

export function getMonthKey(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

export function getPreviousMonthKey(monthKey: string): string {
  const match = /^(\d{4})-(\d{2})$/.exec(monthKey);
  if (!match) return getMonthKey();
  const y = Number(match[1]);
  const m = Number(match[2]);
  const prev = new Date(y, m - 2, 1);
  return getMonthKey(prev);
}

export function formatPolishMonthLabel(monthKey: string): string {
  const match = /^(\d{4})-(\d{2})$/.exec(monthKey);
  if (!match) return monthKey;
  const d = new Date(Number(match[1]), Number(match[2]) - 1, 15);
  const formatted = d.toLocaleDateString('pl-PL', {
    month: 'long',
    year: 'numeric',
  });
  return formatted.charAt(0).toUpperCase() + formatted.slice(1);
}

export function clampPartnerRatio(raw: number): number {
  if (!Number.isFinite(raw)) return 50;
  return Math.min(90, Math.max(10, Math.round(raw)));
}

export function readStoredSplitConfig(): StoredSplitConfig {
  const storage = getSafeStorage();
  if (!storage) return { mode: 'equal', partnerAPercent: 50 };
  try {
    const raw = storage.getItem(SPLIT_RATIO_STORAGE_KEY);
    if (!raw) return { mode: 'equal', partnerAPercent: 50 };
    const parsed = JSON.parse(raw) as Partial<StoredSplitConfig>;
    return {
      mode: parsed.mode === 'proportional' ? 'proportional' : 'equal',
      partnerAPercent: clampPartnerRatio(Number(parsed.partnerAPercent ?? 50)),
    };
  } catch {
    return { mode: 'equal', partnerAPercent: 50 };
  }
}

export function saveStoredSplitConfig(config: StoredSplitConfig): void {
  const storage = getSafeStorage();
  if (!storage) return;
  try {
    const safe: StoredSplitConfig = {
      mode: config.mode === 'proportional' ? 'proportional' : 'equal',
      partnerAPercent: clampPartnerRatio(config.partnerAPercent),
    };
    storage.setItem(SPLIT_RATIO_STORAGE_KEY, JSON.stringify(safe));
  } catch {
    // Ignore quota errors
  }
}

function resolveExpenseMonthKey(expense: Expense, now: Date): string | null {
  const dt =
    toDateSafe(expense.dateKey, now) ??
    toDateSafe(expense.createdAtIso, now) ??
    toDateSafe(expense.date, now);
  return dt ? getMonthKey(dt) : null;
}

/**
 * Strictly read-only Fair Split & monthly category comparison over already-subscribed Firestore expenses.
 * Gracefully handles empty months (0 expenses) and legacy expenses missing a payer field.
 */
export function calculateMonthlyFairSplit(params: {
  expenses: Expense[];
  partners: UserProfile[];
  monthKey?: string;
  mode: FairSplitMode;
  partnerAPercent: number;
  now?: Date;
}): MonthlyFairSplitResult {
  const now = params.now ?? new Date();
  const monthKey = params.monthKey ?? getMonthKey(now);
  const previousMonthKey = getPreviousMonthKey(monthKey);
  const monthLabel = formatPolishMonthLabel(monthKey);
  const safeRatioA =
    params.mode === 'proportional'
      ? clampPartnerRatio(params.partnerAPercent)
      : 50;
  const safeRatioB = 100 - safeRatioA;

  const pA = params.partners[0] ?? null;
  const pB = params.partners[1] ?? null;

  let paidA = 0;
  let countA = 0;
  let paidB = 0;
  let countB = 0;
  let unassignedPaid = 0;
  let unassignedCount = 0;
  let expenseCount = 0;

  const currentCatMap = new Map<ExpenseCategory, { total: number; count: number }>();
  const prevCatMap = new Map<ExpenseCategory, number>();
  let previousMonthTotalPln = 0;

  for (const exp of params.expenses) {
    if (exp.isSettlement) continue;
    if (exp.isRecurringBill && !exp.isPaid) continue;
    if (!Number.isFinite(exp.amount) || exp.amount <= 0) continue;

    const expMonth = resolveExpenseMonthKey(exp, now);
    if (!expMonth) continue;

    if (expMonth === previousMonthKey) {
      previousMonthTotalPln += exp.amount;
      prevCatMap.set(
        exp.category,
        (prevCatMap.get(exp.category) ?? 0) + exp.amount
      );
      continue;
    }

    if (expMonth !== monthKey) continue;

    expenseCount += 1;
    const prevCat = currentCatMap.get(exp.category) ?? { total: 0, count: 0 };
    currentCatMap.set(exp.category, {
      total: prevCat.total + exp.amount,
      count: prevCat.count + 1,
    });

    const payerId = typeof exp.paidById === 'string' ? exp.paidById.trim() : '';
    if (pA && payerId && payerId === pA.id) {
      paidA += exp.amount;
      countA += 1;
    } else if (pB && payerId && payerId === pB.id) {
      paidB += exp.amount;
      countB += 1;
    } else {
      unassignedPaid += exp.amount;
      unassignedCount += 1;
    }
  }

  paidA = round2(paidA);
  paidB = round2(paidB);
  unassignedPaid = round2(unassignedPaid);
  previousMonthTotalPln = round2(previousMonthTotalPln);

  const assignedTotalPln = round2(paidA + paidB);
  const totalMonthPln = round2(assignedTotalPln + unassignedPaid);

  const targetA = pB ? round2(assignedTotalPln * (safeRatioA / 100)) : paidA;
  const targetB = pB ? round2(assignedTotalPln - targetA) : 0;

  const partnerA: PartnerSplitSummary | null = pA
    ? {
        uid: pA.id,
        firstName: pA.firstName,
        initials: pA.initials,
        paidPln: paidA,
        count: countA,
        sharePercent: pB ? safeRatioA : 100,
        fairTargetPln: targetA,
      }
    : null;

  const partnerB: PartnerSplitSummary | null = pB
    ? {
        uid: pB.id,
        firstName: pB.firstName,
        initials: pB.initials,
        paidPln: paidB,
        count: countB,
        sharePercent: safeRatioB,
        fairTargetPln: targetB,
      }
    : null;

  let settlement: MonthlyFairSplitResult['settlement'];
  if (totalMonthPln <= 0 || expenseCount === 0) {
    settlement = {
      status: 'empty',
      label: 'Brak wydatków w tym miesiącu do rozliczenia.',
    };
  } else if (!partnerA || !partnerB) {
    settlement = {
      status: 'single_partner',
      label: 'Zaproś drugą osobę w Ustawieniach, aby automatycznie dzielić koszty.',
    };
  } else {
    const diff = round2(partnerA.paidPln - partnerA.fairTargetPln);
    if (Math.abs(diff) < 0.01) {
      settlement = {
        status: 'even',
        label: 'Jesteście idealnie na zero!',
      };
    } else if (diff > 0) {
      settlement = {
        status: 'transfer',
        fromName: partnerB.firstName,
        toName: partnerA.firstName,
        amountPln: diff,
        label: `${partnerB.firstName} → ${partnerA.firstName}: ${formatAnalyticsPln(diff, { decimals: true })}`,
      };
    } else {
      const amt = Math.abs(diff);
      settlement = {
        status: 'transfer',
        fromName: partnerA.firstName,
        toName: partnerB.firstName,
        amountPln: amt,
        label: `${partnerA.firstName} → ${partnerB.firstName}: ${formatAnalyticsPln(amt, { decimals: true })}`,
      };
    }
  }

  const categoryBreakdown: MonthlyCategoryComparison[] = Array.from(
    currentCatMap.entries()
  )
    .sort((a, b) => b[1].total - a[1].total)
    .map(([category, stats]) => {
      const currentPln = round2(stats.total);
      const previousPln = round2(prevCatMap.get(category) ?? 0);
      const sharePercent =
        totalMonthPln > 0 ? Math.round((currentPln / totalMonthPln) * 100) : 0;
      const deltaPercent =
        previousPln > 0
          ? Math.round(((currentPln - previousPln) / previousPln) * 100)
          : null;
      return {
        category,
        currentPln,
        previousPln,
        sharePercent,
        deltaPercent,
        count: stats.count,
      };
    });

  return {
    monthKey,
    monthLabel,
    totalMonthPln,
    assignedTotalPln,
    expenseCount,
    mode: params.mode,
    partnerA,
    partnerB,
    unassignedPaidPln: unassignedPaid,
    unassignedCount,
    settlement,
    categoryBreakdown,
    previousMonthTotalPln,
  };
}

export function buildPolishSettlementCopyText(
  result: MonthlyFairSplitResult
): string {
  const modeLabel =
    result.mode === 'proportional' && result.partnerA && result.partnerB
      ? `Proporcjonalnie (${result.partnerA.sharePercent}% / ${result.partnerB.sharePercent}%)`
      : 'Po równo (50/50)';

  const lines = [
    `SyncLife · Rozliczenie miesiąca (${result.monthLabel})`,
    `Łączne wydatki: ${formatAnalyticsPln(result.totalMonthPln, { decimals: true })}`,
    `Podział: ${modeLabel}`,
  ];

  if (result.partnerA) {
    lines.push(
      `• ${result.partnerA.firstName}: ${formatAnalyticsPln(result.partnerA.paidPln, { decimals: true })}`
    );
  }
  if (result.partnerB) {
    lines.push(
      `• ${result.partnerB.firstName}: ${formatAnalyticsPln(result.partnerB.paidPln, { decimals: true })}`
    );
  }
  if (result.unassignedPaidPln > 0) {
    lines.push(
      `• Wspólne / Nieprzypisane: ${formatAnalyticsPln(result.unassignedPaidPln, { decimals: true })}`
    );
  }

  lines.push(`Werdykt: ${result.settlement.label}`);
  return lines.join('\n');
}

/**
 * Builds a strictly anonymized payload (category totals + period deltas only, zero PII)
 * for `gemini-4-hydrogen` Monthly Audit.
 */
export function buildAnonymizedMonthlyAuditPayload(
  result: MonthlyFairSplitResult
): AnonymizedMonthlyAuditPayload {
  const deltaPercent =
    result.previousMonthTotalPln > 0
      ? Math.round(
          ((result.totalMonthPln - result.previousMonthTotalPln) /
            result.previousMonthTotalPln) *
            100
        )
      : null;

  return {
    monthKey: result.monthKey,
    currentTotalPln: result.totalMonthPln,
    previousTotalPln: result.previousMonthTotalPln,
    deltaPercent,
    transactionCount: result.expenseCount,
    categories: result.categoryBreakdown.slice(0, 8).map((c) => ({
      category: c.category,
      currentPln: c.currentPln,
      previousPln: c.previousPln,
      sharePercent: c.sharePercent,
      deltaPercent: c.deltaPercent,
    })),
  };
}

export function computeMonthlyAuditFingerprint(
  payload: AnonymizedMonthlyAuditPayload
): string {
  const catSig = payload.categories
    .slice(0, 4)
    .map((c) => `${c.category}:${Math.round(c.currentPln)}`)
    .join(',');
  return `${payload.monthKey}|c:${Math.round(payload.currentTotalPln * 100)}|p:${Math.round(payload.previousTotalPln * 100)}|n:${payload.transactionCount}|${catSig}`;
}

export function readCachedMonthlyAudit(
  monthKey: string,
  fingerprint: string
): MonthlyAiAuditData | null {
  const storage = getSafeStorage();
  if (!storage) return null;
  try {
    const raw = storage.getItem(MONTHLY_AUDIT_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<MonthlyAiAuditData>;
    if (
      parsed.monthKey !== monthKey ||
      parsed.fingerprint !== fingerprint ||
      typeof parsed.headline !== 'string' ||
      !Array.isArray(parsed.tips) ||
      parsed.tips.length === 0
    ) {
      return null;
    }
    const tips: MonthlyAuditTip[] = parsed.tips
      .filter(
        (t): t is MonthlyAuditTip =>
          Boolean(t) &&
          typeof t.category === 'string' &&
          typeof t.tip === 'string' &&
          typeof t.estimatedSavingsPln === 'number'
      )
      .slice(0, 3);
    if (tips.length === 0) return null;
    return {
      headline: parsed.headline,
      tips,
      totalEstimatedSavingsPln: round2(
        tips.reduce((sum, t) => sum + Math.max(0, t.estimatedSavingsPln), 0)
      ),
      generatedAtIso:
        typeof parsed.generatedAtIso === 'string'
          ? parsed.generatedAtIso
          : new Date().toISOString(),
      monthKey: parsed.monthKey,
      fingerprint: parsed.fingerprint,
    };
  } catch {
    return null;
  }
}

export function writeCachedMonthlyAudit(data: MonthlyAiAuditData): void {
  const storage = getSafeStorage();
  if (!storage) return;
  try {
    storage.setItem(MONTHLY_AUDIT_STORAGE_KEY, JSON.stringify(data));
  } catch {
    // Ignore quota errors
  }
}

export function sanitizeMonthlyAuditResponse(
  raw: unknown,
  monthKey: string,
  fingerprint: string
): MonthlyAiAuditData {
  const obj =
    raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const headline =
    typeof obj.headline === 'string' && obj.headline.trim()
      ? obj.headline.trim().slice(0, 160)
      : 'Rytm wydatków w tym miesiącu jest stabilny — widać kilka prostych obszarów do optymalizacji.';

  const rawTips = Array.isArray(obj.tips) ? obj.tips : [];
  const tips: MonthlyAuditTip[] = [];
  for (const item of rawTips) {
    if (!item || typeof item !== 'object' || tips.length >= 3) continue;
    const rec = item as Record<string, unknown>;
    const tipText = typeof rec.tip === 'string' ? rec.tip.trim() : '';
    if (!tipText) continue;
    const category =
      typeof rec.category === 'string' && rec.category.trim()
        ? rec.category.trim().slice(0, 48)
        : 'Budżet';
    const rawSavings = Number(rec.estimatedSavingsPln);
    const estimatedSavingsPln =
      Number.isFinite(rawSavings) && rawSavings >= 0 && rawSavings <= 100_000
        ? Math.round(rawSavings)
        : 0;
    tips.push({
      category,
      tip: tipText.slice(0, 220),
      estimatedSavingsPln,
    });
  }

  const finalTips =
    tips.length > 0
      ? tips
      : [
          {
            category: 'Zakupy',
            tip: 'Planujcie większe zakupy raz w tygodniu z gotową listą, aby ograniczyć impulsywne wydatki.',
            estimatedSavingsPln: 80,
          },
        ];

  const totalEstimatedSavingsPln = round2(
    finalTips.reduce((sum, t) => sum + t.estimatedSavingsPln, 0)
  );

  return {
    headline,
    tips: finalTips,
    totalEstimatedSavingsPln,
    generatedAtIso: new Date().toISOString(),
    monthKey,
    fingerprint,
  };
}

import type { MonthlyMeterReading, UtilityRates } from '../types/synclife';

export const DEFAULT_UTILITY_RATES: UtilityRates = {
  electricityPln: 1.15,
  coldWaterPln: 14.0,
  hotWaterPln: 42.0,
  heatingPln: 110.0,
};

export const HIGH_USAGE_SPIKE_THRESHOLD = 0.2; // >20%

const POLISH_MONTHS_FULL = [
  'Styczeń',
  'Luty',
  'Marzec',
  'Kwiecień',
  'Maj',
  'Czerwiec',
  'Lipiec',
  'Sierpień',
  'Wrzesień',
  'Październik',
  'Listopad',
  'Grudzień',
] as const;

const POLISH_MONTHS_SHORT = [
  'Sty',
  'Lut',
  'Mar',
  'Kwi',
  'Maj',
  'Cze',
  'Lip',
  'Sie',
  'Wrz',
  'Paź',
  'Lis',
  'Gru',
] as const;

export function getCurrentMonthKey(now: Date = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

export function formatPolishMonthLabel(monthKey: string): string {
  const match = /^(\d{4})-(\d{2})$/.exec(monthKey);
  if (!match) return monthKey;
  const year = match[1];
  const monthIdx = Number(match[2]) - 1;
  const name = POLISH_MONTHS_FULL[monthIdx];
  return name ? `${name} ${year}` : monthKey;
}

export function formatPolishMonthShort(monthKey: string): string {
  const match = /^(\d{4})-(\d{2})$/.exec(monthKey);
  if (!match) return monthKey;
  const monthIdx = Number(match[2]) - 1;
  return POLISH_MONTHS_SHORT[monthIdx] ?? monthKey;
}

export interface ComputedMonthUsage {
  reading: MonthlyMeterReading;
  electricityDelta: number | null;
  coldWaterDelta: number | null;
  hotWaterDelta: number | null;
  heatingDelta: number | null;
  totalWaterDelta: number | null;
  estimatedCostPln: number | null;
  spikePercent: number | null;
  spikeReasons: string[];
  hasHighUsageWarning: boolean;
}

function positiveDelta(
  current: number | null,
  previous: number | null
): number | null {
  if (current === null || previous === null) return null;
  const diff = current - previous;
  if (!Number.isFinite(diff) || diff < 0) return null;
  return Math.round(diff * 100) / 100;
}

/**
 * Computes chronological month-over-month consumption deltas, estimated monthly PLN cost,
 * and >20% spike warnings compared to the prior month's consumption.
 */
export function computeMonthlyConsumptionHistory(
  readings: MonthlyMeterReading[],
  rates: UtilityRates = DEFAULT_UTILITY_RATES
): ComputedMonthUsage[] {
  const sortedAsc = [...readings].sort((a, b) => a.month.localeCompare(b.month));
  const out: ComputedMonthUsage[] = [];

  for (let i = 0; i < sortedAsc.length; i += 1) {
    const cur = sortedAsc[i];
    const prev = i > 0 ? sortedAsc[i - 1] : null;
    const prevUsage = i > 0 ? out[i - 1] : null;

    const electricityDelta = prev
      ? positiveDelta(cur.electricityKwh, prev.electricityKwh)
      : null;
    const coldWaterDelta = prev
      ? positiveDelta(cur.coldWaterM3, prev.coldWaterM3)
      : null;
    const hotWaterDelta = prev
      ? positiveDelta(cur.hotWaterM3, prev.hotWaterM3)
      : null;
    const heatingDelta = prev
      ? positiveDelta(cur.heatingGj, prev.heatingGj)
      : null;

    const totalWaterDelta =
      coldWaterDelta !== null || hotWaterDelta !== null
        ? Math.round(((coldWaterDelta ?? 0) + (hotWaterDelta ?? 0)) * 100) / 100
        : null;

    let costSum = 0;
    let hasAnyCost = false;
    if (electricityDelta !== null) {
      costSum += electricityDelta * rates.electricityPln;
      hasAnyCost = true;
    }
    if (coldWaterDelta !== null) {
      costSum += coldWaterDelta * rates.coldWaterPln;
      hasAnyCost = true;
    }
    if (hotWaterDelta !== null) {
      costSum += hotWaterDelta * rates.hotWaterPln;
      hasAnyCost = true;
    }
    if (heatingDelta !== null) {
      costSum += heatingDelta * rates.heatingPln;
      hasAnyCost = true;
    }

    const estimatedCostPln = hasAnyCost ? Math.round(costSum * 100) / 100 : null;

    const spikeReasons: string[] = [];
    let maxRatio = 0;

    if (
      prevUsage &&
      electricityDelta !== null &&
      prevUsage.electricityDelta !== null &&
      prevUsage.electricityDelta > 0
    ) {
      const ratio =
        (electricityDelta - prevUsage.electricityDelta) / prevUsage.electricityDelta;
      if (ratio > HIGH_USAGE_SPIKE_THRESHOLD) {
        spikeReasons.push(`Prąd (+${Math.round(ratio * 100)}%)`);
        maxRatio = Math.max(maxRatio, ratio);
      }
    }

    if (
      prevUsage &&
      totalWaterDelta !== null &&
      prevUsage.totalWaterDelta !== null &&
      prevUsage.totalWaterDelta > 0
    ) {
      const ratio =
        (totalWaterDelta - prevUsage.totalWaterDelta) / prevUsage.totalWaterDelta;
      if (ratio > HIGH_USAGE_SPIKE_THRESHOLD) {
        spikeReasons.push(`Woda (+${Math.round(ratio * 100)}%)`);
        maxRatio = Math.max(maxRatio, ratio);
      }
    }

    if (
      prevUsage &&
      estimatedCostPln !== null &&
      prevUsage.estimatedCostPln !== null &&
      prevUsage.estimatedCostPln > 0
    ) {
      const ratio =
        (estimatedCostPln - prevUsage.estimatedCostPln) /
        prevUsage.estimatedCostPln;
      if (ratio > HIGH_USAGE_SPIKE_THRESHOLD) {
        maxRatio = Math.max(maxRatio, ratio);
      }
    }

    const hasHighUsageWarning = maxRatio > HIGH_USAGE_SPIKE_THRESHOLD;
    const spikePercent = hasHighUsageWarning ? Math.round(maxRatio * 100) : null;

    out.push({
      reading: cur,
      electricityDelta,
      coldWaterDelta,
      hotWaterDelta,
      heatingDelta,
      totalWaterDelta,
      estimatedCostPln,
      spikePercent,
      spikeReasons,
      hasHighUsageWarning,
    });
  }

  return out;
}

export interface SixMonthChartPoint {
  month: string;
  shortLabel: string;
  electricityKwh: number;
  waterM3: number;
  estimatedCostPln: number | null;
  hasSpike: boolean;
}

export function buildLastSixMonthsChartData(
  computedAsc: ComputedMonthUsage[]
): SixMonthChartPoint[] {
  const withDeltas = computedAsc.filter(
    (entry) =>
      entry.electricityDelta !== null || entry.totalWaterDelta !== null
  );
  return withDeltas.slice(-6).map((entry) => ({
    month: entry.reading.month,
    shortLabel: formatPolishMonthShort(entry.reading.month),
    electricityKwh: entry.electricityDelta ?? 0,
    waterM3: entry.totalWaterDelta ?? 0,
    estimatedCostPln: entry.estimatedCostPln,
    hasSpike: entry.hasHighUsageWarning,
  }));
}

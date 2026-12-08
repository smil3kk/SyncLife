import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildLastSixMonthsChartData,
  computeMonthlyConsumptionHistory,
  DEFAULT_UTILITY_RATES,
  formatPolishMonthLabel,
  formatPolishMonthShort,
} from './metersHelpers.ts';
import type { MonthlyMeterReading } from '../types/synclife.ts';

function makeMonth(
  month: string,
  electricityKwh: number,
  coldWaterM3: number,
  hotWaterM3: number,
  heatingGj: number | null = null
): MonthlyMeterReading {
  return {
    id: month,
    householdId: 'hh-1',
    month,
    electricityKwh,
    coldWaterM3,
    hotWaterM3,
    heatingGj,
    photoUrl: null,
    recordedAt: '01.12.2026',
  };
}

test('formatPolishMonthLabel and Short format YYYY-MM into natural Polish', () => {
  assert.equal(formatPolishMonthLabel('2026-12'), 'Grudzień 2026');
  assert.equal(formatPolishMonthShort('2026-12'), 'Gru');
  assert.equal(formatPolishMonthLabel('2026-01'), 'Styczeń 2026');
});

test('computeMonthlyConsumptionHistory computes deltas, PLN cost, and >20% spike alert', () => {
  const readings: MonthlyMeterReading[] = [
    makeMonth('2026-10', 1000, 10, 5, 1.0),
    makeMonth('2026-11', 1100, 14, 7, 1.0), // +100 kWh, +4 cold, +2 hot, +0 GJ
    makeMonth('2026-12', 1245, 18.2, 9.2, 1.5), // +145 kWh (+45% spike!), +4.2 cold, +2.2 hot, +0.5 GJ
  ];

  const computed = computeMonthlyConsumptionHistory(readings, DEFAULT_UTILITY_RATES);
  assert.equal(computed.length, 3);

  // Month 1 has no baseline delta
  assert.equal(computed[0].electricityDelta, null);
  assert.equal(computed[0].estimatedCostPln, null);

  // Month 2: 100*1.15 + 4*14 + 2*42 + 0*110 = 115 + 56 + 84 = 255.00
  assert.equal(computed[1].electricityDelta, 100);
  assert.equal(computed[1].totalWaterDelta, 6);
  assert.equal(computed[1].estimatedCostPln, 255);
  assert.equal(computed[1].hasHighUsageWarning, false);

  // Month 3: +145 kWh vs +100 kWh (+45% > 20%)
  assert.equal(computed[2].electricityDelta, 145);
  assert.equal(computed[2].coldWaterDelta, 4.2);
  assert.equal(computed[2].hotWaterDelta, 2.2);
  assert.equal(computed[2].heatingDelta, 0.5);
  assert.equal(computed[2].hasHighUsageWarning, true);
  assert.ok(computed[2].spikeReasons.some((r) => r.startsWith('Prąd')));
});

test('buildLastSixMonthsChartData returns at most 6 months with deltas', () => {
  const readings = [
    makeMonth('2026-05', 100, 10, 10),
    makeMonth('2026-06', 200, 14, 12),
    makeMonth('2026-07', 310, 18, 14),
    makeMonth('2026-08', 420, 22, 16),
    makeMonth('2026-09', 530, 26, 18),
    makeMonth('2026-10', 640, 30, 20),
    makeMonth('2026-11', 750, 34, 22),
    makeMonth('2026-12', 860, 38, 24),
  ];

  const computed = computeMonthlyConsumptionHistory(readings, DEFAULT_UTILITY_RATES);
  const chart = buildLastSixMonthsChartData(computed);
  assert.equal(chart.length, 6);
  assert.equal(chart[0].month, '2026-07');
  assert.equal(chart[5].month, '2026-12');
});

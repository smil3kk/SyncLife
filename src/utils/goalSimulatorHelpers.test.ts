import test from 'node:test';
import assert from 'node:assert/strict';
import type { Expense, SavingsGoal } from '../types/synclife';
import {
  computeGoalProjection,
  deriveGoalSimulatorBaseline,
  formatPolishCompletionPhrase,
} from './goalSimulatorHelpers';

const NOW = new Date(2026, 3, 15, 12, 0, 0); // 15 Apr 2026

function makeExpense(overrides: Partial<Expense> = {}): Expense {
  return {
    id: 'e1',
    householdId: 'hh1',
    title: 'Sushi',
    amount: 220,
    category: 'Jedzenie na mieście',
    paidById: 'u1',
    date: '15.04',
    dateKey: '2026-04-15',
    split: 'po_polowie',
    ...overrides,
  };
}

function makeGoal(overrides: Partial<SavingsGoal> = {}): SavingsGoal {
  return {
    id: 'g1',
    householdId: 'hh1',
    title: 'Wakacje w Grecji',
    targetAmount: 6000,
    currentAmount: 1200,
    deadline: null,
    ...overrides,
  };
}

test('formatPolishCompletionPhrase formats authentic Polish locative month names and year rollover', () => {
  assert.equal(formatPolishCompletionPhrase(0, NOW), 'już teraz');
  assert.equal(formatPolishCompletionPhrase(3, NOW), 'w lipcu');
  assert.equal(formatPolishCompletionPhrase(5, NOW), 'we wrześniu');
  assert.equal(formatPolishCompletionPhrase(10, NOW), 'w lutym 2027');
});

test('deriveGoalSimulatorBaseline identifies actual top spending category from Firestore expenses', () => {
  const expenses: Expense[] = [
    makeExpense({ id: 'e1', category: 'Jedzenie na mieście', amount: 450 }),
    makeExpense({ id: 'e2', category: 'Jedzenie na mieście', amount: 350 }),
    makeExpense({ id: 'e3', category: 'Zakupy', amount: 500 }),
    makeExpense({ id: 'e4', category: 'Rozliczenie', amount: 900, isSettlement: true }),
  ];

  const baseline = deriveGoalSimulatorBaseline({
    expenses,
    weeklyBudgetLimit: 600,
    savingsGoals: [makeGoal()],
    now: NOW,
  });

  assert.equal(baseline.topCategory.category, 'Jedzenie na mieście');
  assert.equal(baseline.topCategory.monthlyPln, 800);
  assert.equal(baseline.topCategory.isEstimated, false);
  assert.equal(baseline.monthlySpendingPln, 1300);
  assert.ok(baseline.baselineMonthlyPacePln > 0);
});

test('deriveGoalSimulatorBaseline safely handles empty expenses and empty goals without NaN', () => {
  const baseline = deriveGoalSimulatorBaseline({
    expenses: [],
    weeklyBudgetLimit: 0,
    savingsGoals: [],
    now: NOW,
  });

  assert.equal(Number.isFinite(baseline.baselineMonthlyPacePln), true);
  assert.ok(baseline.baselineMonthlyPacePln >= 100);
  assert.equal(baseline.topCategory.isEstimated, true);
  assert.ok(baseline.topCategory.monthlyPln > 0);
});

test('computeGoalProjection calculates months saved, yearly savings, and dual curve points accurately', () => {
  // Remaining: 4800 zł; baseline pace: 400 zł/mies -> 12 months
  // Extra slider: +200 zł + 25% cut of 800 zł (= 200 zł) -> +400 zł/mies -> new pace 800 zł/mies -> 6 months (6 months faster!)
  const proj = computeGoalProjection({
    targetPln: 6000,
    currentPln: 1200,
    baselineMonthlyPacePln: 400,
    extraMonthlyPln: 200,
    topCategoryMonthlyPln: 800,
    topCategoryCutPercent: 25,
    now: NOW,
  });

  assert.equal(proj.remainingPln, 4800);
  assert.equal(proj.categoryCutSavingsPln, 200);
  assert.equal(proj.totalExtraMonthlyPln, 400);
  assert.equal(proj.newMonthlyPacePln, 800);
  assert.equal(proj.extraYearlyPln, 4800);
  assert.equal(proj.baselineMonths, 12);
  assert.equal(proj.projectedMonths, 6);
  assert.equal(proj.monthsSaved, 6);
  assert.equal(proj.projectedCompletionPhrase, 'w październiku');
  assert.match(proj.impactHeadline, /6 miesięcy szybciej/);
  assert.equal(proj.points[0].baselinePln, 1200);
  assert.equal(proj.points[0].projectedPln, 1200);
  assert.equal(proj.points[6].projectedPln, 6000);
  assert.equal(proj.points[12].baselinePln, 6000);
});

test('computeGoalProjection guards against already-reached goals and NaN inputs', () => {
  const proj = computeGoalProjection({
    targetPln: 2000,
    currentPln: 2500,
    baselineMonthlyPacePln: Number.NaN,
    extraMonthlyPln: Number.NaN,
    topCategoryMonthlyPln: Number.NaN,
    topCategoryCutPercent: 99,
    now: NOW,
  });

  assert.equal(proj.isAlreadyReached, true);
  assert.equal(proj.remainingPln, 0);
  assert.equal(proj.monthsSaved, 0);
  assert.equal(proj.categoryCutPercent, 40);
  assert.equal(Number.isNaN(proj.extraYearlyPln), false);
});

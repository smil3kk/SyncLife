import test from 'node:test';
import assert from 'node:assert/strict';
import {
  aggregateExpensesByCategory,
  aggregateLast7DaysActivity,
  aggregatePartnerChoreBalance,
  computeGoalsAndBudgetRings,
  formatAnalyticsPln,
  toDateSafe,
} from './analyticsHelpers';
import type {
  Chore,
  Expense,
  SavingsGoal,
  SharedTodo,
  ShoppingItem,
  UserProfile,
} from '../types/synclife';

const FIXED_NOW = new Date(2026, 11, 15, 14, 0, 0); // Tue, Dec 15, 2026

test('toDateSafe handles Firestore Timestamp, raw seconds object, ISO strings, DD.MM, and JS Date', () => {
  const fromDate = toDateSafe(new Date(2026, 11, 15, 10, 0, 0), FIXED_NOW);
  assert.ok(fromDate);
  assert.equal(fromDate.getFullYear(), 2026);
  assert.equal(fromDate.getDate(), 15);

  const firestoreTsMock = {
    toDate: () => new Date(2026, 11, 14, 9, 30, 0),
  };
  const fromTs = toDateSafe(firestoreTsMock, FIXED_NOW);
  assert.ok(fromTs);
  assert.equal(fromTs.getDate(), 14);

  const rawSecondsTs = {
    seconds: Math.floor(new Date(2026, 11, 13, 12, 0, 0).getTime() / 1000),
    nanoseconds: 0,
  };
  const fromSec = toDateSafe(rawSecondsTs, FIXED_NOW);
  assert.ok(fromSec);
  assert.equal(fromSec.getDate(), 13);

  const fromIso = toDateSafe('2026-12-10', FIXED_NOW);
  assert.ok(fromIso);
  assert.equal(fromIso.getMonth(), 11);
  assert.equal(fromIso.getDate(), 10);

  const fromPl = toDateSafe('12.12', FIXED_NOW);
  assert.ok(fromPl);
  assert.equal(fromPl.getDate(), 12);

  assert.equal(toDateSafe('not-a-date', FIXED_NOW), null);
  assert.equal(toDateSafe(null, FIXED_NOW), null);
});

test('aggregateExpensesByCategory switches dynamically between week and month windows', () => {
  const expenses: Expense[] = [
    {
      id: 'e1',
      householdId: 'h1',
      title: 'Biedronka',
      amount: 150,
      category: 'Zakupy',
      paidById: 'u1',
      date: '14.12',
      dateKey: '2026-12-14', // inside week & month
    },
    {
      id: 'e2',
      householdId: 'h1',
      title: 'Kawa',
      amount: 50,
      category: 'Jedzenie na mieście',
      paidById: 'u2',
      date: '15.12',
      dateKey: '2026-12-15', // inside week & month
    },
    {
      id: 'e3',
      householdId: 'h1',
      title: 'Czynsz',
      amount: 800,
      category: 'Rachunki',
      paidById: 'u1',
      date: '02.12',
      dateKey: '2026-12-02', // inside month ONLY (outside 7d week)
      isRecurringBill: true,
      isPaid: true,
    },
    {
      id: 'e4',
      householdId: 'h1',
      title: 'Wyrównanie',
      amount: 300,
      category: 'Rozliczenie',
      paidById: 'u2',
      date: '14.12',
      dateKey: '2026-12-14',
      isSettlement: true, // must be excluded
    },
  ];

  const week = aggregateExpensesByCategory(expenses, 'week', FIXED_NOW);
  assert.equal(week.totalPln, 200);
  assert.equal(week.items.length, 2);
  assert.equal(week.items[0].category, 'Zakupy');
  assert.equal(week.items[0].percent, 75);

  const month = aggregateExpensesByCategory(expenses, 'month', FIXED_NOW);
  assert.equal(month.totalPln, 1000);
  assert.equal(month.items.length, 3);
  assert.equal(month.items[0].category, 'Rachunki');
  assert.equal(month.items[0].percent, 80);
});

test('computeGoalsAndBudgetRings computes semantic tones for healthy, warning (>=80%), and overrun (>100%)', () => {
  const expenses: Expense[] = [
    {
      id: 'e1',
      householdId: 'h1',
      title: 'Zakupy',
      amount: 420,
      category: 'Zakupy',
      paidById: 'u1',
      date: '15.12',
      dateKey: '2026-12-15',
    },
  ];
  const goals: SavingsGoal[] = [
    {
      id: 'g1',
      householdId: 'h1',
      title: 'Wakacje',
      currentAmount: 1500,
      targetAmount: 3000,
      deadline: null,
    },
  ];

  const amberRings = computeGoalsAndBudgetRings(expenses, 500, goals, 'week', FIXED_NOW);
  assert.equal(amberRings[0].rawPercent, 84);
  assert.equal(amberRings[0].tone, 'amber');
  assert.equal(amberRings[1].percent, 50);

  const roseRings = computeGoalsAndBudgetRings(expenses, 400, goals, 'week', FIXED_NOW);
  assert.equal(roseRings[0].rawPercent, 105);
  assert.equal(roseRings[0].tone, 'rose');
});

test('aggregatePartnerChoreBalance splits completed chores and todos cleanly with zero fake data', () => {
  const partners: UserProfile[] = [
    {
      id: 'u1',
      householdId: 'h1',
      firstName: 'Ola',
      initials: 'OL',
      role: 'partner',
      status: 'W domu',
      statusUpdatedAt: '12:00',
      accentHex: '#818CF8',
    },
    {
      id: 'u2',
      householdId: 'h1',
      firstName: 'Kuba',
      initials: 'KU',
      role: 'partner',
      status: 'W pracy',
      statusUpdatedAt: '12:00',
      accentHex: '#34D399',
    },
  ];

  const chores: Chore[] = [
    {
      id: 'c1',
      householdId: 'h1',
      title: 'Odkurzanie',
      room: 'Salon',
      frequency: 'Co 3 dni',
      frequencyDays: 3,
      effortPoints: 20,
      rotationMode: 'Na zmianę',
      assignedToUid: 'u2',
      assignedToName: 'Kuba',
      nextDueDate: '2026-12-18',
      completed: true,
      completionHistory: [
        { byUid: 'u1', byName: 'Ola', points: 20, dateKey: '2026-12-14' },
        { byUid: 'u2', byName: 'Kuba', points: 20, dateKey: '2026-12-15' },
        { byUid: 'u1', byName: 'Ola', points: 20, dateKey: '2026-12-03' }, // month only
      ],
    },
  ];

  const weekBalance = aggregatePartnerChoreBalance(chores, [], partners, 'week', FIXED_NOW);
  assert.equal(weekBalance.totalCompleted, 2);
  assert.equal(weekBalance.entries[0].percent, 50);
  assert.equal(weekBalance.entries[1].percent, 50);

  const monthBalance = aggregatePartnerChoreBalance(chores, [], partners, 'month', FIXED_NOW);
  assert.equal(monthBalance.totalCompleted, 3);
  assert.equal(monthBalance.entries[0].completedCount, 2);
  assert.equal(monthBalance.entries[1].completedCount, 1);

  const emptyBalance = aggregatePartnerChoreBalance([], [], partners, 'week', FIXED_NOW);
  assert.equal(emptyBalance.totalCompleted, 0);
  assert.equal(emptyBalance.entries[0].percent, 0);
});

test('aggregateLast7DaysActivity builds 7 Polish weekday buckets from live events', () => {
  const expenses: Expense[] = [
    {
      id: 'e1',
      householdId: 'h1',
      title: 'Lidl',
      amount: 80,
      category: 'Zakupy',
      paidById: 'u1',
      date: '15.12',
      dateKey: '2026-12-15',
    },
  ];
  const todos: SharedTodo[] = [
    {
      id: 't1',
      householdId: 'h1',
      title: 'Rachunek',
      completed: true,
      assigneeName: 'Wspólne',
      dueDate: '2026-12-15',
      updatedAtIso: '2026-12-15T10:00:00.000Z',
    },
  ];
  const shopping: ShoppingItem[] = [
    {
      id: 's1',
      householdId: 'h1',
      name: 'Mleko',
      quantity: '1 szt',
      category: 'Nabiał i jajka',
      checked: true,
      addedBy: 'Ola',
      updatedAtIso: '2026-12-14T16:00:00.000Z',
    },
  ];

  const res = aggregateLast7DaysActivity(expenses, [], todos, shopping, FIXED_NOW);
  assert.equal(res.days.length, 7);
  assert.equal(res.days[6].weekdayLabel, 'Wt'); // Tue Dec 15, 2026
  assert.equal(res.days[6].isToday, true);
  assert.equal(res.days[6].expenses, 1);
  assert.equal(res.days[6].tasks, 1);
  assert.equal(res.days[5].weekdayLabel, 'Pn'); // Mon Dec 14, 2026
  assert.equal(res.days[5].shopping, 1);
  assert.equal(res.totalActions, 3);
  assert.equal(formatAnalyticsPln(24.5, { decimals: true }), '24,50 zł');
});

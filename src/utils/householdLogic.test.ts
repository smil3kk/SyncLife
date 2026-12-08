import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildShoppingFinishSummary,
  calculatePartnerSettlement,
  calculateWeeklyBudget,
  getEventsForDay,
  getPetCareProgress,
  groupShoppingItems,
  isValidTheme,
} from './householdLogic';
import type { Expense, PetCareTask, ScheduleEvent, ShoppingItem, UserProfile } from '../types/synclife';

const partners: UserProfile[] = [
  {
    id: 'u1',
    householdId: 'h1',
    firstName: 'Szymon',
    initials: 'SZ',
    role: 'partner',
    status: 'W pracy',
    statusUpdatedAt: '09:00',
    accentHex: '#60A5FA',
  },
  {
    id: 'u2',
    householdId: 'h1',
    firstName: 'Maja',
    initials: 'MJ',
    role: 'partner',
    status: 'Na uczelni',
    statusUpdatedAt: '10:15',
    accentHex: '#F472B6',
  },
];

test('isValidTheme validates only the 3 supported dark themes', () => {
  assert.equal(isValidTheme('apple-dark'), true);
  assert.equal(isValidTheme('violet-dark'), true);
  assert.equal(isValidTheme('emerald-dark'), true);
  assert.equal(isValidTheme('light-mode'), false);
  assert.equal(isValidTheme(null), false);
});

test('calculateWeeklyBudget sums everyday expenses and ignores recurring bills', () => {
  const expenses: Expense[] = [
    { id: 'e1', householdId: 'h1', title: 'Biedronka', amount: 185.5, category: 'Zakupy', paidById: 'u1', date: '2026-12-06' },
    { id: 'e2', householdId: 'h1', title: 'Kawa', amount: 64.5, category: 'Wyjścia', paidById: 'u2', date: '2026-12-07' },
    { id: 'e3', householdId: 'h1', title: 'Czynsz', amount: 2800, category: 'Rachunki', paidById: 'u1', date: '2026-12-01', isRecurringBill: true, isPaid: true },
  ];

  const result = calculateWeeklyBudget(expenses, 500);
  assert.equal(result.spent, 250);
  assert.equal(result.remaining, 250);
  assert.equal(result.percentUsed, 50);
  assert.equal(result.isOverBudget, false);
});

test('calculatePartnerSettlement computes 50/50 split accurately', () => {
  const expenses: Expense[] = [
    { id: 'e1', householdId: 'h1', title: 'Zakupy', amount: 200, category: 'Zakupy', paidById: 'u1', date: '2026-12-07' },
    { id: 'e2', householdId: 'h1', title: 'Żwirek', amount: 60, category: 'Kot', paidById: 'u2', date: '2026-12-07' },
    { id: 'e3', householdId: 'h1', title: 'Prąd (nieopłacony)', amount: 300, category: 'Rachunki', paidById: 'u1', date: '2026-12-10', isRecurringBill: true, isPaid: false },
  ];

  const settlement = calculatePartnerSettlement(expenses, partners);
  assert.equal(settlement.isSettled, false);
  assert.equal(settlement.debtorName, 'Maja');
  assert.equal(settlement.creditorName, 'Szymon');
  assert.equal(settlement.amount, 70);
});

test('groupShoppingItems orders unchecked items first within categories', () => {
  const items: ShoppingItem[] = [
    { id: 's1', householdId: 'h1', name: 'Mleko owsiane', quantity: '2 szt.', category: 'Nabiał i jajka', checked: true, addedBy: 'Maja' },
    { id: 's2', householdId: 'h1', name: 'Jajka z wolnego wybiegu', quantity: '10 szt.', category: 'Nabiał i jajka', checked: false, addedBy: 'Szymon' },
    { id: 's3', householdId: 'h1', name: 'Awokado', quantity: '2 szt.', category: 'Warzywa i owoce', checked: false, addedBy: 'Maja' },
  ];

  const grouped = groupShoppingItems(items);
  assert.equal(grouped.length, 2);
  assert.equal(grouped[0].category, 'Warzywa i owoce');
  assert.equal(grouped[1].category, 'Nabiał i jajka');
  assert.equal(grouped[1].items[0].name, 'Jajka z wolnego wybiegu');
  assert.equal(grouped[1].checkedCount, 1);

  const summary = buildShoppingFinishSummary(items);
  assert.equal(summary.boughtItems.length, 1);
  assert.equal(summary.missingItems.length, 2);
});

test('getPetCareProgress counts completed daily cat care tasks', () => {
  const tasks: PetCareTask[] = [
    { key: 'foodMorning', label: 'Karma Rano', subtitle: '07:30', completed: true },
    { key: 'foodEvening', label: 'Karma Wieczór', subtitle: '19:00', completed: false },
    { key: 'water', label: 'Woda', subtitle: 'Świeża miska', completed: true },
    { key: 'litter', label: 'Kuweta', subtitle: 'Wieczorem', completed: false },
  ];

  const progress = getPetCareProgress(tasks);
  assert.equal(progress.completed, 2);
  assert.equal(progress.total, 4);
  assert.equal(progress.percent, 50);
});

test('getEventsForDay filters and sorts events chronologically', () => {
  const events: ScheduleEvent[] = [
    { id: 'ev1', householdId: 'h1', dayIndex: 0, title: 'Siłownia', startTime: '18:00', endTime: '19:30', category: 'Siłownia', ownerName: 'Szymon' },
    { id: 'ev2', householdId: 'h1', dayIndex: 0, title: 'Wykład', startTime: '09:30', endTime: '11:00', category: 'Uczelnia', ownerName: 'Maja' },
    { id: 'ev3', householdId: 'h1', dayIndex: 1, title: 'Praca', startTime: '09:00', endTime: '17:00', category: 'Praca', ownerName: 'Szymon' },
  ];

  const monday = getEventsForDay(events, 0);
  assert.equal(monday.length, 2);
  assert.equal(monday[0].title, 'Wykład');
  assert.equal(monday[1].title, 'Siłownia');
});

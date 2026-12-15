import test from 'node:test';
import assert from 'node:assert/strict';
import type {
  Chore,
  Expense,
  SharedTodo,
  ShoppingItem,
} from '../types/synclife';
import {
  build12WeekHouseholdHeatmap,
  computeHeatmapLevel,
  formatHeatmapTooltipText,
  HEATMAP_LEVEL_COLORS,
} from './heatmapHelpers';

const NOW = new Date(2026, 11, 15, 14, 0, 0); // Tue, 15 Dec 2026

function makeExpense(overrides: Partial<Expense> = {}): Expense {
  return {
    id: 'exp-1',
    householdId: 'hh-1',
    title: 'Biedronka',
    amount: 42.5,
    category: 'Zakupy',
    paidById: 'u1',
    date: '15.12',
    dateKey: '2026-12-15',
    split: 'po_polowie',
    ...overrides,
  };
}

function makeChore(dates: string[]): Chore {
  return {
    id: 'chore-1',
    householdId: 'hh-1',
    title: 'Odkurzanie',
    room: 'Salon',
    frequency: 'Co tydzień',
    frequencyDays: 7,
    effortPoints: 10,
    rotationMode: 'Na zmianę',
    assignedToUid: 'u1',
    assignedToName: 'Maja',
    nextDueDate: '2026-12-20',
    completed: false,
    completionHistory: dates.map((dateKey) => ({
      byUid: 'u1',
      byName: 'Maja',
      points: 10,
      dateKey,
    })),
  };
}

function makeTodo(overrides: Partial<SharedTodo> = {}): SharedTodo {
  return {
    id: 'todo-1',
    householdId: 'hh-1',
    title: 'Opłacić rachunek',
    completed: true,
    assigneeName: 'Maja',
    createdByUid: 'u1',
    updatedAtIso: '2026-12-14T10:15:00.000Z',
    ...overrides,
  };
}

function makeShoppingItem(overrides: Partial<ShoppingItem> = {}): ShoppingItem {
  return {
    id: 'shop-1',
    householdId: 'hh-1',
    name: 'Mleko',
    quantity: '1 szt',
    category: 'Nabiał i jajka',
    checked: true,
    addedBy: 'Maja',
    updatedAtIso: '2026-12-14T16:30:00.000Z',
    ...overrides,
  };
}

test('build12WeekHouseholdHeatmap produces exact 12x7 (84-cell) grid with Obsidian colors', () => {
  const result = build12WeekHouseholdHeatmap([], [], [], [], NOW);

  assert.equal(result.weeks.length, 12);
  assert.equal(result.flatCells.length, 84);
  for (const col of result.weeks) {
    assert.equal(col.length, 7);
    assert.equal(col[0].weekdayLabel, 'Pn');
    assert.equal(col[6].weekdayLabel, 'Nd');
  }

  assert.equal(result.totalActivities, 0);
  assert.equal(result.activeDaysCount, 0);
  assert.equal(result.currentStreakDays, 0);
  assert.equal(result.todayCell.dateKey, '2026-12-15');
  assert.equal(result.todayCell.isToday, true);
  assert.equal(result.todayCell.shortPolishDate, '15 gru');

  // Days after Tuesday 15 Dec in the last week (Wed..Sun = 5 cells) are marked future
  const futureCells = result.weeks[11].filter((c) => c.isFuture);
  assert.equal(futureCells.length, 5);

  assert.deepEqual(HEATMAP_LEVEL_COLORS, [
    '#16161D',
    '#312E81',
    '#4F46E5',
    '#818CF8',
    '#34D399',
  ]);
});

test('build12WeekHouseholdHeatmap aggregates expenses, chores, todos, shopping & Firestore Timestamp safely', () => {
  // Simulate a Firestore Timestamp-like object on a legacy expense
  const firestoreTsExpense = {
    ...makeExpense({ id: 'exp-ts', dateKey: undefined, date: '' }),
    createdAt: {
      toDate: () => new Date(2026, 11, 14, 18, 0, 0),
    },
  } as unknown as Expense;

  const expenses: Expense[] = [
    makeExpense({ id: 'exp-1', dateKey: '2026-12-14' }),
    makeExpense({ id: 'exp-2', dateKey: '2026-12-14', isSettlement: true }), // ignored
    firestoreTsExpense,
    makeExpense({ id: 'exp-3', dateKey: '2026-12-15' }),
  ];

  const chores: Chore[] = [
    makeChore(['2026-12-14', '2026-12-14', '2026-12-13']),
  ];

  const todos: SharedTodo[] = [
    makeTodo({ id: 't1', completed: true, updatedAtIso: '2026-12-14T11:00:00.000Z' }),
    makeTodo({ id: 't2', completed: false, updatedAtIso: '2026-12-14T11:00:00.000Z' }), // open todo ignored
  ];

  const shopping: ShoppingItem[] = [
    makeShoppingItem({ id: 's1', checked: true, updatedAtIso: '2026-12-14T15:00:00.000Z' }),
    makeShoppingItem({ id: 's2', checked: false, updatedAtIso: '2026-12-14T15:00:00.000Z' }), // unchecked ignored
  ];

  const result = build12WeekHouseholdHeatmap(expenses, chores, todos, shopping, NOW);

  const dec14 = result.flatCells.find((c) => c.dateKey === '2026-12-14');
  assert.ok(dec14);
  assert.equal(dec14.expenses, 2); // exp-1 + firestoreTsExpense (settlement skipped)
  assert.equal(dec14.tasks, 3); // 2 chores + 1 completed todo
  assert.equal(dec14.shopping, 1); // 1 checked shopping item
  assert.equal(dec14.total, 6);
  assert.equal(dec14.level, 4); // Peak day (#34D399)
  assert.equal(formatHeatmapTooltipText(dec14), '14 gru · 6 aktywności');

  // Streak covers 13, 14, 15 Dec = 3 days
  assert.equal(result.currentStreakDays, 3);
  assert.equal(result.activeDaysCount, 3);
  assert.equal(result.totalActivities, 8);
});

test('build12WeekHouseholdHeatmap preserves active streak when yesterday was active and today has 0 yet', () => {
  const chores = [makeChore(['2026-12-14', '2026-12-13', '2026-12-12', '2026-12-11', '2026-12-10'])];
  const result = build12WeekHouseholdHeatmap([], chores, [], [], NOW);

  assert.equal(result.todayCell.total, 0);
  assert.equal(result.currentStreakDays, 5);
});

test('computeHeatmapLevel scales monotonically from 0 to 4', () => {
  assert.equal(computeHeatmapLevel(0, 6), 0);
  assert.equal(computeHeatmapLevel(1, 6), 1);
  assert.equal(computeHeatmapLevel(2, 6), 2);
  assert.equal(computeHeatmapLevel(4, 6), 3);
  assert.equal(computeHeatmapLevel(6, 6), 4);
  assert.equal(formatHeatmapTooltipText({ shortPolishDate: '10 gru', total: 1 }), '10 gru · 1 aktywność');
  assert.equal(formatHeatmapTooltipText({ shortPolishDate: '10 gru', total: 0 }), '10 gru · brak aktywności');
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildDailyBriefingSnapshot,
  computeDailyBriefingFingerprint,
  DAILY_BRIEFING_STORAGE_KEY,
  getTomorrowLocalDateKey,
  readCachedDailyBriefing,
  sanitizeCommandActionForFirestore,
  sanitizeDailyBriefingResponse,
  sanitizeParsedCommandResponse,
  writeCachedDailyBriefing,
} from '../utils/aiCommandHelpers';
import type { Expense, SavingsGoal, SharedTodo, ShoppingItem } from '../types/synclife';

function createMemoryStorage(): Storage {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    clear() {
      map.clear();
    },
    getItem(key: string) {
      return map.has(key) ? map.get(key)! : null;
    },
    key(index: number) {
      return Array.from(map.keys())[index] ?? null;
    },
    removeItem(key: string) {
      map.delete(key);
    },
    setItem(key: string, value: string) {
      map.set(key, String(value));
    },
  };
}

test('sanitizeParsedCommandResponse parses Polish expense, shopping, and task actions defensively', () => {
  const today = '2026-12-15';
  const tomorrow = getTomorrowLocalDateKey(today);
  assert.equal(tomorrow, '2026-12-16');

  const raw = {
    summary: 'Rozpoznano 3 akcje.',
    actions: [
      {
        type: 'expense',
        title: 'Mleko i chleb (Biedronka)',
        amount: '24,50',
        category: 'Zakupy',
        date: today,
      },
      {
        type: 'shopping',
        name: 'Kawa ziarnista',
        quantityValue: 1,
        unit: 'opak.',
        category: 'Pieczywo i suche',
        priority: 'Przy okazji',
        isFood: true,
      },
      {
        type: 'task',
        title: 'Opłacić rachunek za prąd',
        dueDate: tomorrow,
        scope: 'shared',
      },
    ],
  };

  const result = sanitizeParsedCommandResponse(raw, today);
  assert.equal(result.actions.length, 3);

  const exp = result.actions[0];
  assert.equal(exp.type, 'expense');
  if (exp.type === 'expense') {
    assert.equal(exp.amount, 24.5);
    assert.equal(exp.category, 'Zakupy');
    assert.equal(exp.date, today);
  }

  const shop = result.actions[1];
  assert.equal(shop.type, 'shopping');
  if (shop.type === 'shopping') {
    assert.equal(shop.name, 'Kawa ziarnista');
    assert.equal(shop.quantity, '1 opak.');
    assert.equal(shop.isFood, true);
  }

  const task = result.actions[2];
  assert.equal(task.type, 'task');
  if (task.type === 'task') {
    assert.equal(task.title, 'Opłacić rachunek za prąd');
    assert.equal(task.dueDate, '2026-12-16');
    assert.equal(task.scope, 'shared');
  }
});

test('sanitizeCommandActionForFirestore rejects invalid amounts, empty titles, and clamps malformed fields', () => {
  const badExpense = sanitizeCommandActionForFirestore(
    {
      id: '1',
      type: 'expense',
      selected: true,
      title: 'Test',
      amount: -10,
      category: 'Zakupy',
      date: '2026-12-15',
    },
    '2026-12-15'
  );
  assert.equal(badExpense, null);

  const badShopping = sanitizeCommandActionForFirestore(
    {
      id: '2',
      type: 'shopping',
      selected: true,
      name: '   ',
      quantity: '1 szt',
      quantityValue: 1,
      unit: 'szt',
      category: 'Inne',
      priority: 'Przy okazji',
      isFood: true,
    },
    '2026-12-15'
  );
  assert.equal(badShopping, null);

  const catLitter = sanitizeCommandActionForFirestore(
    {
      id: '3',
      type: 'shopping',
      selected: true,
      name: 'Żwirek dla kota',
      quantity: '1 opak.',
      quantityValue: 1,
      unit: 'opak.',
      category: 'Dla kota',
      priority: 'Pilne na dziś',
      isFood: true, // should be forced false for non-food category
    },
    '2026-12-15'
  );
  assert.ok(catLitter && catLitter.type === 'shopping');
  assert.equal(catLitter.isFood, false);

  const badDateTask = sanitizeCommandActionForFirestore(
    {
      id: '4',
      type: 'task',
      selected: true,
      title: 'Zadzwonić do administracji',
      dueDate: '2026-99-99',
      scope: 'shared',
    },
    '2026-12-15'
  );
  assert.ok(badDateTask && badDateTask.type === 'task');
  assert.equal(badDateTask.dueDate, null);
});

test('Daily Briefing fingerprint and localStorage cache hit/invalidate cleanly', () => {
  const prevStorage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', {
    value: createMemoryStorage(),
    configurable: true,
    writable: true,
  });

  try {
    const expenses: Expense[] = [
      {
        id: 'e1',
        householdId: 'h1',
        title: 'Biedronka',
        amount: 120,
        category: 'Zakupy',
        paidById: 'u1',
        date: '15.12',
        dateKey: '2026-12-15',
        split: 'po_polowie',
      },
    ];
    const shoppingItems: ShoppingItem[] = [
      {
        id: 's1',
        householdId: 'h1',
        name: 'Mleko',
        quantity: '2 l',
        category: 'Nabiał i jajka',
        checked: false,
        addedBy: 'Ola',
        priority: 'Pilne na dziś',
      },
    ];
    const todos: SharedTodo[] = [
      {
        id: 't1',
        householdId: 'h1',
        title: 'Opłacić prąd',
        completed: false,
        assigneeName: 'Wspólne',
        dueDate: '2026-12-15',
        scope: 'shared',
      },
    ];
    const savingsGoals: SavingsGoal[] = [
      {
        id: 'g1',
        householdId: 'h1',
        title: 'Wakacje',
        currentAmount: 1500,
        targetAmount: 3000,
        deadline: null,
      },
    ];

    const snap = buildDailyBriefingSnapshot({
      householdId: 'h1',
      householdName: 'Nasze Mieszkanie',
      currentUserName: 'Ola',
      partnerName: 'Kuba',
      partnerStatus: 'W pracy',
      todayKey: '2026-12-15',
      todos,
      todayEvents: [],
      expenses,
      weeklyBudgetLimit: 500,
      shoppingItems,
      savingsGoals,
    });

    const fp1 = computeDailyBriefingFingerprint('h1', snap);
    const sanitized = sanitizeDailyBriefingResponse(
      {
        headline: 'Dobry rytm tygodnia!',
        bullets: ['Masz 1 pilne zadanie na dziś.', 'Na liście zakupów czeka Mleko.'],
        mood: 'great',
      },
      '2026-12-15',
      fp1
    );

    writeCachedDailyBriefing(sanitized);
    assert.ok(globalThis.localStorage.getItem(DAILY_BRIEFING_STORAGE_KEY));

    // Cache hit with matching date & fingerprint
    const hit = readCachedDailyBriefing('2026-12-15', fp1);
    assert.ok(hit);
    assert.equal(hit.headline, 'Dobry rytm tygodnia!');
    assert.equal(hit.bullets.length, 2);

    // Cache miss when date changes
    assert.equal(readCachedDailyBriefing('2026-12-16', fp1), null);

    // Cache miss when fingerprint changes (e.g. new shopping item added)
    const fp2 = computeDailyBriefingFingerprint('h1', {
      ...snap,
      activeShoppingCount: 2,
    });
    assert.notEqual(fp1, fp2);
    assert.equal(readCachedDailyBriefing('2026-12-15', fp2), null);
  } finally {
    if (prevStorage) {
      Object.defineProperty(globalThis, 'localStorage', prevStorage);
    } else {
      delete (globalThis as Record<string, unknown>).localStorage;
    }
  }
});

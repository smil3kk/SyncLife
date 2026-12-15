import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildAnonymizedMonthlyAuditPayload,
  buildPolishSettlementCopyText,
  calculateMonthlyFairSplit,
  computeMonthlyAuditFingerprint,
  MONTHLY_AUDIT_STORAGE_KEY,
  readCachedMonthlyAudit,
  readStoredSplitConfig,
  sanitizeMonthlyAuditResponse,
  saveStoredSplitConfig,
  SPLIT_RATIO_STORAGE_KEY,
  writeCachedMonthlyAudit,
} from './fairSplitHelpers';
import type { Expense, UserProfile } from '../types/synclife';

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

const PARTNERS: UserProfile[] = [
  {
    id: 'uid-ola',
    householdId: 'h1',
    firstName: 'Ola',
    initials: 'OL',
    role: 'partner',
    status: 'W domu',
    statusUpdatedAt: '12:00',
    accentHex: '#818CF8',
  },
  {
    id: 'uid-kuba',
    householdId: 'h1',
    firstName: 'Kuba',
    initials: 'KU',
    role: 'partner',
    status: 'W pracy',
    statusUpdatedAt: '12:00',
    accentHex: '#34D399',
  },
];

const FIXED_NOW = new Date(2026, 11, 15, 14, 0, 0); // Dec 15, 2026

test('calculateMonthlyFairSplit computes 50/50, proportional split, and legacy unassigned expenses cleanly', () => {
  const expenses: Expense[] = [
    {
      id: 'e1',
      householdId: 'h1',
      title: 'Biedronka',
      amount: 600,
      category: 'Zakupy',
      paidById: 'uid-ola',
      date: '10.12',
      dateKey: '2026-12-10',
    },
    {
      id: 'e2',
      householdId: 'h1',
      title: 'Rachunek prąd',
      amount: 400,
      category: 'Rachunki',
      paidById: 'uid-kuba',
      date: '12.12',
      dateKey: '2026-12-12',
    },
    {
      id: 'e3',
      householdId: 'h1',
      title: 'Legacy expense without payer',
      amount: 100,
      category: 'Dom',
      paidById: '',
      date: '14.12',
      dateKey: '2026-12-14',
    },
    {
      id: 'e4',
      householdId: 'h1',
      title: 'Previous month groceries',
      amount: 500,
      category: 'Zakupy',
      paidById: 'uid-ola',
      date: '15.11',
      dateKey: '2026-11-15',
    },
  ];

  // Equal 50/50: Ola paid 600, Kuba paid 400 -> total assigned 1000 -> Kuba owes Ola 100 zł
  const equalRes = calculateMonthlyFairSplit({
    expenses,
    partners: PARTNERS,
    monthKey: '2026-12',
    mode: 'equal',
    partnerAPercent: 50,
    now: FIXED_NOW,
  });

  assert.equal(equalRes.totalMonthPln, 1100);
  assert.equal(equalRes.assignedTotalPln, 1000);
  assert.equal(equalRes.unassignedPaidPln, 100);
  assert.equal(equalRes.unassignedCount, 1);
  assert.equal(equalRes.previousMonthTotalPln, 500);
  assert.equal(equalRes.settlement.status, 'transfer');
  if (equalRes.settlement.status === 'transfer') {
    assert.equal(equalRes.settlement.fromName, 'Kuba');
    assert.equal(equalRes.settlement.toName, 'Ola');
    assert.equal(equalRes.settlement.amountPln, 100);
  }

  // Proportional 60/40: Ola target 600, Kuba target 400 -> perfectly even!
  const propRes = calculateMonthlyFairSplit({
    expenses,
    partners: PARTNERS,
    monthKey: '2026-12',
    mode: 'proportional',
    partnerAPercent: 60,
    now: FIXED_NOW,
  });
  assert.equal(propRes.settlement.status, 'even');
  assert.equal(propRes.settlement.label, 'Jesteście idealnie na zero!');

  // Copy summary contains Polish labels and verdict
  const copyText = buildPolishSettlementCopyText(equalRes);
  assert.ok(copyText.includes('Rozliczenie miesiąca'));
  assert.ok(copyText.includes('Wspólne / Nieprzypisane'));
  assert.ok(copyText.includes('Kuba → Ola'));
});

test('calculateMonthlyFairSplit handles empty month (0 expenses) with zero NaN errors', () => {
  const res = calculateMonthlyFairSplit({
    expenses: [],
    partners: PARTNERS,
    monthKey: '2026-12',
    mode: 'equal',
    partnerAPercent: 50,
    now: FIXED_NOW,
  });

  assert.equal(res.totalMonthPln, 0);
  assert.equal(res.expenseCount, 0);
  assert.equal(res.settlement.status, 'empty');
  assert.equal(Number.isNaN(res.totalMonthPln), false);
});

test('anonymized audit payload strips PII and localStorage caches ratio & audit safely', () => {
  const prevStorage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', {
    value: createMemoryStorage(),
    configurable: true,
    writable: true,
  });

  try {
    saveStoredSplitConfig({ mode: 'proportional', partnerAPercent: 65 });
    assert.ok(globalThis.localStorage.getItem(SPLIT_RATIO_STORAGE_KEY));
    const loadedConfig = readStoredSplitConfig();
    assert.equal(loadedConfig.mode, 'proportional');
    assert.equal(loadedConfig.partnerAPercent, 65);

    const expenses: Expense[] = [
      {
        id: 'e1',
        householdId: 'h1',
        title: 'Secret Personal Note Jan Kowalski',
        amount: 320,
        category: 'Zakupy',
        paidById: 'uid-ola',
        date: '14.12',
        dateKey: '2026-12-14',
      },
    ];
    const split = calculateMonthlyFairSplit({
      expenses,
      partners: PARTNERS,
      monthKey: '2026-12',
      mode: 'equal',
      partnerAPercent: 50,
      now: FIXED_NOW,
    });

    const payload = buildAnonymizedMonthlyAuditPayload(split);
    const json = JSON.stringify(payload);
    assert.equal(json.includes('Jan Kowalski'), false);
    assert.equal(json.includes('Ola'), false);
    assert.equal(json.includes('uid-ola'), false);
    assert.equal(payload.currentTotalPln, 320);

    const fp = computeMonthlyAuditFingerprint(payload);
    const audit = sanitizeMonthlyAuditResponse(
      {
        headline: 'Dobre tempo wydatków w grudniu.',
        tips: [
          {
            category: 'Zakupy',
            tip: 'Porównuj ceny produktów bazowych raz w tygodniu.',
            estimatedSavingsPln: 90,
          },
        ],
      },
      '2026-12',
      fp
    );

    writeCachedMonthlyAudit(audit);
    assert.ok(globalThis.localStorage.getItem(MONTHLY_AUDIT_STORAGE_KEY));

    const hit = readCachedMonthlyAudit('2026-12', fp);
    assert.ok(hit);
    assert.equal(hit.totalEstimatedSavingsPln, 90);
    assert.equal(readCachedMonthlyAudit('2026-11', fp), null);
  } finally {
    if (prevStorage) {
      Object.defineProperty(globalThis, 'localStorage', prevStorage);
    } else {
      delete (globalThis as Record<string, unknown>).localStorage;
    }
  }
});

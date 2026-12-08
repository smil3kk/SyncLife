import assert from 'node:assert/strict';
import test from 'node:test';
import {
  calculateLiveCoupleBalance,
  calculateMonthlyCategoryBreakdown,
  calculateStudentWeeklyBudget,
  calculateUrgentWishlistTotalPln,
  getRecurringBillDueAlert,
} from './financeHelpers.ts';
import type { Expense, UserProfile, WishlistItem } from '../types/synclife.ts';

const SZYMON: UserProfile = {
  id: 'u-szymon',
  householdId: 'hh-1',
  firstName: 'Szymon',
  initials: 'SZ',
  role: 'partner',
  status: 'W domu',
  statusUpdatedAt: '10:00',
  accentHex: '#60A5FA',
};

const MAJA: UserProfile = {
  id: 'u-maja',
  householdId: 'hh-1',
  firstName: 'Maja',
  initials: 'MJ',
  role: 'partner',
  status: 'W domu',
  statusUpdatedAt: '10:00',
  accentHex: '#F472B6',
};

test('calculateStudentWeeklyBudget strictly excludes rent/recurring bills and computes daily allowance', () => {
  // Tuesday 2026-12-08 -> 6 days left until Sunday inclusive (Tue..Sun)
  const tuesday = new Date(2026, 11, 8, 12, 0, 0);
  const expenses: Expense[] = [
    {
      id: '1',
      householdId: 'hh-1',
      title: 'Czynsz i najem',
      amount: 3400,
      category: 'Rachunki',
      paidById: 'u-szymon',
      date: '08.12',
      dateKey: '2026-12-08',
      isRecurringBill: true,
      isPaid: true,
    },
    {
      id: '2',
      householdId: 'hh-1',
      title: 'Lidl zakupy',
      amount: 110,
      category: 'Zakupy',
      paidById: 'u-szymon',
      date: '08.12',
      dateKey: '2026-12-08',
    },
    {
      id: '3',
      householdId: 'hh-1',
      title: 'Karma dla kota',
      amount: 60,
      category: 'Dla Kota',
      paidById: 'u-maja',
      date: '07.12',
      dateKey: '2026-12-07',
    },
  ];

  const budget = calculateStudentWeeklyBudget(expenses, 350, tuesday);
  assert.equal(budget.spent, 170);
  assert.equal(budget.remaining, 180);
  assert.equal(budget.daysLeftIncludingToday, 6);
  assert.equal(budget.dailySafeAllowancePln, 30);
  assert.equal(budget.tone, 'emerald');
});

test('calculateLiveCoupleBalance handles 50/50, 100% partner, custom PLN split, and settled items', () => {
  const expenses: Expense[] = [
    {
      id: '1',
      householdId: 'hh-1',
      title: 'Zakupy 50/50',
      amount: 100,
      category: 'Zakupy',
      paidById: 'u-szymon',
      date: '08.12',
      split: 'po_polowie',
      splitRatio: 0.5,
      settled: false,
    }, // Maja owes Szymon 50
    {
      id: '2',
      householdId: 'hh-1',
      title: 'Leki 100% za Maję',
      amount: 40,
      category: 'Inne',
      paidById: 'u-szymon',
      date: '08.12',
      split: 'tylko_partner',
      splitRatio: 1,
      settled: false,
    }, // Maja owes Szymon +40 -> 90
    {
      id: '3',
      householdId: 'hh-1',
      title: 'Obiad własny podział',
      amount: 50,
      category: 'Jedzenie na mieście',
      paidById: 'u-maja',
      date: '08.12',
      split: 'wlasny',
      customPartnerSharePln: 20,
      settled: false,
    }, // Szymon owes Maja 20 -> net Maja owes Szymon 70
    {
      id: '4',
      householdId: 'hh-1',
      title: 'Już rozliczone',
      amount: 500,
      category: 'Zakupy',
      paidById: 'u-maja',
      date: '01.12',
      settled: true,
    },
  ];

  const balance = calculateLiveCoupleBalance(expenses, [SZYMON, MAJA]);
  assert.equal(balance.isSettled, false);
  assert.equal(balance.creditorName, 'Szymon');
  assert.equal(balance.debtorName, 'Maja');
  assert.equal(balance.amountPln, 70);
});

test('getRecurringBillDueAlert warns within 3 days before dueDay', () => {
  const dec8 = new Date(2026, 11, 8, 12, 0, 0);
  const dueSoon = getRecurringBillDueAlert(
    {
      id: 'b1',
      householdId: 'hh-1',
      title: 'Internet',
      amount: 79,
      category: 'Rachunki',
      paidById: 'u-maja',
      date: '10.12',
      isRecurringBill: true,
      isPaid: false,
      dueDay: 10,
    },
    dec8
  );
  assert.equal(dueSoon?.isWarning, true);
  assert.equal(dueSoon?.label, 'Termin za 2 dni!');

  const paid = getRecurringBillDueAlert(
    {
      id: 'b2',
      householdId: 'hh-1',
      title: 'Czynsz',
      amount: 3400,
      category: 'Rachunki',
      paidById: 'u-szymon',
      date: '05.12',
      isRecurringBill: true,
      isPaid: true,
      dueDay: 5,
    },
    dec8
  );
  assert.equal(paid, null);
});

test('calculateUrgentWishlistTotalPln and calculateMonthlyCategoryBreakdown compute accurate totals', () => {
  const wishlist: WishlistItem[] = [
    {
      id: 'w1',
      householdId: 'hh-1',
      name: 'Odkurzacz',
      room: 'AGD i Sprzątanie',
      estimatedPrice: 899,
      links: [],
      priority: 'Pilne',
      status: 'Do kupienia',
      notes: '',
      addedByUid: 'u-szymon',
    },
    {
      id: 'w2',
      householdId: 'hh-1',
      name: 'Lampa',
      room: 'Salon',
      estimatedPrice: 299,
      links: [],
      priority: 'Pilne',
      status: 'Kupione',
      notes: '',
      addedByUid: 'u-maja',
    },
  ];
  assert.equal(calculateUrgentWishlistTotalPln(wishlist), 899);

  const breakdown = calculateMonthlyCategoryBreakdown(
    [
      {
        id: 'e1',
        householdId: 'hh-1',
        title: 'Lidl',
        amount: 200,
        category: 'Zakupy',
        paidById: 'u-szymon',
        date: '08.12',
        dateKey: '2026-12-08',
      },
      {
        id: 'e2',
        householdId: 'hh-1',
        title: 'Kawa',
        amount: 50,
        category: 'Jedzenie na mieście',
        paidById: 'u-maja',
        date: '08.12',
        dateKey: '2026-12-08',
      },
    ],
    new Date(2026, 11, 8, 12, 0, 0)
  );
  assert.equal(breakdown[0].category, 'Zakupy');
  assert.equal(breakdown[0].percent, 80);
});

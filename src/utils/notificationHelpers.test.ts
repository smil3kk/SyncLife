import test from 'node:test';
import assert from 'node:assert/strict';
import type { AppNotification } from '../types/synclife';
import {
  extractPlnAmountFromNotification,
  findNewlyArrivedUnreadNotification,
  isNotificationUnreadForUser,
  normalizeNotificationKind,
  QUICK_PING_REPLIES,
} from './notificationHelpers';

test('normalizeNotificationKind maps both Step 19 canonical types and legacy SyncLife types', () => {
  assert.equal(normalizeNotificationKind('shopping_summary'), 'shopping_summary');
  assert.equal(normalizeNotificationKind('shopping_report'), 'shopping_summary');
  assert.equal(normalizeNotificationKind('pet_care'), 'pet_care');
  assert.equal(normalizeNotificationKind('pet'), 'pet_care');
  assert.equal(normalizeNotificationKind('away_mode'), 'away_mode');
  assert.equal(normalizeNotificationKind('expense_added'), 'expense_added');
  assert.equal(normalizeNotificationKind('finance'), 'expense_added');
  assert.equal(normalizeNotificationKind('quick_ping'), 'quick_ping');
  assert.equal(normalizeNotificationKind('signal'), 'quick_ping');
});

test('extractPlnAmountFromNotification extracts formatted Polish PLN strings', () => {
  const notif: AppNotification = {
    id: 'n1',
    householdId: 'hh-1',
    type: 'expense_added',
    title: 'Nowy wydatek · 65.50 zł',
    body: 'Maja dodała wydatek Lidl',
    createdAt: 'Dzisiaj, 15:00',
    read: false,
    senderName: 'Maja',
  };
  assert.equal(extractPlnAmountFromNotification(notif), '65,50 zł');
});

test('findNewlyArrivedUnreadNotification detects only unseen unread alerts for the current user', () => {
  const existing: AppNotification = {
    id: 'n-old',
    householdId: 'hh-1',
    type: 'pet',
    title: 'Stare',
    body: '...',
    createdAt: 'Wczoraj',
    read: false,
    senderUid: 'u-maja',
    senderName: 'Maja',
    recipientUid: 'u-szymon',
  };
  const brandNew: AppNotification = {
    ...existing,
    id: 'n-new',
    title: 'Nowy ping!',
  };
  const seen = new Set(['n-old']);

  assert.equal(
    isNotificationUnreadForUser(brandNew, 'u-szymon'),
    true
  );
  assert.equal(
    isNotificationUnreadForUser(brandNew, 'u-maja'),
    false
  );

  const arrived = findNewlyArrivedUnreadNotification(
    [brandNew, existing],
    seen,
    'u-szymon'
  );
  assert.equal(arrived?.id, 'n-new');

  // Once marked seen, does not fire toast again
  seen.add('n-new');
  assert.equal(
    findNewlyArrivedUnreadNotification([brandNew, existing], seen, 'u-szymon'),
    null
  );
});

test('QUICK_PING_REPLIES includes all 3 Polish 1-tap replies', () => {
  assert.deepEqual([...QUICK_PING_REPLIES], ['OK!', 'Już lecę!', 'Dzięki!']);
});

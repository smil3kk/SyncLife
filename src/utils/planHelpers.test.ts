import test from 'node:test';
import assert from 'node:assert/strict';
import type { ScheduleEvent } from '../types/synclife';
import {
  buildDefaultShiftTemplates,
  buildMonthGridCells,
  doesEventOccurOnDate,
  findSharedFreeTimeWindows,
  getDisplayEventForViewer,
  getIsoWeekNumber,
  getIsoWeekParity,
  getIsoWeekParityLabel,
} from './planHelpers';

test('getIsoWeekNumber and parity identify even vs odd ISO weeks accurately', () => {
  // 2026-12-08 is Tuesday of ISO week 50 (even)
  assert.equal(getIsoWeekNumber('2026-12-08'), 50);
  assert.equal(getIsoWeekParity('2026-12-08'), 'parzysty');
  assert.equal(getIsoWeekParityLabel('2026-12-08'), 'Tydzień parzysty');

  // Next week (2026-12-15) is ISO week 51 (odd)
  assert.equal(getIsoWeekNumber('2026-12-15'), 51);
  assert.equal(getIsoWeekParity('2026-12-15'), 'nieparzysty');
  assert.equal(getIsoWeekParityLabel('2026-12-15'), 'Tydzień nieparzysty');
});

test('doesEventOccurOnDate dynamically expands weekly, even, and odd recurring uni classes without DB duplication', () => {
  const evenClass: ScheduleEvent = {
    id: 'uni-even',
    householdId: 'hh-1',
    dayIndex: 1, // Tuesday
    dayOfWeek: 1,
    date: '2026-10-06',
    title: 'Laboratorium baz danych',
    startTime: '12:00',
    endTime: '13:30',
    category: 'Uczelnia',
    ownerUid: 'u1',
    ownerName: 'Szymon',
    recurrence: 'tydzien_parzysty',
  };

  // Tuesday of week 50 (even) -> matches!
  assert.equal(doesEventOccurOnDate(evenClass, '2026-12-08'), true);
  // Wednesday of week 50 -> wrong weekday
  assert.equal(doesEventOccurOnDate(evenClass, '2026-12-09'), false);
  // Tuesday of week 51 (odd) -> wrong parity
  assert.equal(doesEventOccurOnDate(evenClass, '2026-12-15'), false);
  // Tuesday of week 52 (even) -> matches!
  assert.equal(doesEventOccurOnDate(evenClass, '2026-12-22'), true);

  const oddClass: ScheduleEvent = {
    ...evenClass,
    id: 'uni-odd',
    recurrence: 'tydzien_nieparzysty',
  };
  assert.equal(doesEventOccurOnDate(oddClass, '2026-12-08'), false);
  assert.equal(doesEventOccurOnDate(oddClass, '2026-12-15'), true);
});

test('getDisplayEventForViewer masks private busy_only events for partner while showing full details to owner', () => {
  const privateEv: ScheduleEvent = {
    id: 'ev-priv',
    householdId: 'hh-1',
    dayIndex: 2,
    date: '2026-12-09',
    title: 'Rozmowa o pracę (sekret)',
    startTime: '14:00',
    endTime: '15:00',
    category: 'Praca',
    ownerUid: 'user-maja',
    ownerName: 'Maja',
    location: 'Biuro Centrum',
    privacyMode: 'busy_only',
  };

  const partnerView = getDisplayEventForViewer(privateEv, 'user-szymon');
  assert.equal(partnerView.isMasked, true);
  assert.equal(partnerView.title, 'Zajęty');
  assert.equal(partnerView.location, undefined);

  const ownerView = getDisplayEventForViewer(privateEv, 'user-maja');
  assert.equal(ownerView.isMasked, false);
  assert.equal(ownerView.title, 'Rozmowa o pracę (sekret)');
  assert.equal(ownerView.location, 'Biuro Centrum');
});

test('buildDefaultShiftTemplates provides all 4 Polish shift presets per user', () => {
  const templates = buildDefaultShiftTemplates('user-szymon');
  assert.equal(templates.length, 4);
  assert.deepEqual(
    templates.map((t) => t.label),
    ['Zmiana 12h', 'Rano 6–14', 'Popołudnie 14–22', 'Nocka 22–6']
  );
});

test('buildMonthGridCells builds Monday-first calendar grids accurately', () => {
  const dec2026 = buildMonthGridCells(2026, 11, '2026-12-08');
  assert.equal(dec2026.length, 35);
  const todayCell = dec2026.find((c) => c.isToday);
  assert.ok(todayCell);
  assert.equal(todayCell.dateKey, '2026-12-08');
  assert.equal(todayCell.dayNum, 8);
});

test('KEY ALGORITHM findSharedFreeTimeWindows finds overlapping >=2h free windows between 08:00 and 23:00', () => {
  // Test on Thursday 2026-12-10 (daysAhead = 0 so we inspect exactly that day)
  const events: ScheduleEvent[] = [
    {
      id: 'e1',
      householdId: 'hh-1',
      dayIndex: 3,
      date: '2026-12-10',
      title: 'Praca Szymon',
      startTime: '08:00',
      endTime: '16:30',
      category: 'Praca',
      ownerUid: 'u1',
      ownerName: 'Szymon',
      recurrence: 'brak',
    },
    {
      id: 'e2',
      householdId: 'hh-1',
      dayIndex: 3,
      dayOfWeek: 3,
      date: '2026-10-01',
      title: 'Zajęcia Maja (co tydzień)',
      startTime: '10:00',
      endTime: '15:00',
      category: 'Uczelnia',
      ownerUid: 'u2',
      ownerName: 'Maja',
      recurrence: 'co_tydzien',
    },
    {
      id: 'e3',
      householdId: 'hh-1',
      dayIndex: 3,
      date: '2026-12-10',
      title: 'Wieczorna zmiana / trening',
      startTime: '20:00',
      endTime: '22:00',
      category: 'Siłownia',
      ownerUid: 'u1',
      ownerName: 'Szymon',
      recurrence: 'brak',
    },
  ];

  // Busy merged: 08:00–16:30 and 20:00–22:00
  // Free windows inside 08:00–23:00:
  //   16:30–20:00 (3h 30m >= 2h -> INCLUDED!)
  //   22:00–23:00 (1h < 2h -> EXCLUDED!)
  const windows = findSharedFreeTimeWindows(events, '2026-12-10', 0);
  assert.equal(windows.length, 1);
  assert.equal(windows[0].startTime, '16:30');
  assert.equal(windows[0].endTime, '20:00');
  assert.equal(windows[0].durationMinutes, 210);
  assert.equal(windows[0].summaryText, 'Czwartek: oboje wolni 16:30–20:00');
});

test('findSharedFreeTimeWindows handles overnight shifts cleanly', () => {
  // Night shift 22:00–09:00 starting on 2026-12-10 should block 22:00–23:00 on Dec 10 and 08:00–09:00 on Dec 11
  const events: ScheduleEvent[] = [
    {
      id: 'night-1',
      householdId: 'hh-1',
      dayIndex: 3,
      date: '2026-12-10',
      title: 'Nocka',
      startTime: '22:00',
      endTime: '09:00',
      category: 'Praca',
      ownerUid: 'u1',
      ownerName: 'Szymon',
      recurrence: 'brak',
    },
  ];

  const windows = findSharedFreeTimeWindows(events, '2026-12-10', 1);
  const dec10 = windows.find((w) => w.dateKey === '2026-12-10');
  const dec11 = windows.find((w) => w.dateKey === '2026-12-11');

  assert.ok(dec10);
  assert.equal(dec10.startTime, '08:00');
  assert.equal(dec10.endTime, '22:00');

  assert.ok(dec11);
  assert.equal(dec11.startTime, '09:00');
  assert.equal(dec11.endTime, '23:00');
});

import assert from 'node:assert/strict';
import test from 'node:test';
import {
  calculateCleanlinessScore,
  calculateNextDueDateKey,
  calculatePartnerDayWorkload,
  calculateWeeklyChorePoints,
  DEFAULT_CHORE_SEEDS,
  getChoreDueCountdown,
  GUEST_SPRINT_CHECKLIST,
  resolveNextChoreAssigneeUid,
} from './choresHelpers.ts';
import type { Chore, ScheduleEvent, UserProfile } from '../types/synclife.ts';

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
  status: 'Na uczelni',
  statusUpdatedAt: '10:00',
  accentHex: '#F472B6',
};

function makeChore(overrides: Partial<Chore>): Chore {
  return {
    id: 'ch-1',
    householdId: 'hh-1',
    title: 'Test',
    room: 'Kuchnia',
    frequency: 'Co 2 dni',
    frequencyDays: 2,
    effortPoints: 10,
    rotationMode: 'Na zmianę',
    assignedToUid: 'u-szymon',
    assignedToName: 'Szymon',
    nextDueDate: '2026-12-08',
    completed: false,
    completionHistory: [],
    ...overrides,
  };
}

test('DEFAULT_CHORE_SEEDS and GUEST_SPRINT_CHECKLIST contain all required defaults', () => {
  assert.equal(DEFAULT_CHORE_SEEDS.length, 5);
  assert.equal(GUEST_SPRINT_CHECKLIST.length, 7);
  assert.ok(GUEST_SPRINT_CHECKLIST.includes('Ogarnąć kuwetę'));
});

test('getChoreDueCountdown formats overdue, today, and upcoming Polish labels', () => {
  const today = '2026-12-08';

  assert.deepEqual(getChoreDueCountdown('2026-12-07', today), {
    daysUntil: -1,
    label: 'Przeterminowane o 1 dzień',
    tone: 'overdue',
    isDueOrOverdue: true,
  });

  assert.deepEqual(getChoreDueCountdown('2026-12-08', today), {
    daysUntil: 0,
    label: 'Dziś',
    tone: 'today',
    isDueOrOverdue: true,
  });

  assert.deepEqual(getChoreDueCountdown('2026-12-11', today), {
    daysUntil: 3,
    label: 'Za 3 dni',
    tone: 'upcoming',
    isDueOrOverdue: false,
  });

  assert.equal(calculateNextDueDateKey(5, today), '2026-12-13');
});

test('calculateCleanlinessScore and calculateWeeklyChorePoints compute accurate totals', () => {
  const today = '2026-12-08';
  const chores: Chore[] = [
    makeChore({
      id: '1',
      nextDueDate: '2026-12-11',
      completionHistory: [
        { byUid: 'u-szymon', byName: 'Szymon', points: 20, dateKey: '2026-12-07' },
        { byUid: 'u-maja', byName: 'Maja', points: 30, dateKey: '2026-11-25' }, // older than 7 days
      ],
    }),
    makeChore({
      id: '2',
      nextDueDate: '2026-12-08',
      completionHistory: [
        { byUid: 'u-maja', byName: 'Maja', points: 10, dateKey: '2026-12-06' },
      ],
    }),
  ];

  const score = calculateCleanlinessScore(chores, today);
  assert.equal(score.percent, 50);
  assert.equal(score.upToDateCount, 1);
  assert.equal(score.dueTodayCount, 1);

  const weekly = calculateWeeklyChorePoints(chores, [SZYMON, MAJA], today);
  assert.equal(weekly[0].points, 20);
  assert.equal(weekly[1].points, 10);
});

test('resolveNextChoreAssigneeUid rotates Na zmianę chores to the other partner', () => {
  const rotated = resolveNextChoreAssigneeUid({
    rotationMode: 'Na zmianę',
    currentAssignedUid: 'u-szymon',
    completedByUid: 'u-szymon',
    partnerUid: 'u-maja',
  });
  assert.equal(rotated, 'u-maja');

  const anyone = resolveNextChoreAssigneeUid({
    rotationMode: 'Ktokolwiek',
    currentAssignedUid: 'u-szymon',
    completedByUid: 'u-szymon',
    partnerUid: 'u-maja',
  });
  assert.equal(anyone, null);
});

test('calculatePartnerDayWorkload classifies Luźny dzień, Normalny, and Ciężki dzień', () => {
  const events: ScheduleEvent[] = [
    {
      id: 'e1',
      householdId: 'hh-1',
      dayIndex: 0,
      title: 'Praca zdalna',
      startTime: '09:00',
      endTime: '13:00',
      category: 'Praca',
      ownerUid: 'u-szymon',
      ownerName: 'Szymon',
    },
    {
      id: 'e2',
      householdId: 'hh-1',
      dayIndex: 0,
      title: 'Seminarium i kolokwium (UX)',
      startTime: '10:00',
      endTime: '15:00',
      category: 'Uczelnia',
      ownerUid: 'u-maja',
      ownerName: 'Maja',
    },
  ];

  const szymonLoad = calculatePartnerDayWorkload(SZYMON, events);
  assert.equal(szymonLoad.hours, 4);
  assert.equal(szymonLoad.label, 'Normalny');

  const majaLoad = calculatePartnerDayWorkload(MAJA, events);
  assert.equal(majaLoad.hours, 5);
  assert.equal(majaLoad.hasExamPressure, true);
  assert.equal(majaLoad.label, 'Ciężki dzień');

  const freeLoad = calculatePartnerDayWorkload(SZYMON, []);
  assert.equal(freeLoad.label, 'Luźny dzień');
});

import test from 'node:test';
import assert from 'node:assert/strict';
import type { GymLog, StudyExam, UserProfile } from '../types/synclife';
import {
  buildPartnerGymProgress,
  calculateWeeklyWorkoutStreak,
  DEFAULT_SUPPLEMENTS,
  getExamCountdown,
  getPartnerStudyModeSupportBanner,
  sortStudyExams,
} from './studentLifestyleHelpers';

const PARTNERS: UserProfile[] = [
  {
    id: 'u-szymon',
    householdId: 'hh-1',
    firstName: 'Szymon',
    initials: 'SZ',
    role: 'partner',
    status: 'W domu',
    statusUpdatedAt: 'teraz',
    accentHex: '#60A5FA',
  },
  {
    id: 'u-maja',
    householdId: 'hh-1',
    firstName: 'Maja',
    initials: 'MA',
    role: 'partner',
    status: 'Uczę się (nie przeszkadzać)',
    statusUpdatedAt: 'teraz',
    accentHex: '#F472B6',
  },
];

test('getExamCountdown formats Dziś!, Jutro!, Za X dni, and Minęło cleanly', () => {
  const today = '2026-12-08';
  assert.equal(getExamCountdown('2026-12-08', today).label, 'Dziś!');
  assert.equal(getExamCountdown('2026-12-09', today).label, 'Jutro!');
  assert.equal(getExamCountdown('2026-12-11', today).label, 'Za 3 dni');
  assert.equal(getExamCountdown('2026-12-11', today).tone, 'soon');
  assert.equal(getExamCountdown('2026-12-05', today).label, 'Minęło');
});

test('sortStudyExams sorts unpassed exams by nearest date first and puts passed exams at the bottom', () => {
  const exams: StudyExam[] = [
    {
      id: 'e1',
      householdId: 'hh-1',
      ownerUid: 'u-szymon',
      ownerName: 'Szymon',
      subject: 'Późniejszy',
      examType: 'Egzamin',
      date: '2026-12-20',
      notes: '',
      stressLevel: 'Średnie',
      passed: false,
    },
    {
      id: 'e2',
      householdId: 'hh-1',
      ownerUid: 'u-maja',
      ownerName: 'Maja',
      subject: 'Już zdane',
      examType: 'Kolokwium',
      date: '2026-12-09',
      notes: '',
      stressLevel: 'Luz',
      passed: true,
    },
    {
      id: 'e3',
      householdId: 'hh-1',
      ownerUid: 'u-maja',
      ownerName: 'Maja',
      subject: 'Najbliższy',
      examType: 'Zaliczenie',
      date: '2026-12-10',
      notes: '',
      stressLevel: 'Ciężkie / Sesja',
      passed: false,
    },
  ];

  const sorted = sortStudyExams(exams);
  assert.deepEqual(
    sorted.map((e) => e.id),
    ['e3', 'e1', 'e2']
  );
});

test('getPartnerStudyModeSupportBanner triggers ONLY for the OTHER partner heavy exam within 48h', () => {
  const today = '2026-12-08';
  const majaHeavyTomorrow: StudyExam = {
    id: 'ex-heavy',
    householdId: 'hh-1',
    ownerUid: 'u-maja',
    ownerName: 'Maja',
    subject: 'Analiza matematyczna',
    examType: 'Zaliczenie',
    date: '2026-12-09',
    notes: '',
    stressLevel: 'Ciężkie / Sesja',
    passed: false,
  };

  // Szymon sees the supportive banner for Maja!
  const bannerForSzymon = getPartnerStudyModeSupportBanner(
    [majaHeavyTomorrow],
    PARTNERS,
    'u-szymon',
    today
  );
  assert.ok(bannerForSzymon);
  assert.equal(bannerForSzymon.partnerName, 'Maja');
  assert.ok(
    bannerForSzymon.message.includes(
      'Maja ma jutro ciężkie zaliczenie z Analiza matematyczna'
    )
  );

  // Maja does NOT see a support banner for her own exam
  assert.equal(
    getPartnerStudyModeSupportBanner([majaHeavyTomorrow], PARTNERS, 'u-maja', today),
    null
  );

  // Passed or >48h away or non-heavy does NOT trigger banner
  assert.equal(
    getPartnerStudyModeSupportBanner(
      [{ ...majaHeavyTomorrow, passed: true }],
      PARTNERS,
      'u-szymon',
      today
    ),
    null
  );
  assert.equal(
    getPartnerStudyModeSupportBanner(
      [{ ...majaHeavyTomorrow, date: '2026-12-12' }],
      PARTNERS,
      'u-szymon',
      today
    ),
    null
  );
  assert.equal(
    getPartnerStudyModeSupportBanner(
      [{ ...majaHeavyTomorrow, stressLevel: 'Luz' }],
      PARTNERS,
      'u-szymon',
      today
    ),
    null
  );
});

test('buildPartnerGymProgress and calculateWeeklyWorkoutStreak compute ring progress and multi-week streaks', () => {
  const today = '2026-12-09'; // Wednesday of week 50
  const logs: GymLog[] = [
    // Current week (3 workouts -> meets target 3)
    {
      id: 'g1',
      householdId: 'hh-1',
      ownerUid: 'u-szymon',
      ownerName: 'Szymon',
      date: '2026-12-07',
      workoutName: 'Trening — Góra',
      tag: 'Góra',
      durationMinutes: 60,
      notes: '',
    },
    {
      id: 'g2',
      householdId: 'hh-1',
      ownerUid: 'u-szymon',
      ownerName: 'Szymon',
      date: '2026-12-08',
      workoutName: 'Trening — Dół',
      tag: 'Dół',
      durationMinutes: 60,
      notes: '',
    },
    {
      id: 'g3',
      householdId: 'hh-1',
      ownerUid: 'u-szymon',
      ownerName: 'Szymon',
      date: '2026-12-09',
      workoutName: 'Trening — FBW',
      tag: 'FBW',
      durationMinutes: 60,
      notes: '',
    },
    // Previous week (3 workouts -> meets target 3)
    {
      id: 'g4',
      householdId: 'hh-1',
      ownerUid: 'u-szymon',
      ownerName: 'Szymon',
      date: '2026-12-01',
      workoutName: 'Trening — Góra',
      tag: 'Góra',
      durationMinutes: 60,
      notes: '',
    },
    {
      id: 'g5',
      householdId: 'hh-1',
      ownerUid: 'u-szymon',
      ownerName: 'Szymon',
      date: '2026-12-03',
      workoutName: 'Trening — Dół',
      tag: 'Dół',
      durationMinutes: 60,
      notes: '',
    },
    {
      id: 'g6',
      householdId: 'hh-1',
      ownerUid: 'u-szymon',
      ownerName: 'Szymon',
      date: '2026-12-05',
      workoutName: 'Trening — Cardio',
      tag: 'Cardio',
      durationMinutes: 45,
      notes: '',
    },
  ];

  const streak = calculateWeeklyWorkoutStreak(logs, 'u-szymon', 3, today);
  assert.equal(streak, 2);

  const progress = buildPartnerGymProgress(
    logs,
    PARTNERS[0],
    { 'u-szymon': 3 },
    today
  );
  assert.equal(progress.completedThisWeek, 3);
  assert.equal(progress.weeklyTarget, 3);
  assert.equal(progress.percent, 100);
  assert.equal(progress.streakWeeks, 2);
  assert.equal(progress.trainedToday, true);
});

test('DEFAULT_SUPPLEMENTS includes all 5 Polish gym supplements', () => {
  assert.deepEqual(
    DEFAULT_SUPPLEMENTS.map((s) => s.name),
    [
      'Białko',
      'Kreatyna',
      'Cytrulina / Przedtreningówka',
      'Magnez',
      'Izotonik',
    ]
  );
});

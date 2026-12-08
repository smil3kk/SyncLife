import type {
  GymLog,
  GymWorkoutTag,
  StudyExam,
  StudyExamStressLevel,
  StudyExamType,
  SupplementItem,
  UserProfile,
} from '../types/synclife';
import { getTodayLocalDateKey } from './petCareHelpers';
import { addDaysToDateKey, buildWeekDateKeys } from './planHelpers';

export const STUDY_EXAM_TYPES: readonly StudyExamType[] = [
  'Kolokwium',
  'Egzamin',
  'Projekt / Oddanie',
  'Zaliczenie',
];

export const STUDY_STRESS_LEVELS: readonly StudyExamStressLevel[] = [
  'Luz',
  'Średnie',
  'Ciężkie / Sesja',
];

export const GYM_WORKOUT_TAGS: readonly GymWorkoutTag[] = [
  'Góra',
  'Dół',
  'FBW',
  'Cardio',
];

export const DEFAULT_GYM_WEEKLY_TARGET = 3;

export const DEFAULT_SUPPLEMENTS: SupplementItem[] = [
  { id: 'sup_bialko', name: 'Białko', lowStock: false },
  { id: 'sup_kreatyna', name: 'Kreatyna', lowStock: false },
  { id: 'sup_cytrulina', name: 'Cytrulina / Przedtreningówka', lowStock: false },
  { id: 'sup_magnez', name: 'Magnez', lowStock: false },
  { id: 'sup_izotonik', name: 'Izotonik', lowStock: false },
];

export function normalizeExamType(raw: unknown): StudyExamType {
  if (raw === 'Kolokwium' || raw === 'kolokwium') return 'Kolokwium';
  if (raw === 'Egzamin' || raw === 'egzamin') return 'Egzamin';
  if (raw === 'Projekt / Oddanie' || raw === 'projekt') return 'Projekt / Oddanie';
  return 'Zaliczenie';
}

export function normalizeExamStress(raw: unknown): StudyExamStressLevel {
  if (raw === 'Luz' || raw === 'Średnie' || raw === 'Ciężkie / Sesja') {
    return raw;
  }
  return 'Średnie';
}

export function normalizeWorkoutTag(raw: unknown): GymWorkoutTag {
  if (raw === 'Góra' || raw === 'Dół' || raw === 'FBW' || raw === 'Cardio') {
    return raw;
  }
  return 'FBW';
}

export interface ExamCountdown {
  daysUntil: number;
  label: string;
  tone: 'past' | 'urgent' | 'soon' | 'normal';
}

export function getExamCountdown(
  examDateKey: string,
  todayKey: string = getTodayLocalDateKey()
): ExamCountdown {
  const [ty, tm, td] = todayKey.split('-').map(Number);
  const [ey, em, ed] = examDateKey.split('-').map(Number);
  const daysUntil = Math.round(
    (Date.UTC(ey, em - 1, ed) - Date.UTC(ty, tm - 1, td)) / 86_400_000
  );

  if (daysUntil < 0) {
    return { daysUntil, label: 'Minęło', tone: 'past' };
  }
  if (daysUntil === 0) {
    return { daysUntil: 0, label: 'Dziś!', tone: 'urgent' };
  }
  if (daysUntil === 1) {
    return { daysUntil: 1, label: 'Jutro!', tone: 'urgent' };
  }
  return {
    daysUntil,
    label: `Za ${daysUntil} dni`,
    tone: daysUntil <= 3 ? 'soon' : 'normal',
  };
}

export function sortStudyExams(exams: StudyExam[]): StudyExam[] {
  return [...exams].sort((a, b) => {
    if (a.passed !== b.passed) return a.passed ? 1 : -1;
    if (!a.passed) {
      return a.date.localeCompare(b.date);
    }
    return b.date.localeCompare(a.date);
  });
}

export interface StudyModeSupportBanner {
  partnerName: string;
  exam: StudyExam;
  daysUntil: number;
  message: string;
}

/**
 * Checks if the OTHER partner has an unpassed "Ciężkie / Sesja" exam within the
 * next 48 hours (today, tomorrow, or in 2 days) and builds a supportive Polish
 * message for the Dashboard ("Tryb Nauki").
 */
export function getPartnerStudyModeSupportBanner(
  exams: StudyExam[],
  partners: UserProfile[],
  currentUserId: string,
  todayKey: string = getTodayLocalDateKey()
): StudyModeSupportBanner | null {
  const candidates = exams
    .filter(
      (ex) =>
        !ex.passed &&
        ex.ownerUid !== currentUserId &&
        ex.stressLevel === 'Ciężkie / Sesja'
    )
    .map((ex) => ({
      exam: ex,
      countdown: getExamCountdown(ex.date, todayKey),
    }))
    .filter(({ countdown }) => countdown.daysUntil >= 0 && countdown.daysUntil <= 2)
    .sort((a, b) => a.countdown.daysUntil - b.countdown.daysUntil);

  if (candidates.length === 0) return null;

  const top = candidates[0];
  const partnerProfile = partners.find((p) => p.id === top.exam.ownerUid);
  const partnerName = partnerProfile?.firstName || top.exam.ownerName || 'Partner';
  const examKind = top.exam.examType.toLowerCase();

  const whenWord =
    top.countdown.daysUntil === 0
      ? 'dziś'
      : top.countdown.daysUntil === 1
        ? 'jutro'
        : 'za 2 dni';

  return {
    partnerName,
    exam: top.exam,
    daysUntil: top.countdown.daysUntil,
    message: `${partnerName} ma ${whenWord} ciężkie ${examKind} z ${top.exam.subject} – może ogarniesz dziś obiad lub zakupy?`,
  };
}

// ---------------------------------------------------------------------------
// Gym & Fitness helpers (weekly progress rings + streaks)
// ---------------------------------------------------------------------------

export function getWorkoutsCountForWeek(
  logs: GymLog[],
  ownerUid: string,
  weekDateKeys: string[]
): number {
  const weekSet = new Set(weekDateKeys);
  return logs.filter((l) => l.ownerUid === ownerUid && weekSet.has(l.date)).length;
}

export interface PartnerGymWeeklyProgress {
  ownerUid: string;
  name: string;
  accentHex: string;
  completedThisWeek: number;
  weeklyTarget: number;
  percent: number; // 0..100
  streakWeeks: number;
  trainedToday: boolean;
}

/**
 * Counts consecutive ISO weeks (including current week if target met) where the user
 * completed at least `weeklyTarget` trainings.
 */
export function calculateWeeklyWorkoutStreak(
  logs: GymLog[],
  ownerUid: string,
  weeklyTarget: number,
  todayKey: string = getTodayLocalDateKey()
): number {
  const safeTarget = Math.max(1, weeklyTarget);
  let streak = 0;

  const currentWeekKeys = buildWeekDateKeys(todayKey);
  const currentCount = getWorkoutsCountForWeek(logs, ownerUid, currentWeekKeys);
  if (currentCount >= safeTarget) {
    streak += 1;
  }

  // Walk backwards up to 52 previous weeks
  for (let w = 1; w <= 52; w += 1) {
    const anchor = addDaysToDateKey(todayKey, -w * 7);
    const weekKeys = buildWeekDateKeys(anchor);
    const count = getWorkoutsCountForWeek(logs, ownerUid, weekKeys);
    if (count >= safeTarget) {
      streak += 1;
    } else {
      break;
    }
  }

  return streak;
}

export function buildPartnerGymProgress(
  logs: GymLog[],
  partner: UserProfile,
  gymWeeklyTargets: Record<string, number> | undefined,
  todayKey: string = getTodayLocalDateKey()
): PartnerGymWeeklyProgress {
  const rawTarget = gymWeeklyTargets?.[partner.id];
  const weeklyTarget =
    typeof rawTarget === 'number' && rawTarget >= 1 && rawTarget <= 14
      ? Math.round(rawTarget)
      : DEFAULT_GYM_WEEKLY_TARGET;
  const currentWeekKeys = buildWeekDateKeys(todayKey);
  const completedThisWeek = getWorkoutsCountForWeek(
    logs,
    partner.id,
    currentWeekKeys
  );
  const percent = Math.min(
    100,
    Math.round((completedThisWeek / weeklyTarget) * 100)
  );
  const streakWeeks = calculateWeeklyWorkoutStreak(
    logs,
    partner.id,
    weeklyTarget,
    todayKey
  );
  const trainedToday = logs.some(
    (l) => l.ownerUid === partner.id && l.date === todayKey
  );

  return {
    ownerUid: partner.id,
    name: partner.firstName,
    accentHex: partner.accentHex,
    completedThisWeek,
    weeklyTarget,
    percent,
    streakWeeks,
    trainedToday,
  };
}

// ---------------------------------------------------------------------------
// Demo Seed Data (relative to today so badges & banners always light up!)
// ---------------------------------------------------------------------------

export function buildDemoStudyExams(
  householdId: string,
  todayKey: string = getTodayLocalDateKey()
): StudyExam[] {
  return [
    {
      id: 'exam-demo-1',
      householdId,
      ownerUid: 'user-maja',
      ownerName: 'Maja',
      subject: 'Projektowanie systemów UX',
      examType: 'Zaliczenie',
      date: addDaysToDateKey(todayKey, 1),
      time: '10:00',
      location: 'Sala 204',
      notes: 'Prezentacja makiety + pytania z heurystyk Nielsena.',
      stressLevel: 'Ciężkie / Sesja',
      passed: false,
    },
    {
      id: 'exam-demo-2',
      householdId,
      ownerUid: 'user-szymon',
      ownerName: 'Szymon',
      subject: 'Bazy danych i SQL',
      examType: 'Kolokwium',
      date: addDaysToDateKey(todayKey, 3),
      time: '12:15',
      location: 'Budynek C',
      notes: 'Indeksy B-drzewa, transakcje ACID i optymalizacja zapytań.',
      stressLevel: 'Średnie',
      passed: false,
    },
    {
      id: 'exam-demo-3',
      householdId,
      ownerUid: 'user-szymon',
      ownerName: 'Szymon',
      subject: 'Inżynieria oprogramowania',
      examType: 'Projekt / Oddanie',
      date: addDaysToDateKey(todayKey, 7),
      time: null,
      location: null,
      notes: 'Oddanie repozytorium i krótka prezentacja architektury.',
      stressLevel: 'Luz',
      passed: false,
    },
  ];
}

export function buildDemoGymLogs(
  householdId: string,
  todayKey: string = getTodayLocalDateKey()
): GymLog[] {
  const weekKeys = buildWeekDateKeys(todayKey);
  const prevWeekKeys = buildWeekDateKeys(addDaysToDateKey(todayKey, -7));
  return [
    {
      id: 'gym-demo-1',
      householdId,
      ownerUid: 'user-szymon',
      ownerName: 'Szymon',
      date: weekKeys[0],
      workoutName: 'Trening — Góra',
      tag: 'Góra',
      durationMinutes: 65,
      notes: '',
    },
    {
      id: 'gym-demo-2',
      householdId,
      ownerUid: 'user-szymon',
      ownerName: 'Szymon',
      date: weekKeys[1] <= todayKey ? weekKeys[1] : weekKeys[0],
      workoutName: 'Trening — Dół',
      tag: 'Dół',
      durationMinutes: 60,
      notes: '',
    },
    {
      id: 'gym-demo-3',
      householdId,
      ownerUid: 'user-maja',
      ownerName: 'Maja',
      date: weekKeys[0],
      workoutName: 'Trening — FBW',
      tag: 'FBW',
      durationMinutes: 55,
      notes: '',
    },
    // Previous week logs so streaks start non-zero in Demo Mode
    {
      id: 'gym-demo-prev-1',
      householdId,
      ownerUid: 'user-szymon',
      ownerName: 'Szymon',
      date: prevWeekKeys[0],
      workoutName: 'Trening — Góra',
      tag: 'Góra',
      durationMinutes: 60,
      notes: '',
    },
    {
      id: 'gym-demo-prev-2',
      householdId,
      ownerUid: 'user-szymon',
      ownerName: 'Szymon',
      date: prevWeekKeys[2],
      workoutName: 'Trening — Dół',
      tag: 'Dół',
      durationMinutes: 60,
      notes: '',
    },
    {
      id: 'gym-demo-prev-3',
      householdId,
      ownerUid: 'user-szymon',
      ownerName: 'Szymon',
      date: prevWeekKeys[4],
      workoutName: 'Trening — FBW',
      tag: 'FBW',
      durationMinutes: 60,
      notes: '',
    },
  ];
}

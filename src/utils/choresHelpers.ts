import type {
  Chore,
  ChoreEffortPoints,
  ChoreRoom,
  ChoreRotationMode,
  ScheduleEvent,
  UserProfile,
} from '../types/synclife';
import { getTodayLocalDateKey } from './petCareHelpers';
import { buildRelativeDateKey } from './pantryHelpers';

export const CHORE_ROOMS: readonly ChoreRoom[] = [
  'Kuchnia',
  'Łazienka',
  'Salon',
  'Sypialnia',
  'Inne',
];

export const CHORE_EFFORT_POINTS: readonly ChoreEffortPoints[] = [5, 10, 20, 30];

export const CHORE_ROTATION_MODES: readonly ChoreRotationMode[] = [
  'Na zmianę',
  'Ty',
  'Partner',
  'Ktokolwiek',
];

export const GUEST_SPRINT_CHECKLIST = [
  'Opróżnić zlew',
  'Schować rzeczy z kanapy',
  'Odkurzyć przedpokój i salon',
  'Przetrzeć blat i stół',
  'Ogarnąć kuwetę',
  'Odświeżyć łazienkę',
  'Wyniesione śmieci',
] as const;

export interface DefaultChoreSeed {
  title: string;
  room: ChoreRoom;
  frequencyDays: number;
  effortPoints: ChoreEffortPoints;
  rotationMode: ChoreRotationMode;
}

export const DEFAULT_CHORE_SEEDS: readonly DefaultChoreSeed[] = [
  {
    title: 'Wyrzucenie śmieci',
    room: 'Kuchnia',
    frequencyDays: 2,
    effortPoints: 5,
    rotationMode: 'Na zmianę',
  },
  {
    title: 'Odkurzanie',
    room: 'Salon',
    frequencyDays: 5,
    effortPoints: 20,
    rotationMode: 'Na zmianę',
  },
  {
    title: 'Mycie łazienki',
    room: 'Łazienka',
    frequencyDays: 7,
    effortPoints: 30,
    rotationMode: 'Na zmianę',
  },
  {
    title: 'Zmiana pościeli',
    room: 'Sypialnia',
    frequencyDays: 14,
    effortPoints: 20,
    rotationMode: 'Na zmianę',
  },
  {
    title: 'Zmywarka / Blaty',
    room: 'Kuchnia',
    frequencyDays: 1,
    effortPoints: 10,
    rotationMode: 'Na zmianę',
  },
];

export function formatFrequencyDaysLabel(days: number): string {
  const safe = Math.max(1, Math.round(days));
  if (safe === 1) return 'Codziennie';
  return `Co ${safe} dni`;
}

export function frequencyDaysToFirestoreEnum(
  days: number
):
  | 'codziennie'
  | 'co_2_dni'
  | 'co_5_dni'
  | 'co_tydzien'
  | 'co_2_tygodnie'
  | 'co_miesiac'
  | 'niestandardowe' {
  if (days <= 1) return 'codziennie';
  if (days === 2) return 'co_2_dni';
  if (days === 5) return 'co_5_dni';
  if (days === 7) return 'co_tydzien';
  if (days === 14) return 'co_2_tygodnie';
  if (days >= 28 && days <= 31) return 'co_miesiac';
  return 'niestandardowe';
}

export function firestoreEnumToFrequencyDays(raw: unknown): number {
  switch (raw) {
    case 'codziennie':
      return 1;
    case 'co_2_dni':
      return 2;
    case 'co_5_dni':
      return 5;
    case 'co_tydzien':
      return 7;
    case 'co_2_tygodnie':
      return 14;
    case 'co_miesiac':
      return 30;
    default:
      return 7;
  }
}

export interface ChoreDueCountdown {
  daysUntil: number;
  label: string;
  tone: 'overdue' | 'today' | 'upcoming';
  isDueOrOverdue: boolean;
}

export function getChoreDueCountdown(
  nextDueDate: string,
  todayKey: string = getTodayLocalDateKey()
): ChoreDueCountdown {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(nextDueDate) || !/^\d{4}-\d{2}-\d{2}$/.test(todayKey)) {
    return { daysUntil: 0, label: 'Dziś', tone: 'today', isDueOrOverdue: true };
  }

  const [ty, tm, td] = todayKey.split('-').map(Number);
  const [ny, nm, nd] = nextDueDate.split('-').map(Number);
  const daysUntil = Math.round(
    (Date.UTC(ny, nm - 1, nd) - Date.UTC(ty, tm - 1, td)) / 86_400_000
  );

  if (daysUntil < 0) {
    const overdue = Math.abs(daysUntil);
    return {
      daysUntil,
      label:
        overdue === 1
          ? 'Przeterminowane o 1 dzień'
          : `Przeterminowane o ${overdue} dni`,
      tone: 'overdue',
      isDueOrOverdue: true,
    };
  }
  if (daysUntil === 0) {
    return { daysUntil: 0, label: 'Dziś', tone: 'today', isDueOrOverdue: true };
  }
  if (daysUntil === 1) {
    return { daysUntil: 1, label: 'Za 1 dzień', tone: 'upcoming', isDueOrOverdue: false };
  }
  return {
    daysUntil,
    label: `Za ${daysUntil} dni`,
    tone: 'upcoming',
    isDueOrOverdue: false,
  };
}

export function calculateNextDueDateKey(
  frequencyDays: number,
  todayKey: string = getTodayLocalDateKey()
): string {
  const [ty, tm, td] = todayKey.split('-').map(Number);
  const base = new Date(ty, tm - 1, td);
  return buildRelativeDateKey(Math.max(1, Math.round(frequencyDays)), base);
}

/**
 * Cleanliness score: % of recurring chores that are currently up to date (not overdue and not due today).
 */
export function calculateCleanlinessScore(
  chores: Chore[],
  todayKey: string = getTodayLocalDateKey()
): { percent: number; upToDateCount: number; dueTodayCount: number; totalCount: number } {
  const totalCount = chores.length;
  if (totalCount === 0) {
    return { percent: 100, upToDateCount: 0, dueTodayCount: 0, totalCount: 0 };
  }
  let upToDateCount = 0;
  for (const chore of chores) {
    const due = getChoreDueCountdown(chore.nextDueDate, todayKey);
    if (!due.isDueOrOverdue) {
      upToDateCount += 1;
    }
  }
  const dueTodayCount = totalCount - upToDateCount;
  const percent = Math.round((upToDateCount / totalCount) * 100);
  return { percent, upToDateCount, dueTodayCount, totalCount };
}

/**
 * Computes weekly chore points per partner UID across the last 7 days (including today).
 */
export function calculateWeeklyChorePoints(
  chores: Chore[],
  partners: UserProfile[],
  todayKey: string = getTodayLocalDateKey()
): { uid: string; firstName: string; points: number }[] {
  const [ty, tm, td] = todayKey.split('-').map(Number);
  const todayUtc = Date.UTC(ty, tm - 1, td);
  const pointsByUid = new Map<string, number>();

  for (const p of partners) {
    pointsByUid.set(p.id, 0);
  }

  for (const chore of chores) {
    const history = chore.completionHistory ?? [];
    for (const entry of history) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(entry.dateKey)) continue;
      const [ey, em, ed] = entry.dateKey.split('-').map(Number);
      const diffDays = Math.round((todayUtc - Date.UTC(ey, em - 1, ed)) / 86_400_000);
      if (diffDays >= 0 && diffDays < 7) {
        pointsByUid.set(entry.byUid, (pointsByUid.get(entry.byUid) ?? 0) + entry.points);
      }
    }
  }

  return partners.map((p) => ({
    uid: p.id,
    firstName: p.firstName,
    points: pointsByUid.get(p.id) ?? 0,
  }));
}

/**
 * Determines next assignee UID after completing a chore.
 * For `Na zmianę`, rotates to the other partner automatically.
 */
export function resolveNextChoreAssigneeUid(params: {
  rotationMode: ChoreRotationMode;
  currentAssignedUid: string | null;
  completedByUid: string;
  partnerUid: string | null;
}): string | null {
  const { rotationMode, currentAssignedUid, completedByUid, partnerUid } = params;
  if (rotationMode === 'Ktokolwiek') return null;
  if (rotationMode === 'Na zmianę') {
    if (partnerUid && completedByUid !== partnerUid) {
      return partnerUid;
    }
    if (currentAssignedUid && currentAssignedUid !== completedByUid) {
      return currentAssignedUid;
    }
    return partnerUid ?? completedByUid;
  }
  return currentAssignedUid ?? completedByUid;
}

// ---------------------------------------------------------------------------
// "Bilans dnia" Fair Workload Calculator (reads today's uni + work + exams)
// ---------------------------------------------------------------------------

export type DayLoadLabel = 'Luźny dzień' | 'Normalny' | 'Ciężki dzień';

export interface PartnerDayWorkload {
  uid: string;
  firstName: string;
  hours: number;
  hasExamPressure: boolean;
  label: DayLoadLabel;
  summary: string;
}

const EXAM_KEYWORDS = ['egzamin', 'kolokwium', 'zaliczeni', 'obrona', 'sesja', 'test'];

export function parseClockDurationHours(startTime: string, endTime: string): number {
  const startMatch = /^(\d{1,2}):(\d{2})$/.exec(startTime.trim());
  const endMatch = /^(\d{1,2}):(\d{2})$/.exec(endTime.trim());
  if (!startMatch || !endMatch) return 0;
  const startMin = Number(startMatch[1]) * 60 + Number(startMatch[2]);
  const endMin = Number(endMatch[1]) * 60 + Number(endMatch[2]);
  if (endMin <= startMin) return 0;
  return Math.round(((endMin - startMin) / 60) * 10) / 10;
}

export function calculatePartnerDayWorkload(
  partner: UserProfile,
  todayEvents: ScheduleEvent[]
): PartnerDayWorkload {
  let hours = 0;
  let hasExamPressure = false;

  for (const ev of todayEvents) {
    const belongsToPartner =
      ev.ownerUid === partner.id ||
      ev.ownerUid === 'shared' ||
      ev.ownerName.toLowerCase() === partner.firstName.toLowerCase() ||
      ev.ownerName.toLowerCase() === 'razem';
    if (!belongsToPartner) continue;

    const titleLower = ev.title.toLowerCase();
    if (EXAM_KEYWORDS.some((kw) => titleLower.includes(kw))) {
      hasExamPressure = true;
    }

    if (ev.category === 'Uczelnia' || ev.category === 'Praca') {
      hours += parseClockDurationHours(ev.startTime, ev.endTime);
    }
  }

  hours = Math.round(hours * 10) / 10;

  let label: DayLoadLabel = 'Luźny dzień';
  if (hasExamPressure || hours >= 6.5) {
    label = 'Ciężki dzień';
  } else if (hours >= 3) {
    label = 'Normalny';
  }

  const hoursLabel =
    hours > 0
      ? `${hours.toLocaleString('pl-PL', { maximumFractionDigits: 1 })} h zajęć/pracy`
      : 'Brak zajęć i pracy';
  const summary = hasExamPressure
    ? `${hoursLabel} + kolokwium/egzamin`
    : hoursLabel;

  return {
    uid: partner.id,
    firstName: partner.firstName,
    hours,
    hasExamPressure,
    label,
    summary,
  };
}

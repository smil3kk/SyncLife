import type {
  ScheduleCategory,
  ScheduleEvent,
  ScheduleRecurrence,
  ShiftTemplate,
} from '../types/synclife';
import { getTodayLocalDateKey } from './petCareHelpers';

export const POLISH_WEEKDAYS_SHORT = ['Pon', 'Wt', 'Śr', 'Czw', 'Pt', 'Sob', 'Nd'] as const;

export const POLISH_WEEKDAYS_FULL = [
  'Poniedziałek',
  'Wtorek',
  'Środa',
  'Czwartek',
  'Piątek',
  'Sobota',
  'Niedziela',
] as const;

export const POLISH_MONTHS_GENITIVE = [
  'stycznia',
  'lutego',
  'marca',
  'kwietnia',
  'maja',
  'czerwca',
  'lipca',
  'sierpnia',
  'września',
  'października',
  'listopada',
  'grudnia',
] as const;

export const POLISH_MONTHS_NOMINATIVE = [
  'Styczeń',
  'Luty',
  'Marzec',
  'Kwiecień',
  'Maj',
  'Czerwiec',
  'Lipiec',
  'Sierpień',
  'Wrzesień',
  'Październik',
  'Listopad',
  'Grudzień',
] as const;

export const SCHEDULE_CATEGORY_META: Record<
  ScheduleCategory,
  {
    code: 'uni' | 'work' | 'gym' | 'shared' | 'family';
    label: string;
    surface: string;
    dot: string;
    dotBg: string;
    badge: string;
  }
> = {
  Uczelnia: {
    code: 'uni',
    label: 'Uczelnia',
    surface: 'bg-sky-500/12 border-sky-400/30',
    dot: 'text-sky-300',
    dotBg: 'bg-sky-400',
    badge: 'bg-sky-500/15 text-sky-300 border-sky-400/30',
  },
  Praca: {
    code: 'work',
    label: 'Praca',
    surface: 'bg-indigo-500/12 border-indigo-400/30',
    dot: 'text-indigo-300',
    dotBg: 'bg-indigo-400',
    badge: 'bg-indigo-500/15 text-indigo-300 border-indigo-400/30',
  },
  Siłownia: {
    code: 'gym',
    label: 'Siłownia',
    surface: 'bg-amber-500/12 border-amber-400/30',
    dot: 'text-amber-300',
    dotBg: 'bg-amber-400',
    badge: 'bg-amber-500/15 text-amber-300 border-amber-400/30',
  },
  Wspólne: {
    code: 'shared',
    label: 'Wspólne / Dom',
    surface: 'bg-emerald-500/12 border-emerald-400/30',
    dot: 'text-emerald-300',
    dotBg: 'bg-emerald-400',
    badge: 'bg-emerald-500/15 text-emerald-300 border-emerald-400/30',
  },
  'Dom rodzinny': {
    code: 'family',
    label: 'Dom rodzinny',
    surface: 'bg-rose-500/12 border-rose-400/30',
    dot: 'text-rose-300',
    dotBg: 'bg-rose-400',
    badge: 'bg-rose-500/15 text-rose-300 border-rose-400/30',
  },
};

export const ALL_SCHEDULE_CATEGORIES: readonly ScheduleCategory[] = [
  'Uczelnia',
  'Praca',
  'Siłownia',
  'Wspólne',
  'Dom rodzinny',
];

export function normalizeScheduleCategory(raw: unknown): ScheduleCategory {
  if (raw === 'Uczelnia' || raw === 'uni') return 'Uczelnia';
  if (raw === 'Praca' || raw === 'work') return 'Praca';
  if (raw === 'Siłownia' || raw === 'gym') return 'Siłownia';
  if (raw === 'Dom rodzinny' || raw === 'family') return 'Dom rodzinny';
  return 'Wspólne';
}

export function normalizeScheduleRecurrence(raw: unknown): ScheduleRecurrence {
  if (
    raw === 'co_tydzien' ||
    raw === 'tydzien_parzysty' ||
    raw === 'tydzien_nieparzysty' ||
    raw === 'co_2_tygodnie'
  ) {
    return raw;
  }
  return 'brak';
}

export function getRecurrenceLabel(recurrence?: ScheduleRecurrence): string {
  switch (recurrence) {
    case 'co_tydzien':
      return 'Co tydzień';
    case 'tydzien_parzysty':
      return 'Tydzień parzysty';
    case 'tydzien_nieparzysty':
      return 'Tydzień nieparzysty';
    case 'co_2_tygodnie':
      return 'Co 2 tygodnie';
    default:
      return 'Jednorazowo';
  }
}

export function buildDefaultShiftTemplates(ownerUid: string): ShiftTemplate[] {
  const safeSuffix = ownerUid.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 12) || 'user';
  return [
    {
      id: `tpl_12h_${safeSuffix}`,
      ownerUid,
      label: 'Zmiana 12h',
      startTime: '07:00',
      endTime: '19:00',
    },
    {
      id: `tpl_rano_${safeSuffix}`,
      ownerUid,
      label: 'Rano 6–14',
      startTime: '06:00',
      endTime: '14:00',
    },
    {
      id: `tpl_pop_${safeSuffix}`,
      ownerUid,
      label: 'Popołudnie 14–22',
      startTime: '14:00',
      endTime: '22:00',
    },
    {
      id: `tpl_noc_${safeSuffix}`,
      ownerUid,
      label: 'Nocka 22–6',
      startTime: '22:00',
      endTime: '06:00',
    },
  ];
}

// ---------------------------------------------------------------------------
// Date & ISO-8601 Week Parity Helpers
// ---------------------------------------------------------------------------

export function parseDateKeyParts(dateKey: string): { y: number; m: number; d: number } {
  const [y, m, d] = dateKey.split('-').map(Number);
  return { y: y || 2026, m: m || 1, d: d || 1 };
}

export function formatDateKeyFromParts(y: number, m: number, d: number): string {
  return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

export function addDaysToDateKey(dateKey: string, deltaDays: number): string {
  const { y, m, d } = parseDateKeyParts(dateKey);
  const dt = new Date(Date.UTC(y, m - 1, d + deltaDays));
  return formatDateKeyFromParts(
    dt.getUTCFullYear(),
    dt.getUTCMonth() + 1,
    dt.getUTCDate()
  );
}

/**
 * Converts YYYY-MM-DD to Monday-based day index (0 = Poniedziałek, ..., 6 = Niedziela).
 */
export function getDayOfWeekIndex(dateKey: string): number {
  const { y, m, d } = parseDateKeyParts(dateKey);
  const utcDay = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  return (utcDay + 6) % 7;
}

/**
 * Computes ISO-8601 week number (1..53) for a given YYYY-MM-DD date key.
 */
export function getIsoWeekNumber(dateKey: string): number {
  const { y, m, d } = parseDateKeyParts(dateKey);
  const dt = new Date(Date.UTC(y, m - 1, d));
  const dayNum = dt.getUTCDay() || 7; // Mon=1 .. Sun=7
  dt.setUTCDate(dt.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(dt.getUTCFullYear(), 0, 1));
  return Math.ceil(((dt.getTime() - yearStart.getTime()) / 86_400_000 + 1) / 7);
}

export type IsoWeekParity = 'parzysty' | 'nieparzysty';

export function getIsoWeekParity(dateKey: string): IsoWeekParity {
  return getIsoWeekNumber(dateKey) % 2 === 0 ? 'parzysty' : 'nieparzysty';
}

export function getIsoWeekParityLabel(dateKey: string): string {
  return getIsoWeekParity(dateKey) === 'parzysty'
    ? 'Tydzień parzysty'
    : 'Tydzień nieparzysty';
}

export function formatPolishDayHeading(dateKey: string): string {
  const { m, d } = parseDateKeyParts(dateKey);
  const dow = getDayOfWeekIndex(dateKey);
  return `${POLISH_WEEKDAYS_FULL[dow]}, ${d} ${POLISH_MONTHS_GENITIVE[m - 1] ?? ''}`;
}

export function formatPolishShortDate(dateKey: string): string {
  const { m, d } = parseDateKeyParts(dateKey);
  return `${d} ${(POLISH_MONTHS_GENITIVE[m - 1] ?? '').slice(0, 3)}`;
}

export interface MonthCalendarCell {
  dateKey: string;
  dayNum: number;
  inCurrentMonth: boolean;
  isToday: boolean;
}

/**
 * Builds a Monday-first 35- or 42-cell month grid for YYYY-MM.
 */
export function buildMonthGridCells(
  year: number,
  monthZeroIndexed: number,
  todayKey: string = getTodayLocalDateKey()
): MonthCalendarCell[] {
  const firstOfMonthKey = formatDateKeyFromParts(year, monthZeroIndexed + 1, 1);
  const startOffset = getDayOfWeekIndex(firstOfMonthKey); // 0..6 (Mon..Sun)
  const daysInMonth = new Date(Date.UTC(year, monthZeroIndexed + 1, 0)).getUTCDate();
  const totalCells = startOffset + daysInMonth <= 35 ? 35 : 42;

  const cells: MonthCalendarCell[] = [];
  for (let i = 0; i < totalCells; i += 1) {
    const dayOffset = i - startOffset;
    const cellDateKey = addDaysToDateKey(firstOfMonthKey, dayOffset);
    const { m, d } = parseDateKeyParts(cellDateKey);
    cells.push({
      dateKey: cellDateKey,
      dayNum: d,
      inCurrentMonth: m === monthZeroIndexed + 1,
      isToday: cellDateKey === todayKey,
    });
  }
  return cells;
}

/**
 * Builds a 7-day Monday..Sunday strip containing `anchorDateKey`.
 */
export function buildWeekDateKeys(anchorDateKey: string): string[] {
  const dow = getDayOfWeekIndex(anchorDateKey);
  const mondayKey = addDaysToDateKey(anchorDateKey, -dow);
  return Array.from({ length: 7 }, (_, i) => addDaysToDateKey(mondayKey, i));
}

// ---------------------------------------------------------------------------
// Recurring Expansion & Privacy Masking
// ---------------------------------------------------------------------------

/**
 * Determines whether a stored ScheduleEvent occurs on `targetDateKey`,
 * expanding recurring university classes dynamically without duplicating DB docs.
 */
export function doesEventOccurOnDate(
  event: ScheduleEvent,
  targetDateKey: string
): boolean {
  const recurrence = event.recurrence ?? 'brak';

  if (recurrence === 'brak') {
    if (event.date) {
      return event.date === targetDateKey;
    }
    // Legacy demo fallback without explicit date: match by weekday
    return event.dayIndex === getDayOfWeekIndex(targetDateKey);
  }

  const eventDow =
    typeof event.dayOfWeek === 'number'
      ? event.dayOfWeek
      : event.date
        ? getDayOfWeekIndex(event.date)
        : event.dayIndex;

  if (getDayOfWeekIndex(targetDateKey) !== eventDow) {
    return false;
  }

  if (recurrence === 'co_tydzien') {
    return true;
  }

  const targetParity = getIsoWeekParity(targetDateKey);
  if (recurrence === 'tydzien_parzysty') {
    return targetParity === 'parzysty';
  }
  if (recurrence === 'tydzien_nieparzysty') {
    return targetParity === 'nieparzysty';
  }
  if (recurrence === 'co_2_tygodnie') {
    const anchorParity = event.date ? getIsoWeekParity(event.date) : 'parzysty';
    return targetParity === anchorParity;
  }

  return false;
}

export function getEventsForDate(
  events: ScheduleEvent[],
  targetDateKey: string
): ScheduleEvent[] {
  return events
    .filter((ev) => doesEventOccurOnDate(ev, targetDateKey))
    .sort((a, b) => a.startTime.localeCompare(b.startTime));
}

/**
 * Returns whether an event's details should be masked as "Zajęty" for the viewer.
 */
export function isEventMaskedForViewer(
  event: ScheduleEvent,
  viewerUid: string
): boolean {
  if (event.privacyMode !== 'busy_only') return false;
  if (!event.ownerUid || event.ownerUid === 'shared') return false;
  return event.ownerUid !== viewerUid;
}

export function getDisplayEventForViewer(
  event: ScheduleEvent,
  viewerUid: string
): {
  title: string;
  location?: string;
  isMasked: boolean;
} {
  if (isEventMaskedForViewer(event, viewerUid)) {
    return {
      title: 'Zajęty',
      location: undefined,
      isMasked: true,
    };
  }
  return {
    title: event.title,
    location: event.location,
    isMasked: false,
  };
}

// ---------------------------------------------------------------------------
// KEY ALGORITHM: "Kiedy mamy wolne?" (Free Time Finder)
// ---------------------------------------------------------------------------

export function timeStringToMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return 0;
  return Math.max(0, Math.min(24 * 60, h * 60 + m));
}

export function minutesToTimeString(totalMinutes: number): string {
  const clamped = Math.max(0, Math.min(24 * 60, Math.round(totalMinutes)));
  const h = Math.floor(clamped / 60);
  const m = clamped % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function formatDurationPolish(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (m === 0) return `${h} godz.`;
  return `${h} godz. ${m} min`;
}

export interface SharedFreeWindow {
  dateKey: string;
  dayLabel: string; // e.g., "Czwartek", "Dziś (Wtorek)"
  shortDate: string; // e.g., "10 gru"
  startTime: string;
  endTime: string;
  durationMinutes: number;
  summaryText: string; // e.g., "Czwartek: oboje wolni 16:30–20:00"
}

const FREE_WINDOW_DAY_START = 8 * 60; // 08:00
const FREE_WINDOW_DAY_END = 23 * 60; // 23:00
const MIN_FREE_WINDOW_MINUTES = 120; // 2 hours

/**
 * Compares both partners' busy blocks (single-date schedules + recurring classes +
 * overnight shift spillover) across today and the next 7 days (8 days total),
 * returning overlapping free windows >= 2 hours between 08:00 and 23:00.
 */
export function findSharedFreeTimeWindows(
  events: ScheduleEvent[],
  startDateKey: string = getTodayLocalDateKey(),
  daysAhead: number = 7
): SharedFreeWindow[] {
  const results: SharedFreeWindow[] = [];

  for (let offset = 0; offset <= daysAhead; offset += 1) {
    const dateKey = addDaysToDateKey(startDateKey, offset);
    const prevDateKey = addDaysToDateKey(dateKey, -1);

    const busyIntervals: Array<[number, number]> = [];

    // 1. Events starting on `dateKey`
    const todayMatches = getEventsForDate(events, dateKey);
    for (const ev of todayMatches) {
      const s = timeStringToMinutes(ev.startTime);
      const e = timeStringToMinutes(ev.endTime);
      if (e > s) {
        const clampedStart = Math.max(FREE_WINDOW_DAY_START, s);
        const clampedEnd = Math.min(FREE_WINDOW_DAY_END, e);
        if (clampedEnd > clampedStart) {
          busyIntervals.push([clampedStart, clampedEnd]);
        }
      } else if (e < s) {
        // Overnight shift starting today (e.g. 22:00–06:00) blocks s..23:00 today
        const clampedStart = Math.max(FREE_WINDOW_DAY_START, s);
        if (FREE_WINDOW_DAY_END > clampedStart) {
          busyIntervals.push([clampedStart, FREE_WINDOW_DAY_END]);
        }
      }
    }

    // 2. Overnight shifts from previous day spilling past 08:00 (e.g. 22:00–10:00)
    const prevMatches = getEventsForDate(events, prevDateKey);
    for (const ev of prevMatches) {
      const s = timeStringToMinutes(ev.startTime);
      const e = timeStringToMinutes(ev.endTime);
      if (e < s && e > FREE_WINDOW_DAY_START) {
        busyIntervals.push([
          FREE_WINDOW_DAY_START,
          Math.min(FREE_WINDOW_DAY_END, e),
        ]);
      }
    }

    // Merge overlapping / touching busy intervals
    busyIntervals.sort((a, b) => a[0] - b[0]);
    const merged: Array<[number, number]> = [];
    for (const interval of busyIntervals) {
      if (merged.length === 0 || interval[0] > merged[merged.length - 1][1]) {
        merged.push([interval[0], interval[1]]);
      } else {
        merged[merged.length - 1][1] = Math.max(
          merged[merged.length - 1][1],
          interval[1]
        );
      }
    }

    // Compute complement free intervals within [08:00, 23:00]
    const freeIntervals: Array<[number, number]> = [];
    let cursor = FREE_WINDOW_DAY_START;
    for (const [bStart, bEnd] of merged) {
      if (bStart > cursor) {
        freeIntervals.push([cursor, bStart]);
      }
      cursor = Math.max(cursor, bEnd);
    }
    if (cursor < FREE_WINDOW_DAY_END) {
      freeIntervals.push([cursor, FREE_WINDOW_DAY_END]);
    }

    const dowName = POLISH_WEEKDAYS_FULL[getDayOfWeekIndex(dateKey)];
    const dayLabel =
      offset === 0
        ? `Dziś (${dowName})`
        : offset === 1
          ? `Jutro (${dowName})`
          : dowName;
    const shortDate = formatPolishShortDate(dateKey);

    for (const [fStart, fEnd] of freeIntervals) {
      const durationMinutes = fEnd - fStart;
      if (durationMinutes < MIN_FREE_WINDOW_MINUTES) continue;
      const startTime = minutesToTimeString(fStart);
      const endTime = minutesToTimeString(fEnd);
      results.push({
        dateKey,
        dayLabel,
        shortDate,
        startTime,
        endTime,
        durationMinutes,
        summaryText: `${dowName}: oboje wolni ${startTime}–${endTime}`,
      });
    }
  }

  return results;
}

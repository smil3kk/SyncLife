import React, { useMemo, useState } from 'react';
import {
  BookOpen,
  Briefcase,
  Calendar as CalendarIcon,
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Dumbbell,
  Eye,
  EyeOff,
  GraduationCap,
  Home,
  Lock,
  MapPin,
  Plus,
  Repeat,
  Sparkles,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';
import type {
  GymLog,
  GymWorkoutTag,
  ScheduleCategory,
  ScheduleEvent,
  SchedulePrivacyMode,
  ScheduleRecurrence,
  SharedTodo,
  ShiftTemplate,
  StudyExam,
  SupplementItem,
  TodoScope,
  UserProfile,
} from '../types/synclife';
import type {
  AddStudyExamPayload,
  AddTodoItemPayload,
} from '../services/syncLifeFirestore';
import { StudyExamsSection } from '../components/plan/StudyExamsSection';
import { GymFitnessSection } from '../components/plan/GymFitnessSection';
import { EmptyState } from '../components/common/EmptyState';
import {
  buildPartnerGymProgress,
} from '../utils/studentLifestyleHelpers';
import {
  ALL_SCHEDULE_CATEGORIES,
  addDaysToDateKey,
  buildDefaultShiftTemplates,
  buildMonthGridCells,
  buildWeekDateKeys,
  findSharedFreeTimeWindows,
  formatDurationPolish,
  formatPolishDayHeading,
  formatPolishShortDate,
  getDayOfWeekIndex,
  getDisplayEventForViewer,
  getEventsForDate,
  getIsoWeekNumber,
  getIsoWeekParityLabel,
  getRecurrenceLabel,
  parseDateKeyParts,
  POLISH_MONTHS_NOMINATIVE,
  POLISH_WEEKDAYS_FULL,
  POLISH_WEEKDAYS_SHORT,
  SCHEDULE_CATEGORY_META,
} from '../utils/planHelpers';
import { formatPolishDateKey, getTodayLocalDateKey } from '../utils/petCareHelpers';

type CalendarViewMode = 'timeline' | 'month';
type OwnerFilter = 'both' | 'mine' | 'partner';

export interface PlanAddEventPayload {
  title: string;
  startTime: string;
  endTime: string;
  category: ScheduleCategory;
  isShared?: boolean;
  date?: string;
  location?: string;
  recurrence?: ScheduleRecurrence;
  dayOfWeek?: number | null;
  privacyMode?: SchedulePrivacyMode;
  shiftTemplateId?: string | null;
}

interface PlanPageProps {
  events: ScheduleEvent[];
  partners: UserProfile[];
  currentUserId: string;
  shiftTemplates: ShiftTemplate[];
  todos: SharedTodo[];
  onAddEvent: (payload: PlanAddEventPayload) => void | Promise<void>;
  onDeleteEvent: (eventId: string) => void | Promise<void>;
  onUpdateShiftTemplates: (templates: ShiftTemplate[]) => void | Promise<void>;
  onStampShiftEvents: (params: {
    template: ShiftTemplate;
    datesToAdd: string[];
    eventIdsToRemove: string[];
  }) => void | Promise<void>;
  onAddTodo: (payload: AddTodoItemPayload) => void | Promise<void>;
  onToggleTodo: (id: string) => void | Promise<void>;
  onDeleteTodo: (id: string) => void | Promise<void>;
  studyExams: StudyExam[];
  onAddStudyExam: (payload: AddStudyExamPayload) => void | Promise<void>;
  onToggleStudyExamPassed: (examId: string) => void | Promise<void>;
  onDeleteStudyExam: (examId: string) => void | Promise<void>;
  gymLogs: GymLog[];
  gymWeeklyTargets?: Record<string, number>;
  supplements?: SupplementItem[];
  onLogGymWorkout: (payload: {
    tag: GymWorkoutTag;
    addCalendarBlock: boolean;
  }) => void | Promise<void>;
  onDeleteGymLog: (logId: string) => void | Promise<void>;
  onUpdateMyGymTarget: (target: number) => void | Promise<void>;
  onSendSupplementToShopping: (supplement: SupplementItem) => void | Promise<void>;
}

export function PlanPage({
  events,
  partners,
  currentUserId,
  shiftTemplates,
  todos,
  onAddEvent,
  onDeleteEvent,
  onUpdateShiftTemplates,
  onStampShiftEvents,
  onAddTodo,
  onToggleTodo,
  onDeleteTodo,
  studyExams,
  onAddStudyExam,
  onToggleStudyExamPassed,
  onDeleteStudyExam,
  gymLogs,
  gymWeeklyTargets,
  supplements,
  onLogGymWorkout,
  onDeleteGymLog,
  onUpdateMyGymTarget,
  onSendSupplementToShopping,
}: PlanPageProps) {
  const todayKey = getTodayLocalDateKey();
  const todayParts = parseDateKeyParts(todayKey);

  // Calendar view & navigation state
  const [viewMode, setViewMode] = useState<CalendarViewMode>('timeline');
  const [ownerFilter, setOwnerFilter] = useState<OwnerFilter>('both');
  const [selectedDateKey, setSelectedDateKey] = useState<string>(todayKey);
  const [monthCursor, setMonthCursor] = useState<{ year: number; month: number }>({
    year: todayParts.y,
    month: todayParts.m - 1,
  });

  // Modals / panels
  const [freeTimeOpen, setFreeTimeOpen] = useState(false);
  const [addEventOpen, setAddEventOpen] = useState(false);
  const [uniModalOpen, setUniModalOpen] = useState(false);
  const [shiftModalOpen, setShiftModalOpen] = useState(false);
  const [lifestyleTab, setLifestyleTab] = useState<'study' | 'gym'>('study');

  // --- Add Event form state ---
  const [evTitle, setEvTitle] = useState('');
  const [evCategory, setEvCategory] = useState<ScheduleCategory>('Wspólne');
  const [evDate, setEvDate] = useState(todayKey);
  const [evStart, setEvStart] = useState('18:00');
  const [evEnd, setEvEnd] = useState('19:30');
  const [evLocation, setEvLocation] = useState('');
  const [evIsShared, setEvIsShared] = useState(true);
  const [evPrivacy, setEvPrivacy] = useState<SchedulePrivacyMode>('details');
  const [evSubmitting, setEvSubmitting] = useState(false);

  // --- University Schedule Helper form state ---
  const [uniSubject, setUniSubject] = useState('');
  const [uniRoom, setUniRoom] = useState('');
  const [uniDayOfWeek, setUniDayOfWeek] = useState<number>(getDayOfWeekIndex(todayKey));
  const [uniStart, setUniStart] = useState('10:00');
  const [uniEnd, setUniEnd] = useState('11:30');
  const [uniParity, setUniParity] = useState<
    'co_tydzien' | 'tydzien_parzysty' | 'tydzien_nieparzysty'
  >('co_tydzien');
  const [uniSubmitting, setUniSubmitting] = useState(false);

  // --- Shift Work Quick-Stamper state ---
  const myShiftTemplates = useMemo(() => {
    const mine = shiftTemplates.filter((t) => t.ownerUid === currentUserId);
    return mine.length > 0 ? mine : buildDefaultShiftTemplates(currentUserId);
  }, [shiftTemplates, currentUserId]);

  const [activeTemplateId, setActiveTemplateId] = useState<string>('');
  const effectiveActiveTemplate =
    myShiftTemplates.find((t) => t.id === activeTemplateId) ?? myShiftTemplates[0];
  const [shiftMonthCursor, setShiftMonthCursor] = useState<{
    year: number;
    month: number;
  }>({ year: todayParts.y, month: todayParts.m - 1 });
  const [pendingStampToggle, setPendingStampToggle] = useState<
    Record<string, boolean>
  >({});
  const [stampSaving, setStampSaving] = useState(false);
  const [newTplLabel, setNewTplLabel] = useState('');
  const [newTplStart, setNewTplStart] = useState('08:00');
  const [newTplEnd, setNewTplEnd] = useState('16:00');
  const [showNewTplForm, setShowNewTplForm] = useState(false);

  // --- Tasks (To-Do) state ---
  const [todoScopeTab, setTodoScopeTab] = useState<TodoScope>('shared');
  const [newTodoTitle, setNewTodoTitle] = useState('');
  const [newTodoDue, setNewTodoDue] = useState('');
  const [newTodoAssigneeUid, setNewTodoAssigneeUid] = useState<string>('');
  const [todoError, setTodoError] = useState('');

  // Resolve partner identities
  const currentUser =
    partners.find((p) => p.id === currentUserId) ?? partners[0];
  const partnerUser =
    partners.find((p) => p.id !== currentUserId) ?? null;

  // Week parity badge (always reflects selected date / current week)
  const currentWeekNumber = getIsoWeekNumber(selectedDateKey);
  const currentWeekParityLabel = getIsoWeekParityLabel(selectedDateKey);

  // Filter events by ownerFilter
  const matchesOwnerFilter = (ev: ScheduleEvent): boolean => {
    if (ownerFilter === 'both') return true;
    if (ownerFilter === 'mine') {
      return ev.ownerUid === currentUserId || ev.ownerUid === 'shared' || !ev.ownerUid;
    }
    // 'partner'
    return (
      ev.ownerUid === 'shared' ||
      (Boolean(ev.ownerUid) && ev.ownerUid !== currentUserId)
    );
  };

  // Calendar grid & week strip
  const monthCells = useMemo(
    () => buildMonthGridCells(monthCursor.year, monthCursor.month, todayKey),
    [monthCursor.year, monthCursor.month, todayKey]
  );

  const weekDateKeys = useMemo(
    () => buildWeekDateKeys(selectedDateKey),
    [selectedDateKey]
  );

  // Selected day events (after expansion & owner filter)
  const selectedDayEvents = useMemo(() => {
    return getEventsForDate(events, selectedDateKey).filter(matchesOwnerFilter);
  }, [events, selectedDateKey, ownerFilter, currentUserId]);

  // Split selected day events for side-by-side timeline
  const sideBySideColumns = useMemo(() => {
    const shared: ScheduleEvent[] = [];
    const mine: ScheduleEvent[] = [];
    const partnerEvs: ScheduleEvent[] = [];

    for (const ev of selectedDayEvents) {
      if (!ev.ownerUid || ev.ownerUid === 'shared') {
        shared.push(ev);
      } else if (ev.ownerUid === currentUserId) {
        mine.push(ev);
      } else {
        partnerEvs.push(ev);
      }
    }
    return { shared, mine, partnerEvs };
  }, [selectedDayEvents, currentUserId]);

  // Recurring university classes list (for management inside "Plan zajęć")
  const recurringUniClasses = useMemo(() => {
    return events
      .filter(
        (ev) =>
          ev.category === 'Uczelnia' &&
          ev.recurrence &&
          ev.recurrence !== 'brak'
      )
      .sort((a, b) => {
        const dA = a.dayOfWeek ?? a.dayIndex;
        const dB = b.dayOfWeek ?? b.dayIndex;
        if (dA !== dB) return dA - dB;
        return a.startTime.localeCompare(b.startTime);
      });
  }, [events]);

  // KEY ALGORITHM: "Kiedy mamy wolne?" (today + next 7 days, >= 2h in 08:00–23:00)
  const freeTimeWindows = useMemo(() => {
    return findSharedFreeTimeWindows(events, todayKey, 7);
  }, [events, todayKey]);

  // Todos filtered by Shared vs Private
  const sharedTodos = useMemo(
    () => todos.filter((t) => (t.scope ?? 'shared') === 'shared'),
    [todos]
  );

  // Subtle pinned exams per date & for the selected day
  const examsByDateMap = useMemo(() => {
    const map = new Map<string, StudyExam[]>();
    for (const ex of studyExams) {
      if (ex.passed) continue;
      const list = map.get(ex.date) ?? [];
      list.push(ex);
      map.set(ex.date, list);
    }
    return map;
  }, [studyExams]);

  const selectedDayExams = useMemo(
    () => examsByDateMap.get(selectedDateKey) ?? [],
    [examsByDateMap, selectedDateKey]
  );

  const upcomingExamsCount = useMemo(
    () => studyExams.filter((e) => !e.passed).length,
    [studyExams]
  );

  const myGymSummary = useMemo(() => {
    if (!currentUser) return null;
    return buildPartnerGymProgress(gymLogs, currentUser, gymWeeklyTargets, todayKey);
  }, [gymLogs, currentUser, gymWeeklyTargets, todayKey]);
  const privateTodos = useMemo(
    () =>
      todos.filter(
        (t) =>
          t.scope === 'private' &&
          (!t.createdByUid || t.createdByUid === currentUserId)
      ),
    [todos, currentUserId]
  );
  const activeTodos = todoScopeTab === 'shared' ? sharedTodos : privateTodos;

  // --- Handlers: Month & Week navigation ---
  const shiftMonth = (delta: number) => {
    setMonthCursor((prev) => {
      const nextDate = new Date(Date.UTC(prev.year, prev.month + delta, 1));
      return { year: nextDate.getUTCFullYear(), month: nextDate.getUTCMonth() };
    });
  };

  const shiftWeek = (deltaWeeks: number) => {
    const nextKey = addDaysToDateKey(selectedDateKey, deltaWeeks * 7);
    setSelectedDateKey(nextKey);
    const p = parseDateKeyParts(nextKey);
    setMonthCursor({ year: p.y, month: p.m - 1 });
  };

  const jumpToToday = () => {
    setSelectedDateKey(todayKey);
    setMonthCursor({ year: todayParts.y, month: todayParts.m - 1 });
  };

  // --- Handlers: Add Event ---
  const openAddEventModal = (prefill?: {
    date?: string;
    startTime?: string;
    endTime?: string;
    category?: ScheduleCategory;
    isShared?: boolean;
    title?: string;
  }) => {
    setEvTitle(prefill?.title ?? '');
    setEvCategory(prefill?.category ?? 'Wspólne');
    setEvDate(prefill?.date ?? selectedDateKey);
    setEvStart(prefill?.startTime ?? '18:00');
    setEvEnd(prefill?.endTime ?? '19:30');
    setEvLocation('');
    setEvIsShared(prefill?.isShared ?? true);
    setEvPrivacy('details');
    setAddEventOpen(true);
  };

  const handleSubmitEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!evTitle.trim()) return;
    setEvSubmitting(true);
    try {
      await onAddEvent({
        title: evTitle.trim(),
        category: evCategory,
        date: evDate,
        startTime: evStart,
        endTime: evEnd,
        location: evLocation.trim() || undefined,
        isShared: evIsShared,
        recurrence: 'brak',
        dayOfWeek: getDayOfWeekIndex(evDate),
        privacyMode: evIsShared ? 'details' : evPrivacy,
      });
      setSelectedDateKey(evDate);
      setAddEventOpen(false);
    } finally {
      setEvSubmitting(false);
    }
  };

  // --- Handlers: University Schedule Helper ---
  const handleSubmitUniClass = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!uniSubject.trim()) return;
    setUniSubmitting(true);
    try {
      await onAddEvent({
        title: uniSubject.trim(),
        category: 'Uczelnia',
        date: todayKey,
        startTime: uniStart,
        endTime: uniEnd,
        location: uniRoom.trim() || undefined,
        isShared: false,
        recurrence: uniParity,
        dayOfWeek: uniDayOfWeek,
        privacyMode: 'details',
      });
      setUniSubject('');
      setUniRoom('');
    } finally {
      setUniSubmitting(false);
    }
  };

  // --- Handlers: Shift Work Quick-Stamper ---
  const shiftMonthCells = useMemo(
    () =>
      buildMonthGridCells(
        shiftMonthCursor.year,
        shiftMonthCursor.month,
        todayKey
      ),
    [shiftMonthCursor.year, shiftMonthCursor.month, todayKey]
  );

  // Map dateKey -> existing shift event for currentUser & active template
  const existingShiftByDate = useMemo(() => {
    const map = new Map<string, ScheduleEvent>();
    if (!effectiveActiveTemplate) return map;
    for (const ev of events) {
      if (
        ev.ownerUid === currentUserId &&
        ev.category === 'Praca' &&
        ev.date &&
        (ev.shiftTemplateId === effectiveActiveTemplate.id ||
          (ev.title === effectiveActiveTemplate.label &&
            ev.startTime === effectiveActiveTemplate.startTime &&
            ev.endTime === effectiveActiveTemplate.endTime))
      ) {
        map.set(ev.date, ev);
      }
    }
    return map;
  }, [events, currentUserId, effectiveActiveTemplate]);

  const isDateStampedForActive = (dateKey: string): boolean => {
    if (dateKey in pendingStampToggle) {
      return pendingStampToggle[dateKey];
    }
    return existingShiftByDate.has(dateKey);
  };

  const toggleShiftStampDate = (dateKey: string) => {
    const currentlyStamped = isDateStampedForActive(dateKey);
    setPendingStampToggle((prev) => ({
      ...prev,
      [dateKey]: !currentlyStamped,
    }));
  };

  const pendingShiftDiff = useMemo(() => {
    const datesToAdd: string[] = [];
    const eventIdsToRemove: string[] = [];

    for (const [dateKey, desired] of Object.entries(pendingStampToggle)) {
      const existing = existingShiftByDate.get(dateKey);
      if (desired && !existing) {
        datesToAdd.push(dateKey);
      } else if (!desired && existing) {
        eventIdsToRemove.push(existing.id);
      }
    }
    return { datesToAdd, eventIdsToRemove };
  }, [pendingStampToggle, existingShiftByDate]);

  const handleSaveStampedShifts = async () => {
    if (!effectiveActiveTemplate) return;
    if (
      pendingShiftDiff.datesToAdd.length === 0 &&
      pendingShiftDiff.eventIdsToRemove.length === 0
    ) {
      setShiftModalOpen(false);
      return;
    }

    setStampSaving(true);
    try {
      await onStampShiftEvents({
        template: effectiveActiveTemplate,
        datesToAdd: pendingShiftDiff.datesToAdd,
        eventIdsToRemove: pendingShiftDiff.eventIdsToRemove,
      });
      setPendingStampToggle({});
      setShiftModalOpen(false);
    } finally {
      setStampSaving(false);
    }
  };

  const handleAddCustomTemplate = async (e: React.FormEvent) => {
    e.preventDefault();
    const label = newTplLabel.trim();
    if (!label) return;
    const otherUsersTemplates = shiftTemplates.filter(
      (t) => t.ownerUid !== currentUserId
    );
    const nextTpl: ShiftTemplate = {
      id: `tpl_${Date.now().toString(36)}`,
      ownerUid: currentUserId,
      label: label.slice(0, 60),
      startTime: newTplStart,
      endTime: newTplEnd,
    };
    await onUpdateShiftTemplates([
      ...otherUsersTemplates,
      ...myShiftTemplates,
      nextTpl,
    ]);
    setActiveTemplateId(nextTpl.id);
    setPendingStampToggle({});
    setNewTplLabel('');
    setShowNewTplForm(false);
  };

  const handleDeleteTemplate = async (tplId: string) => {
    const remainingMine = myShiftTemplates.filter((t) => t.id !== tplId);
    if (remainingMine.length === 0) return;
    const otherUsersTemplates = shiftTemplates.filter(
      (t) => t.ownerUid !== currentUserId
    );
    await onUpdateShiftTemplates([...otherUsersTemplates, ...remainingMine]);
    if (effectiveActiveTemplate?.id === tplId) {
      setActiveTemplateId(remainingMine[0].id);
      setPendingStampToggle({});
    }
  };

  // --- Handlers: To-Do ---
  const handleAddTodoSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newTodoTitle.trim();
    if (!trimmed) {
      setTodoError('Wpisz treść zadania.');
      return;
    }
    setTodoError('');
    await onAddTodo({
      title: trimmed,
      scope: todoScopeTab,
      assignedToUid:
        todoScopeTab === 'private'
          ? currentUserId
          : newTodoAssigneeUid || null,
      dueDate: newTodoDue.trim() || null,
    });
    setNewTodoTitle('');
    setNewTodoDue('');
  };

  // --- Event Card Renderer (respects privacy toggle!) ---
  const renderEventCard = (ev: ScheduleEvent, compact = false) => {
    const meta = SCHEDULE_CATEGORY_META[ev.category] ?? SCHEDULE_CATEGORY_META['Wspólne'];
    const display = getDisplayEventForViewer(ev, currentUserId);
    const isOwnHidden =
      ev.privacyMode === 'busy_only' && ev.ownerUid === currentUserId;
    const isRecurring = Boolean(ev.recurrence && ev.recurrence !== 'brak');

    return (
      <article
        key={`${ev.id}-${selectedDateKey}`}
        className={`rounded-2xl border p-3.5 transition-colors ${
          display.isMasked
            ? 'border-[var(--border-strong)] bg-[var(--bg-elevated)]/80'
            : meta.surface
        }`}
      >
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <span
                className={`text-[11px] font-semibold ${
                  display.isMasked ? 'text-[var(--text-secondary)]' : meta.dot
                }`}
              >
                {display.isMasked ? 'Zajęty' : meta.label}
              </span>
              {!compact && (
                <span className="text-[11px] text-[var(--text-muted)]">
                  · {ev.ownerName}
                </span>
              )}
              {isRecurring && !display.isMasked && (
                <span className="inline-flex items-center gap-0.5 rounded-full bg-black/25 px-1.5 py-0.5 text-[10px] font-medium text-[var(--text-secondary)]">
                  <Repeat className="h-2.5 w-2.5" />
                  {getRecurrenceLabel(ev.recurrence)}
                </span>
              )}
              {isOwnHidden && (
                <span className="inline-flex items-center gap-0.5 rounded-full bg-black/30 px-1.5 py-0.5 text-[10px] font-medium text-[var(--text-muted)]">
                  <EyeOff className="h-2.5 w-2.5" />
                  Partner widzi: Zajęty
                </span>
              )}
            </div>

            <h3 className="mt-1 flex items-center gap-1.5 text-sm font-semibold text-[var(--text-primary)]">
              {display.isMasked && (
                <Lock className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" />
              )}
              <span className="truncate">{display.title}</span>
            </h3>

            {display.location && (
              <p className="mt-1 inline-flex items-center gap-1 text-xs text-[var(--text-secondary)]">
                <MapPin className="h-3 w-3 shrink-0" />
                <span className="truncate">{display.location}</span>
              </p>
            )}
          </div>

          <div className="flex shrink-0 flex-col items-end gap-1.5">
            <span className="inline-flex items-center gap-1 rounded-lg bg-black/20 px-2 py-0.5 font-mono text-xs font-medium text-[var(--text-primary)] tabular-nums">
              <Clock className="h-3 w-3 text-[var(--text-secondary)]" />
              {ev.startTime}–{ev.endTime}
            </span>

            {!display.isMasked && (
              <button
                type="button"
                onClick={() => void onDeleteEvent(ev.id)}
                aria-label={`Usuń wydarzenie ${ev.title}`}
                className="rounded-lg p-1 text-[var(--text-muted)] transition-colors hover:bg-red-500/15 hover:text-red-400"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>
      </article>
    );
  };

  return (
    <div className="space-y-6">
      {/* ================================================================= */}
      {/* TOP BAR: ISO WEEK PARITY BADGE + FREE TIME FINDER + QUICK TOOLS   */}
      {/* ================================================================= */}
      <section className="obsidian-card rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-base font-semibold tracking-tight text-[var(--text-primary)]">
                Plan · SyncWork
              </h1>
              {/* ISO Week Parity Badge */}
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--accent-border)] bg-[var(--accent-soft)] px-2.5 py-0.5 text-xs font-semibold text-[var(--accent)] tabular-nums">
                <Repeat className="h-3.5 w-3.5" strokeWidth={1.75} />
                {currentWeekParityLabel}
                <span className="font-mono text-[11px] opacity-80 tabular-nums">
                  (tydz. {currentWeekNumber})
                </span>
              </span>
            </div>
            <p className="mt-1 text-xs text-[var(--text-secondary)]">
              Wspólny kalendarz, plan zajęć z parzystością tygodni, grafik zmian i wspólny czas.
            </p>
          </div>

          {/* Prominent KEY ALGORITHM button: "Kiedy mamy wolne?" */}
          <button
            type="button"
            onClick={() => setFreeTimeOpen((prev) => !prev)}
            className={`inline-flex min-h-[42px] items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition-all sm:text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring-focus)] ${
              freeTimeOpen
                ? 'border border-emerald-400/40 bg-emerald-500/15 text-emerald-200'
                : 'bg-emerald-500 text-[#04130C] hover:bg-emerald-400'
            }`}
          >
            <Sparkles className="h-4 w-4 shrink-0" strokeWidth={1.75} />
            <span>Kiedy mamy wolne?</span>
            <span className="rounded-full bg-black/20 px-1.5 py-0.5 font-mono text-[11px] tabular-nums">
              {freeTimeWindows.length}
            </span>
          </button>
        </div>

        {/* Action Toolbar: Add Event / Plan zajęć / Grafik pracy */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => openAddEventModal()}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-[var(--accent-solid)] px-3.5 py-1.5 text-xs font-semibold text-[var(--accent-solid-text)] transition-opacity hover:opacity-90"
          >
            <Plus className="h-4 w-4" strokeWidth={1.75} />
            Dodaj wydarzenie
          </button>

          <button
            type="button"
            onClick={() => setUniModalOpen(true)}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-sky-400/35 bg-sky-500/10 px-3.5 py-1.5 text-xs font-semibold text-sky-300 transition-colors hover:bg-sky-500/18"
          >
            <GraduationCap className="h-4 w-4" />
            Plan zajęć
          </button>

          <button
            type="button"
            onClick={() => {
              setPendingStampToggle({});
              setShiftMonthCursor({
                year: monthCursor.year,
                month: monthCursor.month,
              });
              setShiftModalOpen(true);
            }}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-indigo-400/35 bg-indigo-500/10 px-3.5 py-1.5 text-xs font-semibold text-indigo-300 transition-colors hover:bg-indigo-500/18"
          >
            <Briefcase className="h-4 w-4" />
            Grafik pracy
          </button>
        </div>

        {/* EXPANDED FREE TIME FINDER PANEL ("Kiedy mamy wolne?") */}
        {freeTimeOpen && (
          <div className="rounded-2xl border border-emerald-500/35 bg-emerald-500/8 p-4 space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 className="flex items-center gap-1.5 text-sm font-semibold text-emerald-200">
                  <Sparkles className="h-4 w-4 text-emerald-400" />
                  Wspólne wolne okna (dziś + 7 dni · min. 2 godz. między 08:00 a 23:00)
                </h2>
                <p className="mt-0.5 text-xs text-emerald-100/75">
                  Uwzględnia wszystkie wpisane wydarzenia, zmiany z grafiku i cykliczne zajęcia na uczelni.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setFreeTimeOpen(false)}
                aria-label="Zamknij wyszukiwarkę wolnego czasu"
                className="rounded-lg p-1 text-emerald-200/70 hover:bg-emerald-500/15 hover:text-emerald-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {freeTimeWindows.length === 0 ? (
              <p className="rounded-xl border border-emerald-500/20 bg-black/20 p-3 text-xs text-emerald-100/80">
                W ciągu najbliższych 7 dni nie znaleziono wspólnego okna dłuższego niż 2 godziny między 08:00 a 23:00.
              </p>
            ) : (
              <ul className="grid gap-2 sm:grid-cols-2">
                {freeTimeWindows.slice(0, 10).map((win) => (
                  <li
                    key={`${win.dateKey}-${win.startTime}-${win.endTime}`}
                    className="flex items-center justify-between gap-2 rounded-xl border border-emerald-400/25 bg-[var(--bg-card)]/90 px-3 py-2.5"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-[var(--text-primary)]">
                        {win.summaryText}
                      </p>
                      <p className="mt-0.5 text-[11px] text-emerald-300/90">
                        {win.dayLabel} ({win.shortDate}) ·{' '}
                        {formatDurationPolish(win.durationMinutes)}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        openAddEventModal({
                          date: win.dateKey,
                          startTime: win.startTime,
                          endTime: win.endTime,
                          category: 'Wspólne',
                          isShared: true,
                          title: 'Wspólny czas',
                        })
                      }
                      className="shrink-0 rounded-lg border border-emerald-400/35 bg-emerald-500/15 px-2.5 py-1 text-[11px] font-semibold text-emerald-200 hover:bg-emerald-500/25"
                    >
                      + Zaplanuj
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </section>

      {/* ================================================================= */}
      {/* CALENDAR CONTROLS: MONTH vs TIMELINE + OWNER FILTER CHIPS         */}
      {/* ================================================================= */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* View mode switcher */}
          <div
            role="tablist"
            aria-label="Widok kalendarza"
            className="inline-flex rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={viewMode === 'timeline'}
              onClick={() => setViewMode('timeline')}
              className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition-colors ${
                viewMode === 'timeline'
                  ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)] shadow-sm'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <CalendarDays className="h-3.5 w-3.5" />
              Tydzień / Dzień
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={viewMode === 'month'}
              onClick={() => setViewMode('month')}
              className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition-colors ${
                viewMode === 'month'
                  ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)] shadow-sm'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <CalendarIcon className="h-3.5 w-3.5" />
              Miesiąc
            </button>
          </div>

          {/* Filter chips: Oboje / Moje / Partnera */}
          <div className="flex items-center gap-1.5">
            {(
              [
                { id: 'both', label: 'Oboje' },
                { id: 'mine', label: 'Moje' },
                {
                  id: 'partner',
                  label: partnerUser ? `Partnera (${partnerUser.firstName})` : 'Partnera',
                },
              ] as { id: OwnerFilter; label: string }[]
            ).map((chip) => {
              const active = ownerFilter === chip.id;
              return (
                <button
                  key={chip.id}
                  type="button"
                  onClick={() => setOwnerFilter(chip.id)}
                  aria-pressed={active}
                  className={`min-h-[34px] rounded-full border px-3 text-xs font-medium transition-colors ${
                    active
                      ? 'border-[var(--accent)]/55 bg-[var(--accent-soft)] text-[var(--accent)]'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {chip.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Category color legend */}
        <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1.5 text-[11px] text-[var(--text-secondary)]">
          {ALL_SCHEDULE_CATEGORIES.map((cat) => {
            const meta = SCHEDULE_CATEGORY_META[cat];
            return (
              <span key={cat} className="inline-flex items-center gap-1.5">
                <span className={`h-2 w-2 rounded-full ${meta.dotBg}`} />
                {meta.label}
              </span>
            );
          })}
        </div>

        {/* MONTH GRID VIEW */}
        {viewMode === 'month' && (
          <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4">
            <div className="mb-3 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => shiftMonth(-1)}
                  aria-label="Poprzedni miesiąc"
                  className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-2 text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <h2 className="min-w-[140px] text-center text-sm font-semibold text-[var(--text-primary)]">
                  {POLISH_MONTHS_NOMINATIVE[monthCursor.month]} {monthCursor.year}
                </h2>
                <button
                  type="button"
                  onClick={() => shiftMonth(1)}
                  aria-label="Następny miesiąc"
                  className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-2 text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
              <button
                type="button"
                onClick={jumpToToday}
                className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-1.5 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              >
                Dziś
              </button>
            </div>

            <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-medium text-[var(--text-muted)]">
              {POLISH_WEEKDAYS_SHORT.map((d) => (
                <div key={d} className="py-1">
                  {d}
                </div>
              ))}
            </div>

            <div className="mt-1 grid grid-cols-7 gap-1">
              {monthCells.map((cell) => {
                const dayMatches = getEventsForDate(events, cell.dateKey).filter(
                  matchesOwnerFilter
                );
                const uniqueCats = Array.from(
                  new Set(dayMatches.map((e) => e.category))
                ).slice(0, 4);
                const dayExams = examsByDateMap.get(cell.dateKey) ?? [];
                const isSelected = cell.dateKey === selectedDateKey;

                return (
                  <button
                    key={cell.dateKey}
                    type="button"
                    onClick={() => setSelectedDateKey(cell.dateKey)}
                    title={
                      dayExams.length > 0
                        ? `Zaliczenie: ${dayExams.map((e) => e.subject).join(', ')}`
                        : undefined
                    }
                    className={`relative flex min-h-[54px] flex-col items-center justify-between rounded-xl border p-1.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring-focus)] ${
                      isSelected
                        ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--text-primary)]'
                        : dayExams.length > 0 && cell.inCurrentMonth
                          ? 'border-rose-400/45 bg-rose-500/8 text-[var(--text-primary)]'
                          : cell.isToday
                            ? 'border-[var(--accent)]/40 bg-[var(--bg-elevated)] text-[var(--text-primary)]'
                            : cell.inCurrentMonth
                              ? 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:border-[var(--border-strong)]'
                              : 'border-transparent bg-transparent text-[var(--text-muted)] opacity-45'
                    }`}
                  >
                    <span className="font-mono text-xs font-semibold tabular-nums">
                      {cell.dayNum}
                    </span>
                    <div className="flex flex-wrap items-center justify-center gap-0.5">
                      {dayExams.length > 0 && (
                        <span
                          aria-label="Zaliczenie w tym dniu"
                          className="h-1.5 w-1.5 rounded-full bg-rose-400 ring-1 ring-rose-300/60"
                        />
                      )}
                      {uniqueCats.map((cat) => (
                        <span
                          key={cat}
                          className={`h-1.5 w-1.5 rounded-full ${
                            SCHEDULE_CATEGORY_META[cat]?.dotBg ?? 'bg-emerald-400'
                          }`}
                        />
                      ))}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* WEEKLY 7-DAY STRIP (in Timeline View) */}
        {viewMode === 'timeline' && (
          <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-3.5">
            <div className="mb-3 flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => shiftWeek(-1)}
                  aria-label="Poprzedni tydzień"
                  className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-1.5 text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <span className="px-2 text-xs font-semibold text-[var(--text-primary)]">
                  {formatPolishShortDate(weekDateKeys[0])} –{' '}
                  {formatPolishShortDate(weekDateKeys[6])}
                </span>
                <button
                  type="button"
                  onClick={() => shiftWeek(1)}
                  aria-label="Następny tydzień"
                  className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-1.5 text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
              <button
                type="button"
                onClick={jumpToToday}
                className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-1 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              >
                Dziś
              </button>
            </div>

            <div className="grid grid-cols-7 gap-1.5">
              {weekDateKeys.map((dk, idx) => {
                const isSelected = dk === selectedDateKey;
                const isToday = dk === todayKey;
                const dayEvs = getEventsForDate(events, dk).filter(
                  matchesOwnerFilter
                );
                const dots = Array.from(new Set(dayEvs.map((e) => e.category))).slice(
                  0,
                  3
                );
                const hasExam = (examsByDateMap.get(dk)?.length ?? 0) > 0;
                const { d } = parseDateKeyParts(dk);

                return (
                  <button
                    key={dk}
                    type="button"
                    onClick={() => setSelectedDateKey(dk)}
                    aria-pressed={isSelected}
                    className={`flex min-h-[68px] flex-col items-center justify-center rounded-2xl border py-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring-focus)] ${
                      isSelected
                        ? 'border-[var(--accent-border)] bg-[var(--accent-solid)] text-[var(--accent-solid-text)]'
                        : hasExam
                          ? 'border-rose-400/45 bg-rose-500/8 text-[var(--text-primary)]'
                          : isToday
                            ? 'border-[var(--accent)]/45 bg-[var(--bg-elevated)] text-[var(--text-primary)]'
                            : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    <span className="text-[11px] font-medium opacity-80">
                      {POLISH_WEEKDAYS_SHORT[idx]}
                    </span>
                    <span className="mt-1 font-mono text-base font-semibold tabular-nums">
                      {d}
                    </span>
                    <div className="mt-1 flex h-1.5 items-center gap-0.5">
                      {hasExam && (
                        <span
                          className={`h-1.5 w-1.5 rounded-full ${
                            isSelected ? 'bg-[var(--accent-solid-text)]' : 'bg-rose-400'
                          }`}
                        />
                      )}
                      {dots.map((cat) => (
                        <span
                          key={cat}
                          className={`h-1.5 w-1.5 rounded-full ${
                            isSelected
                              ? 'bg-[var(--accent-solid-text)]'
                              : SCHEDULE_CATEGORY_META[cat]?.dotBg ?? 'bg-[var(--accent)]'
                          }`}
                        />
                      ))}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </section>

      {/* ================================================================= */}
      {/* SELECTED DAY SIDE-BY-SIDE PARTNER TIMELINE + SHARED/PRIVATE TODOS */}
      {/* ================================================================= */}
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Daily Side-by-Side Timeline */}
        <section
          aria-labelledby="selected-day-heading"
          className="space-y-4 lg:col-span-7"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2
                id="selected-day-heading"
                className="text-sm font-semibold text-[var(--text-primary)]"
              >
                {formatPolishDayHeading(selectedDateKey)}
              </h2>
              <p className="text-xs text-[var(--text-muted)]">
                {getIsoWeekParityLabel(selectedDateKey)} · {selectedDayEvents.length}{' '}
                {selectedDayEvents.length === 1
                  ? 'wpis'
                  : selectedDayEvents.length >= 2 && selectedDayEvents.length <= 4
                    ? 'wpisy'
                    : 'wpisów'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => openAddEventModal({ date: selectedDateKey })}
              className="inline-flex min-h-[34px] items-center gap-1 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-3 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--accent)]/60"
            >
              <Plus className="h-3.5 w-3.5 text-[var(--accent)]" />
              Dodaj na ten dzień
            </button>
          </div>

          {/* Subtle Pinned Exams inside the Calendar View */}
          {selectedDayExams.length > 0 && (
            <div className="space-y-1.5">
              {selectedDayExams.map((ex) => (
                <div
                  key={ex.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-rose-400/35 bg-rose-500/10 px-3.5 py-2.5 text-xs"
                >
                  <div className="flex min-w-0 items-center gap-2">
                    <BookOpen className="h-4 w-4 shrink-0 text-rose-300" />
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-rose-100">
                        {ex.examType}: {ex.subject}
                      </p>
                      <p className="text-[11px] text-rose-200/80">
                        {ex.ownerName} · {ex.stressLevel}
                        {ex.notes ? ` · ${ex.notes}` : ''}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => void onToggleStudyExamPassed(ex.id)}
                    className="shrink-0 rounded-lg border border-emerald-400/40 bg-emerald-500/15 px-2.5 py-1 text-[11px] font-semibold text-emerald-200 hover:bg-emerald-500/25"
                  >
                    Zdane!
                  </button>
                </div>
              ))}
            </div>
          )}

          {selectedDayEvents.length === 0 ? (
            <EmptyState
              icon={Home}
              tone="emerald"
              compact
              title="Wolny dzień — brak zaplanowanych wydarzeń"
              description={`Brak zajęć i zmian w pracy na ${formatPolishDayHeading(selectedDateKey).toLowerCase()}.`}
              action={{
                label: 'Dodaj wydarzenie',
                icon: Plus,
                onClick: () => openAddEventModal({ date: selectedDateKey }),
              }}
            />
          ) : (
            <div className="space-y-4">
              {/* Shared events banner */}
              {sideBySideColumns.shared.length > 0 && (
                <div className="space-y-2">
                  <p className="flex items-center gap-1.5 text-xs font-semibold text-emerald-300">
                    <Users className="h-3.5 w-3.5" />
                    Wspólne / Razem
                  </p>
                  <div className="space-y-2">
                    {sideBySideColumns.shared.map((ev) => renderEventCard(ev))}
                  </div>
                </div>
              )}

              {/* Side-by-side partner columns (when showing 'both' and there are personal events) */}
              {ownerFilter === 'both' ? (
                <div className="grid gap-3 sm:grid-cols-2">
                  {/* Column 1: Current user */}
                  <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-3.5 space-y-2.5">
                    <div className="flex items-center justify-between gap-2 border-b border-[var(--border-subtle)] pb-2">
                      <span className="inline-flex items-center gap-2 text-xs font-semibold text-[var(--text-primary)]">
                        <span
                          className="h-2.5 w-2.5 rounded-full"
                          style={{
                            backgroundColor: currentUser?.accentHex || '#60A5FA',
                          }}
                        />
                        {currentUser?.firstName || 'Ty'} (Ty)
                      </span>
                      <span className="text-[11px] text-[var(--text-muted)]">
                        {sideBySideColumns.mine.length === 0
                          ? 'Wolne'
                          : `${sideBySideColumns.mine.length} zaj.`}
                      </span>
                    </div>
                    {sideBySideColumns.mine.length === 0 ? (
                      <p className="py-3 text-center text-xs text-emerald-300/80">
                        Brak wpisów — wolne!
                      </p>
                    ) : (
                      <div className="space-y-2">
                        {sideBySideColumns.mine.map((ev) =>
                          renderEventCard(ev, true)
                        )}
                      </div>
                    )}
                  </div>

                  {/* Column 2: Partner */}
                  <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-3.5 space-y-2.5">
                    <div className="flex items-center justify-between gap-2 border-b border-[var(--border-subtle)] pb-2">
                      <span className="inline-flex items-center gap-2 text-xs font-semibold text-[var(--text-primary)]">
                        <span
                          className="h-2.5 w-2.5 rounded-full"
                          style={{
                            backgroundColor: partnerUser?.accentHex || '#F472B6',
                          }}
                        />
                        {partnerUser?.firstName || 'Partner'}
                      </span>
                      <span className="text-[11px] text-[var(--text-muted)]">
                        {sideBySideColumns.partnerEvs.length === 0
                          ? 'Wolne'
                          : `${sideBySideColumns.partnerEvs.length} zaj.`}
                      </span>
                    </div>
                    {sideBySideColumns.partnerEvs.length === 0 ? (
                      <p className="py-3 text-center text-xs text-emerald-300/80">
                        Brak wpisów — wolne!
                      </p>
                    ) : (
                      <div className="space-y-2">
                        {sideBySideColumns.partnerEvs.map((ev) =>
                          renderEventCard(ev, true)
                        )}
                      </div>
                    )}
                  </div>
                </div>
              ) : (
                <div className="space-y-2.5">
                  {(ownerFilter === 'mine'
                    ? sideBySideColumns.mine
                    : sideBySideColumns.partnerEvs
                  ).map((ev) => renderEventCard(ev))}
                </div>
              )}
            </div>
          )}
        </section>

        {/* =============================================================== */}
        {/* SHARED & PRIVATE TASKS ("Zadania To-Do")                        */}
        {/* =============================================================== */}
        <section
          aria-labelledby="plan-todo-heading"
          className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4 sm:p-5 lg:col-span-5 space-y-4 self-start"
        >
          <div className="flex items-center justify-between gap-2">
            <h2
              id="plan-todo-heading"
              className="text-sm font-semibold text-[var(--text-primary)]"
            >
              Zadania To-Do
            </h2>
            <span className="font-mono text-xs text-[var(--text-muted)] tabular-nums">
              {activeTodos.filter((t) => t.completed).length}/{activeTodos.length}
            </span>
          </div>

          {/* Segmented Toggle: Wspólne vs Prywatne */}
          <div className="grid grid-cols-2 gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-1">
            <button
              type="button"
              onClick={() => setTodoScopeTab('shared')}
              className={`inline-flex min-h-[36px] items-center justify-center gap-1.5 rounded-lg text-xs font-semibold transition-colors ${
                todoScopeTab === 'shared'
                  ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)] shadow-sm'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Users className="h-3.5 w-3.5 text-emerald-400" />
              Wspólne ({sharedTodos.filter((t) => !t.completed).length})
            </button>
            <button
              type="button"
              onClick={() => setTodoScopeTab('private')}
              className={`inline-flex min-h-[36px] items-center justify-center gap-1.5 rounded-lg text-xs font-semibold transition-colors ${
                todoScopeTab === 'private'
                  ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)] shadow-sm'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Lock className="h-3.5 w-3.5 text-amber-400" />
              Prywatne ({privateTodos.filter((t) => !t.completed).length})
            </button>
          </div>

          {/* Add Task Form */}
          <form onSubmit={(e) => void handleAddTodoSubmit(e)} className="space-y-2.5">
            <div className="flex gap-2">
              <label htmlFor="plan-todo-input" className="sr-only">
                Nowe zadanie
              </label>
              <input
                id="plan-todo-input"
                type="text"
                maxLength={160}
                value={newTodoTitle}
                onChange={(e) => {
                  setNewTodoTitle(e.target.value);
                  if (todoError) setTodoError('');
                }}
                placeholder={
                  todoScopeTab === 'shared'
                    ? 'np. Zgłosić liczniki, Odebrać paczkę...'
                    : 'Moje prywatne zadanie (widzisz tylko Ty)...'
                }
                className="min-h-[42px] flex-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] focus:outline-none"
              />
              <button
                type="submit"
                aria-label="Dodaj zadanie"
                className="flex h-[42px] w-[42px] shrink-0 items-center justify-center rounded-xl bg-[var(--accent-solid)] text-[var(--accent-solid-text)]"
              >
                <Plus className="h-5 w-5" />
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <input
                type="date"
                value={newTodoDue}
                onChange={(e) => setNewTodoDue(e.target.value)}
                aria-label="Opcjonalny termin zadania"
                className="min-h-[34px] rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 text-xs text-[var(--text-secondary)] focus:border-[var(--accent)] focus:outline-none"
              />
              {todoScopeTab === 'shared' && partners.length > 0 && (
                <select
                  value={newTodoAssigneeUid}
                  onChange={(e) => setNewTodoAssigneeUid(e.target.value)}
                  aria-label="Przypisz osobę"
                  className="min-h-[34px] flex-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 text-xs text-[var(--text-secondary)] focus:border-[var(--accent)] focus:outline-none"
                >
                  <option value="">Dla obojga</option>
                  {partners.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.firstName}
                    </option>
                  ))}
                </select>
              )}
            </div>

            {todoError && (
              <p role="alert" className="text-xs text-rose-400">
                {todoError}
              </p>
            )}
          </form>

          {/* Task list */}
          {activeTodos.length === 0 ? (
            <EmptyState
              icon={Check}
              tone={todoScopeTab === 'shared' ? 'emerald' : 'indigo'}
              compact
              title={
                todoScopeTab === 'shared'
                  ? 'Wszystkie wspólne zadania ogarnięte!'
                  : 'Brak prywatnych zadań'
              }
              description={
                todoScopeTab === 'shared'
                  ? 'Dodaj nowe zadanie, aby wspólnie pilnować rachunków, paczek i ważnych spraw.'
                  : 'Prywatne zadania są widoczne wyłącznie na Twoim koncie.'
              }
              action={{
                label: 'Utwórz pierwsze zadanie',
                icon: Plus,
                onClick: () => {
                  const input = document.getElementById('plan-todo-input');
                  input?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                  input?.focus();
                },
              }}
            />
          ) : (
            <ul className="divide-y divide-[var(--border-subtle)]">
              <AnimatePresence initial={false}>
                {activeTodos.map((todo) => {
                  const isOverdue = Boolean(
                    !todo.completed && todo.dueDate && todo.dueDate < todayKey
                  );
                  const isDueToday = Boolean(
                    !todo.completed && todo.dueDate && todo.dueDate === todayKey
                  );

                  return (
                    <motion.li
                      key={todo.id}
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, scale: 0.98 }}
                      transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                      className="flex items-center justify-between gap-2 py-2"
                    >
                      <button
                        type="button"
                        onClick={() => void onToggleTodo(todo.id)}
                        aria-pressed={todo.completed}
                        className="flex min-h-[44px] min-w-0 flex-1 items-center gap-3 text-left"
                      >
                        <span
                          className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition-colors ${
                            todo.completed
                              ? 'border-[var(--accent)] bg-[var(--accent)] text-[#0A0A0C]'
                              : 'border-[var(--border-strong)] bg-[var(--bg-canvas)] text-transparent'
                          }`}
                        >
                          <Check className="h-3.5 w-3.5" strokeWidth={1.75} />
                        </span>
                        <div className="min-w-0">
                          <p
                            className={`truncate text-sm font-medium transition-opacity ${
                              todo.completed
                                ? 'text-[var(--text-muted)] line-through opacity-75'
                                : 'text-[var(--text-primary)]'
                            }`}
                          >
                            {todo.title}
                          </p>
                          <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[11px] text-[var(--text-secondary)]">
                            <span>{todo.assigneeName}</span>
                            {todo.dueDate && (
                              <span
                                className={`rounded-full px-1.5 py-0.5 font-mono text-[10px] tabular-nums ${
                                  isOverdue
                                    ? 'bg-red-500/18 text-red-300'
                                    : isDueToday
                                      ? 'bg-amber-500/18 text-amber-300'
                                      : 'bg-[var(--bg-elevated)] text-[var(--text-muted)]'
                                }`}
                              >
                                {isOverdue
                                  ? `Po terminie (${formatPolishDateKey(todo.dueDate)})`
                                  : isDueToday
                                    ? 'Na dziś'
                                    : formatPolishDateKey(todo.dueDate)}
                              </span>
                            )}
                          </div>
                        </div>
                      </button>

                      <button
                        type="button"
                        onClick={() => void onDeleteTodo(todo.id)}
                        aria-label={`Usuń zadanie ${todo.title}`}
                        className="flex h-11 w-11 sm:h-8 sm:w-8 shrink-0 items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-red-500/12 hover:text-red-400"
                      >
                        <Trash2 className="h-4 w-4 sm:h-3.5 sm:w-3.5" strokeWidth={1.75} />
                      </button>
                    </motion.li>
                  );
                })}
              </AnimatePresence>
            </ul>
          )}
        </section>
      </div>

      {/* ================================================================= */}
      {/* STUDENT LIFESTYLE DRAWERS: STUDIA I ZALICZENIA / SIŁOWNIA I FORMA */}
      {/* ================================================================= */}
      <section
        aria-label="Studia i Siłownia"
        className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4 sm:p-5 space-y-5"
      >
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => setLifestyleTab('study')}
            className={`flex min-h-[46px] items-center justify-center gap-2 rounded-2xl border px-3 py-2 text-xs font-semibold transition-colors sm:text-sm ${
              lifestyleTab === 'study'
                ? 'border-sky-400/50 bg-sky-500/15 text-sky-200'
                : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            <BookOpen className="h-4 w-4 shrink-0" />
            <span className="truncate">Studia i Zaliczenia</span>
            <span className="rounded-full bg-black/25 px-1.5 py-0.5 font-mono text-[11px]">
              {upcomingExamsCount}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setLifestyleTab('gym')}
            className={`flex min-h-[46px] items-center justify-center gap-2 rounded-2xl border px-3 py-2 text-xs font-semibold transition-colors sm:text-sm ${
              lifestyleTab === 'gym'
                ? 'border-amber-400/50 bg-amber-500/15 text-amber-200'
                : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            <Dumbbell className="h-4 w-4 shrink-0" />
            <span className="truncate">Siłownia i Forma</span>
            {myGymSummary && (
              <span className="rounded-full bg-black/25 px-1.5 py-0.5 font-mono text-[11px]">
                {myGymSummary.completedThisWeek}/{myGymSummary.weeklyTarget}
              </span>
            )}
          </button>
        </div>

        {lifestyleTab === 'study' ? (
          <StudyExamsSection
            exams={studyExams}
            partners={partners}
            currentUserId={currentUserId}
            onAddExam={onAddStudyExam}
            onTogglePassed={onToggleStudyExamPassed}
            onDeleteExam={onDeleteStudyExam}
          />
        ) : (
          <GymFitnessSection
            logs={gymLogs}
            partners={partners}
            currentUserId={currentUserId}
            gymWeeklyTargets={gymWeeklyTargets}
            supplements={supplements}
            onLogWorkout={onLogGymWorkout}
            onDeleteLog={onDeleteGymLog}
            onUpdateMyTarget={onUpdateMyGymTarget}
            onSendSupplementToShopping={onSendSupplementToShopping}
          />
        )}
      </section>

      {/* ================================================================= */}
      {/* MODAL 1: DODAJ WYDARZENIE (z Privacy Toggle!)                     */}
      {/* ================================================================= */}
      {addEventOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Dodaj wydarzenie do planu"
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-3 backdrop-blur-sm sm:items-center"
        >
          <div className="obsidian-modal max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-t-3xl p-5 sm:rounded-2xl">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-base font-semibold tracking-tight text-[var(--text-primary)]">
                Dodaj wydarzenie
              </h3>
              <button
                type="button"
                onClick={() => setAddEventOpen(false)}
                aria-label="Zamknij"
                className="rounded-xl p-1.5 text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
              >
                <X className="h-5 w-5" strokeWidth={1.75} />
              </button>
            </div>

            <form onSubmit={(e) => void handleSubmitEvent(e)} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-medium text-[var(--text-secondary)]">
                  Nazwa wydarzenia *
                </label>
                <input
                  type="text"
                  required
                  maxLength={120}
                  value={evTitle}
                  onChange={(e) => setEvTitle(e.target.value)}
                  placeholder="np. Siłownia, Spotkanie, Wyjazd do domu rodzinnego"
                  className="mt-1.5 min-h-[44px] w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] focus:outline-none"
                />
              </div>

              <div>
                <span className="block text-xs font-medium text-[var(--text-secondary)]">
                  Kategoria
                </span>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {ALL_SCHEDULE_CATEGORIES.map((cat) => {
                    const meta = SCHEDULE_CATEGORY_META[cat];
                    const active = evCategory === cat;
                    return (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => {
                          setEvCategory(cat);
                          if (cat === 'Wspólne' || cat === 'Dom rodzinny') {
                            setEvIsShared(true);
                          }
                        }}
                        className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-medium transition-colors ${
                          active
                            ? meta.badge
                            : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)]'
                        }`}
                      >
                        <span className={`h-2 w-2 rounded-full ${meta.dotBg}`} />
                        {meta.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2.5">
                <div>
                  <label className="block text-xs font-medium text-[var(--text-secondary)]">
                    Data
                  </label>
                  <input
                    type="date"
                    required
                    value={evDate}
                    onChange={(e) => setEvDate(e.target.value)}
                    className="mt-1.5 min-h-[42px] w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 text-xs text-[var(--text-primary)]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[var(--text-secondary)]">
                    Od
                  </label>
                  <input
                    type="time"
                    required
                    value={evStart}
                    onChange={(e) => setEvStart(e.target.value)}
                    className="mt-1.5 min-h-[42px] w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 text-xs text-[var(--text-primary)]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[var(--text-secondary)]">
                    Do
                  </label>
                  <input
                    type="time"
                    required
                    value={evEnd}
                    onChange={(e) => setEvEnd(e.target.value)}
                    className="mt-1.5 min-h-[42px] w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 text-xs text-[var(--text-primary)]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[var(--text-secondary)]">
                  Miejsce (opcjonalnie)
                </label>
                <input
                  type="text"
                  maxLength={120}
                  value={evLocation}
                  onChange={(e) => setEvLocation(e.target.value)}
                  placeholder="np. Mokotów, Kampus, Biuro"
                  className="mt-1.5 min-h-[42px] w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
                />
              </div>

              {/* Owner toggle: Osobiste vs Wspólne */}
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setEvIsShared(true)}
                  className={`min-h-[42px] rounded-xl border px-3 text-xs font-semibold transition-colors ${
                    evIsShared
                      ? 'border-emerald-400/50 bg-emerald-500/15 text-emerald-200'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)]'
                  }`}
                >
                  Wspólne (Razem)
                </button>
                <button
                  type="button"
                  onClick={() => setEvIsShared(false)}
                  className={`min-h-[42px] rounded-xl border px-3 text-xs font-semibold transition-colors ${
                    !evIsShared
                      ? 'border-[var(--accent)]/50 bg-[var(--accent-soft)] text-[var(--accent)]'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)]'
                  }`}
                >
                  Tylko moje ({currentUser?.firstName || 'Ty'})
                </button>
              </div>

              {/* Privacy toggle for personal events */}
              {!evIsShared && (
                <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 space-y-2">
                  <span className="block text-xs font-medium text-[var(--text-secondary)]">
                    Widoczność dla partnera
                  </span>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setEvPrivacy('details')}
                      className={`inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl border px-2.5 text-xs font-medium ${
                        evPrivacy === 'details'
                          ? 'border-[var(--accent)]/50 bg-[var(--accent-soft)] text-[var(--accent)]'
                          : 'border-[var(--border-subtle)] text-[var(--text-secondary)]'
                      }`}
                    >
                      <Eye className="h-3.5 w-3.5" />
                      Pokaż szczegóły
                    </button>
                    <button
                      type="button"
                      onClick={() => setEvPrivacy('busy_only')}
                      className={`inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl border px-2.5 text-xs font-medium ${
                        evPrivacy === 'busy_only'
                          ? 'border-amber-400/50 bg-amber-500/15 text-amber-200'
                          : 'border-[var(--border-subtle)] text-[var(--text-secondary)]'
                      }`}
                    >
                      <EyeOff className="h-3.5 w-3.5" />
                      Tylko jako „Zajęty”
                    </button>
                  </div>
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setAddEventOpen(false)}
                  className="min-h-[42px] rounded-xl border border-[var(--border-subtle)] px-4 text-xs font-medium text-[var(--text-secondary)]"
                >
                  Anuluj
                </button>
                <button
                  type="submit"
                  disabled={evSubmitting}
                  className="min-h-[42px] rounded-xl bg-[var(--accent)] px-4 text-xs font-semibold text-white disabled:opacity-60"
                >
                  {evSubmitting ? 'Zapisywanie...' : 'Dodaj do planu'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* MODAL 2: UNIVERSITY SCHEDULE HELPER ("Plan zajęć")                */}
      {/* ================================================================= */}
      {uniModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Plan zajęć na uczelni"
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-3 backdrop-blur-sm sm:items-center"
        >
          <div className="obsidian-modal max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-t-3xl p-5 sm:rounded-2xl space-y-5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div className="obsidian-icon-box flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-[var(--accent)]">
                  <GraduationCap className="h-5 w-5" strokeWidth={1.75} />
                </div>
                <div>
                  <h3 className="text-base font-semibold tracking-tight text-[var(--text-primary)]">
                    Plan zajęć (Uczelnia)
                  </h3>
                  <p className="text-[11px] text-[var(--accent)] tabular-nums">
                    Aktualnie: {getIsoWeekParityLabel(todayKey)} (tydz.{' '}
                    {getIsoWeekNumber(todayKey)})
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setUniModalOpen(false)}
                aria-label="Zamknij"
                className="rounded-xl p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-elevated)]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={(e) => void handleSubmitUniClass(e)} className="space-y-3.5">
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium text-[var(--text-secondary)]">
                    Przedmiot *
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={120}
                    value={uniSubject}
                    onChange={(e) => setUniSubject(e.target.value)}
                    placeholder="np. Bazy danych — lab"
                    className="mt-1 min-h-[42px] w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 text-sm text-[var(--text-primary)]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[var(--text-secondary)]">
                    Sala / Budynek
                  </label>
                  <input
                    type="text"
                    maxLength={120}
                    value={uniRoom}
                    onChange={(e) => setUniRoom(e.target.value)}
                    placeholder="np. Sala 204, Bud. C"
                    className="mt-1 min-h-[42px] w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 text-sm text-[var(--text-primary)]"
                  />
                </div>
              </div>

              <div>
                <span className="block text-xs font-medium text-[var(--text-secondary)]">
                  Dzień tygodnia
                </span>
                <div className="mt-1.5 grid grid-cols-7 gap-1">
                  {POLISH_WEEKDAYS_SHORT.map((label, idx) => (
                    <button
                      key={label}
                      type="button"
                      onClick={() => setUniDayOfWeek(idx)}
                      className={`min-h-[38px] rounded-xl border text-xs font-semibold transition-colors ${
                        uniDayOfWeek === idx
                          ? 'border-sky-400/60 bg-sky-500/20 text-sky-200'
                          : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)]'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[var(--text-secondary)]">
                    Godzina od
                  </label>
                  <input
                    type="time"
                    required
                    value={uniStart}
                    onChange={(e) => setUniStart(e.target.value)}
                    className="mt-1 min-h-[42px] w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 text-sm text-[var(--text-primary)]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[var(--text-secondary)]">
                    Godzina do
                  </label>
                  <input
                    type="time"
                    required
                    value={uniEnd}
                    onChange={(e) => setUniEnd(e.target.value)}
                    className="mt-1 min-h-[42px] w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 text-sm text-[var(--text-primary)]"
                  />
                </div>
              </div>

              <div>
                <span className="block text-xs font-medium text-[var(--text-secondary)]">
                  Reguła parzystości tygodni (automatyczne renderowanie bez duplikacji)
                </span>
                <div className="mt-1.5 grid grid-cols-3 gap-1.5">
                  {(
                    [
                      { id: 'co_tydzien', label: 'Co tydzień' },
                      { id: 'tydzien_parzysty', label: 'Parzysty' },
                      { id: 'tydzien_nieparzysty', label: 'Nieparzysty' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setUniParity(opt.id)}
                      className={`min-h-[38px] rounded-xl border px-2 text-xs font-semibold ${
                        uniParity === opt.id
                          ? 'border-sky-400/60 bg-sky-500/20 text-sky-200'
                          : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <button
                type="submit"
                disabled={uniSubmitting}
                className="w-full min-h-[44px] rounded-xl bg-sky-500 text-xs font-semibold text-[#04101C] transition-opacity hover:bg-sky-400 disabled:opacity-60"
              >
                {uniSubmitting ? 'Dodawanie...' : '+ Dodaj zajęcia cykliczne'}
              </button>
            </form>

            {/* Existing recurring classes */}
            <div className="border-t border-[var(--border-subtle)] pt-4 space-y-2">
              <p className="text-xs font-semibold text-[var(--text-secondary)]">
                Zapisane zajęcia cykliczne ({recurringUniClasses.length})
              </p>
              {recurringUniClasses.length === 0 ? (
                <p className="text-xs text-[var(--text-muted)]">
                  Brak zapisanych zajęć cyklicznych.
                </p>
              ) : (
                <ul className="space-y-2">
                  {recurringUniClasses.map((cls) => (
                    <li
                      key={cls.id}
                      className="flex items-center justify-between gap-2 rounded-xl border border-sky-400/25 bg-sky-500/8 px-3 py-2 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="truncate font-semibold text-[var(--text-primary)]">
                          {cls.title}
                        </p>
                        <p className="text-[11px] text-[var(--text-secondary)]">
                          {POLISH_WEEKDAYS_FULL[cls.dayOfWeek ?? cls.dayIndex]} ·{' '}
                          {cls.startTime}–{cls.endTime} ·{' '}
                          {getRecurrenceLabel(cls.recurrence)}
                          {cls.location ? ` · ${cls.location}` : ''} · {cls.ownerName}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => void onDeleteEvent(cls.id)}
                        aria-label={`Usuń zajęcia ${cls.title}`}
                        className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-red-500/15 hover:text-red-400"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* MODAL 3: SHIFT WORK QUICK-STAMPER ("Grafik pracy")                */}
      {/* ================================================================= */}
      {shiftModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Grafik pracy — szybkie stemplowanie zmian"
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-3 backdrop-blur-sm sm:items-center"
        >
          <div className="obsidian-modal max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-t-3xl p-5 sm:rounded-2xl space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div className="obsidian-icon-box flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-[var(--accent)]">
                  <Briefcase className="h-5 w-5" strokeWidth={1.75} />
                </div>
                <div>
                  <h3 className="text-base font-semibold tracking-tight text-[var(--text-primary)]">
                    Grafik pracy — szybkie wpisywanie zmian
                  </h3>
                  <p className="text-[11px] text-[var(--text-secondary)]">
                    Wybierz szablon zmiany i kliknij dni w miesiącu, aby szybko wbić grafik.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShiftModalOpen(false)}
                aria-label="Zamknij"
                className="rounded-xl p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-elevated)]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Shift templates row */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-[var(--text-secondary)]">
                  Twoje szablony zmian
                </span>
                <button
                  type="button"
                  onClick={() => setShowNewTplForm((v) => !v)}
                  className="text-xs font-semibold text-indigo-300 hover:underline"
                >
                  {showNewTplForm ? 'Ukryj formularz' : '+ Nowy szablon'}
                </button>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {myShiftTemplates.map((tpl) => {
                  const active = effectiveActiveTemplate?.id === tpl.id;
                  return (
                    <div
                      key={tpl.id}
                      className={`inline-flex items-center rounded-xl border transition-colors ${
                        active
                          ? 'border-indigo-400 bg-indigo-500/20 text-indigo-200'
                          : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)]'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setActiveTemplateId(tpl.id);
                          setPendingStampToggle({});
                        }}
                        className="px-3 py-1.5 text-xs font-semibold"
                      >
                        {tpl.label}{' '}
                        <span className="font-mono text-[10px] opacity-75">
                          ({tpl.startTime}–{tpl.endTime})
                        </span>
                      </button>
                      {myShiftTemplates.length > 1 && (
                        <button
                          type="button"
                          onClick={() => void handleDeleteTemplate(tpl.id)}
                          aria-label={`Usuń szablon ${tpl.label}`}
                          className="pr-2 text-[var(--text-muted)] hover:text-red-400"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>

              {showNewTplForm && (
                <form
                  onSubmit={(e) => void handleAddCustomTemplate(e)}
                  className="rounded-2xl border border-indigo-400/30 bg-indigo-500/8 p-3 space-y-2.5"
                >
                  <div className="grid grid-cols-3 gap-2">
                    <input
                      type="text"
                      required
                      maxLength={60}
                      value={newTplLabel}
                      onChange={(e) => setNewTplLabel(e.target.value)}
                      placeholder="np. Dyżur 8–16"
                      className="col-span-3 min-h-[38px] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 text-xs text-[var(--text-primary)] sm:col-span-1"
                    />
                    <input
                      type="time"
                      required
                      value={newTplStart}
                      onChange={(e) => setNewTplStart(e.target.value)}
                      className="min-h-[38px] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 text-xs text-[var(--text-primary)]"
                    />
                    <input
                      type="time"
                      required
                      value={newTplEnd}
                      onChange={(e) => setNewTplEnd(e.target.value)}
                      className="min-h-[38px] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 text-xs text-[var(--text-primary)]"
                    />
                  </div>
                  <button
                    type="submit"
                    className="w-full min-h-[36px] rounded-xl bg-indigo-500 text-xs font-semibold text-white"
                  >
                    Zapisz szablon zmiany
                  </button>
                </form>
              )}
            </div>

            {/* Fast Monthly Tap-Grid */}
            <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3">
              <div className="mb-2.5 flex items-center justify-between">
                <button
                  type="button"
                  onClick={() =>
                    setShiftMonthCursor((prev) => {
                      const d = new Date(Date.UTC(prev.year, prev.month - 1, 1));
                      return { year: d.getUTCFullYear(), month: d.getUTCMonth() };
                    })
                  }
                  aria-label="Poprzedni miesiąc"
                  className="rounded-lg border border-[var(--border-subtle)] p-1.5 text-[var(--text-secondary)]"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <span className="text-xs font-semibold text-[var(--text-primary)]">
                  {POLISH_MONTHS_NOMINATIVE[shiftMonthCursor.month]}{' '}
                  {shiftMonthCursor.year}
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setShiftMonthCursor((prev) => {
                      const d = new Date(Date.UTC(prev.year, prev.month + 1, 1));
                      return { year: d.getUTCFullYear(), month: d.getUTCMonth() };
                    })
                  }
                  aria-label="Następny miesiąc"
                  className="rounded-lg border border-[var(--border-subtle)] p-1.5 text-[var(--text-secondary)]"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>

              <div className="grid grid-cols-7 gap-1 text-center text-[10px] font-medium text-[var(--text-muted)]">
                {POLISH_WEEKDAYS_SHORT.map((d) => (
                  <div key={d}>{d}</div>
                ))}
              </div>

              <div className="mt-1 grid grid-cols-7 gap-1">
                {shiftMonthCells.map((cell) => {
                  const stamped = isDateStampedForActive(cell.dateKey);
                  return (
                    <button
                      key={cell.dateKey}
                      type="button"
                      disabled={!cell.inCurrentMonth}
                      onClick={() => toggleShiftStampDate(cell.dateKey)}
                      className={`flex h-10 flex-col items-center justify-center rounded-xl border font-mono text-xs font-semibold transition-all ${
                        !cell.inCurrentMonth
                          ? 'border-transparent opacity-25'
                          : stamped
                            ? 'border-indigo-400 bg-indigo-500 text-white shadow-sm'
                            : 'border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-primary)] hover:border-indigo-400/50'
                      }`}
                    >
                      {cell.dayNum}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex items-center justify-between gap-2 pt-1">
              <span className="text-xs text-[var(--text-secondary)]">
                {pendingShiftDiff.datesToAdd.length > 0 ||
                pendingShiftDiff.eventIdsToRemove.length > 0
                  ? `+${pendingShiftDiff.datesToAdd.length} dodanych · -${pendingShiftDiff.eventIdsToRemove.length} usuniętych`
                  : 'Kliknij dni, aby wbić lub zdjąć zmianę'}
              </span>
              <button
                type="button"
                disabled={stampSaving}
                onClick={() => void handleSaveStampedShifts()}
                className="min-h-[42px] rounded-xl bg-indigo-500 px-4 text-xs font-semibold text-white hover:bg-indigo-400 disabled:opacity-60"
              >
                {stampSaving ? 'Zapisywanie...' : 'Zapisz grafik'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

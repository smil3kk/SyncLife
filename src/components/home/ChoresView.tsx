import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Clock,
  Pause,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Sparkles,
  Timer,
  Trash2,
  Trophy,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';
import type {
  Chore,
  ChoreEffortPoints,
  ChoreRoom,
  ChoreRotationMode,
  UserProfile,
} from '../../types/synclife';
import type { NewChorePayload } from '../../services/syncLifeFirestore';
import {
  calculateCleanlinessScore,
  calculateWeeklyChorePoints,
  CHORE_EFFORT_POINTS,
  CHORE_ROOMS,
  CHORE_ROTATION_MODES,
  getChoreDueCountdown,
  GUEST_SPRINT_CHECKLIST,
} from '../../utils/choresHelpers';
import { ChoresListSkeleton } from '../common/ViewSkeleton';
import { EmptyState } from '../common/EmptyState';

type ChoresFilterTab = 'today' | 'all' | 'mine';

interface ChoresViewProps {
  chores: Chore[];
  choresLoaded?: boolean;
  partners: UserProfile[];
  currentUserId: string;
  onCompleteChore: (choreId: string) => void | Promise<void>;
  onAddChore: (payload: NewChorePayload) => void | Promise<void>;
  onDeleteChore: (choreId: string) => void | Promise<void>;
  onSeedDefaultChores: () => void | Promise<void>;
}

const SPRINT_DURATION_SECONDS = 15 * 60;

function formatTimerClock(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function ChoresView({
  chores,
  choresLoaded = true,
  partners,
  currentUserId,
  onCompleteChore,
  onAddChore,
  onDeleteChore,
  onSeedDefaultChores,
}: ChoresViewProps) {
  const [activeTab, setActiveTab] = useState<ChoresFilterTab>('today');
  const [celebrationToast, setCelebrationToast] = useState<{
    title: string;
    points: number;
    nextAssignee: string | null;
  } | null>(null);

  // Auto-seed default recurring chores once if Firestore collection is empty
  const seededOnceRef = useRef(false);
  useEffect(() => {
    if (choresLoaded && chores.length === 0 && !seededOnceRef.current) {
      seededOnceRef.current = true;
      void onSeedDefaultChores();
    }
  }, [choresLoaded, chores.length, onSeedDefaultChores]);

  // Add new chore form state
  const [showAddForm, setShowAddForm] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newRoom, setNewRoom] = useState<ChoreRoom>('Kuchnia');
  const [newFreqDays, setNewFreqDays] = useState('3');
  const [newPoints, setNewPoints] = useState<ChoreEffortPoints>(10);
  const [newRotation, setNewRotation] = useState<ChoreRotationMode>('Na zmianę');
  const [formError, setFormError] = useState<string | null>(null);
  const [savingChore, setSavingChore] = useState(false);

  // Special Mode: "Szybkie 15 minut przed gośćmi" modal state
  const [sprintOpen, setSprintOpen] = useState(false);
  const [sprintSecondsLeft, setSprintSecondsLeft] = useState(SPRINT_DURATION_SECONDS);
  const [sprintRunning, setSprintRunning] = useState(false);
  const [sprintChecked, setSprintChecked] = useState<Record<number, boolean>>({});

  useEffect(() => {
    if (!sprintOpen || !sprintRunning) return;
    const interval = window.setInterval(() => {
      setSprintSecondsLeft((prev) => {
        if (prev <= 1) {
          setSprintRunning(false);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(interval);
  }, [sprintOpen, sprintRunning]);

  useEffect(() => {
    if (!sprintOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSprintOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [sprintOpen]);

  const currentUser = partners.find((p) => p.id === currentUserId) ?? partners[0];
  const partner = partners.find((p) => p.id !== currentUserId) ?? null;

  const cleanliness = useMemo(() => calculateCleanlinessScore(chores), [chores]);
  const weeklyScores = useMemo(
    () => calculateWeeklyChorePoints(chores, partners),
    [chores, partners]
  );

  const filteredChores = useMemo(() => {
    if (activeTab === 'all') return chores;
    if (activeTab === 'today') {
      return chores.filter((c) => getChoreDueCountdown(c.nextDueDate).isDueOrOverdue);
    }
    return chores.filter(
      (c) => c.assignedToUid === currentUserId || c.assignedToUid === null
    );
  }, [chores, activeTab, currentUserId]);

  const myCount = useMemo(
    () =>
      chores.filter(
        (c) => c.assignedToUid === currentUserId || c.assignedToUid === null
      ).length,
    [chores, currentUserId]
  );

  const handleCompleteTap = async (chore: Chore) => {
    await onCompleteChore(chore.id);
    const nextPartnerLabel =
      chore.rotationMode === 'Na zmianę' && partner ? partner.firstName : null;

    setCelebrationToast({
      title: chore.title,
      points: chore.effortPoints,
      nextAssignee: nextPartnerLabel,
    });
    window.setTimeout(() => {
      setCelebrationToast((prev) =>
        prev?.title === chore.title ? null : prev
      );
    }, 3400);
  };

  const handleAddChoreSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newTitle.trim();
    if (!trimmed) {
      setFormError('Wpisz nazwę zadania (np. Mycie okien, Pranie).');
      return;
    }
    const freqNum = Number(newFreqDays);
    if (!Number.isFinite(freqNum) || freqNum < 1 || freqNum > 365) {
      setFormError('Podaj częstotliwość od 1 do 365 dni.');
      return;
    }

    const assignedToUid =
      newRotation === 'Ktokolwiek'
        ? null
        : newRotation === 'Partner'
          ? partner?.id ?? currentUserId
          : currentUserId;

    setFormError(null);
    setSavingChore(true);
    try {
      await onAddChore({
        title: trimmed,
        room: newRoom,
        frequencyDays: Math.round(freqNum),
        effortPoints: newPoints,
        rotationMode: newRotation,
        assignedToUid,
      });
      setNewTitle('');
      setNewFreqDays('3');
      setNewPoints(10);
      setNewRotation('Na zmianę');
      setShowAddForm(false);
    } finally {
      setSavingChore(false);
    }
  };

  const openGuestSprint = () => {
    setSprintSecondsLeft(SPRINT_DURATION_SECONDS);
    setSprintRunning(true);
    setSprintChecked({});
    setSprintOpen(true);
  };

  const sprintCompletedCount = Object.values(sprintChecked).filter(Boolean).length;
  const sprintAllDone = sprintCompletedCount === GUEST_SPRINT_CHECKLIST.length;
  const totalWeeklyPoints = weeklyScores.reduce((sum, s) => sum + s.points, 0);

  return (
    <div className="space-y-5">
      {/* Subtle Framer Motion Points Celebration Toast */}
      <AnimatePresence>
        {celebrationToast && (
          <motion.div
            initial={{ opacity: 0, y: -12, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -10, scale: 0.96 }}
            transition={{ type: 'spring', stiffness: 420, damping: 28 }}
            role="status"
            className="flex items-center justify-between gap-3 rounded-2xl border border-emerald-400/40 bg-emerald-500/15 px-4 py-3 text-xs text-emerald-100 shadow-lg shadow-emerald-950/30"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-emerald-400/20 text-emerald-300">
                <Trophy className="h-4 w-4" />
              </span>
              <div className="min-w-0">
                <p className="font-semibold text-emerald-200">
                  +{celebrationToast.points} pkt! Odhaczono „{celebrationToast.title}”
                </p>
                {celebrationToast.nextAssignee && (
                  <p className="text-[11px] text-emerald-200/80">
                    Rotacja „Na zmianę” → kolejna tura: {celebrationToast.nextAssignee}
                  </p>
                )}
              </div>
            </div>
            <Sparkles className="h-4 w-4 shrink-0 text-emerald-300" />
          </motion.div>
        )}
      </AnimatePresence>

      {/* ================================================================= */}
      {/* 1. CLEANLINESS SCORE + WEEKLY POINTS + 15-MIN SPRINT LAUNCHER     */}
      {/* ================================================================= */}
      <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-xs text-[var(--text-secondary)]">
              Poziom porządku w mieszkaniu (68 m²)
            </p>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="font-mono text-2xl font-bold text-[var(--accent)] tabular-nums">
                {cleanliness.percent}%
              </span>
              <span className="text-xs text-[var(--text-secondary)]">
                ({cleanliness.upToDateCount} z {cleanliness.totalCount} na bieżąco)
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={openGuestSprint}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-amber-400/35 bg-amber-500/12 px-3 py-2 text-xs font-semibold text-amber-200 transition-colors hover:bg-amber-500/20"
            >
              <Timer className="h-3.5 w-3.5 text-amber-400" />
              <span>Szybkie 15 min przed gośćmi</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setShowAddForm((v) => !v);
                setFormError(null);
              }}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[var(--accent-solid)] px-3.5 py-2 text-xs font-semibold text-[var(--accent-solid-text)] transition-opacity hover:opacity-90"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>{showAddForm ? 'Zamknij' : 'Dodaj zadanie'}</span>
            </button>
          </div>
        </div>

        {/* Cleanliness Progress Bar */}
        <div className="h-2.5 w-full overflow-hidden rounded-full bg-[var(--bg-canvas)]">
          <motion.div
            initial={{ width: 0 }}
            animate={{ width: `${cleanliness.percent}%` }}
            transition={{ duration: 0.35, ease: 'easeOut' }}
            className={`h-full rounded-full ${
              cleanliness.percent >= 80
                ? 'bg-emerald-400'
                : cleanliness.percent >= 50
                  ? 'bg-[var(--accent)]'
                  : 'bg-amber-400'
            }`}
          />
        </div>

        {/* Friendly Weekly Points Comparison */}
        {weeklyScores.length > 0 && (
          <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/70 p-3.5 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="inline-flex items-center gap-1.5 font-semibold text-[var(--text-primary)]">
                <Trophy className="h-3.5 w-3.5 text-[var(--accent)]" />
                <span>
                  Wynik tygodnia:{' '}
                  {weeklyScores.map((s) => s.firstName).join(' vs ')}
                </span>
              </span>
              <span className="text-[11px] text-[var(--text-muted)]">
                Ostatnie 7 dni
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              {weeklyScores.map((score, idx) => {
                const share =
                  totalWeeklyPoints > 0
                    ? Math.round((score.points / totalWeeklyPoints) * 100)
                    : 50;
                return (
                  <div
                    key={score.uid}
                    className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 py-2"
                  >
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="truncate text-xs font-medium text-[var(--text-secondary)]">
                        {score.firstName}
                        {score.uid === currentUser?.id ? ' (Ty)' : ''}
                      </span>
                      <span className="font-mono text-sm font-bold text-[var(--text-primary)] tabular-nums">
                        {score.points} pkt
                      </span>
                    </div>
                    <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-canvas)]">
                      <div
                        style={{ width: `${share}%` }}
                        className={`h-full rounded-full ${
                          idx === 0 ? 'bg-[var(--accent)]' : 'bg-pink-400'
                        }`}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </section>

      {/* INLINE ADD NEW CHORE FORM */}
      <AnimatePresence>
        {showAddForm && (
          <motion.form
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            onSubmit={(e) => void handleAddChoreSubmit(e)}
            className="rounded-2xl border border-[var(--accent-border)] bg-[var(--bg-card)] p-4 sm:p-5 space-y-3.5"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                Nowe zadanie cykliczne
              </h3>
              <button
                type="button"
                onClick={() => setShowAddForm(false)}
                aria-label="Zamknij formularz"
                className="rounded-lg p-1 text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid gap-3 sm:grid-cols-12">
              <div className="sm:col-span-6">
                <label
                  htmlFor="chore-new-title"
                  className="mb-1 block text-xs text-[var(--text-secondary)]"
                >
                  Nazwa zadania
                </label>
                <input
                  id="chore-new-title"
                  type="text"
                  maxLength={120}
                  value={newTitle}
                  onChange={(e) => {
                    setNewTitle(e.target.value);
                    if (formError) setFormError(null);
                  }}
                  placeholder="np. Mycie fontanny kota, Pranie ręczników"
                  className="min-h-[42px] w-full min-w-0 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 text-base text-[var(--text-primary)]"
                />
              </div>

              <div className="sm:col-span-3">
                <label
                  htmlFor="chore-new-room"
                  className="mb-1 block text-xs text-[var(--text-secondary)]"
                >
                  Pomieszczenie
                </label>
                <select
                  id="chore-new-room"
                  value={newRoom}
                  onChange={(e) => setNewRoom(e.target.value as ChoreRoom)}
                  className="min-h-[42px] w-full min-w-0 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-2 text-base text-[var(--text-primary)]"
                >
                  {CHORE_ROOMS.map((room) => (
                    <option key={room} value={room}>
                      {room}
                    </option>
                  ))}
                </select>
              </div>

              <div className="sm:col-span-3">
                <label
                  htmlFor="chore-new-freq"
                  className="mb-1 block text-xs text-[var(--text-secondary)]"
                >
                  Co ile dni?
                </label>
                <input
                  id="chore-new-freq"
                  type="number"
                  min={1}
                  max={365}
                  value={newFreqDays}
                  onChange={(e) => setNewFreqDays(e.target.value)}
                  className="min-h-[42px] w-full min-w-0 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 font-mono text-base text-[var(--text-primary)]"
                />
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-12">
              <div className="sm:col-span-5">
                <span className="mb-1 block text-xs text-[var(--text-secondary)]">
                  Punkty wysiłku
                </span>
                <div className="grid grid-cols-4 gap-1.5">
                  {CHORE_EFFORT_POINTS.map((pts) => (
                    <button
                      key={pts}
                      type="button"
                      onClick={() => setNewPoints(pts)}
                      className={`min-h-[38px] rounded-xl border font-mono text-xs font-semibold ${
                        newPoints === pts
                          ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent)]'
                          : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)]/70 text-[var(--text-secondary)]'
                      }`}
                    >
                      {pts}
                    </button>
                  ))}
                </div>
              </div>

              <div className="sm:col-span-7">
                <span className="mb-1 block text-xs text-[var(--text-secondary)]">
                  Tryb rotacji
                </span>
                <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
                  {CHORE_ROTATION_MODES.map((mode) => (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => setNewRotation(mode)}
                      className={`min-h-[38px] rounded-xl border px-2 text-xs font-medium ${
                        newRotation === mode
                          ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent)]'
                          : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)]/70 text-[var(--text-secondary)]'
                      }`}
                    >
                      {mode}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {formError && (
              <p role="alert" className="text-xs text-rose-400">
                {formError}
              </p>
            )}

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowAddForm(false)}
                className="min-h-[40px] rounded-xl border border-[var(--border-subtle)] px-4 py-2 text-xs font-medium text-[var(--text-secondary)]"
              >
                Anuluj
              </button>
              <button
                type="submit"
                disabled={savingChore}
                className="min-h-[40px] rounded-xl bg-[var(--accent-solid)] px-4 py-2 text-xs font-semibold text-[var(--accent-solid-text)] disabled:opacity-50"
              >
                {savingChore ? 'Zapisywanie...' : 'Zapisz zadanie'}
              </button>
            </div>
          </motion.form>
        )}
      </AnimatePresence>

      {/* ================================================================= */}
      {/* 2. FILTER TABS ("Do zrobienia dziś" / "Wszystkie cykliczne" / "Moje") */}
      {/* ================================================================= */}
      <div
        role="tablist"
        aria-label="Filtry zadań sprzątania"
        className="grid grid-cols-3 gap-1 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-1"
      >
        {(
          [
            {
              id: 'today',
              label: `Do zrobienia dziś (${cleanliness.dueTodayCount})`,
            },
            {
              id: 'all',
              label: `Wszystkie cykliczne (${chores.length})`,
            },
            {
              id: 'mine',
              label: `Moje (${myCount})`,
            },
          ] as { id: ChoresFilterTab; label: string }[]
        ).map((tab) => {
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setActiveTab(tab.id)}
              className={`min-h-[40px] rounded-xl px-2 py-1.5 text-xs font-medium transition-colors ${
                active
                  ? 'border border-[var(--border-strong)] bg-[var(--bg-elevated)] text-[var(--text-primary)]'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* ================================================================= */}
      {/* 3. SMART ROTATION CHORE CARDS                                     */}
      {/* ================================================================= */}
      {!choresLoaded ? (
        <ChoresListSkeleton />
      ) : chores.length === 0 ? (
        <EmptyState
          icon={Sparkles}
          tone="indigo"
          title="Lista obowiązków domowych jest pusta"
          description="Dodaj pierwsze cykliczne zadanie albo wczytaj gotowy zestaw dla Waszego mieszkania."
          action={{
            label: 'Dodaj pierwszy obowiązek',
            icon: Plus,
            onClick: () => setShowAddForm(true),
          }}
          secondaryAction={{
            label: 'Wczytaj 5 gotowych zadań',
            icon: Sparkles,
            onClick: () => void onSeedDefaultChores(),
          }}
        />
      ) : filteredChores.length === 0 ? (
        <EmptyState
          icon={Check}
          tone="emerald"
          title="Wszystko na dziś jest już ogarnięte!"
          description="Przełącz na wszystkie obowiązki cykliczne, aby podejrzeć kolejne terminy lub odhaczyć zadanie z wyprzedzeniem."
          action={{
            label: 'Pokaż wszystkie obowiązki',
            onClick: () => setActiveTab('all'),
          }}
        />
      ) : (
        <div className="grid gap-3.5 sm:grid-cols-2">
          <AnimatePresence initial={false}>
            {filteredChores.map((chore) => {
              const due = getChoreDueCountdown(chore.nextDueDate);
              const isAssignedToMe = chore.assignedToUid === currentUserId;

              return (
                <motion.article
                  key={chore.id}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.98 }}
                  transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                  className={`flex flex-col justify-between rounded-2xl border bg-[var(--bg-card)] p-4 space-y-3.5 ${
                    due.tone === 'overdue'
                      ? 'border-rose-500/35'
                      : due.tone === 'today'
                        ? 'border-amber-400/35'
                        : 'border-[var(--border-subtle)]'
                  }`}
                >
                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                          {chore.title}
                        </h3>
                        <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[11px]">
                          <span className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/70 px-2 py-0.5 text-[var(--text-secondary)]">
                            {chore.room}
                          </span>
                          <span className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/70 px-2 py-0.5 text-[var(--text-secondary)]">
                            {chore.frequency}
                          </span>
                          <span className="rounded-md bg-[var(--accent-soft)] px-2 py-0.5 font-mono font-semibold text-[var(--accent)] tabular-nums">
                            +{chore.effortPoints} pkt
                          </span>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => void onDeleteChore(chore.id)}
                        aria-label={`Usuń zadanie ${chore.title}`}
                        className="flex h-11 w-11 sm:h-8 sm:w-8 shrink-0 items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-rose-500/10 hover:text-rose-400"
                      >
                        <Trash2 className="h-4 w-4 sm:h-3.5 sm:w-3.5" strokeWidth={1.75} />
                      </button>
                    </div>

                    {/* Countdown + Rotation + Assignee */}
                    <div className="flex flex-wrap items-center gap-1.5 pt-0.5 text-[11px]">
                      <span
                        className={`inline-flex items-center gap-1 rounded-lg px-2 py-0.5 font-semibold ${
                          due.tone === 'overdue'
                            ? 'bg-rose-500/18 text-rose-300'
                            : due.tone === 'today'
                              ? 'bg-amber-500/18 text-amber-200'
                              : 'bg-emerald-500/15 text-emerald-300'
                        }`}
                      >
                        <Clock className="h-3 w-3" strokeWidth={1.75} />
                        {due.label}
                      </span>

                      <span className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/60 px-2 py-0.5 text-[var(--text-secondary)]">
                        <RefreshCw className="h-2.5 w-2.5 text-[var(--accent)]" strokeWidth={1.75} />
                        {chore.rotationMode}
                      </span>

                      <span
                        className={`rounded-lg px-2 py-0.5 font-medium ${
                          isAssignedToMe
                            ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                            : 'bg-[var(--bg-canvas)]/70 text-[var(--text-secondary)]'
                        }`}
                      >
                        Kolej: {chore.assignedToName}
                        {isAssignedToMe ? ' (Ty)' : ''}
                      </span>
                    </div>

                    {chore.lastCompletedByName && (
                      <p className="text-[11px] text-[var(--text-muted)]">
                        Ostatnio: {chore.lastCompletedByName}
                        {chore.lastDoneAt ? ` · ${chore.lastDoneAt}` : ''}
                      </p>
                    )}
                  </div>

                  <motion.button
                    type="button"
                    whileTap={{ scale: 0.98 }}
                    onClick={() => void handleCompleteTap(chore)}
                    className={`flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold transition-colors ${
                      due.isDueOrOverdue
                        ? 'bg-[var(--accent-solid)] text-[var(--accent-solid-text)] hover:opacity-90'
                        : 'border border-[var(--border-strong)] bg-[var(--bg-elevated)] text-[var(--text-primary)] hover:border-[var(--accent-border)]'
                    }`}
                  >
                    <Check className="h-4 w-4" strokeWidth={1.75} />
                    <span>
                      {due.isDueOrOverdue
                        ? `Zrobione (+${chore.effortPoints} pkt)`
                        : `Zrób wcześniej (+${chore.effortPoints} pkt)`}
                    </span>
                  </motion.button>
                </motion.article>
              );
            })}
          </AnimatePresence>
        </div>
      )}

      {/* ================================================================= */}
      {/* 4. SPECIAL MODE: "SZYBKIE 15 MINUT PRZED GOŚĆMI" SPRINT MODAL     */}
      {/* ================================================================= */}
      <AnimatePresence>
        {sprintOpen && (
          <div
            className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-4"
            role="dialog"
            aria-modal="true"
            aria-labelledby="guest-sprint-title"
          >
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setSprintOpen(false)}
              className="fixed inset-0 bg-black/80 backdrop-blur-md"
            />

            <motion.div
              initial={{ opacity: 0, y: 28 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 20 }}
              transition={{ duration: 0.2 }}
              className="obsidian-modal relative z-10 flex max-h-[92vh] w-full max-w-lg flex-col overflow-hidden rounded-t-3xl sm:rounded-2xl"
            >
              <div className="flex shrink-0 items-center justify-between border-b border-[var(--border-subtle)] px-5 py-4">
                <div className="flex items-center gap-2.5">
                  <span className="obsidian-icon-box flex h-9 w-9 items-center justify-center rounded-lg text-amber-400">
                    <Timer className="h-5 w-5" strokeWidth={1.75} />
                  </span>
                  <div>
                    <h3
                      id="guest-sprint-title"
                      className="text-base font-semibold tracking-tight text-[var(--text-primary)]"
                    >
                      Szybkie 15 minut przed gośćmi
                    </h3>
                    <p className="text-xs text-[var(--text-secondary)]">
                      Sprint wysokiego efektu · {sprintCompletedCount}/
                      {GUEST_SPRINT_CHECKLIST.length} gotowe
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setSprintOpen(false)}
                  aria-label="Zamknij tryb sprintu"
                  className="flex h-10 w-10 items-center justify-center rounded-xl text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4 safe-bottom">
                {/* 15:00 Live Countdown Timer */}
                <div className="rounded-2xl border border-[var(--accent-border)] bg-[var(--bg-canvas)]/90 p-5 text-center space-y-3">
                  <p
                    className={`font-mono text-5xl font-bold tracking-tight tabular-nums ${
                      sprintAllDone
                        ? 'text-emerald-400'
                        : sprintSecondsLeft <= 120
                          ? 'text-rose-400'
                          : 'text-[var(--accent)]'
                    }`}
                  >
                    {formatTimerClock(sprintSecondsLeft)}
                  </p>

                  <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--bg-elevated)]">
                    <div
                      style={{
                        width: `${Math.round(
                          (sprintSecondsLeft / SPRINT_DURATION_SECONDS) * 100
                        )}%`,
                      }}
                      className="h-full rounded-full bg-[var(--accent)] transition-all duration-500"
                    />
                  </div>

                  <div className="flex items-center justify-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setSprintRunning((v) => !v)}
                      className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-[var(--accent-solid)] px-5 py-2 text-xs font-semibold text-[var(--accent-solid-text)]"
                    >
                      {sprintRunning ? (
                        <>
                          <Pause className="h-4 w-4" />
                          <span>Pauza</span>
                        </>
                      ) : (
                        <>
                          <Play className="h-4 w-4" />
                          <span>{sprintSecondsLeft === SPRINT_DURATION_SECONDS ? 'Start' : 'Wznów'}</span>
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setSprintRunning(false);
                        setSprintSecondsLeft(SPRINT_DURATION_SECONDS);
                        setSprintChecked({});
                      }}
                      className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-4 py-2 text-xs font-medium text-[var(--text-primary)]"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      <span>Reset</span>
                    </button>
                  </div>
                </div>

                {sprintAllDone && (
                  <motion.div
                    initial={{ opacity: 0, scale: 0.96 }}
                    animate={{ opacity: 1, scale: 1 }}
                    className="rounded-2xl border border-emerald-400/35 bg-emerald-500/15 p-3.5 text-center text-xs font-semibold text-emerald-200"
                  >
                    Mieszkanie gotowe na gości! Zostało jeszcze{' '}
                    {formatTimerClock(sprintSecondsLeft)} zapasu!
                  </motion.div>
                )}

                {/* Fast 7-item High-Impact Checklist */}
                <ul className="space-y-2">
                  {GUEST_SPRINT_CHECKLIST.map((step, idx) => {
                    const checked = Boolean(sprintChecked[idx]);
                    return (
                      <li key={step}>
                        <button
                          type="button"
                          aria-pressed={checked}
                          onClick={() =>
                            setSprintChecked((prev) => ({
                              ...prev,
                              [idx]: !prev[idx],
                            }))
                          }
                          className={`flex min-h-[50px] w-full items-center justify-between gap-3 rounded-2xl border px-3.5 py-2.5 text-left transition-colors ${
                            checked
                              ? 'border-emerald-400/35 bg-emerald-500/12'
                              : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)]/70 hover:border-[var(--border-strong)]'
                          }`}
                        >
                          <span
                            className={`text-sm font-medium ${
                              checked
                                ? 'text-[var(--text-muted)] line-through'
                                : 'text-[var(--text-primary)]'
                            }`}
                          >
                            {step}
                          </span>
                          <span
                            className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-lg border ${
                              checked
                                ? 'border-emerald-400 bg-emerald-400 text-[#0A0A0C]'
                                : 'border-[var(--border-strong)] text-transparent'
                            }`}
                          >
                            <Check className="h-3.5 w-3.5" strokeWidth={1.75} />
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}

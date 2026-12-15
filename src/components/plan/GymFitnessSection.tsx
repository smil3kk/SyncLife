import { useMemo, useState } from 'react';
import {
  CalendarPlus,
  Check,
  Dumbbell,
  Flame,
  Minus,
  Plus,
  ShoppingBag,
  Trash2,
} from 'lucide-react';
import type {
  GymLog,
  GymWorkoutTag,
  SupplementItem,
  UserProfile,
} from '../../types/synclife';
import {
  buildPartnerGymProgress,
  DEFAULT_SUPPLEMENTS,
  GYM_WORKOUT_TAGS,
} from '../../utils/studentLifestyleHelpers';
import { formatPolishDateKey, getTodayLocalDateKey } from '../../utils/petCareHelpers';

interface GymFitnessSectionProps {
  logs: GymLog[];
  partners: UserProfile[];
  currentUserId: string;
  gymWeeklyTargets?: Record<string, number>;
  supplements?: SupplementItem[];
  onLogWorkout: (payload: {
    tag: GymWorkoutTag;
    addCalendarBlock: boolean;
  }) => void | Promise<void>;
  onDeleteLog: (logId: string) => void | Promise<void>;
  onUpdateMyTarget: (target: number) => void | Promise<void>;
  onSendSupplementToShopping: (supplement: SupplementItem) => void | Promise<void>;
}

function ProgressRing({
  percent,
  color,
  completed,
  target,
}: {
  percent: number;
  color: string;
  completed: number;
  target: number;
}) {
  const size = 92;
  const stroke = 8;
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const clamped = Math.max(0, Math.min(100, percent));
  const offset = circumference - (clamped / 100) * circumference;

  return (
    <div className="relative flex h-[92px] w-[92px] shrink-0 items-center justify-center">
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        className="-rotate-90"
        aria-hidden="true"
      >
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="rgba(255,255,255,0.09)"
          strokeWidth={stroke}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={color}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          className="transition-all duration-500"
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="font-mono text-base font-bold text-[var(--text-primary)] tabular-nums">
          {completed}/{target}
        </span>
        <span className="text-[10px] font-medium text-[var(--text-muted)] tabular-nums">
          {clamped}%
        </span>
      </div>
    </div>
  );
}

export function GymFitnessSection({
  logs,
  partners,
  currentUserId,
  gymWeeklyTargets,
  supplements,
  onLogWorkout,
  onDeleteLog,
  onUpdateMyTarget,
  onSendSupplementToShopping,
}: GymFitnessSectionProps) {
  const todayKey = getTodayLocalDateKey();
  const [selectedTag, setSelectedTag] = useState<GymWorkoutTag>('Góra');
  const [addToCalendar, setAddToCalendar] = useState(true);
  const [logging, setLogging] = useState(false);
  const [justLogged, setJustLogged] = useState(false);
  const [sentSupIds, setSentSupIds] = useState<Record<string, boolean>>({});

  const currentUser =
    partners.find((p) => p.id === currentUserId) ?? partners[0];
  const partnerUser =
    partners.find((p) => p.id !== currentUserId) ?? null;

  const myProgress = useMemo(() => {
    if (!currentUser) return null;
    return buildPartnerGymProgress(logs, currentUser, gymWeeklyTargets, todayKey);
  }, [logs, currentUser, gymWeeklyTargets, todayKey]);

  const partnerProgress = useMemo(() => {
    if (!partnerUser) return null;
    return buildPartnerGymProgress(logs, partnerUser, gymWeeklyTargets, todayKey);
  }, [logs, partnerUser, gymWeeklyTargets, todayKey]);

  const activeSupplements =
    supplements && supplements.length > 0 ? supplements : DEFAULT_SUPPLEMENTS;

  const recentLogs = useMemo(() => logs.slice(0, 6), [logs]);

  const handleLogClick = async () => {
    setLogging(true);
    try {
      await onLogWorkout({
        tag: selectedTag,
        addCalendarBlock: addToCalendar,
      });
      setJustLogged(true);
      window.setTimeout(() => setJustLogged(false), 2200);
    } finally {
      setLogging(false);
    }
  };

  const handleSupplementTap = async (sup: SupplementItem) => {
    await onSendSupplementToShopping(sup);
    setSentSupIds((prev) => ({ ...prev, [sup.id]: true }));
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div>
        <h3 className="flex items-center gap-2 text-sm font-semibold text-[var(--text-primary)]">
          <Dumbbell className="h-4 w-4 text-amber-400" />
          Siłownia i Forma
        </h3>
        <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
          Tygodniowe cele treningowe, serie i szybkie uzupełnianie suplementów na liście zakupów.
        </p>
      </div>

      {/* 2 Side-by-Side SVG Progress Rings ("Twój tydzień" vs "Tydzień partnera") */}
      <div className="grid gap-3.5 sm:grid-cols-2">
        {myProgress && (
          <div className="flex items-center gap-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
            <ProgressRing
              percent={myProgress.percent}
              color={myProgress.accentHex || '#60A5FA'}
              completed={myProgress.completedThisWeek}
              target={myProgress.weeklyTarget}
            />
            <div className="min-w-0 flex-1 space-y-1.5">
              <p className="text-xs font-semibold text-[var(--text-secondary)]">
                Twój tydzień ({myProgress.name})
              </p>
              <div className="inline-flex items-center gap-1 rounded-full border border-amber-400/35 bg-amber-500/12 px-2 py-0.5 text-[11px] font-semibold text-amber-300">
                <Flame className="h-3 w-3" />
                Seria: {myProgress.streakWeeks}{' '}
                {myProgress.streakWeeks === 1 ? 'tydz.' : 'tyg.'}
              </div>

              {/* Target stepper */}
              <div className="flex items-center gap-1.5 pt-1">
                <span className="text-[11px] text-[var(--text-muted)]">Cel:</span>
                <button
                  type="button"
                  onClick={() =>
                    void onUpdateMyTarget(Math.max(1, myProgress.weeklyTarget - 1))
                  }
                  aria-label="Zmniejsz tygodniowy cel treningów"
                  className="flex h-6 w-6 items-center justify-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                >
                  <Minus className="h-3 w-3" />
                </button>
                <span className="min-w-[20px] text-center font-mono text-xs font-semibold text-[var(--text-primary)]">
                  {myProgress.weeklyTarget}
                </span>
                <button
                  type="button"
                  onClick={() =>
                    void onUpdateMyTarget(Math.min(14, myProgress.weeklyTarget + 1))
                  }
                  aria-label="Zwiększ tygodniowy cel treningów"
                  className="flex h-6 w-6 items-center justify-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                >
                  <Plus className="h-3 w-3" />
                </button>
                <span className="text-[11px] text-[var(--text-muted)]">/tydz.</span>
              </div>
            </div>
          </div>
        )}

        {partnerProgress ? (
          <div className="flex items-center gap-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
            <ProgressRing
              percent={partnerProgress.percent}
              color={partnerProgress.accentHex || '#F472B6'}
              completed={partnerProgress.completedThisWeek}
              target={partnerProgress.weeklyTarget}
            />
            <div className="min-w-0 flex-1 space-y-1.5">
              <p className="text-xs font-semibold text-[var(--text-secondary)]">
                Tydzień partnera ({partnerProgress.name})
              </p>
              <div className="inline-flex items-center gap-1 rounded-full border border-amber-400/35 bg-amber-500/12 px-2 py-0.5 text-[11px] font-semibold text-amber-300">
                <Flame className="h-3 w-3" />
                Seria: {partnerProgress.streakWeeks}{' '}
                {partnerProgress.streakWeeks === 1 ? 'tydz.' : 'tyg.'}
              </div>
              <p className="text-[11px] text-[var(--text-muted)]">
                {partnerProgress.completedThisWeek >= partnerProgress.weeklyTarget
                  ? 'Cel na ten tydzień zaliczony!'
                  : `Brakuje jeszcze ${
                      partnerProgress.weeklyTarget - partnerProgress.completedThisWeek
                    } do celu`}
              </p>
            </div>
          </div>
        ) : (
          <div className="flex items-center justify-center rounded-2xl border border-dashed border-[var(--border-subtle)] p-4 text-center text-xs text-[var(--text-muted)]">
            Gdy dołączy druga połówka, zobaczysz tutaj jej pierścień tygodnia.
          </div>
        )}
      </div>

      {/* Big 1-Tap "Zaliczyłem/am trening!" Card */}
      <div className="rounded-2xl border border-amber-400/30 bg-amber-500/8 p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-semibold text-amber-200">
            Wybierz partię i odhacz dzisiejszy trening
          </span>
          <div className="flex flex-wrap gap-1.5">
            {GYM_WORKOUT_TAGS.map((tag) => (
              <button
                key={tag}
                type="button"
                onClick={() => setSelectedTag(tag)}
                className={`min-h-[32px] rounded-xl border px-3 text-xs font-semibold transition-colors ${
                  selectedTag === tag
                    ? 'border-amber-400 bg-amber-400 text-[#1A1202]'
                    : 'border-amber-400/25 bg-[var(--bg-card)] text-amber-100/85 hover:border-amber-400/50'
                }`}
              >
                {tag}
              </button>
            ))}
          </div>
        </div>

        <label className="flex cursor-pointer items-center gap-2 text-xs text-[var(--text-secondary)]">
          <input
            type="checkbox"
            checked={addToCalendar}
            onChange={(e) => setAddToCalendar(e.target.checked)}
            className="h-4 w-4 rounded border-[var(--border-strong)] accent-amber-400"
          />
          <CalendarPlus className="h-3.5 w-3.5 text-amber-300" />
          <span>Dodaj też blok „Siłownia” do dzisiejszego kalendarza</span>
        </label>

        <button
          type="button"
          disabled={logging}
          onClick={() => void handleLogClick()}
          className={`flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl text-sm font-bold transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring-focus)] ${
            justLogged
              ? 'bg-emerald-500 text-[#04130C]'
              : 'bg-amber-400 text-[#1A1202] hover:bg-amber-300'
          }`}
        >
          {justLogged ? (
            <>
              <Check className="h-5 w-5" strokeWidth={1.75} />
              <span>Brawo! Trening ({selectedTag}) zapisany!</span>
            </>
          ) : (
            <>
              <Dumbbell className="h-5 w-5" />
              <span>
                {logging
                  ? 'Zapisywanie...'
                  : `Zaliczyłem/am trening! (${selectedTag})`}
              </span>
            </>
          )}
        </button>
      </div>

      {/* Supplements Mini-Tracker */}
      <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h4 className="text-xs font-semibold text-[var(--text-primary)]">
            Suplementy — szybkie uzupełnianie
          </h4>
          <span className="text-[11px] text-[var(--text-muted)]">
            1 tap → Lista zakupów
          </span>
        </div>

        <ul className="divide-y divide-[var(--border-subtle)]">
          {activeSupplements.map((sup) => {
            const sent = Boolean(sentSupIds[sup.id] || sup.lowStock);
            return (
              <li
                key={sup.id}
                className="flex items-center justify-between gap-2 py-2.5 first:pt-0 last:pb-0"
              >
                <span className="text-xs font-medium text-[var(--text-primary)]">
                  {sup.name}
                </span>
                <button
                  type="button"
                  onClick={() => void handleSupplementTap(sup)}
                  className={`inline-flex min-h-[32px] shrink-0 items-center gap-1.5 rounded-xl border px-2.5 text-[11px] font-semibold transition-colors ${
                    sent
                      ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                      : 'border-amber-400/35 bg-amber-500/10 text-amber-200 hover:bg-amber-500/20'
                  }`}
                >
                  {sent ? (
                    <>
                      <Check className="h-3.5 w-3.5" />
                      Na liście zakupów
                    </>
                  ) : (
                    <>
                      <ShoppingBag className="h-3.5 w-3.5" />
                      Kończy się → Na zakupy
                    </>
                  )}
                </button>
              </li>
            );
          })}
        </ul>
      </div>

      {/* Recent workouts list */}
      {recentLogs.length > 0 && (
        <div className="space-y-2">
          <p className="text-xs font-semibold text-[var(--text-secondary)]">
            Ostatnie treningi
          </p>
          <ul className="space-y-1.5">
            {recentLogs.map((log) => (
              <li
                key={log.id}
                className="flex items-center justify-between gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-xs"
              >
                <div className="min-w-0">
                  <span className="font-semibold text-[var(--text-primary)]">
                    {log.ownerName}
                  </span>{' '}
                  <span className="text-[var(--text-secondary)]">
                    · {log.tag} · {formatPolishDateKey(log.date)}
                  </span>
                </div>
                {log.ownerUid === currentUserId && (
                  <button
                    type="button"
                    onClick={() => void onDeleteLog(log.id)}
                    aria-label="Usuń wpis treningu"
                    className="rounded-lg p-1 text-[var(--text-muted)] hover:bg-red-500/15 hover:text-red-400"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

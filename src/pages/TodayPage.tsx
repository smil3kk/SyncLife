import { useState } from 'react';
import {
  Calendar,
  Cat,
  Check,
  ChevronRight,
  Droplets,
  Moon,
  Plus,
  Send,
  Sparkles,
  Sun,
} from 'lucide-react';
import { motion } from 'framer-motion';
import type {
  PartnerStatus,
  PetCare,
  PetCareTaskKey,
  QuickSignal,
  ScheduleEvent,
  UserProfile,
} from '../types/synclife';
import { getPetCareProgress } from '../utils/householdLogic';

// TODO (Antigravity): Connect to Firestore collections `households/{id}/users`, `petCare/{dateKey}`, `scheduleEvents`, and `notifications`

interface TodayPageProps {
  partners: UserProfile[];
  currentUserId: string;
  onUpdateStatus: (status: PartnerStatus) => void;
  petCare: PetCare;
  onTogglePetTask: (key: PetCareTaskKey) => void;
  todayEvents: ScheduleEvent[];
  quickSignals: QuickSignal[];
  onSendSignal: (signal: QuickSignal) => void;
  onNavigatePlan: () => void;
  onOpenQuickAdd: () => void;
}

const STATUS_OPTIONS: PartnerStatus[] = ['W domu', 'W pracy', 'Na uczelni', 'W drodze'];

const PET_ICON_MAP: Record<PetCareTaskKey, typeof Sun> = {
  foodMorning: Sun,
  foodEvening: Moon,
  water: Droplets,
  litter: Sparkles,
};

export function TodayPage({
  partners,
  currentUserId,
  onUpdateStatus,
  petCare,
  onTogglePetTask,
  todayEvents,
  quickSignals,
  onSendSignal,
  onNavigatePlan,
  onOpenQuickAdd,
}: TodayPageProps) {
  const [recentSignalId, setRecentSignalId] = useState<string | null>(null);

  const currentUser = partners.find((p) => p.id === currentUserId) ?? partners[0];
  const petProgress = getPetCareProgress(petCare.tasks);

  const handleSignalTap = (signal: QuickSignal) => {
    // TODO (Antigravity): Trigger push notification / write document to Firestore `notifications`
    onSendSignal(signal);
    setRecentSignalId(signal.id);
    window.setTimeout(() => {
      setRecentSignalId((prev) => (prev === signal.id ? null : prev));
    }, 2400);
  };

  return (
    <div className="space-y-6">
      {/* Partnerzy i statusy */}
      <section aria-labelledby="statusy-heading" className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4 sm:p-5">
        <div className="flex items-center justify-between gap-2">
          <h2 id="statusy-heading" className="text-sm font-semibold text-[var(--text-primary)]">
            Gdzie jesteśmy
          </h2>
          <span className="text-xs text-[var(--text-muted)]">Na żywo</span>
        </div>

        <div className="mt-3.5 grid gap-3 sm:grid-cols-2">
          {partners.map((person) => {
            const isSelf = person.id === currentUser.id;
            return (
              <div
                key={person.id}
                className="flex items-center justify-between gap-3 rounded-xl bg-[var(--bg-elevated)]/70 px-3.5 py-3"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-xs font-semibold text-[#0A0A0C]"
                    style={{ backgroundColor: person.accentHex }}
                  >
                    {person.initials}
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-[var(--text-primary)]">
                      {person.firstName}
                      {isSelf ? ' (Ty)' : ''}
                    </p>
                    <p className="text-xs text-[var(--text-secondary)]">
                      {person.status} · aktualizacja {person.statusUpdatedAt}
                    </p>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        <div className="mt-4">
          <p className="mb-2 text-xs text-[var(--text-secondary)]">Twój status</p>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4" role="group" aria-label="Zmień swój status">
            {STATUS_OPTIONS.map((status) => {
              const isSelected = currentUser.status === status;
              return (
                <button
                  key={status}
                  type="button"
                  onClick={() => onUpdateStatus(status)}
                  aria-pressed={isSelected}
                  className={`min-h-[42px] rounded-xl px-3 py-2 text-xs font-medium whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring-focus)] ${
                    isSelected
                      ? 'bg-[var(--accent-solid)] text-[var(--accent-solid-text)]'
                      : 'border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/70 text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {status}
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* Main 2-column desktop split: Cat Widget + Szybkie sygnały | Plan na dziś */}
      <div className="grid items-start gap-6 lg:grid-cols-12">
        <div className="space-y-6 lg:col-span-7">
          {/* 4-tile Cat Widget */}
          <section
            aria-labelledby="cat-widget-heading"
            className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4 sm:p-5"
          >
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--accent-soft)] text-[var(--accent)]">
                  <Cat className="h-5 w-5" />
                </div>
                <div>
                  <h2 id="cat-widget-heading" className="text-sm font-semibold text-[var(--text-primary)]">
                    Opieka nad kotem · {petCare.petName}
                  </h2>
                  <p className="text-xs text-[var(--text-secondary)]">
                    Dotknij kafelek, aby odhaczyć czynność
                  </p>
                </div>
              </div>
              <span className="font-mono text-sm font-semibold text-[var(--accent)] tabular-nums">
                {petProgress.completed}/{petProgress.total}
              </span>
            </div>

            <div className="mt-4 grid grid-cols-2 gap-3">
              {petCare.tasks.map((task) => {
                const Icon = PET_ICON_MAP[task.key];
                return (
                  <motion.button
                    key={task.key}
                    type="button"
                    whileTap={{ scale: 0.98 }}
                    onClick={() => onTogglePetTask(task.key)}
                    aria-pressed={task.completed}
                    className={`flex min-h-[108px] flex-col justify-between rounded-2xl border p-4 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring-focus)] ${
                      task.completed
                        ? 'border-[var(--accent-border)] bg-[var(--accent-soft)]'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 hover:border-[var(--border-strong)]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <Icon
                        className={`h-5 w-5 ${
                          task.completed ? 'text-[var(--accent)]' : 'text-[var(--text-secondary)]'
                        }`}
                      />
                      <span
                        className={`flex h-6 w-6 items-center justify-center rounded-full border text-xs ${
                          task.completed
                            ? 'border-[var(--accent)] bg-[var(--accent)] text-[#0A0A0C]'
                            : 'border-[var(--border-strong)] text-transparent'
                        }`}
                      >
                        <Check className="h-3.5 w-3.5" strokeWidth={2.5} />
                      </span>
                    </div>

                    <div className="mt-3">
                      <p className="text-sm font-semibold text-[var(--text-primary)]">
                        {task.label}
                      </p>
                      <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                        {task.completed
                          ? `${task.completedBy ?? 'Zrobione'} · ${task.completedAt ?? 'teraz'}`
                          : task.subtitle}
                      </p>
                    </div>
                  </motion.button>
                );
              })}
            </div>
          </section>

          {/* Szybkie sygnały */}
          <section
            aria-labelledby="signals-heading"
            className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4 sm:p-5"
          >
            <div className="flex items-center justify-between gap-2">
              <h2 id="signals-heading" className="text-sm font-semibold text-[var(--text-primary)]">
                Szybkie sygnały
              </h2>
              <span className="text-xs text-[var(--text-muted)]">1 dotknięcie</span>
            </div>

            <div className="mt-3 grid grid-cols-2 gap-2.5">
              {quickSignals.map((signal) => {
                const isSent = recentSignalId === signal.id;
                return (
                  <motion.button
                    key={signal.id}
                    type="button"
                    whileTap={{ scale: 0.97 }}
                    onClick={() => handleSignalTap(signal)}
                    className={`flex min-h-[44px] items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-left text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring-focus)] ${
                      isSent
                        ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--text-primary)]'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 text-[var(--text-primary)] hover:border-[var(--border-strong)]'
                    }`}
                  >
                    <span className="truncate">{isSent ? 'Wysłano!' : signal.label}</span>
                    {isSent ? (
                      <Check className="h-3.5 w-3.5 shrink-0 text-[var(--accent)]" />
                    ) : (
                      <Send className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" />
                    )}
                  </motion.button>
                );
              })}
            </div>
          </section>
        </div>

        {/* Compact Plan na dziś */}
        <section
          aria-labelledby="plan-today-heading"
          className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4 sm:p-5 lg:col-span-5"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Calendar className="h-4 w-4 text-[var(--accent)]" />
              <h2 id="plan-today-heading" className="text-sm font-semibold text-[var(--text-primary)]">
                Plan na dziś
              </h2>
            </div>
            <button
              type="button"
              onClick={onNavigatePlan}
              className="inline-flex min-h-[36px] items-center gap-1 rounded-lg px-2 text-xs font-medium text-[var(--accent)] transition-opacity hover:opacity-80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring-focus)]"
            >
              <span>Cały tydzień</span>
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>

          {todayEvents.length === 0 ? (
            <p className="mt-4 text-sm text-[var(--text-secondary)]">
              Brak zaplanowanych wydarzeń na dzisiaj.
            </p>
          ) : (
            <ul className="mt-3 divide-y divide-[var(--border-subtle)]">
              {todayEvents.slice(0, 4).map((ev) => (
                <li key={ev.id} className="flex items-start justify-between gap-3 py-3 first:pt-1 last:pb-0">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-[var(--text-primary)]">
                      {ev.title}
                    </p>
                    <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                      {ev.category} · {ev.ownerName}
                    </p>
                  </div>
                  <span className="shrink-0 font-mono text-xs text-[var(--text-secondary)] tabular-nums">
                    {ev.startTime}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {/* Floating "+" Quick Action Button */}
      <motion.button
        type="button"
        whileHover={{ scale: 1.04 }}
        whileTap={{ scale: 0.94 }}
        onClick={onOpenQuickAdd}
        aria-label="Szybkie dodawanie"
        className="fixed bottom-24 right-5 z-30 flex h-14 w-14 items-center justify-center rounded-2xl bg-[var(--accent-solid)] text-[var(--accent-solid-text)] shadow-lg shadow-black/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring-focus)] lg:bottom-8 lg:right-8"
      >
        <Plus className="h-6 w-6" strokeWidth={2.4} />
      </motion.button>
    </div>
  );
}

import React, { useState } from 'react';
import { Check, Clock, MapPin, Plus } from 'lucide-react';
import type { ScheduleCategory, ScheduleEvent, SharedTodo } from '../types/synclife';
import { getEventsForDay } from '../utils/householdLogic';

// TODO (Antigravity): Connect to Firestore collections `scheduleEvents` and `sharedTodos`

interface WeekDay {
  dayIndex: number;
  short: string;
  dateNum: number;
  fullLabel: string;
}

interface PlanPageProps {
  weekDays: WeekDay[];
  events: ScheduleEvent[];
  todos: SharedTodo[];
  onToggleTodo: (id: string) => void;
  onAddTodo: (title: string) => void;
}

const CATEGORY_STYLES: Record<ScheduleCategory, { surface: string; dot: string }> = {
  Uczelnia: {
    surface: 'bg-sky-500/12 border-sky-400/25',
    dot: 'text-sky-300',
  },
  Praca: {
    surface: 'bg-indigo-500/12 border-indigo-400/25',
    dot: 'text-indigo-300',
  },
  Siłownia: {
    surface: 'bg-amber-500/12 border-amber-400/25',
    dot: 'text-amber-300',
  },
  Wspólne: {
    surface: 'bg-emerald-500/12 border-emerald-400/25',
    dot: 'text-emerald-300',
  },
};

export function PlanPage({
  weekDays,
  events,
  todos,
  onToggleTodo,
  onAddTodo,
}: PlanPageProps) {
  const [selectedDay, setSelectedDay] = useState<number>(0);
  const [newTodo, setNewTodo] = useState('');
  const [todoError, setTodoError] = useState('');

  const dayMeta = weekDays.find((d) => d.dayIndex === selectedDay) ?? weekDays[0];
  const dayEvents = getEventsForDay(events, selectedDay);

  const handleAddTodoSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newTodo.trim();
    if (!trimmed) {
      setTodoError('Wpisz treść zadania.');
      return;
    }
    setTodoError('');
    onAddTodo(trimmed);
    setNewTodo('');
  };

  return (
    <div className="space-y-6">
      {/* 7-day horizontal week strip */}
      <section aria-label="Wybierz dzień tygodnia">
        <div className="grid grid-cols-7 gap-1.5 sm:gap-2.5">
          {weekDays.map((day) => {
            const isSelected = selectedDay === day.dayIndex;
            const hasEvents = events.some((e) => e.dayIndex === day.dayIndex);
            return (
              <button
                key={day.dayIndex}
                type="button"
                onClick={() => setSelectedDay(day.dayIndex)}
                aria-pressed={isSelected}
                className={`flex min-h-[68px] flex-col items-center justify-center rounded-2xl border py-2.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring-focus)] ${
                  isSelected
                    ? 'border-[var(--accent-border)] bg-[var(--accent-solid)] text-[var(--accent-solid-text)]'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]'
                }`}
              >
                <span className="text-[11px] font-medium opacity-80">{day.short}</span>
                <span className="mt-1 font-mono text-base font-semibold tabular-nums">
                  {day.dateNum}
                </span>
                <span
                  aria-hidden="true"
                  className={`mt-1 h-1 w-1 rounded-full ${
                    hasEvents
                      ? isSelected
                        ? 'bg-[var(--accent-solid-text)]'
                        : 'bg-[var(--accent)]'
                      : 'bg-transparent'
                  }`}
                />
              </button>
            );
          })}
        </div>
      </section>

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Color-coded schedule cards */}
        <section
          aria-labelledby="day-schedule-heading"
          className="space-y-3.5 lg:col-span-7"
        >
          <div className="flex items-baseline justify-between gap-2">
            <h2 id="day-schedule-heading" className="text-sm font-semibold text-[var(--text-primary)]">
              {dayMeta.fullLabel}
            </h2>
            <span className="text-xs text-[var(--text-muted)] tabular-nums">
              {dayEvents.length} {dayEvents.length === 1 ? 'wydarzenie' : 'wydarzenia'}
            </span>
          </div>

          {dayEvents.length === 0 ? (
            <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-6 text-center">
              <p className="text-sm font-medium text-[var(--text-primary)]">Wolny dzień</p>
              <p className="mt-1 text-xs text-[var(--text-secondary)]">
                Brak wpisanych zajęć na {dayMeta.fullLabel.toLowerCase()}.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {dayEvents.map((ev) => {
                const style = CATEGORY_STYLES[ev.category];
                return (
                  <article
                    key={ev.id}
                    className={`rounded-2xl border p-4 ${style.surface}`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className={`text-xs font-semibold ${style.dot}`}>
                          {ev.category} · {ev.ownerName}
                        </p>
                        <h3 className="mt-1 text-sm font-semibold text-[var(--text-primary)]">
                          {ev.title}
                        </h3>
                      </div>
                      <span className="inline-flex shrink-0 items-center gap-1 font-mono text-xs text-[var(--text-primary)] tabular-nums">
                        <Clock className="h-3.5 w-3.5 text-[var(--text-secondary)]" />
                        {ev.startTime}–{ev.endTime}
                      </span>
                    </div>

                    {ev.location && (
                      <p className="mt-2 inline-flex items-center gap-1.5 text-xs text-[var(--text-secondary)]">
                        <MapPin className="h-3.5 w-3.5" />
                        <span>{ev.location}</span>
                      </p>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </section>

        {/* Shared To-Do list */}
        <section
          aria-labelledby="shared-todo-heading"
          className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4 sm:p-5 lg:col-span-5"
        >
          <div className="flex items-center justify-between gap-2">
            <h2 id="shared-todo-heading" className="text-sm font-semibold text-[var(--text-primary)]">
              Wspólne zadania
            </h2>
            <span className="font-mono text-xs text-[var(--text-muted)] tabular-nums">
              {todos.filter((t) => t.completed).length}/{todos.length}
            </span>
          </div>

          <form onSubmit={handleAddTodoSubmit} className="mt-3 flex gap-2">
            <label htmlFor="shared-todo-input" className="sr-only">
              Nowe wspólne zadanie
            </label>
            <input
              id="shared-todo-input"
              type="text"
              value={newTodo}
              onChange={(e) => {
                setNewTodo(e.target.value);
                if (todoError) setTodoError('');
              }}
              placeholder="Dodaj wspólne zadanie..."
              className="min-h-[44px] flex-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3.5 py-2 text-base text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] focus:outline-none"
            />
            <button
              type="submit"
              aria-label="Dodaj zadanie"
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[var(--accent-solid)] text-[var(--accent-solid-text)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring-focus)]"
            >
              <Plus className="h-5 w-5" />
            </button>
          </form>
          {todoError && (
            <p role="alert" className="mt-2 text-xs text-rose-400">
              {todoError}
            </p>
          )}

          <ul className="mt-3 divide-y divide-[var(--border-subtle)]">
            {todos.map((todo) => (
              <li key={todo.id}>
                <button
                  type="button"
                  onClick={() => onToggleTodo(todo.id)}
                  aria-pressed={todo.completed}
                  className="flex min-h-[52px] w-full items-center justify-between gap-3 py-2.5 text-left"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-lg border ${
                        todo.completed
                          ? 'border-[var(--accent)] bg-[var(--accent)] text-[#0A0A0C]'
                          : 'border-[var(--border-strong)] bg-[var(--bg-canvas)] text-transparent'
                      }`}
                    >
                      <Check className="h-3.5 w-3.5" strokeWidth={2.5} />
                    </span>
                    <div className="min-w-0">
                      <p
                        className={`truncate text-sm font-medium ${
                          todo.completed
                            ? 'text-[var(--text-muted)] line-through'
                            : 'text-[var(--text-primary)]'
                        }`}
                      >
                        {todo.title}
                      </p>
                      <p className="text-xs text-[var(--text-secondary)]">
                        {todo.assigneeName}
                      </p>
                    </div>
                  </div>
                </button>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}

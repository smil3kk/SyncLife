import React, { useMemo, useState } from 'react';
import {
  BookOpen,
  Check,
  Flame,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import type {
  StudyExam,
  StudyExamStressLevel,
  StudyExamType,
  UserProfile,
} from '../../types/synclife';
import type { AddStudyExamPayload } from '../../services/syncLifeFirestore';
import {
  getExamCountdown,
  sortStudyExams,
  STUDY_EXAM_TYPES,
  STUDY_STRESS_LEVELS,
} from '../../utils/studentLifestyleHelpers';
import { formatPolishDateKey, getTodayLocalDateKey } from '../../utils/petCareHelpers';

interface StudyExamsSectionProps {
  exams: StudyExam[];
  partners: UserProfile[];
  currentUserId: string;
  onAddExam: (payload: AddStudyExamPayload) => void | Promise<void>;
  onTogglePassed: (examId: string) => void | Promise<void>;
  onDeleteExam: (examId: string) => void | Promise<void>;
}

function getStressPillClass(level: StudyExamStressLevel): string {
  switch (level) {
    case 'Ciężkie / Sesja':
      return 'border-rose-500/40 bg-rose-500/15 text-rose-300';
    case 'Średnie':
      return 'border-amber-500/40 bg-amber-500/15 text-amber-300';
    default:
      return 'border-emerald-500/35 bg-emerald-500/12 text-emerald-300';
  }
}

export function StudyExamsSection({
  exams,
  partners,
  currentUserId,
  onAddExam,
  onTogglePassed,
  onDeleteExam,
}: StudyExamsSectionProps) {
  const todayKey = getTodayLocalDateKey();
  const [formOpen, setFormOpen] = useState(false);
  const [subject, setSubject] = useState('');
  const [examType, setExamType] = useState<StudyExamType>('Kolokwium');
  const [date, setDate] = useState(todayKey);
  const [ownerUid, setOwnerUid] = useState(currentUserId);
  const [stressLevel, setStressLevel] =
    useState<StudyExamStressLevel>('Średnie');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const sortedExams = useMemo(() => sortStudyExams(exams), [exams]);
  const upcomingCount = useMemo(
    () => exams.filter((e) => !e.passed).length,
    [exams]
  );

  const currentUser = partners.find((p) => p.id === currentUserId) ?? partners[0];
  const partnerUser = partners.find((p) => p.id !== currentUserId) ?? null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanSubject = subject.trim();
    if (!cleanSubject) return;
    setSubmitting(true);
    try {
      await onAddExam({
        ownerUid: ownerUid || currentUserId,
        subject: cleanSubject,
        examType,
        date,
        stressLevel,
        notes: notes.trim(),
      });
      setSubject('');
      setNotes('');
      setFormOpen(false);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="flex items-center gap-2 text-sm font-semibold text-[var(--text-primary)]">
            <BookOpen className="h-4 w-4 text-sky-400" />
            Studia i Zaliczenia
            <span className="rounded-full bg-[var(--bg-elevated)] px-2 py-0.5 font-mono text-[11px] text-[var(--text-secondary)]">
              {upcomingCount} przed Wami
            </span>
          </h3>
          <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
            Przy ciężkim zaliczeniu w ciągu 48h partner zobaczy kartę wsparcia „Tryb Nauki” na pulpicie Dziś.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setOwnerUid(currentUserId);
            setFormOpen((v) => !v);
          }}
          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-sky-500 px-3.5 text-xs font-semibold text-[#04101C] transition-opacity hover:bg-sky-400"
        >
          {formOpen ? <X className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
          {formOpen ? 'Zamknij' : 'Dodaj zaliczenie'}
        </button>
      </div>

      {/* Add Exam inline form */}
      {formOpen && (
        <form
          onSubmit={(e) => void handleSubmit(e)}
          className="rounded-2xl border border-sky-400/35 bg-sky-500/8 p-4 space-y-3"
        >
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-[var(--text-secondary)]">
                Przedmiot *
              </label>
              <input
                type="text"
                required
                maxLength={120}
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder="np. Analiza matematyczna, Bazy danych"
                className="mt-1 min-h-[42px] w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 text-sm text-[var(--text-primary)]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[var(--text-secondary)]">
                Data
              </label>
              <input
                type="date"
                required
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="mt-1 min-h-[42px] w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 text-sm text-[var(--text-primary)]"
              />
            </div>
          </div>

          {/* Exam Type */}
          <div>
            <span className="block text-xs font-medium text-[var(--text-secondary)]">
              Rodzaj
            </span>
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {STUDY_EXAM_TYPES.map((type) => (
                <button
                  key={type}
                  type="button"
                  onClick={() => setExamType(type)}
                  className={`min-h-[34px] rounded-xl border px-3 text-xs font-medium transition-colors ${
                    examType === type
                      ? 'border-sky-400/60 bg-sky-500/20 text-sky-200'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)]'
                  }`}
                >
                  {type}
                </button>
              ))}
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            {/* Owner (Ty / Partner) */}
            <div>
              <span className="block text-xs font-medium text-[var(--text-secondary)]">
                Kogo dotyczy?
              </span>
              <div className="mt-1.5 grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => setOwnerUid(currentUserId)}
                  className={`min-h-[36px] rounded-xl border px-2.5 text-xs font-semibold ${
                    ownerUid === currentUserId
                      ? 'border-[var(--accent)]/60 bg-[var(--accent-soft)] text-[var(--accent)]'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)]'
                  }`}
                >
                  Ty ({currentUser?.firstName || 'Ja'})
                </button>
                {partnerUser && (
                  <button
                    type="button"
                    onClick={() => setOwnerUid(partnerUser.id)}
                    className={`min-h-[36px] rounded-xl border px-2.5 text-xs font-semibold ${
                      ownerUid === partnerUser.id
                        ? 'border-pink-400/60 bg-pink-500/15 text-pink-200'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)]'
                    }`}
                  >
                    Partner ({partnerUser.firstName})
                  </button>
                )}
              </div>
            </div>

            {/* Stress level */}
            <div>
              <span className="block text-xs font-medium text-[var(--text-secondary)]">
                Poziom stresu
              </span>
              <div className="mt-1.5 grid grid-cols-3 gap-1">
                {STUDY_STRESS_LEVELS.map((lvl) => (
                  <button
                    key={lvl}
                    type="button"
                    onClick={() => setStressLevel(lvl)}
                    className={`min-h-[36px] rounded-xl border px-1.5 text-[11px] font-semibold ${
                      stressLevel === lvl
                        ? getStressPillClass(lvl)
                        : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)]'
                    }`}
                  >
                    {lvl === 'Ciężkie / Sesja' ? 'Ciężkie' : lvl}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[var(--text-secondary)]">
              Zakres materiału / notatka (opcjonalnie)
            </label>
            <input
              type="text"
              maxLength={300}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="np. Rozdziały 1–4, prezentacja w grupie, sala 204..."
              className="mt-1 min-h-[40px] w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 text-xs text-[var(--text-primary)]"
            />
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setFormOpen(false)}
              className="min-h-[38px] rounded-xl border border-[var(--border-subtle)] px-3.5 text-xs text-[var(--text-secondary)]"
            >
              Anuluj
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="min-h-[38px] rounded-xl bg-sky-500 px-4 text-xs font-semibold text-[#04101C] disabled:opacity-60"
            >
              {submitting ? 'Zapisywanie...' : 'Zapisz termin'}
            </button>
          </div>
        </form>
      )}

      {/* Exams list sorted by nearest date */}
      {sortedExams.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[var(--border-subtle)] p-6 text-center">
          <p className="text-xs font-medium text-[var(--text-primary)]">
            Brak wpisanych kolokwiów i egzaminów
          </p>
          <p className="mt-1 text-xs text-[var(--text-muted)]">
            Dodaj nadchodzące zaliczenia, żeby wspierać się w trakcie sesji.
          </p>
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          {sortedExams.map((exam) => {
            const countdown = getExamCountdown(exam.date, todayKey);
            const isHeavy = exam.stressLevel === 'Ciężkie / Sesja';

            return (
              <article
                key={exam.id}
                className={`flex flex-col justify-between rounded-2xl border p-4 transition-all ${
                  exam.passed
                    ? 'border-emerald-500/30 bg-emerald-500/8 opacity-75'
                    : isHeavy
                      ? 'border-rose-500/35 bg-[var(--bg-surface)]'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-surface)]'
                }`}
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {/* Countdown pill */}
                      {exam.passed ? (
                        <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/40 bg-emerald-500/20 px-2 py-0.5 text-[11px] font-semibold text-emerald-300">
                          <Check className="h-3 w-3" />
                          Zdane!
                        </span>
                      ) : (
                        <span
                          className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                            countdown.tone === 'urgent'
                              ? 'bg-rose-500/20 text-rose-200 border border-rose-500/40'
                              : countdown.tone === 'soon'
                                ? 'bg-amber-500/20 text-amber-200 border border-amber-500/40'
                                : 'bg-[var(--bg-elevated)] text-[var(--text-secondary)] border border-[var(--border-subtle)]'
                          }`}
                        >
                          {countdown.label}
                        </span>
                      )}

                      <span
                        className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium ${getStressPillClass(
                          exam.stressLevel
                        )}`}
                      >
                        {isHeavy && <Flame className="h-3 w-3" />}
                        {exam.stressLevel}
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() => void onDeleteExam(exam.id)}
                      aria-label={`Usuń zaliczenie ${exam.subject}`}
                      className="rounded-lg p-1 text-[var(--text-muted)] hover:bg-red-500/15 hover:text-red-400"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  <h4
                    className={`mt-2.5 text-sm font-semibold ${
                      exam.passed
                        ? 'text-[var(--text-muted)] line-through'
                        : 'text-[var(--text-primary)]'
                    }`}
                  >
                    {exam.subject}
                  </h4>
                  <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                    {exam.examType} · {exam.ownerName} ·{' '}
                    <span className="font-mono">{formatPolishDateKey(exam.date)}</span>
                  </p>

                  {exam.notes && (
                    <p className="mt-2 text-xs leading-relaxed text-[var(--text-muted)]">
                      {exam.notes}
                    </p>
                  )}
                </div>

                <div className="mt-3.5 flex items-center justify-end border-t border-[var(--border-subtle)] pt-3">
                  <button
                    type="button"
                    onClick={() => void onTogglePassed(exam.id)}
                    className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold transition-colors ${
                      exam.passed
                        ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                        : 'border-[var(--border-strong)] bg-[var(--bg-elevated)] text-[var(--text-primary)] hover:border-emerald-400/50 hover:text-emerald-300'
                    }`}
                  >
                    <Check className="h-3.5 w-3.5" />
                    {exam.passed ? 'Oznaczono jako zdane' : 'Zdane!'}
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}

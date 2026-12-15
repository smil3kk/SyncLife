import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Calendar,
  Check,
  CheckSquare,
  ChefHat,
  Command,
  CornerDownLeft,
  KeyRound,
  Pencil,
  Receipt,
  ShoppingBag,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';
import { useAiKey } from '../../context/AiKeyContext';
import { useToast } from '../../context/ToastContext';
import {
  GEMINI_MODEL,
  isMissingApiKeyError,
  parsePolishCommandWithGemini,
} from '../../services/aiService';
import {
  COMMAND_PALETTE_EXAMPLES,
  sanitizeCommandActionForFirestore,
  type CommandActionType,
  type ParsedCommandAction,
} from '../../utils/aiCommandHelpers';
import { ALL_EXPENSE_FORM_CATEGORIES } from '../../utils/financeHelpers';
import { SHOPPING_CATEGORIES, SHOPPING_UNITS } from '../../utils/shoppingHelpers';
import { formatPln } from '../../utils/householdLogic';
import { getTodayLocalDateKey } from '../../utils/petCareHelpers';
import { formatPolishCount, PL_NOUNS } from '../../utils/polishPlurals';
import type {
  ExpenseCategory,
  ShoppingCategory,
  ShoppingUnit,
  TodoScope,
} from '../../types/synclife';
import { AiContentSkeleton } from '../common/ViewSkeleton';

interface CommandPaletteModalProps {
  open: boolean;
  onClose: () => void;
  onCommitActions: (actions: ParsedCommandAction[]) => Promise<number>;
  initialPrompt?: string;
  onOpenMealPlanner?: () => void;
}

const ACTION_BADGE_META: Record<
  CommandActionType,
  {
    label: string;
    icon: typeof Receipt;
    badgeClass: string;
  }
> = {
  expense: {
    label: 'Wydatek',
    icon: Receipt,
    badgeClass: 'border-rose-400/30 bg-rose-500/12 text-rose-300',
  },
  shopping: {
    label: 'Zakupy',
    icon: ShoppingBag,
    badgeClass: 'border-emerald-400/30 bg-emerald-500/12 text-emerald-300',
  },
  task: {
    label: 'Zadanie',
    icon: CheckSquare,
    badgeClass: 'border-amber-400/30 bg-amber-500/12 text-amber-200',
  },
};

const EXPENSE_CATEGORY_OPTIONS: ExpenseCategory[] = [
  ...ALL_EXPENSE_FORM_CATEGORIES,
  'Rachunki',
];

export function CommandPaletteModal({
  open,
  onClose,
  onCommitActions,
  initialPrompt = '',
  onOpenMealPlanner,
}: CommandPaletteModalProps) {
  const { hasApiKey, openApiKeyModal } = useAiKey();
  const toast = useToast();

  const inputRef = useRef<HTMLInputElement | null>(null);
  const [query, setQuery] = useState(initialPrompt);
  const [parsing, setParsing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [summary, setSummary] = useState<string | null>(null);
  const [actions, setActions] = useState<ParsedCommandAction[]>([]);
  const [editingId, setEditingId] = useState<string | null>(null);

  const selectedCount = actions.filter((a) => a.selected).length;

  useEffect(() => {
    if (!open) return;
    if (initialPrompt) {
      setQuery(initialPrompt);
    }
    const timer = window.setTimeout(() => {
      inputRef.current?.focus();
    }, 60);
    return () => window.clearTimeout(timer);
  }, [open, initialPrompt]);

  const resetPreview = () => {
    setActions([]);
    setSummary(null);
    setError(null);
    setEditingId(null);
  };

  const runParse = useCallback(
    async (rawText: string) => {
      const clean = rawText.trim();
      if (!clean) {
        setError('Wpisz polecenie po polsku lub wybierz przykład poniżej.');
        return;
      }

      if (!hasApiKey) {
        openApiKeyModal({
          reason:
            'Dodaj swój klucz Gemini API (AQ. lub AIza), aby używać polskiego paska poleceń AI.',
          onKeySaved: () => {
            void runParse(clean);
          },
        });
        return;
      }

      setParsing(true);
      setError(null);
      setEditingId(null);

      try {
        const todayKey = getTodayLocalDateKey();
        const result = await parsePolishCommandWithGemini(clean, todayKey);
        setSummary(result.summary);
        setActions(result.actions);
        if (result.actions.length === 0) {
          setError(
            'Nie udało się wykryć konkretnego wydatku, zakupu ani zadania. Doprecyzuj zdanie (np. kwotę lub produkt).'
          );
        }
      } catch (err) {
        if (isMissingApiKeyError(err)) {
          openApiKeyModal({
            reason:
              'Dodaj swój klucz Gemini API (AQ. lub AIza), aby uruchomić parser poleceń AI.',
            onKeySaved: () => {
              void runParse(clean);
            },
          });
          return;
        }
        setError(
          err instanceof Error
            ? err.message
            : 'Nie udało się przeanalizować polecenia przez Gemini AI.'
        );
      } finally {
        setParsing(false);
      }
    },
    [hasApiKey, openApiKeyModal]
  );

  const handleConfirmSave = useCallback(async () => {
    if (saving || parsing) return;
    const todayKey = getTodayLocalDateKey();
    const validSelected = actions
      .filter((a) => a.selected)
      .map((a) => sanitizeCommandActionForFirestore(a, todayKey))
      .filter((a): a is ParsedCommandAction => a !== null);

    if (validSelected.length === 0) {
      setError('Zaznacz przynajmniej jedną poprawną akcję przed zapisaniem.');
      return;
    }

    setSaving(true);
    setError(null);
    try {
      const committed = await onCommitActions(validSelected);
      if (committed > 0) {
        setQuery('');
        resetPreview();
        onClose();
      }
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Nie udało się zapisać akcji w SyncLife.';
      setError(msg);
      toast.error(msg);
    } finally {
      setSaving(false);
    }
  }, [actions, onClose, onCommitActions, parsing, saving, toast]);

  // Keyboard shortcuts: Escape closes, Enter confirms when preview is ready
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
        return;
      }

      if (e.key === 'Enter' && actions.length > 0 && !parsing && !saving) {
        const target = e.target as HTMLElement | null;
        const isMetaEnter = e.metaKey || e.ctrlKey;
        const isInputFocused =
          target &&
          (target.tagName === 'INPUT' ||
            target.tagName === 'SELECT' ||
            target.tagName === 'TEXTAREA');

        if (isMetaEnter) {
          e.preventDefault();
          void handleConfirmSave();
        } else if (!isInputFocused && editingId === null) {
          e.preventDefault();
          void handleConfirmSave();
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose, actions.length, parsing, saving, editingId, handleConfirmSave]);

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (actions.length > 0 && editingId === null && query.trim() && !parsing) {
      // If query hasn't been parsed yet, parse; if actions exist and user presses Enter in input, re-parse updated query
      void runParse(query);
      return;
    }
    void runParse(query);
  };

  const handleExampleClick = (prompt: string) => {
    setQuery(prompt);
    void runParse(prompt);
  };

  const toggleActionSelected = (id: string) => {
    setActions((prev) =>
      prev.map((a) => (a.id === id ? { ...a, selected: !a.selected } : a))
    );
  };

  const removeAction = (id: string) => {
    setActions((prev) => prev.filter((a) => a.id !== id));
    if (editingId === id) setEditingId(null);
  };

  const updateAction = (
    id: string,
    updater: (action: ParsedCommandAction) => ParsedCommandAction
  ) => {
    setActions((prev) => prev.map((a) => (a.id === id ? updater(a) : a)));
  };

  return (
    <AnimatePresence>
      {open && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="command-palette-title"
          className="fixed inset-0 z-50 flex items-end justify-center sm:items-start sm:pt-[10vh] sm:px-4"
        >
          {/* Backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            onClick={onClose}
            className="fixed inset-0 bg-black/75 backdrop-blur-sm"
          />

          {/* Glassmorphic Obsidian Command Palette Panel */}
          <motion.div
            initial={{ opacity: 0, y: 18, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 14, scale: 0.98 }}
            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            className="obsidian-modal relative z-10 flex max-h-[88vh] w-full max-w-2xl flex-col overflow-hidden rounded-t-3xl sm:rounded-3xl"
          >
            {/* Header */}
            <div className="flex items-center justify-between gap-3 border-b border-[var(--border-subtle)] px-5 py-3.5">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent)]">
                  <Sparkles className="h-4 w-4" strokeWidth={1.75} />
                </span>
                <div className="min-w-0">
                  <h2
                    id="command-palette-title"
                    className="truncate text-sm font-semibold text-[var(--text-primary)]"
                  >
                    Polecenie AI · SyncLife
                  </h2>
                  <p className="truncate text-[11px] text-[var(--text-muted)]">
                    Wpisz po polsku wydatek, zakupy lub przypomnienie · {GEMINI_MODEL}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <span className="hidden sm:inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-white/[0.04] px-2 py-1 font-mono text-[10px] text-[var(--text-muted)]">
                  <Command className="h-2.5 w-2.5" strokeWidth={1.75} />K
                </span>
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Zamknij pasek poleceń AI"
                  className="flex h-11 w-11 sm:h-9 sm:w-9 items-center justify-center rounded-xl text-[var(--text-secondary)] transition-colors hover:bg-white/[0.06] hover:text-[var(--text-primary)]"
                >
                  <X className="h-5 w-5" strokeWidth={1.75} />
                </button>
              </div>
            </div>

            {/* Body */}
            <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4 pb-[calc(1.25rem+env(safe-area-inset-bottom))]">
              {/* Graceful No-Key Obsidian Callout */}
              {!hasApiKey ? (
                <div className="rounded-2xl border border-[var(--accent-border)] bg-[var(--bg-card)]/90 p-5 space-y-4">
                  <div className="flex items-start gap-3">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--accent-soft)] text-[var(--accent)]">
                      <KeyRound className="h-5 w-5" strokeWidth={1.75} />
                    </span>
                    <div className="min-w-0">
                      <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                        Skonfiguruj własny klucz Gemini API (BYOK)
                      </h3>
                      <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">
                        Pasek poleceń AI wykorzystuje model{' '}
                        <code className="rounded bg-white/[0.06] px-1.5 py-0.5 font-mono text-[11px] text-[var(--text-primary)]">
                          {GEMINI_MODEL}
                        </code>{' '}
                        z Twoim prywatnym kluczem (<code className="font-mono">AQ.</code> lub{' '}
                        <code className="font-mono">AIza</code>) zapisywanym wyłącznie lokalnie w Twojej przeglądarce.
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/70 p-3.5">
                    <p className="text-xs text-[var(--text-secondary)]">
                      Dodaj klucz raz — natychmiast odblokujesz polecenia AI i podsumowanie dnia.
                    </p>
                    <button
                      type="button"
                      onClick={() =>
                        openApiKeyModal({
                          reason:
                            'Wklej swój klucz Gemini API (AQ. lub AIza), aby uruchomić polski pasek poleceń AI.',
                        })
                      }
                      className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[var(--accent-solid)] px-4 py-2 text-xs font-semibold text-[var(--accent-solid-text)] transition-opacity hover:opacity-90"
                    >
                      <KeyRound className="h-4 w-4" strokeWidth={1.75} />
                      <span>Dodaj klucz Gemini API</span>
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  {/* Natural Polish Command Input */}
                  <form onSubmit={handleFormSubmit} className="space-y-2.5">
                    <div className="flex flex-col gap-2 sm:flex-row">
                      <div className="relative flex-1">
                        <label htmlFor="command-palette-input" className="sr-only">
                          Wpisz polecenie po polsku
                        </label>
                        <input
                          ref={inputRef}
                          id="command-palette-input"
                          type="text"
                          value={query}
                          onChange={(e) => {
                            setQuery(e.target.value);
                            if (error) setError(null);
                          }}
                          placeholder="np. Kupiłem mleko i chleb za 24,50 zł w Biedronce..."
                          disabled={parsing || saving}
                          className="min-h-[48px] w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-canvas)]/90 px-4 py-2.5 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] focus:outline-none focus:ring-2 focus:ring-[var(--ring-focus)] disabled:opacity-60"
                        />
                      </div>

                      <button
                        type="submit"
                        disabled={parsing || saving || !query.trim()}
                        className="inline-flex min-h-[48px] shrink-0 items-center justify-center gap-2 rounded-xl bg-[var(--accent-solid)] px-5 py-2.5 text-sm font-semibold text-[var(--accent-solid-text)] transition-opacity hover:opacity-90 disabled:opacity-45"
                      >
                        <Sparkles className="h-4 w-4" strokeWidth={1.75} />
                        <span>{parsing ? 'Analizuję...' : 'Rozpoznaj AI'}</span>
                      </button>
                    </div>
                  </form>

                  {/* Error Banner */}
                  {error && (
                    <div
                      role="alert"
                      className="flex items-start gap-2.5 rounded-2xl border border-rose-500/30 bg-rose-500/10 p-3.5 text-xs leading-relaxed text-rose-200"
                    >
                      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" strokeWidth={1.75} />
                      <span>{error}</span>
                    </div>
                  )}

                  {/* Obsidian Skeleton Loader during AI parsing */}
                  {parsing && (
                    <AiContentSkeleton label="Gemini analizuje polskie polecenie i buduje akcje dla SyncLife..." />
                  )}

                  {/* Empty State: 1-Click Polish Judge Chips */}
                  {!parsing && actions.length === 0 && (
                    <div className="space-y-2.5 pt-1">
                      {onOpenMealPlanner && (
                        <button
                          type="button"
                          onClick={() => {
                            onClose();
                            onOpenMealPlanner();
                          }}
                          className="group flex min-h-[54px] w-full items-center justify-between gap-3 rounded-2xl border border-indigo-400/30 bg-indigo-500/[0.08] px-3.5 py-2.5 text-left transition-colors hover:border-indigo-400/50 hover:bg-indigo-500/[0.14]"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-indigo-400/30 bg-indigo-500/15 text-indigo-300">
                              <ChefHat className="h-4 w-4" strokeWidth={1.75} />
                            </span>
                            <div className="min-w-0">
                              <p className="text-xs font-semibold text-[#F4F4F5]">
                                AI Planer Posiłków
                              </p>
                              <p className="truncate text-[11px] text-[#A1A1AA]">
                                Ułóż obiady na 2–5 dni i dodaj brakujące składniki na listę zakupów
                              </p>
                            </div>
                          </div>
                          <span className="shrink-0 rounded-lg border border-indigo-400/25 bg-indigo-500/15 px-2.5 py-1 text-[11px] font-semibold text-indigo-200">
                            Otwórz
                          </span>
                        </button>
                      )}

                      <p className="text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
                        Wypróbuj jednym kliknięciem
                      </p>
                      <div className="grid gap-2 sm:grid-cols-2">
                        {COMMAND_PALETTE_EXAMPLES.map((ex) => {
                          const meta = ACTION_BADGE_META[ex.kind];
                          const Icon = meta.icon;
                          return (
                            <button
                              key={ex.prompt}
                              type="button"
                              onClick={() => handleExampleClick(ex.prompt)}
                              className="group flex min-h-[58px] items-start gap-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)]/85 p-3 text-left transition-colors hover:border-[var(--accent-border)] hover:bg-[var(--bg-elevated)]"
                            >
                              <span
                                className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border ${meta.badgeClass}`}
                              >
                                <Icon className="h-4 w-4" strokeWidth={1.75} />
                              </span>
                              <div className="min-w-0">
                                <p className="text-[11px] font-semibold text-[var(--text-secondary)] group-hover:text-[var(--text-primary)]">
                                  {ex.label}
                                </p>
                                <p className="mt-0.5 text-xs leading-snug text-[var(--text-primary)]">
                                  „{ex.prompt}”
                                </p>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* Transparent Structured Preview Cards (Editable before Firestore write) */}
                  {!parsing && actions.length > 0 && (
                    <div className="space-y-3">
                      {summary && (
                        <div className="flex items-center justify-between gap-2 rounded-xl border border-[var(--accent-border)]/70 bg-[var(--accent-soft)] px-3.5 py-2.5 text-xs text-[var(--text-primary)]">
                          <span className="flex items-center gap-2 min-w-0">
                            <Sparkles className="h-4 w-4 shrink-0 text-[var(--accent)]" strokeWidth={1.75} />
                            <span className="truncate font-medium">{summary}</span>
                          </span>
                          <button
                            type="button"
                            onClick={resetPreview}
                            className="shrink-0 text-[11px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                          >
                            Wyczyść
                          </button>
                        </div>
                      )}

                      <ul className="space-y-2.5">
                        <AnimatePresence initial={false}>
                          {actions.map((action) => {
                            const meta = ACTION_BADGE_META[action.type];
                            const Icon = meta.icon;
                            const isEditing = editingId === action.id;

                            return (
                              <motion.li
                                key={action.id}
                                initial={{ opacity: 0, y: 6 }}
                                animate={{ opacity: 1, y: 0 }}
                                exit={{ opacity: 0, scale: 0.98 }}
                                transition={{ duration: 0.16 }}
                                className={`rounded-2xl border p-3.5 transition-colors ${
                                  action.selected
                                    ? 'border-[var(--border-strong)] bg-[var(--bg-card)]'
                                    : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)]/50 opacity-60'
                                }`}
                              >
                                <div className="flex items-start justify-between gap-2.5">
                                  <div className="flex items-start gap-2.5 min-w-0 flex-1">
                                    <button
                                      type="button"
                                      onClick={() => toggleActionSelected(action.id)}
                                      aria-pressed={action.selected}
                                      aria-label="Zaznacz akcję do zapisu"
                                      className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-lg border transition-colors ${
                                        action.selected
                                          ? 'border-[var(--accent)] bg-[var(--accent)] text-[#09090B]'
                                          : 'border-[var(--border-strong)] bg-[var(--bg-canvas)] text-transparent'
                                      }`}
                                    >
                                      <Check className="h-3.5 w-3.5" strokeWidth={2} />
                                    </button>

                                    <div className="min-w-0 flex-1">
                                      <div className="flex flex-wrap items-center gap-1.5">
                                        <span
                                          className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[10px] font-semibold ${meta.badgeClass}`}
                                        >
                                          <Icon className="h-3 w-3" strokeWidth={1.75} />
                                          {meta.label}
                                        </span>

                                        {action.type === 'expense' && (
                                          <>
                                            <span className="rounded-md bg-white/[0.05] px-2 py-0.5 text-[10px] font-medium text-[var(--text-secondary)]">
                                              {action.category}
                                            </span>
                                            <span className="inline-flex items-center gap-1 rounded-md bg-white/[0.05] px-2 py-0.5 font-mono text-[10px] text-[var(--text-secondary)] tabular-nums">
                                              <Calendar className="h-2.5 w-2.5" strokeWidth={1.75} />
                                              {action.date}
                                            </span>
                                          </>
                                        )}

                                        {action.type === 'shopping' && (
                                          <>
                                            <span className="rounded-md bg-white/[0.05] px-2 py-0.5 text-[10px] font-medium text-[var(--text-secondary)]">
                                              {action.category}
                                            </span>
                                            <span className="rounded-md bg-white/[0.05] px-2 py-0.5 font-mono text-[10px] text-[var(--text-secondary)] tabular-nums">
                                              {action.quantity}
                                            </span>
                                            {action.storeHint && (
                                              <span className="rounded-md bg-white/[0.05] px-2 py-0.5 text-[10px] text-[var(--text-muted)]">
                                                {action.storeHint}
                                              </span>
                                            )}
                                          </>
                                        )}

                                        {action.type === 'task' && (
                                          <>
                                            <span className="rounded-md bg-white/[0.05] px-2 py-0.5 text-[10px] font-medium text-[var(--text-secondary)]">
                                              {action.scope === 'private'
                                                ? 'Prywatne'
                                                : 'Wspólne'}
                                            </span>
                                            {action.dueDate && (
                                              <span className="inline-flex items-center gap-1 rounded-md bg-amber-500/15 px-2 py-0.5 font-mono text-[10px] font-medium text-amber-200 tabular-nums">
                                                <Calendar className="h-2.5 w-2.5" strokeWidth={1.75} />
                                                {action.dueDate}
                                              </span>
                                            )}
                                          </>
                                        )}
                                      </div>

                                      <div className="mt-1.5 flex items-baseline justify-between gap-3">
                                        <p className="truncate text-sm font-semibold text-[var(--text-primary)]">
                                          {action.type === 'shopping'
                                            ? action.name
                                            : action.title}
                                        </p>
                                        {action.type === 'expense' && (
                                          <span className="shrink-0 font-mono text-sm font-bold text-rose-300 tabular-nums">
                                            {formatPln(action.amount)}
                                          </span>
                                        )}
                                      </div>
                                    </div>
                                  </div>

                                  <div className="flex shrink-0 items-center gap-1">
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setEditingId((prev) =>
                                          prev === action.id ? null : action.id
                                        )
                                      }
                                      aria-label="Edytuj akcję"
                                      className={`flex h-9 w-9 items-center justify-center rounded-lg transition-colors ${
                                        isEditing
                                          ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                                          : 'text-[var(--text-muted)] hover:bg-white/[0.06] hover:text-[var(--text-primary)]'
                                      }`}
                                    >
                                      <Pencil className="h-3.5 w-3.5" strokeWidth={1.75} />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => removeAction(action.id)}
                                      aria-label="Usuń akcję"
                                      className="flex h-9 w-9 items-center justify-center rounded-lg text-[var(--text-muted)] transition-colors hover:bg-rose-500/12 hover:text-rose-400"
                                    >
                                      <Trash2 className="h-3.5 w-3.5" strokeWidth={1.75} />
                                    </button>
                                  </div>
                                </div>

                                {/* Inline Editor Panel */}
                                {isEditing && (
                                  <div className="mt-3 grid gap-2.5 border-t border-[var(--border-subtle)] pt-3 sm:grid-cols-12">
                                    {action.type === 'expense' && (
                                      <>
                                        <input
                                          type="text"
                                          value={action.title}
                                          onChange={(e) =>
                                            updateAction(action.id, (cur) =>
                                              cur.type === 'expense'
                                                ? { ...cur, title: e.target.value }
                                                : cur
                                            )
                                          }
                                          placeholder="Opis wydatku"
                                          className="min-h-[40px] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 text-xs text-[var(--text-primary)] sm:col-span-5"
                                        />
                                        <input
                                          type="number"
                                          step="0.01"
                                          min="0.01"
                                          value={action.amount}
                                          onChange={(e) =>
                                            updateAction(action.id, (cur) =>
                                              cur.type === 'expense'
                                                ? {
                                                    ...cur,
                                                    amount: Number(e.target.value) || 0,
                                                  }
                                                : cur
                                            )
                                          }
                                          placeholder="Kwota (zł)"
                                          className="min-h-[40px] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 font-mono text-xs text-[var(--text-primary)] tabular-nums sm:col-span-2"
                                        />
                                        <select
                                          value={action.category}
                                          onChange={(e) =>
                                            updateAction(action.id, (cur) =>
                                              cur.type === 'expense'
                                                ? {
                                                    ...cur,
                                                    category: e.target.value as ExpenseCategory,
                                                  }
                                                : cur
                                            )
                                          }
                                          className="min-h-[40px] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 text-xs text-[var(--text-primary)] sm:col-span-3"
                                        >
                                          {EXPENSE_CATEGORY_OPTIONS.map((cat) => (
                                            <option key={cat} value={cat}>
                                              {cat}
                                            </option>
                                          ))}
                                        </select>
                                        <input
                                          type="date"
                                          value={action.date}
                                          onChange={(e) =>
                                            updateAction(action.id, (cur) =>
                                              cur.type === 'expense'
                                                ? { ...cur, date: e.target.value }
                                                : cur
                                            )
                                          }
                                          className="min-h-[40px] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 font-mono text-xs text-[var(--text-primary)] tabular-nums sm:col-span-2"
                                        />
                                      </>
                                    )}

                                    {action.type === 'shopping' && (
                                      <>
                                        <input
                                          type="text"
                                          value={action.name}
                                          onChange={(e) =>
                                            updateAction(action.id, (cur) =>
                                              cur.type === 'shopping'
                                                ? { ...cur, name: e.target.value }
                                                : cur
                                            )
                                          }
                                          placeholder="Nazwa produktu"
                                          className="min-h-[40px] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 text-xs text-[var(--text-primary)] sm:col-span-5"
                                        />
                                        <input
                                          type="number"
                                          step="0.5"
                                          min="0.1"
                                          value={action.quantityValue}
                                          onChange={(e) =>
                                            updateAction(action.id, (cur) => {
                                              if (cur.type !== 'shopping') return cur;
                                              const nextQty = Number(e.target.value) || 1;
                                              return {
                                                ...cur,
                                                quantityValue: nextQty,
                                                quantity: `${nextQty} ${cur.unit}`,
                                              };
                                            })
                                          }
                                          className="min-h-[40px] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 font-mono text-xs text-[var(--text-primary)] tabular-nums sm:col-span-2"
                                        />
                                        <select
                                          value={action.unit}
                                          onChange={(e) =>
                                            updateAction(action.id, (cur) => {
                                              if (cur.type !== 'shopping') return cur;
                                              const unit = e.target.value as ShoppingUnit;
                                              return {
                                                ...cur,
                                                unit,
                                                quantity: `${cur.quantityValue} ${unit}`,
                                              };
                                            })
                                          }
                                          className="min-h-[40px] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2 text-xs text-[var(--text-primary)] sm:col-span-2"
                                        >
                                          {SHOPPING_UNITS.map((u) => (
                                            <option key={u} value={u}>
                                              {u}
                                            </option>
                                          ))}
                                        </select>
                                        <select
                                          value={action.category}
                                          onChange={(e) =>
                                            updateAction(action.id, (cur) =>
                                              cur.type === 'shopping'
                                                ? {
                                                    ...cur,
                                                    category: e.target.value as ShoppingCategory,
                                                  }
                                                : cur
                                            )
                                          }
                                          className="min-h-[40px] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 text-xs text-[var(--text-primary)] sm:col-span-3"
                                        >
                                          {SHOPPING_CATEGORIES.map((cat) => (
                                            <option key={cat} value={cat}>
                                              {cat}
                                            </option>
                                          ))}
                                        </select>
                                      </>
                                    )}

                                    {action.type === 'task' && (
                                      <>
                                        <input
                                          type="text"
                                          value={action.title}
                                          onChange={(e) =>
                                            updateAction(action.id, (cur) =>
                                              cur.type === 'task'
                                                ? { ...cur, title: e.target.value }
                                                : cur
                                            )
                                          }
                                          placeholder="Treść zadania"
                                          className="min-h-[40px] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 text-xs text-[var(--text-primary)] sm:col-span-6"
                                        />
                                        <input
                                          type="date"
                                          value={action.dueDate ?? ''}
                                          onChange={(e) =>
                                            updateAction(action.id, (cur) =>
                                              cur.type === 'task'
                                                ? {
                                                    ...cur,
                                                    dueDate: e.target.value || null,
                                                  }
                                                : cur
                                            )
                                          }
                                          className="min-h-[40px] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 font-mono text-xs text-[var(--text-primary)] tabular-nums sm:col-span-3"
                                        />
                                        <select
                                          value={action.scope}
                                          onChange={(e) =>
                                            updateAction(action.id, (cur) =>
                                              cur.type === 'task'
                                                ? {
                                                    ...cur,
                                                    scope: e.target.value as TodoScope,
                                                  }
                                                : cur
                                            )
                                          }
                                          className="min-h-[40px] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 text-xs text-[var(--text-primary)] sm:col-span-3"
                                        >
                                          <option value="shared">Wspólne</option>
                                          <option value="private">Tylko moje</option>
                                        </select>
                                      </>
                                    )}
                                  </div>
                                )}
                              </motion.li>
                            );
                          })}
                        </AnimatePresence>
                      </ul>

                      {/* Sticky Confirmation Bar */}
                      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-subtle)] pt-3">
                        <p className="text-xs text-[var(--text-secondary)] tabular-nums">
                          Wybrano <strong className="text-[var(--text-primary)]">{formatPolishCount(selectedCount, PL_NOUNS.action)}</strong>{' '}
                          (z {actions.length}) · Enter aby zapisać
                        </p>

                        <button
                          type="button"
                          disabled={saving || selectedCount === 0}
                          onClick={() => void handleConfirmSave()}
                          className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl bg-[var(--accent-solid)] px-5 py-2.5 text-sm font-semibold text-[var(--accent-solid-text)] transition-opacity hover:opacity-90 disabled:opacity-45"
                        >
                          <Check className="h-4 w-4" strokeWidth={2} />
                          <span>
                            {saving ? 'Zapisywanie...' : 'Zapisz w SyncLife'}
                          </span>
                          <CornerDownLeft className="hidden h-3.5 w-3.5 opacity-80 sm:inline" strokeWidth={1.75} />
                        </button>
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}

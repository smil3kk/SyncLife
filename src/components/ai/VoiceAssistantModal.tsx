import React, { useEffect, useRef, useState } from 'react';
import {
  BookOpen,
  Calendar,
  Cat,
  Check,
  CheckSquare,
  Heart,
  KeyRound,
  Loader2,
  Mic,
  MicOff,
  Send,
  ShoppingBag,
  Sparkles,
  Square,
  Wallet,
  Wrench,
  X,
} from 'lucide-react';
import {
  isMissingApiKeyError,
  runSyncLifeAssistantWithGemini,
} from '../../services/aiService';
import { useAiKey } from '../../context/AiKeyContext';
import {
  PET_FIELD_LABELS,
  type AssistantParsedAction,
  type AssistantTurnResult,
  type HouseholdAiSnapshot,
} from '../../utils/aiAssistantHelpers';

// Lightweight browser SpeechRecognition type (covers Chrome/Edge/Safari webkitSpeechRecognition)
interface BrowserSpeechRecognitionEvent {
  resultIndex: number;
  results: ArrayLike<{
    isFinal: boolean;
    0: { transcript: string };
  }>;
}

interface BrowserSpeechRecognition {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((event: BrowserSpeechRecognitionEvent) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

interface VoiceAssistantModalProps {
  open: boolean;
  onClose: () => void;
  snapshot: HouseholdAiSnapshot;
  onExecuteActions: (actions: AssistantParsedAction[]) => Promise<number>;
}

const EXAMPLE_PROMPTS = [
  'Kup kurczaka i żwirek dla kota, wydałem 65 zł w Lidlu, jutro o 18 siłownia i nakarmiłem kota rano',
  'Kiedy mamy razem wolne?',
  'Ile zostało nam budżetu w tym tygodniu?',
  'Czy kot jadł dzisiaj?',
];

export function VoiceAssistantModal({
  open,
  onClose,
  snapshot,
  onExecuteActions,
}: VoiceAssistantModalProps) {
  const { hasApiKey, openApiKeyModal } = useAiKey();
  const [inputText, setInputText] = useState('');
  const [recording, setRecording] = useState(false);
  const [speechError, setSpeechError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<AssistantTurnResult | null>(null);
  const [editableActions, setEditableActions] = useState<AssistantParsedAction[]>([]);
  const [executing, setExecuting] = useState(false);
  const [executedCount, setExecutedCount] = useState<number | null>(null);

  const recognitionRef = useRef<BrowserSpeechRecognition | null>(null);

  const speechSupported =
    typeof window !== 'undefined' &&
    Boolean(
      (window as unknown as Record<string, unknown>).SpeechRecognition ||
        (window as unknown as Record<string, unknown>).webkitSpeechRecognition
    );

  // Stop speech recognition when modal closes
  useEffect(() => {
    if (!open && recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // Ignore stop errors
      }
      setRecording(false);
    }
  }, [open]);

  if (!open) return null;

  const stopRecording = () => {
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // Ignore stop errors
      }
    }
    setRecording(false);
  };

  const toggleRecording = () => {
    setSpeechError(null);
    if (recording) {
      stopRecording();
      return;
    }

    if (!speechSupported) {
      setSpeechError(
        'Twoja przeglądarka nie obsługuje rozpoznawania mowy — wpisz polecenie poniżej.'
      );
      return;
    }

    const win = window as unknown as Record<string, unknown>;
    const SpeechCtor = (win.SpeechRecognition || win.webkitSpeechRecognition) as
      | (new () => BrowserSpeechRecognition)
      | undefined;
    if (!SpeechCtor) return;

    const rec = new SpeechCtor();
    rec.lang = 'pl-PL';
    rec.continuous = false;
    rec.interimResults = true;

    rec.onresult = (event) => {
      let transcript = '';
      for (let i = 0; i < event.results.length; i += 1) {
        transcript += event.results[i][0]?.transcript ?? '';
      }
      setInputText(transcript.trim());
    };

    rec.onerror = (event) => {
      setRecording(false);
      if (event.error === 'not-allowed') {
        setSpeechError('Brak zgody na mikrofon — sprawdź uprawnienia przeglądarki.');
      } else if (event.error !== 'no-speech' && event.error !== 'aborted') {
        setSpeechError('Nie udało się rozpoznać mowy. Spróbuj ponownie.');
      }
    };

    rec.onend = () => {
      setRecording(false);
    };

    recognitionRef.current = rec;
    setRecording(true);
    try {
      rec.start();
    } catch {
      setRecording(false);
      setSpeechError('Nie udało się uruchomić mikrofonu.');
    }
  };

  const handleAnalyze = async (promptOverride?: string) => {
    const text = (promptOverride ?? inputText).trim();
    if (!text) return;
    if (recording) stopRecording();

    setInputText(text);
    setLoading(true);
    setSpeechError(null);
    setExecutedCount(null);

    try {
      const turn = await runSyncLifeAssistantWithGemini(text, snapshot);
      setResult(turn);
      setEditableActions(turn.actions);
    } catch (err) {
      if (isMissingApiKeyError(err)) {
        setSpeechError(err.message);
        openApiKeyModal({
          reason:
            'Aby uruchomić Asystenta AI (głos i tekst), dodaj swój własny klucz Gemini API.',
          onKeySaved: () => {
            setSpeechError(null);
            void handleAnalyze(text);
          },
        });
      } else {
        setSpeechError(
          err instanceof Error
            ? err.message
            : 'Nie udało się przeanalizować polecenia.'
        );
      }
    } finally {
      setLoading(false);
    }
  };

  const toggleActionSelected = (id: string) => {
    setEditableActions((prev) =>
      prev.map((a) => (a.id === id ? { ...a, selected: !a.selected } : a))
    );
  };

  const updateActionField = (
    id: string,
    patch: Record<string, unknown>
  ) => {
    setEditableActions((prev) =>
      prev.map((a) =>
        a.id === id ? ({ ...a, ...patch } as AssistantParsedAction) : a
      )
    );
  };

  const selectedActions = editableActions.filter((a) => a.selected);

  const handleConfirmAll = async () => {
    if (selectedActions.length === 0) return;
    setExecuting(true);
    try {
      const done = await onExecuteActions(selectedActions);
      setExecutedCount(done);
      setEditableActions([]);
      setResult(null);
      setInputText('');
    } finally {
      setExecuting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Asystent AI — głos i tekst"
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-3 backdrop-blur-sm sm:items-center"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="obsidian-modal max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-t-3xl p-5 sm:rounded-2xl space-y-4"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="obsidian-icon-box flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-[var(--accent)]">
              <Sparkles className="h-5 w-5" strokeWidth={1.75} />
            </div>
            <div>
              <h2 className="text-base font-semibold tracking-tight text-[var(--text-primary)]">
                Asystent AI · Głos i Tekst
              </h2>
              <p className="text-xs text-[var(--text-secondary)]">
                Powiedz kilka rzeczy naraz albo zapytaj o mieszkanie, budżet, kota i plan.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Zamknij Asystenta AI"
            className="flex h-9 w-9 items-center justify-center rounded-xl text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
          >
            <X className="h-5 w-5" strokeWidth={1.75} />
          </button>
        </div>

        {!hasApiKey && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-amber-500/30 bg-amber-500/10 px-3.5 py-2.5 text-xs text-amber-200">
            <span>Dodaj własny klucz Gemini API, aby korzystać z Asystenta AI.</span>
            <button
              type="button"
              onClick={() =>
                openApiKeyModal({
                  reason:
                    'Aby uruchomić Asystenta AI (głos i tekst), dodaj swój klucz Gemini API.',
                })
              }
              className="inline-flex min-h-[32px] items-center gap-1 rounded-lg bg-amber-400/20 px-2.5 py-1 text-[11px] font-semibold text-amber-100 hover:bg-amber-400/30"
            >
              <KeyRound className="h-3.5 w-3.5" strokeWidth={1.75} />
              <span>Dodaj klucz API</span>
            </button>
          </div>
        )}

        {/* Voice Microphone + Text Input Bar */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void handleAnalyze();
          }}
          className="space-y-3"
        >
          <div className="flex items-stretch gap-2">
            <button
              type="button"
              onClick={toggleRecording}
              aria-label={recording ? 'Zatrzymaj nagrywanie' : 'Nagraj polecenie głosowe (pl-PL)'}
              className={`relative flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring-focus)] ${
                recording
                  ? 'border-rose-400/60 bg-rose-500 text-white'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:border-[var(--border-strong)] hover:bg-[var(--bg-elevated)]'
              }`}
            >
              {recording && (
                <span className="absolute inset-0 animate-ping rounded-xl bg-rose-500/35" />
              )}
              {recording ? (
                <MicOff className="relative z-10 h-5 w-5" strokeWidth={1.75} />
              ) : (
                <Mic className="relative z-10 h-5 w-5 text-[var(--accent)]" strokeWidth={1.75} />
              )}
            </button>

            <textarea
              rows={2}
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  void handleAnalyze();
                }
              }}
              placeholder={
                recording
                  ? 'Słucham po polsku (pl-PL)... mów naturalnie!'
                  : 'Np. Kup kurczaka i żwirek, wydałem 65 zł w Lidlu, jutro o 18 siłownia...'
              }
              className="flex-1 resize-none rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 py-2.5 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] focus:outline-none"
            />

            <button
              type="submit"
              disabled={loading || !inputText.trim()}
              aria-label="Wyślij do Asystenta AI"
              className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[var(--accent)] text-white transition-opacity hover:opacity-90 disabled:opacity-45"
            >
              {loading ? (
                <Loader2 className="h-5 w-5 animate-spin" />
              ) : (
                <Send className="h-5 w-5" />
              )}
            </button>
          </div>

          {recording && (
            <div className="flex items-center gap-2 rounded-xl border border-rose-500/35 bg-rose-500/12 px-3 py-2 text-xs font-medium text-rose-200">
              <span className="h-2 w-2 animate-pulse rounded-full bg-rose-400" />
              Nagrywanie (pl-PL)... Kliknij mikrofon, gdy skończysz, albo od razu wyślij.
            </div>
          )}

          {speechError && (
            <div className="rounded-xl border border-amber-500/35 bg-amber-500/12 px-3 py-2 text-xs text-amber-200">
              {speechError}
            </div>
          )}
        </form>

        {/* Quick example chips */}
        {!result && !loading && (
          <div className="space-y-2">
            <p className="text-[11px] font-medium text-[var(--text-muted)]">
              Wypróbuj gotowy przykład (1 klik):
            </p>
            <div className="flex flex-wrap gap-1.5">
              {EXAMPLE_PROMPTS.map((ex) => (
                <button
                  key={ex}
                  type="button"
                  onClick={() => void handleAnalyze(ex)}
                  className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1.5 text-left text-xs text-[var(--text-secondary)] transition-colors hover:border-[var(--accent)]/50 hover:text-[var(--text-primary)]"
                >
                  „{ex}”
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Success confirmation banner */}
        {executedCount !== null && (
          <div className="flex items-center gap-2.5 rounded-2xl border border-emerald-500/40 bg-emerald-500/15 p-3.5 text-xs font-semibold text-emerald-200">
            <Check className="h-4 w-4 shrink-0" />
            <span>
              Gotowe! Wykonano i zsynchronizowano {executedCount}{' '}
              {executedCount === 1
                ? 'akcję'
                : executedCount <= 4
                  ? 'akcje'
                  : 'akcji'}{' '}
              w SyncLife.
            </span>
          </div>
        )}

        {/* Q&A Reply Card or Multi-Action Preview Cards */}
        {result && (
          <div className="space-y-3">
            <div className="rounded-2xl border border-[var(--accent-border)] bg-[var(--accent-soft)] p-3.5">
              <div className="flex items-center justify-between gap-2 text-[11px] font-semibold text-[var(--accent)]">
                <span>
                  {result.mode === 'qa'
                    ? 'Odpowiedź Asystenta AI'
                    : 'Rozpoznane akcje do zatwierdzenia'}
                </span>
                <span className="opacity-75">
                  {result.source === 'gemini'
                    ? 'Gemini AI'
                    : hasApiKey
                      ? 'Tryb zapasowy'
                      : 'Tryb lokalny'}
                </span>
              </div>
              <p className="mt-1.5 text-sm leading-relaxed text-[var(--text-primary)]">
                {result.summary}
              </p>
            </div>

            {editableActions.length > 0 && (
              <div className="space-y-2.5">
                {editableActions.map((action) => (
                  <div
                    key={action.id}
                    className={`rounded-2xl border p-3 transition-opacity ${
                      action.selected
                        ? 'border-[var(--border-strong)] bg-[var(--bg-surface)]'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-surface)]/40 opacity-55'
                    }`}
                  >
                    <div className="flex items-start gap-2.5">
                      <button
                        type="button"
                        onClick={() => toggleActionSelected(action.id)}
                        aria-label="Zaznacz lub odznacz akcję"
                        className="mt-0.5 shrink-0 text-[var(--accent)]"
                      >
                        {action.selected ? (
                          <CheckSquare className="h-4 w-4" />
                        ) : (
                          <Square className="h-4 w-4 text-[var(--text-muted)]" />
                        )}
                      </button>

                      <div className="min-w-0 flex-1 space-y-2 text-xs">
                        {action.type === 'shopping_add' && (
                          <>
                            <div className="flex items-center gap-1.5 font-semibold text-emerald-300">
                              <ShoppingBag className="h-3.5 w-3.5" />
                              Lista zakupów · {action.category}
                              {action.isFood && (
                                <span className="rounded-full bg-emerald-500/15 px-1.5 py-0.5 text-[10px]">
                                  PulseForge
                                </span>
                              )}
                            </div>
                            <div className="grid grid-cols-3 gap-2">
                              <input
                                type="text"
                                value={action.name}
                                onChange={(e) =>
                                  updateActionField(action.id, { name: e.target.value })
                                }
                                className="col-span-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2.5 py-1.5 text-xs text-[var(--text-primary)]"
                              />
                              <input
                                type="text"
                                value={action.quantity}
                                onChange={(e) =>
                                  updateActionField(action.id, {
                                    quantity: e.target.value,
                                  })
                                }
                                className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2 py-1.5 text-xs text-[var(--text-primary)]"
                              />
                            </div>
                          </>
                        )}

                        {action.type === 'expense_add' && (
                          <>
                            <div className="flex items-center gap-1.5 font-semibold text-amber-300">
                              <Wallet className="h-3.5 w-3.5" />
                              Wydatek · {action.category}
                            </div>
                            <div className="grid grid-cols-3 gap-2">
                              <input
                                type="text"
                                value={action.title}
                                onChange={(e) =>
                                  updateActionField(action.id, { title: e.target.value })
                                }
                                className="col-span-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2.5 py-1.5 text-xs text-[var(--text-primary)]"
                              />
                              <input
                                type="number"
                                step="0.01"
                                min="0.01"
                                value={action.amount}
                                onChange={(e) =>
                                  updateActionField(action.id, {
                                    amount: Math.max(0, Number(e.target.value) || 0),
                                  })
                                }
                                className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2 py-1.5 font-mono text-xs text-[var(--text-primary)]"
                              />
                            </div>
                          </>
                        )}

                        {action.type === 'schedule_add' && (
                          <>
                            <div className="flex items-center gap-1.5 font-semibold text-sky-300">
                              <Calendar className="h-3.5 w-3.5" />
                              Kalendarz · {action.category}
                            </div>
                            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                              <input
                                type="text"
                                value={action.title}
                                onChange={(e) =>
                                  updateActionField(action.id, { title: e.target.value })
                                }
                                className="col-span-2 sm:col-span-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2.5 py-1.5 text-xs text-[var(--text-primary)]"
                              />
                              <input
                                type="date"
                                value={action.date}
                                onChange={(e) =>
                                  updateActionField(action.id, { date: e.target.value })
                                }
                                className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2 py-1.5 text-xs text-[var(--text-primary)]"
                              />
                              <input
                                type="time"
                                value={action.startTime}
                                onChange={(e) =>
                                  updateActionField(action.id, {
                                    startTime: e.target.value,
                                  })
                                }
                                className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2 py-1.5 text-xs text-[var(--text-primary)]"
                              />
                            </div>
                          </>
                        )}

                        {action.type === 'pet_update' && (
                          <div className="flex items-center gap-1.5 font-semibold text-purple-300">
                            <Cat className="h-3.5 w-3.5" />
                            Strefa Kota ({snapshot.catStatus.petName}): odhacz „
                            {PET_FIELD_LABELS[action.field]}”
                          </div>
                        )}

                        {action.type === 'chore_add' && (
                          <>
                            <div className="flex items-center gap-1.5 font-semibold text-teal-300">
                              <Wrench className="h-3.5 w-3.5" />
                              Sprzątanie · {action.room} (co {action.frequencyDays} dni)
                            </div>
                            <input
                              type="text"
                              value={action.title}
                              onChange={(e) =>
                                updateActionField(action.id, { title: e.target.value })
                              }
                              className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2.5 py-1.5 text-xs text-[var(--text-primary)]"
                            />
                          </>
                        )}

                        {action.type === 'exam_add' && (
                          <>
                            <div className="flex items-center gap-1.5 font-semibold text-rose-300">
                              <BookOpen className="h-3.5 w-3.5" />
                              Studia · {action.examType} ({action.stressLevel})
                            </div>
                            <div className="grid grid-cols-3 gap-2">
                              <input
                                type="text"
                                value={action.subject}
                                onChange={(e) =>
                                  updateActionField(action.id, {
                                    subject: e.target.value,
                                  })
                                }
                                className="col-span-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2.5 py-1.5 text-xs text-[var(--text-primary)]"
                              />
                              <input
                                type="date"
                                value={action.date}
                                onChange={(e) =>
                                  updateActionField(action.id, { date: e.target.value })
                                }
                                className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2 py-1.5 text-xs text-[var(--text-primary)]"
                              />
                            </div>
                          </>
                        )}

                        {action.type === 'wishlist_add' && (
                          <>
                            <div className="flex items-center gap-1.5 font-semibold text-pink-300">
                              <Heart className="h-3.5 w-3.5" />
                              Do Mieszkania (Wishlista) · {action.room}
                            </div>
                            <div className="grid grid-cols-3 gap-2">
                              <input
                                type="text"
                                value={action.name}
                                onChange={(e) =>
                                  updateActionField(action.id, { name: e.target.value })
                                }
                                className="col-span-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2.5 py-1.5 text-xs text-[var(--text-primary)]"
                              />
                              <input
                                type="number"
                                min="0"
                                value={action.estimatedPrice}
                                onChange={(e) =>
                                  updateActionField(action.id, {
                                    estimatedPrice: Math.max(
                                      0,
                                      Number(e.target.value) || 0
                                    ),
                                  })
                                }
                                className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2 py-1.5 font-mono text-xs text-[var(--text-primary)]"
                              />
                            </div>
                          </>
                        )}
                      </div>
                    </div>
                  </div>
                ))}

                <button
                  type="button"
                  disabled={executing || selectedActions.length === 0}
                  onClick={() => void handleConfirmAll()}
                  className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl bg-emerald-500 px-4 text-sm font-bold text-[#04130C] transition-opacity hover:bg-emerald-400 disabled:opacity-45"
                >
                  {executing ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Check className="h-4 w-4" strokeWidth={1.75} />
                  )}
                  <span>
                    {executing
                      ? 'Zapisywanie w SyncLife...'
                      : `Zatwierdź wszystko (${selectedActions.length})`}
                  </span>
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

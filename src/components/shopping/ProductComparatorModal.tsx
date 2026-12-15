import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  Check,
  ExternalLink,
  History,
  Loader2,
  Plus,
  Scale,
  Sparkles,
  Trash2,
  Trophy,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';
import type {
  ApartmentRoom,
  ComparedProductOption,
  ComparisonGroundedSource,
  ProductComparison,
} from '../../types/synclife';
import { formatPln } from '../../utils/householdLogic';
import { APARTMENT_ROOMS } from '../../utils/wishlistHelpers';
import {
  compareProductsWithGemini,
  isMissingApiKeyError,
} from '../../services/aiService';
import { useAiKey } from '../../context/AiKeyContext';
import type { NewWishlistItemPayload } from './ApartmentWishlistView';
import { AiContentSkeleton } from '../common/ViewSkeleton';

export interface SaveComparisonPayload {
  queryTitle: string;
  criteriaNote: string;
  room: ApartmentRoom;
  verdict: string;
  options: ComparedProductOption[];
  sources: ComparisonGroundedSource[];
}

interface ProductComparatorModalProps {
  open: boolean;
  onClose: () => void;
  comparisons: ProductComparison[];
  onSaveComparison: (payload: SaveComparisonPayload) => Promise<void>;
  onDeleteComparison: (id: string) => Promise<void>;
  onAddToWishlist: (payload: NewWishlistItemPayload) => void | Promise<void>;
}

export function ProductComparatorModal({
  open,
  onClose,
  comparisons,
  onSaveComparison,
  onDeleteComparison,
  onAddToWishlist,
}: ProductComparatorModalProps) {
  const { hasApiKey, openApiKeyModal } = useAiKey();
  const [option1, setOption1] = useState('');
  const [option2, setOption2] = useState('');
  const [showThird, setShowThird] = useState(false);
  const [option3, setOption3] = useState('');
  const [criteriaNote, setCriteriaNote] = useState('');
  const [targetRoom, setTargetRoom] = useState<ApartmentRoom>('AGD i Sprzątanie');

  const [comparing, setComparing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeResult, setActiveResult] = useState<{
    queryTitle: string;
    criteriaNote: string;
    room: ApartmentRoom;
    verdict: string;
    options: ComparedProductOption[];
    sources: ComparisonGroundedSource[];
  } | null>(null);
  const [addedTitle, setAddedTitle] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const handleCompareSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const inputs = [option1, option2, showThird ? option3 : '']
      .map((s) => s.trim())
      .filter(Boolean);

    if (inputs.length < 2) {
      setError('Wpisz co najmniej 2 produkty, linki lub modele do porównania.');
      return;
    }

    setError(null);
    setComparing(true);
    try {
      const result = await compareProductsWithGemini({
        inputs,
        criteriaNote,
      });

      const queryTitle = result.options
        .map((o) => o.title)
        .join(' vs ')
        .slice(0, 160);

      const fullPayload: SaveComparisonPayload = {
        queryTitle,
        criteriaNote: criteriaNote.trim(),
        room: targetRoom,
        verdict: result.verdict,
        options: result.options,
        sources: result.sources,
      };

      setActiveResult(fullPayload);
      await onSaveComparison(fullPayload);
    } catch (err) {
      if (isMissingApiKeyError(err)) {
        setError(err.message);
        openApiKeyModal({
          reason:
            'Aby uruchomić AI Porównywarkę produktów, dodaj swój własny klucz Gemini API.',
          onKeySaved: () => setError(null),
        });
      } else {
        setError(
          err instanceof Error
            ? err.message
            : 'Nie udało się przeprowadzić porównania AI.'
        );
      }
    } finally {
      setComparing(false);
    }
  };

  const handlePickOption = async (
    opt: ComparedProductOption,
    room: ApartmentRoom
  ) => {
    const links =
      opt.sourceUrl && /^https?:\/\//i.test(opt.sourceUrl)
        ? [
            {
              label: opt.storeLabel || 'Oferta AI',
              url: opt.sourceUrl,
              ...(opt.estimatedPricePln !== null
                ? { pricePln: opt.estimatedPricePln }
                : {}),
            },
          ]
        : [];

    const summaryNote =
      opt.pros.length > 0
        ? `Plusy (AI Porównywarka): ${opt.pros.slice(0, 3).join('; ')}.`
        : '';

    await onAddToWishlist({
      name: opt.title,
      room,
      estimatedPrice: opt.estimatedPricePln ?? 0,
      priority: opt.isWinner ? 'Pilne' : 'Średnie',
      status: 'Szukamy okazji',
      notes: summaryNote,
      links,
    });

    setAddedTitle(opt.title);
    window.setTimeout(() => {
      setAddedTitle((prev) => (prev === opt.title ? null : prev));
    }, 2800);
  };

  return (
    <AnimatePresence>
      {open && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="ai-comparator-title"
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 bg-black/75 backdrop-blur-sm"
          />

          <motion.div
            initial={{ opacity: 0, y: 28 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 20 }}
            transition={{ duration: 0.18 }}
            className="obsidian-modal relative z-10 flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-t-3xl sm:rounded-2xl"
          >
            {/* Header */}
            <div className="flex shrink-0 items-center justify-between border-b border-[var(--border-subtle)] px-5 py-4">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="obsidian-icon-box flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-[var(--accent)]">
                  <Scale className="h-4 w-4" strokeWidth={1.75} />
                </div>
                <div className="min-w-0">
                  <h2
                    id="ai-comparator-title"
                    className="truncate text-base font-semibold tracking-tight text-[var(--text-primary)]"
                  >
                    AI Porównywarka
                  </h2>
                  <p className="truncate text-xs text-[var(--text-secondary)]">
                    Weryfikuje realne polskie ceny, parametry i opinie z Google Search
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Zamknij porównywarkę"
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
              >
                <X className="h-5 w-5" strokeWidth={1.75} />
              </button>
            </div>

            {/* Body */}
            <div className="flex-1 overflow-y-auto px-5 py-4 space-y-5 safe-bottom">
              {addedTitle && (
                <div
                  role="status"
                  className="flex items-center gap-2 rounded-2xl border border-emerald-500/30 bg-emerald-500/12 px-3.5 py-2.5 text-xs font-medium text-emerald-200"
                >
                  <Check className="h-4 w-4 shrink-0 text-emerald-400" />
                  <span>Dodano „{addedTitle}” do listy Do Mieszkania!</span>
                </div>
              )}

              {!hasApiKey && (
                <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border border-amber-500/30 bg-amber-500/10 p-3.5 text-xs text-amber-200">
                  <div className="flex items-start gap-2.5 min-w-0">
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
                    <span>
                      Dodaj swój klucz Gemini API, aby uruchamiać nowe porównania. Zapisana historia porównań działa poniżej.
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      openApiKeyModal({
                        reason:
                          'Dodaj swój klucz Gemini API, aby uruchomić AI Porównywarkę produktów.',
                        onKeySaved: () => setError(null),
                      })
                    }
                    className="inline-flex min-h-[32px] shrink-0 items-center gap-1 rounded-lg bg-amber-400/20 px-2.5 py-1 text-[11px] font-semibold text-amber-100 hover:bg-amber-400/30"
                  >
                    <span>Dodaj klucz API</span>
                  </button>
                </div>
              )}

              {/* Comparison Input Form */}
              <form
                onSubmit={(e) => void handleCompareSubmit(e)}
                className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/70 p-4 space-y-3"
              >
                <div className="grid gap-2.5 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="cmp-opt-1"
                      className="mb-1 block text-xs text-[var(--text-secondary)]"
                    >
                      Produkt 1 (nazwa, model lub link)
                    </label>
                    <input
                      id="cmp-opt-1"
                      type="text"
                      value={option1}
                      onChange={(e) => setOption1(e.target.value)}
                      placeholder="np. Dreame R10 lub link z Allegro"
                      className="min-h-[42px] w-full min-w-0 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 py-2 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="cmp-opt-2"
                      className="mb-1 block text-xs text-[var(--text-secondary)]"
                    >
                      Produkt 2 (nazwa, model lub link)
                    </label>
                    <input
                      id="cmp-opt-2"
                      type="text"
                      value={option2}
                      onChange={(e) => setOption2(e.target.value)}
                      placeholder="np. Xiaomi Vacuum G10 Plus"
                      className="min-h-[42px] w-full min-w-0 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 py-2 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] focus:outline-none"
                    />
                  </div>
                </div>

                {showThird ? (
                  <div>
                    <div className="mb-1 flex items-center justify-between">
                      <label
                        htmlFor="cmp-opt-3"
                        className="text-xs text-[var(--text-secondary)]"
                      >
                        Produkt 3 (opcjonalnie)
                      </label>
                      <button
                        type="button"
                        onClick={() => {
                          setShowThird(false);
                          setOption3('');
                        }}
                        className="text-[11px] text-[var(--text-muted)] hover:text-rose-400"
                      >
                        Usuń 3. opcję
                      </button>
                    </div>
                    <input
                      id="cmp-opt-3"
                      type="text"
                      value={option3}
                      onChange={(e) => setOption3(e.target.value)}
                      placeholder="np. Bosch Unlimited 7"
                      className="min-h-[42px] w-full min-w-0 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 py-2 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] focus:outline-none"
                    />
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setShowThird(true)}
                    className="inline-flex items-center gap-1 text-xs font-medium text-[var(--accent)] hover:underline"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>Dodaj 3. produkt do porównania</span>
                  </button>
                )}

                <div className="grid gap-2.5 sm:grid-cols-12">
                  <div className="sm:col-span-8">
                    <label
                      htmlFor="cmp-criteria"
                      className="mb-1 block text-xs text-[var(--text-secondary)]"
                    >
                      Na czym nam zależy? (opcjonalnie)
                    </label>
                    <input
                      id="cmp-criteria"
                      type="text"
                      value={criteriaNote}
                      onChange={(e) => setCriteriaNote(e.target.value)}
                      placeholder="np. Cichy, dobry stosunek ceny do jakości, końcówka do sierści"
                      maxLength={240}
                      className="min-h-[42px] w-full min-w-0 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 py-2 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] focus:outline-none"
                    />
                  </div>
                  <div className="sm:col-span-4">
                    <label
                      htmlFor="cmp-room"
                      className="mb-1 block text-xs text-[var(--text-secondary)]"
                    >
                      Docelowa strefa
                    </label>
                    <select
                      id="cmp-room"
                      value={targetRoom}
                      onChange={(e) =>
                        setTargetRoom(e.target.value as ApartmentRoom)
                      }
                      className="min-h-[42px] w-full min-w-0 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2.5 py-2 text-sm text-[var(--text-primary)]"
                    >
                      {APARTMENT_ROOMS.map((room) => (
                        <option key={room} value={room}>
                          {room}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {error && (
                  <p role="alert" className="text-xs text-rose-400">
                    {error}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={comparing}
                  className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-[var(--accent-solid)] px-4 py-2.5 text-sm font-semibold text-[var(--accent-solid-text)] transition-opacity hover:opacity-90 disabled:opacity-50"
                >
                  {comparing ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      <span>Porównywanie cen i opinii w Google Search...</span>
                    </>
                  ) : (
                    <>
                      <Sparkles className="h-4 w-4" />
                      <span>Porównaj produkty z AI</span>
                    </>
                  )}
                </button>
              </form>

              {/* Active Comparison Side-by-Side Result */}
              {comparing && (
                <AiContentSkeleton label="Porównywanie cen, parametrów i opinii..." />
              )}

              {activeResult && (
                <section className="space-y-3.5">
                  <div className="rounded-2xl border border-[var(--accent-border)] bg-[var(--accent-soft)] p-4">
                    <div className="flex items-center gap-2 text-xs font-semibold text-[var(--accent)]">
                      <Trophy className="h-4 w-4" />
                      <span>Werdykt AI (budżet studencki)</span>
                    </div>
                    <p className="mt-1.5 text-sm leading-relaxed text-[var(--text-primary)]">
                      {activeResult.verdict}
                    </p>
                  </div>

                  <div
                    className={`grid gap-3 ${
                      activeResult.options.length === 3
                        ? 'md:grid-cols-3'
                        : 'md:grid-cols-2'
                    }`}
                  >
                    {activeResult.options.map((opt, idx) => (
                      <article
                        key={`${opt.title}-${idx}`}
                        className={`flex flex-col justify-between rounded-2xl border p-4 ${
                          opt.isWinner
                            ? 'border-[var(--accent-border)] bg-[var(--bg-elevated)]/85'
                            : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)]/70'
                        }`}
                      >
                        <div className="space-y-3">
                          <div>
                            {opt.isWinner && (
                              <span className="mb-1.5 inline-flex items-center gap-1 rounded-md bg-[var(--accent)] px-2 py-0.5 text-[10px] font-bold text-[#0A0A0C]">
                                <Trophy className="h-3 w-3" />
                                Wybór AI
                              </span>
                            )}
                            <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                              {opt.title}
                            </h3>
                            <p className="mt-1 font-mono text-base font-bold text-[var(--accent)] tabular-nums">
                              {opt.estimatedPricePln !== null
                                ? formatPln(opt.estimatedPricePln)
                                : 'Sprawdź cenę'}
                            </p>
                            {opt.storeLabel && (
                              <p className="text-[11px] text-[var(--text-secondary)]">
                                {opt.storeLabel}
                              </p>
                            )}
                          </div>

                          <div className="space-y-1.5">
                            <p className="text-[11px] font-semibold uppercase tracking-wider text-emerald-400">
                              Główne plusy
                            </p>
                            <ul className="space-y-1 text-xs text-[var(--text-primary)]">
                              {opt.pros.map((pro, pIdx) => (
                                <li key={pIdx} className="flex items-start gap-1.5">
                                  <span className="text-emerald-400">+</span>
                                  <span>{pro}</span>
                                </li>
                              ))}
                            </ul>
                          </div>

                          <div className="space-y-1.5">
                            <p className="text-[11px] font-semibold uppercase tracking-wider text-rose-300">
                              Główne minusy
                            </p>
                            <ul className="space-y-1 text-xs text-[var(--text-secondary)]">
                              {opt.cons.map((con, cIdx) => (
                                <li key={cIdx} className="flex items-start gap-1.5">
                                  <span className="text-rose-400">–</span>
                                  <span>{con}</span>
                                </li>
                              ))}
                            </ul>
                          </div>
                        </div>

                        <div className="mt-4 space-y-2 border-t border-[var(--border-subtle)] pt-3">
                          {opt.sourceUrl && (
                            <a
                              href={opt.sourceUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-xs font-medium text-[var(--accent)] hover:underline"
                            >
                              <span>Zobacz ofertę</span>
                              <ExternalLink className="h-3 w-3" />
                            </a>
                          )}

                          <button
                            type="button"
                            onClick={() =>
                              void handlePickOption(opt, activeResult.room)
                            }
                            className="flex min-h-[42px] w-full items-center justify-center gap-1.5 rounded-xl bg-[var(--accent-solid)] px-3 py-2 text-xs font-semibold text-[var(--accent-solid-text)] transition-opacity hover:opacity-90"
                          >
                            <Plus className="h-3.5 w-3.5" />
                            <span>Wybierz i wrzuć do Wishlisty</span>
                          </button>
                        </div>
                      </article>
                    ))}
                  </div>
                </section>
              )}

              {/* Saved Shared Household Comparisons History */}
              {comparisons.length > 0 && (
                <section className="space-y-2.5 border-t border-[var(--border-subtle)] pt-4">
                  <div className="flex items-center gap-2 text-xs font-semibold text-[var(--text-secondary)]">
                    <History className="h-3.5 w-3.5 text-[var(--accent)]" />
                    <span>Ostatnie porównania w gospodarstwie ({comparisons.length})</span>
                  </div>

                  <div className="space-y-2">
                    {comparisons.map((saved) => (
                      <div
                        key={saved.id}
                        className="flex items-center justify-between gap-2 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/60 p-3"
                      >
                        <button
                          type="button"
                          onClick={() =>
                            setActiveResult({
                              queryTitle: saved.queryTitle,
                              criteriaNote: saved.criteriaNote,
                              room: saved.room,
                              verdict: saved.verdict,
                              options: saved.options,
                              sources: saved.sources,
                            })
                          }
                          className="min-w-0 flex-1 text-left"
                        >
                          <p className="truncate text-sm font-medium text-[var(--text-primary)]">
                            {saved.queryTitle}
                          </p>
                          <p className="mt-0.5 truncate text-[11px] text-[var(--text-muted)]">
                            {saved.room} · {saved.createdByName} · {saved.createdAt}
                          </p>
                        </button>
                        <button
                          type="button"
                          onClick={() => void onDeleteComparison(saved.id)}
                          aria-label={`Usuń porównanie ${saved.queryTitle}`}
                          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-rose-500/10 hover:text-rose-400"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                </section>
              )}
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}

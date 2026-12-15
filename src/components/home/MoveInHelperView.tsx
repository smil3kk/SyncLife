import React, { useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Camera,
  Check,
  Clock,
  Image as ImageIcon,
  Loader2,
  Plus,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Trash2,
  Wand2,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';
import type {
  ApartmentRoom,
  MoveInChecklistItem,
  MoveInIssueEntry,
} from '../../types/synclife';
import type { NewWishlistItemPayload } from '../shopping/ApartmentWishlistView';
import type { AddMoveInEntryPayload } from '../../services/syncLifeFirestore';
import { APARTMENT_ROOMS } from '../../utils/wishlistHelpers';
import { formatPln } from '../../utils/householdLogic';
import {
  buildMoveInWishlistPayload,
  calculateMoveInProgress,
  type InteriorArrangementIdea,
  type InteriorSuggestedProduct,
} from '../../utils/moveInHelpers';
import {
  compressImageForVision,
  generateInteriorIdeasWithGemini,
  isMissingApiKeyError,
  type CompressedImagePayload,
} from '../../services/aiService';
import { useAiKey } from '../../context/AiKeyContext';

type MoveInSubTab = 'interior-ai' | 'deposit';

interface MoveInHelperViewProps {
  moveInChecklist: MoveInChecklistItem[];
  onUpdateMoveInChecklist: (
    checklist: MoveInChecklistItem[]
  ) => void | Promise<void>;
  moveInEntries: MoveInIssueEntry[];
  onAddMoveInEntry: (payload: AddMoveInEntryPayload) => void | Promise<void>;
  onDeleteMoveInEntry: (entryId: string) => void | Promise<void>;
  onUploadMoveInPhoto: (file: File) => Promise<string>;
  onAddWishlistItem: (payload: NewWishlistItemPayload) => void | Promise<void>;
  onNavigateWishlist?: () => void;
}

export function MoveInHelperView({
  moveInChecklist,
  onUpdateMoveInChecklist,
  moveInEntries,
  onAddMoveInEntry,
  onDeleteMoveInEntry,
  onUploadMoveInPhoto,
  onAddWishlistItem,
  onNavigateWishlist,
}: MoveInHelperViewProps) {
  const { hasApiKey, openApiKeyModal } = useAiKey();
  const [subTab, setSubTab] = useState<MoveInSubTab>('interior-ai');

  // --- Sub-tab 1: "AI Pomysł na kąt" state ---
  const interiorFileRef = useRef<HTMLInputElement | null>(null);
  const [interiorPhoto, setInteriorPhoto] =
    useState<CompressedImagePayload | null>(null);
  const [interiorRoom, setInteriorRoom] = useState<ApartmentRoom>('Salon');
  const [dimensionsInput, setDimensionsInput] = useState('');
  const [maxBudgetInput, setMaxBudgetInput] = useState('');
  const [generatingIdeas, setGeneratingIdeas] = useState(false);
  const [interiorError, setInteriorError] = useState<string | null>(null);
  const [ideas, setIdeas] = useState<InteriorArrangementIdea[] | null>(null);
  const [addedWishlistItemIds, setAddedWishlistItemIds] = useState<
    Record<string, boolean>
  >({});

  // --- Sub-tab 2: "Odbiór i Kaucja" state ---
  const [newCheckItem, setNewCheckItem] = useState('');
  const issueFileRef = useRef<HTMLInputElement | null>(null);
  const [issueRoom, setIssueRoom] = useState<ApartmentRoom>('Salon');
  const [issueDesc, setIssueDesc] = useState('');
  const [issuePhotoFile, setIssuePhotoFile] = useState<File | null>(null);
  const [issuePhotoPreview, setIssuePhotoPreview] = useState<string | null>(null);
  const [issuePhotoSizeKb, setIssuePhotoSizeKb] = useState<number | null>(null);
  const [savingIssue, setSavingIssue] = useState(false);
  const [issueError, setIssueError] = useState<string | null>(null);
  const [issueSavedToast, setIssueSavedToast] = useState<string | null>(null);
  const [lightboxEntry, setLightboxEntry] = useState<MoveInIssueEntry | null>(
    null
  );

  const checklistProgress = useMemo(
    () => calculateMoveInProgress(moveInChecklist),
    [moveInChecklist]
  );

  // --- Sub-tab 1 Handlers ---
  const handleInteriorPhotoSelect = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setInteriorError(null);
    try {
      const compressed = await compressImageForVision(file, 1280, 0.8);
      setInteriorPhoto(compressed);
      setIdeas(null);
    } catch (err) {
      setInteriorError(
        err instanceof Error ? err.message : 'Nie udało się wczytać zdjęcia.'
      );
    } finally {
      e.target.value = '';
    }
  };

  const handleGenerateInteriorIdeas = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!interiorPhoto) {
      setInteriorError(
        'Najpierw zrób lub wybierz zdjęcie pustego kąta, ściany albo pokoju.'
      );
      return;
    }

    const parsedBudget = maxBudgetInput.trim()
      ? Number(maxBudgetInput.replace(',', '.'))
      : null;
    if (parsedBudget !== null && (Number.isNaN(parsedBudget) || parsedBudget <= 0)) {
      setInteriorError('Podaj poprawny maksymalny budżet w zł lub zostaw pole puste.');
      return;
    }

    setInteriorError(null);
    setGeneratingIdeas(true);
    try {
      const res = await generateInteriorIdeasWithGemini({
        imageBase64: interiorPhoto.base64Data,
        mimeType: interiorPhoto.mimeType,
        room: interiorRoom,
        dimensions: dimensionsInput,
        maxBudgetPln: parsedBudget,
      });
      setIdeas(res);
    } catch (err) {
      if (isMissingApiKeyError(err)) {
        setInteriorError(err.message);
        openApiKeyModal({
          reason:
            'Aby uruchomić „AI Pomysł na kąt”, dodaj swój własny klucz Gemini API.',
          onKeySaved: () => setInteriorError(null),
        });
      } else {
        setInteriorError(
          err instanceof Error
            ? err.message
            : 'Nie udało się wygenerować pomysłów aranżacji AI.'
        );
      }
    } finally {
      setGeneratingIdeas(false);
    }
  };

  const handleAddInteriorProductToWishlist = async (
    item: InteriorSuggestedProduct
  ) => {
    const payload = buildMoveInWishlistPayload(item, interiorRoom);
    await onAddWishlistItem(payload);
    setAddedWishlistItemIds((prev) => ({ ...prev, [item.id]: true }));
  };

  // --- Sub-tab 2 Handlers ---
  const handleToggleChecklistItem = (id: string) => {
    const next = moveInChecklist.map((item) =>
      item.id === id ? { ...item, done: !item.done } : item
    );
    void onUpdateMoveInChecklist(next);
  };

  const handleAddChecklistItem = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newCheckItem.trim();
    if (!trimmed) return;
    const next: MoveInChecklistItem[] = [
      ...moveInChecklist,
      {
        id: `mi_${Date.now()}`,
        label: trimmed.slice(0, 160),
        done: false,
      },
    ];
    void onUpdateMoveInChecklist(next);
    setNewCheckItem('');
  };

  const handleRemoveChecklistItem = (id: string) => {
    void onUpdateMoveInChecklist(moveInChecklist.filter((item) => item.id !== id));
  };

  const handleIssuePhotoSelect = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setIssueError(null);
    try {
      const compressed = await compressImageForVision(file, 1440, 0.8);
      setIssuePhotoFile(file);
      setIssuePhotoPreview(compressed.previewDataUrl);
      setIssuePhotoSizeKb(compressed.sizeKb);
    } catch (err) {
      setIssueError(
        err instanceof Error ? err.message : 'Nie udało się przetworzyć zdjęcia.'
      );
    } finally {
      e.target.value = '';
    }
  };

  const handleSaveIssueEntry = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = issueDesc.trim();
    if (!trimmed) {
      setIssueError(
        'Opisz usterkę lub stan początkowy (np. Rysa na panelu przy balkonie – odbiór).'
      );
      return;
    }

    setIssueError(null);
    setSavingIssue(true);
    try {
      let photoUrl: string | null = null;
      if (issuePhotoFile) {
        photoUrl = await onUploadMoveInPhoto(issuePhotoFile);
      }

      await onAddMoveInEntry({
        room: issueRoom,
        description: trimmed,
        photoUrl,
      });

      setIssueDesc('');
      setIssuePhotoFile(null);
      setIssuePhotoPreview(null);
      setIssuePhotoSizeKb(null);
      setIssueSavedToast('Zapisano wpis dowodowy z datą i godziną!');
      window.setTimeout(() => setIssueSavedToast(null), 3200);
    } catch (err) {
      setIssueError(
        err instanceof Error ? err.message : 'Nie udało się zapisać wpisu.'
      );
    } finally {
      setSavingIssue(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Top 2-way Segmented Control */}
      <div
        role="tablist"
        aria-label="Sekcje Przeprowadzka i Wnętrze"
        className="grid grid-cols-2 gap-1 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-1"
      >
        {(
          [
            { id: 'interior-ai', label: 'AI Pomysł na kąt' },
            { id: 'deposit', label: 'Odbiór i Kaucja' },
          ] as { id: MoveInSubTab; label: string }[]
        ).map((tab) => {
          const active = subTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setSubTab(tab.id)}
              className={`min-h-[42px] rounded-xl px-3 py-2 text-xs font-medium transition-colors sm:text-sm ${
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
      {/* SUB-TAB 1: AI POMYSŁ NA KĄT (PHOTO INTERIOR HELPER)               */}
      {/* ================================================================= */}
      {subTab === 'interior-ai' && (
        <div className="space-y-5">
          <form
            onSubmit={(e) => void handleGenerateInteriorIdeas(e)}
            className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4 sm:p-5 space-y-4"
          >
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--accent-soft)] text-[var(--accent)]">
                <Wand2 className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                  AI Pomysł na kąt (IKEA, Jysk, Allegro, Pepco, Action)
                </h3>
                <p className="mt-0.5 text-xs leading-relaxed text-[var(--text-secondary)]">
                  Zrób zdjęcie pustej ściany, biurka lub kąta w mieszkaniu 68 m² — Gemini Vision zaproponuje 3 gotowe studenckie aranżacje z cenami w zł.
                </p>
              </div>
            </div>

            {!hasApiKey && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-200">
                <div className="flex items-start gap-2 min-w-0">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
                  <span>
                    Dodaj swój klucz Gemini API, aby generować aranżacje wnętrza na podstawie zdjęcia.
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    openApiKeyModal({
                      reason:
                        'Dodaj swój klucz Gemini API, aby uruchomić „AI Pomysł na kąt”.',
                      onKeySaved: () => setInteriorError(null),
                    })
                  }
                  className="inline-flex min-h-[32px] shrink-0 items-center gap-1 rounded-lg bg-amber-400/20 px-2.5 py-1 text-[11px] font-semibold text-amber-100 hover:bg-amber-400/30"
                >
                  <span>Dodaj klucz API</span>
                </button>
              </div>
            )}

            {/* Photo Upload / Preview Area */}
            <div>
              <input
                ref={interiorFileRef}
                type="file"
                accept="image/*"
                onChange={(e) => void handleInteriorPhotoSelect(e)}
                className="hidden"
              />

              {!interiorPhoto ? (
                <button
                  type="button"
                  onClick={() => interiorFileRef.current?.click()}
                  className="flex min-h-[132px] w-full flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-[var(--border-strong)] bg-[var(--bg-canvas)]/70 p-5 text-center transition-colors hover:border-[var(--accent-border)]"
                >
                  <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[var(--accent-soft)] text-[var(--accent)]">
                    <Camera className="h-5 w-5" />
                  </span>
                  <span className="text-sm font-semibold text-[var(--text-primary)]">
                    Zrób zdjęcie lub wybierz z galerii
                  </span>
                  <span className="text-xs text-[var(--text-secondary)]">
                    Pusty kąt, ściana, biurko lub balkon (auto-kompresja JPG)
                  </span>
                </button>
              ) : (
                <div className="relative overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]">
                  <img
                    src={interiorPhoto.previewDataUrl}
                    alt="Wybrane zdjęcie wnętrza"
                    className="max-h-64 w-full object-cover"
                  />
                  <div className="flex items-center justify-between gap-2 border-t border-[var(--border-subtle)] bg-[var(--bg-card)]/90 px-3.5 py-2 text-xs">
                    <span className="text-[var(--text-secondary)]">
                      Zdjęcie gotowe ({interiorPhoto.sizeKb} KB)
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => interiorFileRef.current?.click()}
                        className="font-semibold text-[var(--accent)] hover:underline"
                      >
                        Zmień
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setInteriorPhoto(null);
                          setIdeas(null);
                        }}
                        className="text-rose-400 hover:underline"
                      >
                        Usuń
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Optional Inputs: Room, Dimensions, Max Budget */}
            <div className="grid gap-3 sm:grid-cols-3">
              <label className="space-y-1">
                <span className="block text-xs text-[var(--text-secondary)]">
                  Pomieszczenie
                </span>
                <select
                  value={interiorRoom}
                  onChange={(e) =>
                    setInteriorRoom(e.target.value as ApartmentRoom)
                  }
                  className="min-h-[42px] w-full min-w-0 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 text-sm text-[var(--text-primary)]"
                >
                  {APARTMENT_ROOMS.map((room) => (
                    <option key={room} value={room}>
                      {room}
                    </option>
                  ))}
                </select>
              </label>

              <label className="space-y-1">
                <span className="block text-xs text-[var(--text-secondary)]">
                  Wymiary (opcjonalnie)
                </span>
                <input
                  type="text"
                  maxLength={80}
                  value={dimensionsInput}
                  onChange={(e) => setDimensionsInput(e.target.value)}
                  placeholder="np. szerokość 170 cm"
                  className="min-h-[42px] w-full min-w-0 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
                />
              </label>

              <label className="space-y-1">
                <span className="block text-xs text-[var(--text-secondary)]">
                  Maks. budżet w zł (opcj.)
                </span>
                <input
                  type="text"
                  inputMode="decimal"
                  value={maxBudgetInput}
                  onChange={(e) => setMaxBudgetInput(e.target.value)}
                  placeholder="np. 600"
                  className="min-h-[42px] w-full min-w-0 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 font-mono text-sm text-[var(--text-primary)] placeholder:font-sans placeholder:text-[var(--text-muted)]"
                />
              </label>
            </div>

            {interiorError && (
              <p role="alert" className="text-xs text-rose-400">
                {interiorError}
              </p>
            )}

            <button
              type="submit"
              disabled={generatingIdeas || !interiorPhoto}
              className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-[var(--accent-solid)] px-4 py-2.5 text-sm font-semibold text-[var(--accent-solid-text)] transition-opacity hover:opacity-90 disabled:opacity-45"
            >
              {generatingIdeas ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Gemini Vision analizuje kadr i dobiera meble...</span>
                </>
              ) : (
                <>
                  <Sparkles className="h-4 w-4" />
                  <span>Zaproponuj 3 pomysły na kąt (AI)</span>
                </>
              )}
            </button>
          </form>

          {/* 3 AI Interior Arrangement Ideas */}
          {ideas && ideas.length > 0 && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                  3 propozycje aranżacji dla: {interiorRoom}
                </h3>
                {onNavigateWishlist && (
                  <button
                    type="button"
                    onClick={onNavigateWishlist}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--accent)] hover:underline"
                  >
                    <ShoppingBag className="h-3.5 w-3.5" />
                    <span>Zobacz Wishlistę Do Mieszkania</span>
                  </button>
                )}
              </div>

              <div className="space-y-4">
                {ideas.map((idea, idx) => (
                  <article
                    key={idea.id}
                    className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4 sm:p-5 space-y-3.5"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0">
                        <span className="text-[11px] font-semibold text-[var(--accent)]">
                          Pomysł #{idx + 1}
                        </span>
                        <h4 className="text-base font-semibold text-[var(--text-primary)]">
                          {idea.title}
                        </h4>
                      </div>
                      <span className="shrink-0 rounded-xl bg-[var(--accent-soft)] px-3 py-1 font-mono text-sm font-bold text-[var(--accent)] tabular-nums">
                        ~{formatPln(idea.totalEstimatedPln)}
                      </span>
                    </div>

                    <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
                      {idea.conceptSummary}
                    </p>

                    <ul className="space-y-2">
                      {idea.items.map((prod) => {
                        const isAdded = Boolean(addedWishlistItemIds[prod.id]);
                        return (
                          <li
                            key={prod.id}
                            className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/70 px-3 py-2.5"
                          >
                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="text-xs font-semibold text-[var(--text-primary)]">
                                  {prod.name}
                                </span>
                                <span className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-card)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--accent)]">
                                  {prod.storeHint}
                                </span>
                                <span className="font-mono text-xs font-semibold text-[var(--text-primary)] tabular-nums">
                                  ~{formatPln(prod.estimatedPricePln)}
                                </span>
                              </div>
                              {prod.dimensionsNote && (
                                <p className="mt-0.5 text-[11px] text-[var(--text-muted)]">
                                  {prod.dimensionsNote}
                                </p>
                              )}
                            </div>

                            <button
                              type="button"
                              disabled={isAdded}
                              onClick={() =>
                                void handleAddInteriorProductToWishlist(prod)
                              }
                              className={`inline-flex min-h-[34px] shrink-0 items-center gap-1 rounded-xl px-3 py-1 text-xs font-semibold transition-colors ${
                                isAdded
                                  ? 'border border-emerald-400/35 bg-emerald-500/15 text-emerald-200'
                                  : 'bg-[var(--accent-solid)] text-[var(--accent-solid-text)] hover:opacity-90'
                              }`}
                            >
                              {isAdded ? (
                                <>
                                  <Check className="h-3.5 w-3.5" />
                                  <span>Na Wishliście</span>
                                </>
                              ) : (
                                <>
                                  <Plus className="h-3.5 w-3.5" />
                                  <span>+ Na Wishlistę</span>
                                </>
                              )}
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  </article>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ================================================================= */}
      {/* SUB-TAB 2: ODBIÓR I KAUCJA (MOVE-IN PROTECTION)                   */}
      {/* ================================================================= */}
      {subTab === 'deposit' && (
        <div className="space-y-5">
          {/* Interactive Move-in Checklist synced to Firestore */}
          <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4 sm:p-5 space-y-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-300">
                  <ShieldCheck className="h-5 w-5" />
                </span>
                <div>
                  <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                    Checklista odbioru mieszkania ({checklistProgress.completed}/
                    {checklistProgress.total})
                  </h3>
                  <p className="text-xs text-[var(--text-secondary)]">
                    Ochrona kaucji i komplet formalności na start
                  </p>
                </div>
              </div>
              <span className="font-mono text-sm font-bold text-[var(--accent)] tabular-nums">
                {checklistProgress.percent}%
              </span>
            </div>

            <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--bg-canvas)]">
              <motion.div
                initial={{ width: 0 }}
                animate={{ width: `${checklistProgress.percent}%` }}
                className="h-full rounded-full bg-emerald-400"
              />
            </div>

            <ul className="divide-y divide-[var(--border-subtle)]">
              {moveInChecklist.map((item) => (
                <li key={item.id} className="flex items-center gap-2">
                  <button
                    type="button"
                    aria-pressed={item.done}
                    onClick={() => handleToggleChecklistItem(item.id)}
                    className="flex min-h-[48px] flex-1 items-center gap-3 py-2 text-left min-w-0"
                  >
                    <span
                      className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-lg border ${
                        item.done
                          ? 'border-emerald-400 bg-emerald-400 text-[#0A0A0C]'
                          : 'border-[var(--border-strong)] bg-[var(--bg-canvas)] text-transparent'
                      }`}
                    >
                      <Check className="h-3.5 w-3.5" strokeWidth={1.75} />
                    </span>
                    <span
                      className={`text-sm ${
                        item.done
                          ? 'text-[var(--text-muted)] line-through'
                          : 'text-[var(--text-primary)]'
                      }`}
                    >
                      {item.label}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleRemoveChecklistItem(item.id)}
                    aria-label={`Usuń punkt ${item.label}`}
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-rose-500/10 hover:text-rose-400"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </li>
              ))}
            </ul>

            <form onSubmit={handleAddChecklistItem} className="flex gap-2 pt-1">
              <input
                type="text"
                maxLength={160}
                value={newCheckItem}
                onChange={(e) => setNewCheckItem(e.target.value)}
                placeholder="Dopisz własny punkt odbioru (np. Zabezpieczenie balkonu siatką)..."
                className="min-h-[40px] min-w-0 flex-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-1.5 text-sm text-[var(--text-primary)] placeholder:text-xs placeholder:text-[var(--text-muted)]"
              />
              <button
                type="submit"
                disabled={!newCheckItem.trim()}
                className="inline-flex min-h-[40px] shrink-0 items-center gap-1 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-3 text-xs font-semibold text-[var(--text-primary)] disabled:opacity-40"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Dodaj</span>
              </button>
            </form>
          </section>

          {/* "Dziennik usterek i startowych liczników" */}
          <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4 sm:p-5 space-y-4">
            <div>
              <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                Dziennik usterek i startowych liczników
              </h3>
              <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                Zapisuj zdjęcia z datą i opisem — bezpieczny dowód stanu mieszkania przy zwrocie kaucji.
              </p>
            </div>

            {issueSavedToast && (
              <div
                role="status"
                className="flex items-center gap-2 rounded-xl border border-emerald-400/35 bg-emerald-500/15 px-3 py-2 text-xs font-semibold text-emerald-200"
              >
                <Check className="h-4 w-4 shrink-0 text-emerald-400" />
                <span>{issueSavedToast}</span>
              </div>
            )}

            <form
              onSubmit={(e) => void handleSaveIssueEntry(e)}
              className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/70 p-3.5 space-y-3"
            >
              <div className="grid gap-2.5 sm:grid-cols-12">
                <div className="sm:col-span-4">
                  <label
                    htmlFor="issue-room"
                    className="mb-1 block text-xs text-[var(--text-secondary)]"
                  >
                    Pomieszczenie
                  </label>
                  <select
                    id="issue-room"
                    value={issueRoom}
                    onChange={(e) =>
                      setIssueRoom(e.target.value as ApartmentRoom)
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

                <div className="sm:col-span-8">
                  <label
                    htmlFor="issue-desc"
                    className="mb-1 block text-xs text-[var(--text-secondary)]"
                  >
                    Opis usterki / stanu początkowego
                  </label>
                  <input
                    id="issue-desc"
                    type="text"
                    maxLength={400}
                    value={issueDesc}
                    onChange={(e) => {
                      setIssueDesc(e.target.value);
                      if (issueError) setIssueError(null);
                    }}
                    placeholder="np. Rysa na panelu przy balkonie – odbiór"
                    className="min-h-[42px] w-full min-w-0 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 py-2 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2.5">
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    ref={issueFileRef}
                    type="file"
                    accept="image/*"
                    onChange={(e) => void handleIssuePhotoSelect(e)}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => issueFileRef.current?.click()}
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-card)] px-3 py-1.5 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--accent-border)]"
                  >
                    <Camera className="h-4 w-4 text-[var(--accent)]" />
                    <span>
                      {issuePhotoPreview ? 'Zmień zdjęcie' : 'Dodaj zdjęcie dowodowe'}
                    </span>
                  </button>

                  {issuePhotoPreview && (
                    <div className="flex items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2 py-1">
                      <img
                        src={issuePhotoPreview}
                        alt="Podgląd zdjęcia usterki"
                        className="h-7 w-7 rounded-md object-cover"
                      />
                      <span className="text-[11px] text-[var(--text-secondary)]">
                        {issuePhotoSizeKb ? `${issuePhotoSizeKb} KB` : 'Gotowe'}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setIssuePhotoFile(null);
                          setIssuePhotoPreview(null);
                          setIssuePhotoSizeKb(null);
                        }}
                        aria-label="Usuń wybrane zdjęcie"
                        className="text-[var(--text-muted)] hover:text-rose-400"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  )}
                </div>

                <button
                  type="submit"
                  disabled={savingIssue}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[var(--accent-solid)] px-4 py-1.5 text-xs font-semibold text-[var(--accent-solid-text)] disabled:opacity-50"
                >
                  {savingIssue ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Plus className="h-3.5 w-3.5" />
                  )}
                  <span>{savingIssue ? 'Zapisywanie...' : 'Zapisz wpis'}</span>
                </button>
              </div>

              {issueError && (
                <p role="alert" className="text-xs text-rose-400">
                  {issueError}
                </p>
              )}
            </form>

            {/* Timestamped Evidence Entries List */}
            {moveInEntries.length === 0 ? (
              <p className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/50 p-5 text-center text-xs text-[var(--text-secondary)]">
                Brak wpisów w dzienniku usterek — dodaj pierwsze zdjęcia z odbioru mieszkania.
              </p>
            ) : (
              <div className="space-y-2.5">
                {moveInEntries.map((entry) => (
                  <article
                    key={entry.id}
                    className="flex items-start justify-between gap-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/70 p-3.5"
                  >
                    <div className="flex items-start gap-3 min-w-0">
                      {entry.photoUrl ? (
                        <button
                          type="button"
                          onClick={() => setLightboxEntry(entry)}
                          className="group relative h-14 w-14 shrink-0 overflow-hidden rounded-xl border border-[var(--border-strong)] bg-black/30"
                        >
                          <img
                            src={entry.photoUrl}
                            alt={`Dowód: ${entry.room}`}
                            className="h-full w-full object-cover transition-transform group-hover:scale-105"
                          />
                        </button>
                      ) : (
                        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-muted)]">
                          <ImageIcon className="h-4 w-4" />
                        </span>
                      )}

                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                          <span className="rounded-md bg-[var(--accent-soft)] px-2 py-0.5 font-semibold text-[var(--accent)]">
                            {entry.room}
                          </span>
                          <span className="inline-flex items-center gap-1 font-mono text-[var(--text-muted)] tabular-nums">
                            <Clock className="h-3 w-3" />
                            {entry.recordedAt}
                          </span>
                        </div>
                        <p className="mt-1 text-xs leading-relaxed text-[var(--text-primary)]">
                          {entry.description}
                        </p>
                        <p className="mt-1 text-[11px] text-[var(--text-muted)]">
                          Zapisał(a): {entry.recordedByName}
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => void onDeleteMoveInEntry(entry.id)}
                      aria-label="Usuń wpis z dziennika"
                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-rose-500/10 hover:text-rose-400"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </article>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* DEPOSIT EVIDENCE PHOTO LIGHTBOX */}
      <AnimatePresence>
        {lightboxEntry && lightboxEntry.photoUrl && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center p-4"
            role="dialog"
            aria-modal="true"
            aria-labelledby="movein-lightbox-title"
          >
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setLightboxEntry(null)}
              className="fixed inset-0 bg-black/85 backdrop-blur-md"
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="relative z-10 w-full max-w-xl overflow-hidden rounded-3xl border border-[var(--border-subtle)] bg-[var(--bg-card)] shadow-2xl"
            >
              <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-5 py-3.5">
                <div className="min-w-0">
                  <h3
                    id="movein-lightbox-title"
                    className="truncate text-sm font-semibold text-[var(--text-primary)]"
                  >
                    {lightboxEntry.room} · {lightboxEntry.recordedAt}
                  </h3>
                  <p className="truncate text-xs text-[var(--text-secondary)]">
                    {lightboxEntry.description}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setLightboxEntry(null)}
                  aria-label="Zamknij podgląd dowodu"
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
              <div className="p-4">
                <img
                  src={lightboxEntry.photoUrl}
                  alt={lightboxEntry.description}
                  className="max-h-[70vh] w-full rounded-2xl bg-black/40 object-contain"
                />
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}

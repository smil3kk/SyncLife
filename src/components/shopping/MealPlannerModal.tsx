import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Check,
  ChefHat,
  Clock,
  KeyRound,
  Loader2,
  RefreshCw,
  ShoppingBag,
  Sparkles,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';
import type { ShoppingCategory, ShoppingItem } from '../../types/synclife';
import type { AddShoppingOptions } from '../../pages/ShoppingPage';
import { useAiKey } from '../../context/AiKeyContext';
import { useToast } from '../../context/ToastContext';
import {
  GEMINI_MODEL,
  generateMealPlan,
  isMissingApiKeyError,
} from '../../services/aiService';
import { isFoodShoppingCategory } from '../../utils/pulseForgeMapper';
import {
  isIngredientAlreadyOnShoppingList,
  MEAL_PLAN_DAYS_OPTIONS,
  MEAL_PLAN_STYLE_OPTIONS,
  parseMealIngredientQuantity,
  readCachedMealPlan,
  writeCachedMealPlan,
  type MealPlanData,
  type MealPlanDays,
  type MealPlanStyle,
} from '../../utils/mealPlannerHelpers';
import { formatAnalyticsPln } from '../../utils/analyticsHelpers';
import { formatPolishCount, PL_NOUNS } from '../../utils/polishPlurals';

interface MealPlannerModalProps {
  open: boolean;
  onClose: () => void;
  shoppingItems: ShoppingItem[];
  onAddShoppingItem: (
    name: string,
    quantity: string,
    category: ShoppingCategory,
    options?: AddShoppingOptions
  ) => void | Promise<void>;
}

function MealPlanLoadingSkeleton({ days }: { days: number }) {
  return (
    <div
      className="space-y-4 py-1"
      role="status"
      aria-live="polite"
      aria-label="Układam plan posiłków dla Was"
    >
      <div className="flex items-center gap-2.5 rounded-xl border border-indigo-400/20 bg-indigo-500/[0.08] px-3.5 py-2.5">
        <Sparkles
          className="h-4 w-4 shrink-0 animate-pulse text-indigo-300"
          strokeWidth={1.75}
        />
        <span className="text-xs font-medium text-[#F4F4F5]">
          Układam plan posiłków dla Was...
        </span>
      </div>

      {/* Meal cards skeleton mirroring real layout */}
      <div className="space-y-2.5">
        {Array.from({ length: Math.min(days, 3) }, (_, idx) => (
          <div
            key={`meal-skel-${idx}`}
            className="rounded-2xl border border-white/[0.08] bg-[#14141A] p-4 space-y-2.5"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="obsidian-skeleton h-5 w-16 rounded-full" />
              <div className="flex items-center gap-2">
                <div className="obsidian-skeleton h-4 w-14 rounded-md" />
                <div className="obsidian-skeleton h-4 w-12 rounded-md" />
              </div>
            </div>
            <div className="obsidian-skeleton h-4 w-3/4 rounded-md" />
            <div className="obsidian-skeleton h-3 w-11/12 rounded-md" />
          </div>
        ))}
      </div>

      {/* Ingredients list skeleton */}
      <div className="rounded-2xl border border-white/[0.08] bg-[#14141A] p-4 space-y-2.5">
        <div className="obsidian-skeleton h-4 w-44 rounded-md" />
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {Array.from({ length: 4 }, (_, idx) => (
            <div
              key={`ing-skel-${idx}`}
              className="obsidian-skeleton h-10 w-full rounded-xl"
            />
          ))}
        </div>
      </div>
    </div>
  );
}

export function MealPlannerModal({
  open,
  onClose,
  shoppingItems,
  onAddShoppingItem,
}: MealPlannerModalProps) {
  const { hasApiKey, openApiKeyModal } = useAiKey();
  const toast = useToast();

  // Configurator state (zero-friction 1-tap chips)
  const [days, setDays] = useState<MealPlanDays>(3);
  const [style, setStyle] = useState<MealPlanStyle>('Szybkie (do 25 min)');
  const [note, setNote] = useState<string>('');

  // Active plan & view state (hydrated from localStorage `synclife_last_meal_plan`)
  const [plan, setPlan] = useState<MealPlanData | null>(() => readCachedMealPlan());
  const [showConfigurator, setShowConfigurator] = useState<boolean>(
    () => !readCachedMealPlan()
  );
  const [generating, setGenerating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Selected ingredient IDs for batch push to Firestore shopping list
  const [selectedIds, setSelectedIds] = useState<Record<string, boolean>>({});

  // Cross-check generated ingredients live against unchecked Firestore shopping items
  const duplicateIdSet = useMemo(() => {
    const set = new Set<string>();
    if (!plan) return set;
    for (const ing of plan.ingredients) {
      if (isIngredientAlreadyOnShoppingList(ing.name, shoppingItems)) {
        set.add(ing.id);
      }
    }
    return set;
  }, [plan, shoppingItems]);

  // Re-initialize default selections when a plan is loaded or modal opens
  useEffect(() => {
    if (!open) return;
    const cached = readCachedMealPlan();
    if (cached && !plan) {
      setPlan(cached);
      setDays(cached.days);
      setStyle(cached.style);
      setNote(cached.note);
      setShowConfigurator(false);
    }
  }, [open, plan]);

  useEffect(() => {
    if (!plan) {
      setSelectedIds({});
      return;
    }
    const next: Record<string, boolean> = {};
    for (const ing of plan.ingredients) {
      // Pre-uncheck items already on the shopping list to prevent accidental duplicates
      next[ing.id] = !isIngredientAlreadyOnShoppingList(ing.name, shoppingItems);
    }
    setSelectedIds(next);
    // Run only when a newly generated / cached plan identity changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [plan?.generatedAtIso]);

  // Close on Escape key
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !saving) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, saving, onClose]);

  const selectedIngredients = useMemo(() => {
    if (!plan) return [];
    return plan.ingredients.filter((ing) => Boolean(selectedIds[ing.id]));
  }, [plan, selectedIds]);

  const toggleIngredient = (id: string) => {
    setSelectedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const handleSelectMissingOnly = () => {
    if (!plan) return;
    const next: Record<string, boolean> = {};
    for (const ing of plan.ingredients) {
      next[ing.id] = !duplicateIdSet.has(ing.id);
    }
    setSelectedIds(next);
  };

  const handleClearSelection = () => {
    if (!plan) return;
    const next: Record<string, boolean> = {};
    for (const ing of plan.ingredients) {
      next[ing.id] = false;
    }
    setSelectedIds(next);
  };

  const handleGenerate = async () => {
    if (!hasApiKey) {
      openApiKeyModal({
        reason:
          'Dodaj swój klucz Gemini API (AQ. lub AIza), aby uruchomić AI Planer Posiłków.',
        onKeySaved: () => {
          void handleGenerate();
        },
      });
      return;
    }

    setGenerating(true);
    setError(null);
    setShowConfigurator(false);
    try {
      const freshPlan = await generateMealPlan({
        days,
        style,
        note,
        existingShoppingItems: shoppingItems,
      });
      writeCachedMealPlan(freshPlan);
      setPlan(freshPlan);
      toast.success('Wygenerowano plan posiłków i listę składników!');
    } catch (err) {
      if (isMissingApiKeyError(err)) {
        setShowConfigurator(true);
        openApiKeyModal({
          reason:
            'Dodaj swój klucz Gemini API (AQ. lub AIza), aby uruchomić AI Planer Posiłków.',
          onKeySaved: () => {
            void handleGenerate();
          },
        });
        return;
      }
      const msg =
        err instanceof Error
          ? err.message
          : 'Nie udało się wygenerować planu posiłków. Spróbuj ponownie.';
      setError(msg);
      toast.error(msg);
    } finally {
      setGenerating(false);
    }
  };

  const handleAddSelectedToList = async () => {
    if (selectedIngredients.length === 0 || saving) return;

    setSaving(true);
    let addedCount = 0;
    try {
      for (const ing of selectedIngredients) {
        const parsedQty = parseMealIngredientQuantity(ing.quantity);
        await onAddShoppingItem(ing.name, ing.quantity, ing.category, {
          quantityValue: parsedQty.quantityValue,
          unit: parsedQty.unit,
          isFood: isFoodShoppingCategory(ing.category),
          priority: 'Przy okazji',
          silentToast: true,
        });
        addedCount += 1;
      }

      toast.success(
        `Dodano ${formatPolishCount(addedCount, PL_NOUNS.ingredient)} do listy zakupów`
      );
      onClose();
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Nie udało się zapisać części składników na liście zakupów.';
      toast.error(msg);
    } finally {
      setSaving(false);
    }
  };

  const generatedTimeLabel = useMemo(() => {
    if (!plan?.generatedAtIso) return '';
    try {
      return new Date(plan.generatedAtIso).toLocaleDateString('pl-PL', {
        day: 'numeric',
        month: 'short',
        hour: '2-digit',
        minute: '2-digit',
      });
    } catch {
      return '';
    }
  }, [plan?.generatedAtIso]);

  return (
    <AnimatePresence>
      {open && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="meal-planner-modal-title"
        >
          {/* Backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            onClick={() => {
              if (!saving) onClose();
            }}
            className="fixed inset-0 bg-black/70 backdrop-blur-sm"
          />

          {/* Obsidian Glassmorphic Modal / Bottom Sheet */}
          <motion.div
            initial={{ opacity: 0, y: 20, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 16, scale: 0.98 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            className="relative z-10 flex max-h-[90dvh] w-full max-w-2xl flex-col overflow-hidden rounded-t-3xl border border-white/[0.1] bg-[#121217]/95 shadow-2xl shadow-black/60 backdrop-blur-xl sm:rounded-3xl"
            style={{
              boxShadow:
                'inset 0 1px 0 0 rgba(255, 255, 255, 0.08), 0 24px 64px rgba(0, 0, 0, 0.65)',
            }}
          >
            {/* Subtle top accent hairline */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-indigo-400/50 to-transparent"
            />

            {/* Header */}
            <div className="flex items-start justify-between gap-3 border-b border-white/[0.08] px-5 py-4">
              <div className="flex items-center gap-3 min-w-0">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-indigo-400/25 bg-indigo-500/12 text-indigo-300">
                  <ChefHat className="h-5 w-5" strokeWidth={1.75} />
                </span>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2
                      id="meal-planner-modal-title"
                      className="text-base font-semibold tracking-tight text-[#F4F4F5]"
                    >
                      AI Planer Posiłków
                    </h2>
                    <span className="rounded-full border border-white/[0.08] bg-white/[0.04] px-2 py-0.5 font-mono text-[10px] text-[#A1A1AA]">
                      {GEMINI_MODEL}
                    </span>
                  </div>
                  <p className="mt-0.5 text-xs text-[#71717A]">
                    Plan obiadów dla dwojga + zdeduplikowana lista składników
                  </p>
                </div>
              </div>

              <button
                type="button"
                disabled={saving}
                onClick={onClose}
                aria-label="Zamknij planer posiłków"
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-transparent text-[#A1A1AA] transition-colors hover:border-white/[0.1] hover:bg-[#1A1A22] hover:text-[#F4F4F5] disabled:opacity-50"
              >
                <X className="h-5 w-5" strokeWidth={1.75} />
              </button>
            </div>

            {/* Scrollable Body */}
            <div className="flex-1 overflow-y-auto px-5 py-4 space-y-5">
              {/* Graceful BYOK Missing API Key State */}
              {!hasApiKey ? (
                <div className="rounded-2xl border border-indigo-400/30 bg-[#0D0D12]/80 p-5 space-y-4">
                  <div className="flex items-start gap-3">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-indigo-500/15 text-indigo-300">
                      <KeyRound className="h-5 w-5" strokeWidth={1.75} />
                    </span>
                    <div className="min-w-0">
                      <h3 className="text-sm font-semibold text-[#F4F4F5]">
                        Wymagany prywatny klucz Gemini API (BYOK)
                      </h3>
                      <p className="mt-1 text-xs leading-relaxed text-[#A1A1AA]">
                        Dodaj swój klucz (<code className="font-mono text-[#F4F4F5]">AQ.</code> lub{' '}
                        <code className="font-mono text-[#F4F4F5]">AIza</code>), aby generować spersonalizowane plany posiłków i jednym kliknięciem wrzucać brakujące składniki na Waszą listę zakupów.
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <span className="text-[11px] text-[#71717A]">
                      Klucz zapisywany wyłącznie w localStorage przeglądarki.
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        openApiKeyModal({
                          reason:
                            'Dodaj swój klucz Gemini API (AQ. lub AIza), aby uruchomić AI Planer Posiłków.',
                        })
                      }
                      className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-indigo-500 px-4 py-2 text-xs font-semibold text-white transition-opacity hover:opacity-90"
                    >
                      <KeyRound className="h-4 w-4" strokeWidth={1.75} />
                      <span>Dodaj klucz API</span>
                    </button>
                  </div>
                </div>
              ) : generating ? (
                <MealPlanLoadingSkeleton days={days} />
              ) : showConfigurator || !plan ? (
                /* Zero-Friction 1-Tap Configurator */
                <div className="space-y-4">
                  {plan && (
                    <div className="flex items-center justify-between gap-2 rounded-xl border border-white/[0.08] bg-white/[0.03] px-3.5 py-2 text-xs">
                      <span className="text-[#A1A1AA]">
                        Masz zapisany poprzedni plan ({formatPolishCount(plan.days, PL_NOUNS.day)} · {plan.style}).
                      </span>
                      <button
                        type="button"
                        onClick={() => setShowConfigurator(false)}
                        className="shrink-0 font-semibold text-indigo-300 hover:underline"
                      >
                        Wróć do planu
                      </button>
                    </div>
                  )}

                  {/* Liczba dni */}
                  <div className="space-y-2">
                    <p className="text-xs font-semibold text-[#F4F4F5]">
                      Liczba dni
                    </p>
                    <div
                      className="grid grid-cols-3 gap-2"
                      role="radiogroup"
                      aria-label="Liczba dni planu posiłków"
                    >
                      {MEAL_PLAN_DAYS_OPTIONS.map((opt) => {
                        const active = days === opt;
                        return (
                          <button
                            key={opt}
                            type="button"
                            role="radio"
                            aria-checked={active}
                            onClick={() => setDays(opt)}
                            className={`min-h-[44px] rounded-xl border px-3 py-2 text-xs font-semibold tabular-nums transition-colors ${
                              active
                                ? 'border-indigo-400/45 bg-indigo-500/15 text-[#F4F4F5]'
                                : 'border-white/[0.08] bg-[#0D0D12]/70 text-[#A1A1AA] hover:border-white/[0.16] hover:text-[#F4F4F5]'
                            }`}
                          >
                            {formatPolishCount(opt, PL_NOUNS.day)}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Styl posiłków */}
                  <div className="space-y-2">
                    <p className="text-xs font-semibold text-[#F4F4F5]">
                      Styl kuchni
                    </p>
                    <div
                      className="flex flex-wrap gap-2"
                      role="radiogroup"
                      aria-label="Styl posiłków"
                    >
                      {MEAL_PLAN_STYLE_OPTIONS.map((opt) => {
                        const active = style === opt;
                        return (
                          <button
                            key={opt}
                            type="button"
                            role="radio"
                            aria-checked={active}
                            onClick={() => setStyle(opt)}
                            className={`min-h-[40px] rounded-xl border px-3.5 py-1.5 text-xs font-medium transition-colors ${
                              active
                                ? 'border-indigo-400/45 bg-indigo-500/15 text-[#F4F4F5]'
                                : 'border-white/[0.08] bg-[#0D0D12]/70 text-[#A1A1AA] hover:border-white/[0.16] hover:text-[#F4F4F5]'
                            }`}
                          >
                            {opt}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Opcjonalny dopisek */}
                  <div className="space-y-2">
                    <label
                      htmlFor="meal-planner-note-input"
                      className="block text-xs font-semibold text-[#F4F4F5]"
                    >
                      Opcjonalny dopisek{' '}
                      <span className="font-normal text-[#71717A]">(co już macie w domu lub na co macie ochotę)</span>
                    </label>
                    <input
                      id="meal-planner-note-input"
                      type="text"
                      maxLength={180}
                      value={note}
                      onChange={(e) => setNote(e.target.value)}
                      placeholder="np. Mamy już makaron i pierś z kurczaka"
                      className="min-h-[44px] w-full rounded-xl border border-white/[0.1] bg-[#0D0D12]/90 px-3.5 py-2 text-sm text-[#F4F4F5] placeholder:text-[#71717A] focus:border-indigo-400 focus:outline-none"
                    />
                  </div>

                  {error && (
                    <div
                      role="alert"
                      className="flex items-start gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-200"
                    >
                      <AlertCircle
                        className="mt-0.5 h-4 w-4 shrink-0 text-rose-400"
                        strokeWidth={1.75}
                      />
                      <span>{error}</span>
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={() => void handleGenerate()}
                    className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-[var(--accent-solid)] px-4 py-2.5 text-sm font-semibold text-[var(--accent-solid-text)] transition-opacity hover:opacity-90 active:scale-[0.99]"
                  >
                    <Sparkles className="h-4 w-4" strokeWidth={1.75} />
                    <span>
                      Wygeneruj plan na {formatPolishCount(days, PL_NOUNS.day)}
                    </span>
                  </button>
                </div>
              ) : (
                /* Generated Meal Cards + Smart Deduplicated Ingredients Checklist */
                <div className="space-y-5">
                  {/* Plan Summary Strip */}
                  <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border border-white/[0.08] bg-[#0D0D12]/75 px-4 py-3">
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className="font-semibold text-[#F4F4F5]">
                          {formatPolishCount(plan.days, PL_NOUNS.day)} · {plan.style}
                        </span>
                        <span className="rounded-full border border-emerald-400/25 bg-emerald-500/10 px-2 py-0.5 font-mono text-[11px] font-semibold text-emerald-300 tabular-nums">
                          Razem ~{formatAnalyticsPln(plan.totalEstimatedCostPln)}
                        </span>
                      </div>
                      <p className="text-[11px] text-[#71717A] tabular-nums">
                        {generatedTimeLabel ? `Zapisano lokalnie · ${generatedTimeLabel}` : 'Zapisano w pamięci przeglądarki'}
                        {plan.note ? ` · „${plan.note}”` : ''}
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        setError(null);
                        setShowConfigurator(true);
                      }}
                      className="inline-flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-xl border border-white/[0.1] bg-white/[0.04] px-3 py-1.5 text-xs font-medium text-[#F4F4F5] transition-colors hover:border-indigo-400/40 hover:bg-[#1A1A22]"
                    >
                      <RefreshCw className="h-3.5 w-3.5 text-indigo-300" strokeWidth={1.75} />
                      <span>Wygeneruj nowy plan</span>
                    </button>
                  </div>

                  {error && (
                    <div
                      role="alert"
                      className="flex items-start gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-200"
                    >
                      <AlertCircle
                        className="mt-0.5 h-4 w-4 shrink-0 text-rose-400"
                        strokeWidth={1.75}
                      />
                      <span>{error}</span>
                    </div>
                  )}

                  {/* Visual Meal Cards */}
                  <div className="space-y-2.5">
                    {plan.meals.map((meal, idx) => (
                      <article
                        key={`${meal.dayLabel}-${idx}`}
                        className="rounded-2xl border border-white/[0.08] bg-[#14141A] p-4 transition-colors hover:border-white/[0.14]"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="rounded-full border border-indigo-400/25 bg-indigo-500/12 px-2.5 py-0.5 text-[10px] font-semibold text-indigo-300">
                            {meal.dayLabel}
                          </span>
                          <div className="flex items-center gap-2.5 text-[11px] tabular-nums">
                            <span className="inline-flex items-center gap-1 text-[#A1A1AA]">
                              <Clock
                                className="h-3.5 w-3.5 text-[#71717A]"
                                strokeWidth={1.75}
                              />
                              {meal.prepMinutes} min
                            </span>
                            <span className="font-mono font-semibold text-emerald-300">
                              ~{formatAnalyticsPln(meal.estimatedCostPln)}
                            </span>
                          </div>
                        </div>
                        <h3 className="mt-2 text-sm font-semibold text-[#F4F4F5]">
                          {meal.title}
                        </h3>
                        <p className="mt-1 text-xs leading-relaxed text-[#A1A1AA]">
                          {meal.shortDescription}
                        </p>
                      </article>
                    ))}
                  </div>

                  {/* Smart Deduplicated Ingredients Checklist */}
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <ShoppingBag
                          className="h-4 w-4 text-indigo-300"
                          strokeWidth={1.75}
                        />
                        <h3 className="text-sm font-semibold text-[#F4F4F5]">
                          Lista potrzebnych składników
                        </h3>
                        <span className="rounded-full border border-white/[0.08] bg-white/[0.04] px-2 py-0.5 font-mono text-[10px] font-semibold text-[#A1A1AA] tabular-nums">
                          {plan.ingredients.length}
                        </span>
                      </div>

                      <div className="flex items-center gap-2 text-[11px]">
                        <button
                          type="button"
                          onClick={handleSelectMissingOnly}
                          className="font-medium text-indigo-300 hover:underline"
                        >
                          Zaznacz brakujące
                        </button>
                        <span className="text-[#52525B]">·</span>
                        <button
                          type="button"
                          onClick={handleClearSelection}
                          className="font-medium text-[#71717A] hover:text-[#F4F4F5]"
                        >
                          Odznacz
                        </button>
                      </div>
                    </div>

                    <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      {plan.ingredients.map((ing) => {
                        const checked = Boolean(selectedIds[ing.id]);
                        const alreadyOnList = duplicateIdSet.has(ing.id);

                        return (
                          <li key={ing.id}>
                            <button
                              type="button"
                              role="checkbox"
                              aria-checked={checked}
                              onClick={() => toggleIngredient(ing.id)}
                              className={`flex min-h-[48px] w-full items-center justify-between gap-2.5 rounded-xl border px-3 py-2 text-left transition-colors ${
                                checked
                                  ? 'border-indigo-400/35 bg-indigo-500/[0.1]'
                                  : 'border-white/[0.08] bg-[#0D0D12]/70 hover:border-white/[0.14]'
                              }`}
                            >
                              <div className="flex items-center gap-2.5 min-w-0">
                                <span
                                  className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition-colors ${
                                    checked
                                      ? 'border-indigo-400 bg-indigo-500 text-white'
                                      : 'border-white/[0.18] bg-[#14141A] text-transparent'
                                  }`}
                                >
                                  <Check className="h-3.5 w-3.5" strokeWidth={2.25} />
                                </span>
                                <div className="min-w-0">
                                  <p className="truncate text-xs font-medium text-[#F4F4F5]">
                                    {ing.name}
                                  </p>
                                  <p className="truncate text-[10px] text-[#71717A] tabular-nums">
                                    {ing.quantity} · {ing.category}
                                  </p>
                                </div>
                              </div>

                              {alreadyOnList && (
                                <span className="shrink-0 rounded-full border border-emerald-400/30 bg-emerald-500/12 px-2 py-0.5 text-[10px] font-semibold text-emerald-300">
                                  Już na liście
                                </span>
                              )}
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                </div>
              )}
            </div>

            {/* Sticky Action Footer when showing a generated plan */}
            {hasApiKey && !generating && !showConfigurator && plan && (
              <div className="border-t border-white/[0.08] bg-[#121217]/95 px-5 py-3.5 pb-[calc(env(safe-area-inset-bottom)+0.875rem)] sm:pb-3.5">
                <button
                  type="button"
                  disabled={selectedIngredients.length === 0 || saving}
                  onClick={() => void handleAddSelectedToList()}
                  className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-[var(--accent-solid)] px-4 py-2.5 text-sm font-semibold text-[var(--accent-solid-text)] transition-opacity hover:opacity-90 active:scale-[0.99] disabled:opacity-45 tabular-nums"
                >
                  {saving ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.75} />
                      <span>Dodawanie do listy zakupów...</span>
                    </>
                  ) : (
                    <>
                      <ShoppingBag className="h-4 w-4" strokeWidth={1.75} />
                      <span>
                        Dodaj wybrane ({selectedIngredients.length}) do listy zakupów
                      </span>
                    </>
                  )}
                </button>
              </div>
            )}
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}

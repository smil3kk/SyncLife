import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Calendar,
  Check,
  ChefHat,
  Clock,
  Flame,
  Loader2,
  Minus,
  Plus,
  RefreshCw,
  ScanLine,
  ShoppingBag,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';
import type {
  PantryItem,
  PantryStockLevel,
  PantryZone,
  PantryZoneTab,
  ShoppingCategory,
} from '../../types/synclife';
import type { AddShoppingOptions } from '../../pages/ShoppingPage';
import { AiContentSkeleton } from '../common/ViewSkeleton';
import type {
  DirectPantryInput,
  PantryItemPatch,
} from '../../services/syncLifeFirestore';
import {
  buildShoppingFromPantryItem,
  FRIDGE_CHEF_FILTERS,
  getExpiringSoonPantryItems,
  getPantryExpiryWarning,
  PANTRY_STOCK_OPTIONS,
  PANTRY_UNITS,
  PANTRY_ZONE_LABELS,
  PANTRY_ZONE_TABS,
  type FridgeChefFilter,
  type PantryUnit,
} from '../../utils/pantryHelpers';
import {
  autoCategorizePolishProduct,
  detectIsFoodItem,
  formatShoppingQuantity,
} from '../../utils/shoppingHelpers';
import { formatPolishDateKey } from '../../utils/petCareHelpers';
import {
  generateFridgeMealsWithGemini,
  isMissingApiKeyError,
  type FridgeMealIdea,
} from '../../services/aiService';
import { useAiKey } from '../../context/AiKeyContext';

interface PantryAIViewProps {
  items: PantryItem[];
  onAddPantryItem: (item: DirectPantryInput) => void | Promise<unknown>;
  onUpdatePantryItem: (id: string, patch: PantryItemPatch) => void | Promise<void>;
  onDeletePantryItem: (id: string) => void | Promise<void>;
  onAddShoppingItem: (
    name: string,
    quantity: string,
    category: ShoppingCategory,
    options?: AddShoppingOptions
  ) => void | Promise<void>;
  onOpenBarcodeScanner?: () => void;
}

const STOCK_PILL_STYLES: Record<
  PantryStockLevel,
  { active: string; inactive: string }
> = {
  duzo: {
    active: 'border-emerald-400/45 bg-emerald-500/20 text-emerald-200',
    inactive:
      'border-[var(--border-subtle)] bg-[var(--bg-canvas)]/60 text-[var(--text-muted)] hover:text-emerald-300',
  },
  konczy_sie: {
    active: 'border-amber-400/45 bg-amber-500/20 text-amber-200',
    inactive:
      'border-[var(--border-subtle)] bg-[var(--bg-canvas)]/60 text-[var(--text-muted)] hover:text-amber-300',
  },
  brak: {
    active: 'border-rose-400/45 bg-rose-500/20 text-rose-200',
    inactive:
      'border-[var(--border-subtle)] bg-[var(--bg-canvas)]/60 text-[var(--text-muted)] hover:text-rose-300',
  },
};

export function PantryAIView({
  items,
  onAddPantryItem,
  onUpdatePantryItem,
  onDeletePantryItem,
  onAddShoppingItem,
  onOpenBarcodeScanner,
}: PantryAIViewProps) {
  const { hasApiKey, openApiKeyModal } = useAiKey();
  const [selectedZone, setSelectedZone] = useState<PantryZoneTab>('wszystkie');

  // Manual Add Form state
  const [showAddForm, setShowAddForm] = useState(false);
  const [newName, setNewName] = useState('');
  const [newQty, setNewQty] = useState('1');
  const [newUnit, setNewUnit] = useState<PantryUnit>('szt');
  const [newZone, setNewZone] = useState<PantryZone>('lodowka');
  const [newStock, setNewStock] = useState<PantryStockLevel>('duzo');
  const [newExpiry, setNewExpiry] = useState('');
  const [addError, setAddError] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);

  // Inline Expiry Editor & Shopping Feedback state
  const [editingExpiryId, setEditingExpiryId] = useState<string | null>(null);
  const [pushedItemIds, setPushedItemIds] = useState<Record<string, boolean>>({});
  const [pushedMealIds, setPushedMealIds] = useState<Record<string, boolean>>({});

  // AI Fridge Chef ("Zrób szybki posiłek AI") state
  const [chefOpen, setChefOpen] = useState(false);
  const [selectedFilters, setSelectedFilters] = useState<FridgeChefFilter[]>([
    'Pod siłownię (dużo białka)',
    'Do 20 minut',
  ]);
  const [chefLoading, setChefLoading] = useState(false);
  const [chefError, setChefError] = useState<string | null>(null);
  const [meals, setMeals] = useState<FridgeMealIdea[] | null>(null);

  const expiringSoon = useMemo(() => getExpiringSoonPantryItems(items), [items]);

  const filteredItems = useMemo(() => {
    if (selectedZone === 'wszystkie') return items;
    return items.filter((item) => item.zone === selectedZone);
  }, [items, selectedZone]);

  const handleManualAddSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newName.trim();
    if (!trimmed) {
      setAddError('Wpisz nazwę produktu do spiżarni.');
      return;
    }
    const parsedQty = Number(newQty.replace(',', '.'));
    if (Number.isNaN(parsedQty) || parsedQty < 0) {
      setAddError('Podaj poprawną ilość.');
      return;
    }

    setAddError(null);
    setAdding(true);
    try {
      await onAddPantryItem({
        name: trimmed,
        quantityValue: parsedQty,
        unit: newUnit,
        zone: newZone,
        stockLevel: newStock,
        expiryDate: newExpiry.trim() || null,
      });
      setNewName('');
      setNewQty('1');
      setNewExpiry('');
      setNewStock('duzo');
      setShowAddForm(false);
    } catch (err) {
      setAddError(
        err instanceof Error ? err.message : 'Nie udało się zapisać produktu.'
      );
    } finally {
      setAdding(false);
    }
  };

  const handleStockLevelTap = async (
    item: PantryItem,
    nextStock: PantryStockLevel
  ) => {
    if (item.stockLevel === nextStock) return;
    const nextQty =
      nextStock === 'brak'
        ? 0
        : item.quantity === 0
          ? 1
          : item.quantity;
    await onUpdatePantryItem(item.id, {
      stockLevel: nextStock,
      quantity: nextQty,
    });
  };

  const handleAdjustQuantity = async (item: PantryItem, delta: number) => {
    const step = item.unit === 'g' || item.unit === 'ml' ? 100 : 1;
    const nextQty = Math.max(0, Math.round((item.quantity + delta * step) * 100) / 100);
    const nextStock: PantryStockLevel =
      nextQty === 0
        ? 'brak'
        : item.stockLevel === 'brak'
          ? 'duzo'
          : item.stockLevel;
    await onUpdatePantryItem(item.id, {
      quantity: nextQty,
      stockLevel: nextStock,
    });
  };

  const handlePushToShopping = async (item: PantryItem) => {
    const payload = buildShoppingFromPantryItem(item);
    await onAddShoppingItem(payload.name, payload.quantity, payload.category, {
      quantityValue: payload.quantityValue,
      unit: payload.unit,
      priority: payload.priority,
      isFood: payload.isFood,
    });
    setPushedItemIds((prev) => ({ ...prev, [item.id]: true }));
    window.setTimeout(() => {
      setPushedItemIds((prev) => ({ ...prev, [item.id]: false }));
    }, 2800);
  };

  const toggleChefFilter = (filter: FridgeChefFilter) => {
    setSelectedFilters((prev) =>
      prev.includes(filter) ? prev.filter((f) => f !== filter) : [...prev, filter]
    );
  };

  const handleGenerateMeals = async () => {
    setChefError(null);
    setChefLoading(true);
    try {
      const ideas = await generateFridgeMealsWithGemini({
        pantryItems: items,
        filters: selectedFilters,
      });
      setMeals(ideas);
    } catch (err) {
      if (isMissingApiKeyError(err)) {
        setChefError(err.message);
        openApiKeyModal({
          reason:
            'Aby uruchomić Szefa Lodówki AI, dodaj swój własny klucz Gemini API.',
          onKeySaved: () => {
            setChefError(null);
            void handleGenerateMeals();
          },
        });
      } else {
        setChefError(
          err instanceof Error
            ? err.message
            : 'Nie udało się wygenerować propozycji posiłków AI.'
        );
      }
    } finally {
      setChefLoading(false);
    }
  };

  const handleAddMissingIngredients = async (meal: FridgeMealIdea) => {
    for (const ing of meal.missingIngredients) {
      const category = autoCategorizePolishProduct(ing) ?? 'Warzywa i owoce';
      const isFood = detectIsFoodItem({ category });
      await onAddShoppingItem(ing, formatShoppingQuantity(1, 'szt'), category, {
        quantityValue: 1,
        unit: 'szt',
        priority: 'Pilne na dziś',
        isFood,
      });
    }
    setPushedMealIds((prev) => ({ ...prev, [meal.id]: true }));
    window.setTimeout(() => {
      setPushedMealIds((prev) => ({ ...prev, [meal.id]: false }));
    }, 3200);
  };

  return (
    <div className="space-y-5">
      {/* ================================================================= */}
      {/* 1. HEADER: PULSEFORGE SYNC BADGE + QUICK ACTIONS                  */}
      {/* ================================================================= */}
      <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1.5 min-w-0">
            <div className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/30 bg-emerald-500/12 px-2.5 py-1 text-[11px] font-semibold text-emerald-300">
              <RefreshCw className="h-3 w-3" />
              <span>Zsynchronizowane z PulseForge</span>
            </div>
            <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
              Wspólna spiżarnia i lodówka (<code className="font-mono text-[11px]">pantry_items</code>) — produkty kupione przez „Zakończ zakupy” trafiają tu automatycznie.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {onOpenBarcodeScanner && (
              <button
                type="button"
                onClick={onOpenBarcodeScanner}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-3 py-2 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--accent-border)]"
              >
                <ScanLine className="h-3.5 w-3.5 text-[var(--accent)]" />
                <span>Skanuj kod</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                if (selectedZone !== 'wszystkie') setNewZone(selectedZone);
                setShowAddForm((v) => !v);
                setAddError(null);
              }}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[var(--accent-solid)] px-3.5 py-2 text-xs font-semibold text-[var(--accent-solid-text)] transition-opacity hover:opacity-90"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>{showAddForm ? 'Zamknij' : 'Dodaj produkt'}</span>
            </button>
          </div>
        </div>

        {/* AI Fridge Chef Launcher Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--accent-border)] bg-[var(--accent-soft)] p-3.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--accent)] text-[#0A0A0C]">
              <ChefHat className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-semibold text-[var(--text-primary)]">
                Zrób szybki posiłek AI
              </p>
              <p className="text-xs text-[var(--text-secondary)]">
                {expiringSoon.length > 0
                  ? `AI zużyje najpierw ${expiringSoon.length} prod. z krótkim terminem!`
                  : '3 szybkie przepisy dopasowane do Waszej lodówki i makro'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setChefOpen((v) => !v)}
            className="inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-xl bg-[var(--accent-solid)] px-3.5 py-2 text-xs font-semibold text-[var(--accent-solid-text)] transition-opacity hover:opacity-90"
          >
            <Sparkles className="h-3.5 w-3.5" />
            <span>{chefOpen ? 'Schowaj Szefa AI' : 'Otwórz Szefa AI'}</span>
          </button>
        </div>

        {/* EXPANDABLE AI FRIDGE CHEF PANEL */}
        <AnimatePresence>
          {chefOpen && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              className="overflow-hidden"
            >
              <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/80 p-4 space-y-4">
                <div className="space-y-2">
                  <p className="text-xs font-medium text-[var(--text-secondary)]">
                    Wybierz styl posiłku:
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {FRIDGE_CHEF_FILTERS.map((filter) => {
                      const active = selectedFilters.includes(filter);
                      return (
                        <button
                          key={filter}
                          type="button"
                          aria-pressed={active}
                          onClick={() => toggleChefFilter(filter)}
                          className={`min-h-[36px] rounded-xl border px-3 py-1.5 text-xs font-medium transition-colors ${
                            active
                              ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent)]'
                              : 'border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                          }`}
                        >
                          {filter}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {!hasApiKey && (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-200">
                    <div className="flex items-start gap-2 min-w-0">
                      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
                      <span>
                        Dodaj swój klucz Gemini API, aby generować przepisy AI ze składników lodówki.
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        openApiKeyModal({
                          reason:
                            'Dodaj swój klucz Gemini API, aby uruchomić Szefa Lodówki AI.',
                          onKeySaved: () => setChefError(null),
                        })
                      }
                      className="inline-flex min-h-[32px] shrink-0 items-center gap-1 rounded-lg bg-amber-400/20 px-2.5 py-1 text-[11px] font-semibold text-amber-100 hover:bg-amber-400/30"
                    >
                      <span>Dodaj klucz API</span>
                    </button>
                  </div>
                )}

                <button
                  type="button"
                  disabled={chefLoading}
                  onClick={() => void handleGenerateMeals()}
                  className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-[var(--accent-solid)] px-4 py-2.5 text-sm font-semibold text-[var(--accent-solid-text)] transition-opacity hover:opacity-90 disabled:opacity-50"
                >
                  {chefLoading ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      <span>AI komponuje 3 szybkie posiłki z lodówki...</span>
                    </>
                  ) : (
                    <>
                      <ChefHat className="h-4 w-4" />
                      <span>Wymyśl 3 szybkie posiłki z tego co mamy</span>
                    </>
                  )}
                </button>

                {chefLoading && (
                  <AiContentSkeleton label="AI komponuje 3 szybkie posiłki z Twojej lodówki..." />
                )}

                {chefError && (
                  <p role="alert" className="text-xs text-rose-400">
                    {chefError}
                  </p>
                )}

                {meals && meals.length > 0 && (
                  <div className="grid gap-3.5 pt-1 lg:grid-cols-3">
                    {meals.map((meal) => {
                      const addedMissing = Boolean(pushedMealIds[meal.id]);
                      return (
                        <article
                          key={meal.id}
                          className="flex flex-col justify-between rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4 space-y-3"
                        >
                          <div className="space-y-2.5">
                            <h3 className="text-sm font-semibold leading-snug text-[var(--text-primary)]">
                              {meal.title}
                            </h3>

                            {/* Time + Kcal + Protein badges */}
                            <div className="flex flex-wrap gap-1.5 text-[11px] font-mono tabular-nums">
                              <span className="inline-flex items-center gap-1 rounded-md bg-[var(--bg-canvas)] px-2 py-0.5 text-[var(--text-secondary)]">
                                <Clock className="h-3 w-3 text-[var(--accent)]" />
                                {meal.prepMinutes} min
                              </span>
                              <span className="inline-flex items-center gap-1 rounded-md bg-[var(--bg-canvas)] px-2 py-0.5 text-[var(--text-secondary)]">
                                <Flame className="h-3 w-3 text-amber-400" />~{meal.calories} kcal
                              </span>
                              <span className="rounded-md bg-emerald-500/15 px-2 py-0.5 font-semibold text-emerald-300">
                                {meal.proteinGrams} g białka
                              </span>
                            </div>

                            {meal.usedPantryItems.length > 0 && (
                              <div>
                                <p className="text-[11px] font-medium text-[var(--text-muted)]">
                                  Z Waszej spiżarni:
                                </p>
                                <p className="mt-0.5 text-xs text-[var(--text-primary)]">
                                  {meal.usedPantryItems.join(', ')}
                                </p>
                              </div>
                            )}

                            <ol className="space-y-1 text-xs leading-relaxed text-[var(--text-secondary)]">
                              {meal.steps.map((step, sIdx) => (
                                <li key={sIdx} className="flex gap-1.5">
                                  <span className="font-mono font-semibold text-[var(--accent)]">
                                    {sIdx + 1}.
                                  </span>
                                  <span>{step}</span>
                                </li>
                              ))}
                            </ol>
                          </div>

                          <div className="border-t border-[var(--border-subtle)] pt-3">
                            {meal.missingIngredients.length === 0 ? (
                              <p className="inline-flex items-center gap-1 text-xs font-medium text-emerald-300">
                                <Check className="h-3.5 w-3.5" />
                                <span>Wszystkie składniki macie w domu!</span>
                              </p>
                            ) : (
                              <div className="space-y-2">
                                <p className="text-[11px] text-amber-200">
                                  Brakuje: {meal.missingIngredients.join(', ')}
                                </p>
                                <button
                                  type="button"
                                  onClick={() => void handleAddMissingIngredients(meal)}
                                  className={`flex min-h-[38px] w-full items-center justify-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors ${
                                    addedMissing
                                      ? 'border border-emerald-400/35 bg-emerald-500/15 text-emerald-200'
                                      : 'bg-[var(--accent-soft)] text-[var(--accent)] hover:opacity-90'
                                  }`}
                                >
                                  {addedMissing ? (
                                    <>
                                      <Check className="h-3.5 w-3.5" />
                                      <span>Dodano brakujące na zakupy!</span>
                                    </>
                                  ) : (
                                    <>
                                      <ShoppingBag className="h-3.5 w-3.5" />
                                      <span>Dodaj brakujące na zakupy</span>
                                    </>
                                  )}
                                </button>
                              </div>
                            )}
                          </div>
                        </article>
                      );
                    })}
                  </div>
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </section>

      {/* MANUAL ADD PANTRY PRODUCT FORM */}
      <AnimatePresence>
        {showAddForm && (
          <motion.form
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            onSubmit={(e) => void handleManualAddSubmit(e)}
            className="rounded-2xl border border-[var(--accent-border)] bg-[var(--bg-card)] p-4 sm:p-5 space-y-3"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                Dodaj produkt do spiżarni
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
              <div className="sm:col-span-5">
                <label
                  htmlFor="pantry-new-name"
                  className="mb-1 block text-xs text-[var(--text-secondary)]"
                >
                  Nazwa produktu
                </label>
                <input
                  id="pantry-new-name"
                  type="text"
                  maxLength={80}
                  value={newName}
                  onChange={(e) => {
                    setNewName(e.target.value);
                    if (addError) setAddError(null);
                  }}
                  placeholder="np. Pierś z kurczaka, Ryż basmati..."
                  className="min-h-[42px] w-full min-w-0 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 text-base text-[var(--text-primary)]"
                />
              </div>

              <div className="grid grid-cols-2 gap-2 sm:col-span-4">
                <div>
                  <label
                    htmlFor="pantry-new-qty"
                    className="mb-1 block text-xs text-[var(--text-secondary)]"
                  >
                    Ilość
                  </label>
                  <input
                    id="pantry-new-qty"
                    type="text"
                    inputMode="decimal"
                    value={newQty}
                    onChange={(e) => setNewQty(e.target.value)}
                    className="min-h-[42px] w-full min-w-0 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 font-mono text-base text-[var(--text-primary)]"
                  />
                </div>
                <div>
                  <label
                    htmlFor="pantry-new-unit"
                    className="mb-1 block text-xs text-[var(--text-secondary)]"
                  >
                    Jednostka
                  </label>
                  <select
                    id="pantry-new-unit"
                    value={newUnit}
                    onChange={(e) => setNewUnit(e.target.value as PantryUnit)}
                    className="min-h-[42px] w-full min-w-0 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-2 text-base text-[var(--text-primary)]"
                  >
                    {PANTRY_UNITS.map((u) => (
                      <option key={u} value={u}>
                        {u}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="sm:col-span-3">
                <label
                  htmlFor="pantry-new-zone"
                  className="mb-1 block text-xs text-[var(--text-secondary)]"
                >
                  Strefa
                </label>
                <select
                  id="pantry-new-zone"
                  value={newZone}
                  onChange={(e) => setNewZone(e.target.value as PantryZone)}
                  className="min-h-[42px] w-full min-w-0 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-2 text-base text-[var(--text-primary)]"
                >
                  <option value="lodowka">Lodówka</option>
                  <option value="zamrazarka">Zamrażarka</option>
                  <option value="spizarnia">Szafki</option>
                  <option value="inne">Chemia / Dom</option>
                </select>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-12">
              <div className="sm:col-span-5">
                <label
                  htmlFor="pantry-new-expiry"
                  className="mb-1 block text-xs text-[var(--text-secondary)]"
                >
                  Data ważności (opcjonalnie)
                </label>
                <input
                  id="pantry-new-expiry"
                  type="date"
                  value={newExpiry}
                  onChange={(e) => setNewExpiry(e.target.value)}
                  className="min-h-[42px] w-full min-w-0 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 font-mono text-sm text-[var(--text-primary)]"
                />
              </div>

              <div className="sm:col-span-7">
                <span className="mb-1 block text-xs text-[var(--text-secondary)]">
                  Poziom zapasu
                </span>
                <div className="grid grid-cols-3 gap-2">
                  {PANTRY_STOCK_OPTIONS.map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setNewStock(opt.value)}
                      className={`min-h-[42px] rounded-xl border px-2 text-xs font-semibold transition-colors ${
                        newStock === opt.value
                          ? STOCK_PILL_STYLES[opt.value].active
                          : STOCK_PILL_STYLES[opt.value].inactive
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {addError && (
              <p role="alert" className="text-xs text-rose-400">
                {addError}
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
                disabled={adding}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[var(--accent-solid)] px-4 py-2 text-xs font-semibold text-[var(--accent-solid-text)] disabled:opacity-50"
              >
                {adding && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                <span>Zapisz w spiżarni</span>
              </button>
            </div>
          </motion.form>
        )}
      </AnimatePresence>

      {/* EXPIRING SOON WARNING BANNER */}
      {expiringSoon.length > 0 && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-500/35 bg-amber-500/12 p-3.5"
        >
          <div className="flex items-start gap-2.5 min-w-0">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
            <div className="min-w-0">
              <p className="text-xs font-semibold text-amber-200">
                Zbliża się termin ważności ({expiringSoon.length}):
              </p>
              <p className="mt-0.5 text-xs text-amber-100/85">
                {expiringSoon
                  .map(({ item, warning }) => `${item.name} (${warning.label})`)
                  .join(' · ')}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setChefOpen(true)}
            className="inline-flex min-h-[34px] shrink-0 items-center gap-1 rounded-xl bg-amber-400 px-3 py-1 text-xs font-semibold text-[#0A0A0C]"
          >
            <ChefHat className="h-3.5 w-3.5" />
            <span>Zużyj z AI</span>
          </button>
        </div>
      )}

      {/* ================================================================= */}
      {/* 2. STORAGE ZONE TABS                                              */}
      {/* ================================================================= */}
      <div
        className="flex gap-2 overflow-x-auto pb-1 no-scrollbar"
        role="group"
        aria-label="Strefy przechowywania"
      >
        {PANTRY_ZONE_TABS.map((tab) => {
          const active = selectedZone === tab.id;
          const count =
            tab.id === 'wszystkie'
              ? items.length
              : items.filter((i) => i.zone === tab.id).length;

          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSelectedZone(tab.id)}
              aria-pressed={active}
              className={`inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-medium whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring-focus)] ${
                active
                  ? 'bg-[var(--accent-solid)] text-[var(--accent-solid-text)]'
                  : 'border border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <span>{tab.label}</span>
              <span
                className={`font-mono text-[10px] tabular-nums ${
                  active ? 'opacity-80' : 'text-[var(--text-muted)]'
                }`}
              >
                {count}
              </span>
            </button>
          );
        })}
      </div>

      {/* ================================================================= */}
      {/* 3. PANTRY ITEM CARDS WITH 1-TAP STOCK PILLS & INSTANT SHOPPING    */}
      {/* ================================================================= */}
      {filteredItems.length === 0 ? (
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-8 text-center">
          <p className="text-sm font-medium text-[var(--text-primary)]">
            Brak produktów w tej strefie
          </p>
          <p className="mt-1 text-xs text-[var(--text-secondary)]">
            Dodaj produkt ręcznie, zeskanuj kod kreskowy albo zakończ zakupy z zakładki Zakupy.
          </p>
        </div>
      ) : (
        <div className="grid gap-3.5 sm:grid-cols-2">
          {filteredItems.map((item) => {
            const expiryWarning =
              item.stockLevel !== 'brak'
                ? getPantryExpiryWarning(item.expiryDate)
                : null;
            const needsRestock =
              item.stockLevel === 'konczy_sie' || item.stockLevel === 'brak';
            const isPushed = Boolean(pushedItemIds[item.id]);
            const isEditingExpiry = editingExpiryId === item.id;

            return (
              <article
                key={item.id}
                className={`flex flex-col justify-between rounded-2xl border bg-[var(--bg-card)] p-4 space-y-3.5 ${
                  expiryWarning
                    ? 'border-amber-500/40'
                    : item.stockLevel === 'brak'
                      ? 'border-rose-500/35'
                      : 'border-[var(--border-subtle)]'
                }`}
              >
                <div className="space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="truncate text-sm font-semibold text-[var(--text-primary)]">
                        {item.name}
                      </h3>
                      <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-[var(--text-secondary)]">
                        <span className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/70 px-1.5 py-0.5">
                          {PANTRY_ZONE_LABELS[item.zone]}
                        </span>
                        <span className="text-[var(--text-muted)]">
                          · {item.updatedAt}
                        </span>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-1">
                      <span className="font-mono text-sm font-semibold text-[var(--accent)] tabular-nums">
                        {item.quantity} {item.unit}
                      </span>
                      <button
                        type="button"
                        onClick={() => void onDeletePantryItem(item.id)}
                        aria-label={`Usuń ${item.name}`}
                        className="flex h-8 w-8 items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-rose-500/10 hover:text-rose-400"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Expiry warning pill OR optional expiry date setter */}
                  <div className="flex flex-wrap items-center gap-2">
                    {expiryWarning && (
                      <span
                        className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold ${
                          expiryWarning.tone === 'expired'
                            ? 'bg-rose-500/20 text-rose-200'
                            : expiryWarning.tone === 'urgent'
                              ? 'bg-amber-500/25 text-amber-100'
                              : 'bg-amber-500/15 text-amber-200'
                        }`}
                      >
                        <AlertTriangle className="h-3 w-3 shrink-0" />
                        <span>{expiryWarning.label}</span>
                      </span>
                    )}

                    {!isEditingExpiry ? (
                      <button
                        type="button"
                        onClick={() => setEditingExpiryId(item.id)}
                        className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/60 px-2 py-1 text-[11px] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                      >
                        <Calendar className="h-3 w-3 text-[var(--accent)]" />
                        <span>
                          {item.expiryDate
                            ? `Termin: ${formatPolishDateKey(item.expiryDate)}`
                            : '+ Dodaj termin'}
                        </span>
                      </button>
                    ) : (
                      <div className="flex items-center gap-1.5">
                        <input
                          type="date"
                          aria-label={`Termin ważności: ${item.name}`}
                          defaultValue={item.expiryDate ?? ''}
                          onChange={(e) => {
                            void onUpdatePantryItem(item.id, {
                              expiryDate: e.target.value || null,
                            });
                            setEditingExpiryId(null);
                          }}
                          className="h-8 rounded-lg border border-[var(--accent-border)] bg-[var(--bg-canvas)] px-2 font-mono text-xs text-[var(--text-primary)]"
                        />
                        {item.expiryDate && (
                          <button
                            type="button"
                            onClick={() => {
                              void onUpdatePantryItem(item.id, { expiryDate: null });
                              setEditingExpiryId(null);
                            }}
                            className="text-[11px] text-rose-300 hover:underline"
                          >
                            Wyczyść
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setEditingExpiryId(null)}
                          aria-label="Anuluj edycję daty"
                          className="text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    )}
                  </div>

                  {/* 1-tap Stock Level Pills: Dużo / Kończy się / Brak */}
                  <div
                    className="grid grid-cols-3 gap-1.5"
                    role="group"
                    aria-label={`Poziom zapasu dla ${item.name}`}
                  >
                    {PANTRY_STOCK_OPTIONS.map((opt) => {
                      const active = item.stockLevel === opt.value;
                      return (
                        <button
                          key={opt.value}
                          type="button"
                          aria-pressed={active}
                          onClick={() => void handleStockLevelTap(item, opt.value)}
                          className={`min-h-[34px] rounded-xl border px-2 py-1 text-xs font-semibold transition-colors ${
                            active
                              ? STOCK_PILL_STYLES[opt.value].active
                              : STOCK_PILL_STYLES[opt.value].inactive
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Footer: Quantity steppers + Instant "Wrzuć na zakupy" when low/empty */}
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-subtle)] pt-3">
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      aria-label={`Zmniejsz ilość: ${item.name}`}
                      onClick={() => void handleAdjustQuantity(item, -1)}
                      className="flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-primary)] hover:border-[var(--border-strong)]"
                    >
                      <Minus className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      aria-label={`Zwiększ ilość: ${item.name}`}
                      onClick={() => void handleAdjustQuantity(item, 1)}
                      className="flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-primary)] hover:border-[var(--border-strong)]"
                    >
                      <Plus className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  {needsRestock && (
                    <button
                      type="button"
                      onClick={() => void handlePushToShopping(item)}
                      className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors ${
                        isPushed
                          ? 'border border-emerald-400/35 bg-emerald-500/15 text-emerald-200'
                          : 'bg-[var(--accent-solid)] text-[var(--accent-solid-text)] hover:opacity-90'
                      }`}
                    >
                      {isPushed ? (
                        <>
                          <Check className="h-3.5 w-3.5" />
                          <span>Wrzucono na zakupy!</span>
                        </>
                      ) : (
                        <>
                          <ShoppingBag className="h-3.5 w-3.5" />
                          <span>Wrzuć na zakupy</span>
                        </>
                      )}
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}

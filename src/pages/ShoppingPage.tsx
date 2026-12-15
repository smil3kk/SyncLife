import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  Bell,
  Check,
  CheckCircle2,
  ChefHat,
  ChevronDown,
  ChevronUp,
  Flame,
  Loader2,
  Plus,
  Receipt,
  ScanLine,
  ShoppingBag,
  ShoppingCart,
  Sparkles,
  Store,
  Tag,
  Trash2,
  Zap,
} from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';
import type {
  Expense,
  ProductComparison,
  PulseForgeCategory,
  PulseForgeQuickProductDraft,
  ShoppingCategory,
  ShoppingItem,
  ShoppingPriority,
  ShoppingUnit,
  WishlistItem,
} from '../types/synclife';
import {
  ApartmentWishlistView,
  type NewWishlistItemPayload,
  type WishlistItemPatch,
} from '../components/shopping/ApartmentWishlistView';
import type { SaveComparisonPayload } from '../components/shopping/ProductComparatorModal';
import {
  PromoHunterView,
  type PromoDealUpsertPayload,
} from '../components/shopping/PromoHunterView';
import {
  buildShoppingFinishSummary,
  formatPln,
  groupShoppingItems,
} from '../utils/householdLogic';
import { EmptyState } from '../components/common/EmptyState';
import {
  estimatePulseForgeDraft,
  isFoodShoppingCategory,
} from '../utils/pulseForgeMapper';
import {
  autoCategorizePolishProduct,
  detectIsFoodItem,
  formatShoppingQuantity,
  FREQUENTLY_BOUGHT_PRESETS,
  SHOPPING_CATEGORIES,
  SHOPPING_UNITS,
  STORE_TAG_PRESETS,
} from '../utils/shoppingHelpers';
import type { FinishShoppingResult } from '../services/syncLifeFirestore';

type ShoppingSubTab = 'list' | 'wishlist' | 'promos';

export interface AddShoppingOptions {
  quantityValue?: number;
  unit?: ShoppingUnit;
  storeHint?: string;
  priority?: ShoppingPriority;
  isFood?: boolean;
  promoPrice?: number | null;
  /** Suppresses per-item toast during bulk inserts (never written to Firestore) */
  silentToast?: boolean;
}

interface ShoppingPageProps {
  items: ShoppingItem[];
  partnerName: string | null;
  onToggleItem: (id: string) => void | Promise<void>;
  onRemoveItem?: (id: string) => void | Promise<void>;
  onAddItem: (
    name: string,
    quantity: string,
    category: ShoppingCategory,
    options?: AddShoppingOptions
  ) => void | Promise<void>;
  onFinishShopping: (
    boughtItems: ShoppingItem[],
    foodDraftsToSync: PulseForgeQuickProductDraft[],
    missingItems: ShoppingItem[],
    receiptAmountPln?: number | null
  ) => Promise<FinishShoppingResult>;
  wishlist: WishlistItem[];
  comparisons: ProductComparison[];
  onAddWishlistItem: (payload: NewWishlistItemPayload) => void | Promise<void>;
  onUpdateWishlistItem: (id: string, patch: WishlistItemPatch) => void | Promise<void>;
  onDeleteWishlistItem: (id: string) => void | Promise<void>;
  onSaveComparison: (payload: SaveComparisonPayload) => Promise<void>;
  onDeleteComparison: (id: string) => Promise<void>;
  onAddExpense: (
    title: string,
    amount: number,
    category: Expense['category']
  ) => void | Promise<void>;
  favoriteStores: string[];
  onUpdateFavoriteStores: (stores: string[]) => void | Promise<void>;
  remainingWeeklyBudgetPln: number;
  onAddPromoDealToList: (
    deal: PromoDealUpsertPayload
  ) => Promise<'updated' | 'added'>;
  onOpenScanner?: () => void;
  onOpenMealPlanner?: () => void;
}

const SUB_TABS: { id: ShoppingSubTab; label: string }[] = [
  { id: 'list', label: 'Lista' },
  { id: 'wishlist', label: 'Do Mieszkania' },
  { id: 'promos', label: 'Promocje AI' },
];

const PF_CATEGORY_LABELS: Record<PulseForgeCategory, string> = {
  protein: 'Białko',
  carbs: 'Węgle',
  fat: 'Tłuszcze',
};

export function ShoppingPage({
  items,
  partnerName,
  onToggleItem,
  onRemoveItem,
  onAddItem,
  onFinishShopping,
  wishlist,
  comparisons,
  onAddWishlistItem,
  onUpdateWishlistItem,
  onDeleteWishlistItem,
  onSaveComparison,
  onDeleteComparison,
  onAddExpense,
  favoriteStores,
  onUpdateFavoriteStores,
  remainingWeeklyBudgetPln,
  onAddPromoDealToList,
  onOpenScanner,
  onOpenMealPlanner,
}: ShoppingPageProps) {
  const [subTab, setSubTab] = useState<ShoppingSubTab>('list');

  // Fast product add form state
  const [newName, setNewName] = useState('');
  const [newQtyValue, setNewQtyValue] = useState('1');
  const [newUnit, setNewUnit] = useState<ShoppingUnit>('szt');
  const [newCategory, setNewCategory] = useState<ShoppingCategory>('Warzywa i owoce');
  const [categoryManual, setCategoryManual] = useState(false);
  const [newStoreTag, setNewStoreTag] = useState('');
  const [customStoreTag, setCustomStoreTag] = useState('');
  const [newPriority, setNewPriority] = useState<ShoppingPriority>('Przy okazji');
  const [newIsFood, setNewIsFood] = useState<boolean>(true);
  const [showAdvancedAdd, setShowAdvancedAdd] = useState(false);
  const [formError, setFormError] = useState('');
  const [addingItem, setAddingItem] = useState(false);

  // Store filter & collapsible cart state
  const [selectedStoreFilter, setSelectedStoreFilter] = useState<string>('Wszystkie');
  const [cartExpanded, setCartExpanded] = useState<boolean>(true);

  // Checkout summary modal state
  const [showFinishPreview, setShowFinishPreview] = useState(false);
  const [foodDraftsByItemId, setFoodDraftsByItemId] = useState<
    Record<string, PulseForgeQuickProductDraft>
  >({});
  const [expandedDraftId, setExpandedDraftId] = useState<string | null>(null);
  const [receiptAmountInput, setReceiptAmountInput] = useState('');
  const [finishing, setFinishing] = useState(false);
  const [finishError, setFinishError] = useState<string | null>(null);
  const [lastFinishBanner, setLastFinishBanner] = useState<FinishShoppingResult | null>(
    null
  );

  // Available store tags for filter chips
  const availableStoreFilters = useMemo(() => {
    const set = new Set<string>(['Wszystkie', ...STORE_TAG_PRESETS]);
    for (const item of items) {
      if (item.storeHint?.trim()) set.add(item.storeHint.trim());
    }
    return Array.from(set);
  }, [items]);

  // Filter items by selected store chip
  const filteredItems = useMemo(() => {
    if (selectedStoreFilter === 'Wszystkie') return items;
    return items.filter(
      (i) => (i.storeHint ?? '').trim().toLowerCase() === selectedStoreFilter.toLowerCase()
    );
  }, [items, selectedStoreFilter]);

  const activeItems = useMemo(
    () => filteredItems.filter((item) => !item.checked),
    [filteredItems]
  );
  const inCartItems = useMemo(
    () => filteredItems.filter((item) => item.checked),
    [filteredItems]
  );

  // Group ONLY active (unchecked) items by store section, putting "Pilne na dziś" first
  const groupedActive = useMemo(() => {
    return groupShoppingItems(activeItems).map((section) => ({
      ...section,
      items: [...section.items].sort((a, b) => {
        const aUrgent = a.priority === 'Pilne na dziś' ? 0 : 1;
        const bUrgent = b.priority === 'Pilne na dziś' ? 0 : 1;
        return aUrgent - bUrgent;
      }),
    }));
  }, [activeItems]);

  // Checkout summary operates on ALL household shopping items
  const finishSummary = buildShoppingFinishSummary(items);
  const checkedCount = finishSummary.boughtItems.length;
  const checkedFoodItems = finishSummary.boughtItems.filter(detectIsFoodItem);
  const checkedNonFoodItems = finishSummary.boughtItems.filter(
    (item) => !detectIsFoodItem(item)
  );

  const handleNameChange = (value: string) => {
    setNewName(value);
    if (formError) setFormError('');
    if (!categoryManual) {
      const detected = autoCategorizePolishProduct(value);
      if (detected) {
        setNewCategory(detected);
        setNewIsFood(isFoodShoppingCategory(detected));
      }
    }
  };

  const handleCategoryChange = (nextCategory: ShoppingCategory) => {
    setNewCategory(nextCategory);
    setCategoryManual(true);
    setNewIsFood(isFoodShoppingCategory(nextCategory));
  };

  const handleAddSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newName.trim();
    if (!trimmed) {
      setFormError('Wpisz nazwę produktu przed dodaniem.');
      return;
    }

    const parsedNum = Number(newQtyValue.replace(',', '.'));
    const safeQtyNum = Number.isFinite(parsedNum) && parsedNum > 0 ? parsedNum : 1;
    const formattedQty = formatShoppingQuantity(safeQtyNum, newUnit);
    const resolvedStore =
      newStoreTag === '__custom__' ? customStoreTag.trim() : newStoreTag.trim();

    setFormError('');
    setAddingItem(true);
    try {
      await onAddItem(trimmed, formattedQty, newCategory, {
        quantityValue: safeQtyNum,
        unit: newUnit,
        storeHint: resolvedStore || undefined,
        priority: newPriority,
        isFood: newIsFood,
      });
      setNewName('');
      setNewQtyValue('1');
      setNewUnit('szt');
      setCategoryManual(false);
      setNewPriority('Przy okazji');
      setCustomStoreTag('');
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : 'Nie udało się dodać produktu do Firestore.'
      );
    } finally {
      setAddingItem(false);
    }
  };

  const handleQuickPresetAdd = async (
    preset: (typeof FREQUENTLY_BOUGHT_PRESETS)[number]
  ) => {
    await onAddItem(
      preset.name,
      formatShoppingQuantity(preset.quantityValue, preset.unit),
      preset.category,
      {
        quantityValue: preset.quantityValue,
        unit: preset.unit,
        storeHint: preset.storeHint,
        priority: 'Przy okazji',
        isFood: isFoodShoppingCategory(preset.category),
      }
    );
  };

  const openFinishModal = () => {
    const drafts: Record<string, PulseForgeQuickProductDraft> = {};
    for (const item of checkedFoodItems) {
      drafts[item.id] = estimatePulseForgeDraft(item);
    }
    setFoodDraftsByItemId(drafts);
    setExpandedDraftId(null);
    setReceiptAmountInput('');
    setFinishError(null);
    setShowFinishPreview(true);
  };

  const updateFoodDraft = (
    itemId: string,
    patch: Partial<PulseForgeQuickProductDraft>
  ) => {
    setFoodDraftsByItemId((prev) => {
      const existing = prev[itemId];
      if (!existing) return prev;
      return {
        ...prev,
        [itemId]: { ...existing, ...patch },
      };
    });
  };

  const handleConfirmFinish = async () => {
    let parsedReceipt: number | null = null;
    if (receiptAmountInput.trim()) {
      const num = Number(receiptAmountInput.replace(',', '.'));
      if (Number.isNaN(num) || num <= 0) {
        setFinishError('Podaj poprawną kwotę z paragonu w zł lub zostaw pole puste.');
        return;
      }
      parsedReceipt = Math.round(num * 100) / 100;
    }

    setFinishing(true);
    setFinishError(null);
    try {
      const foodDraftsToSync = checkedFoodItems.map(
        (item) => foodDraftsByItemId[item.id] ?? estimatePulseForgeDraft(item)
      );
      const result = await onFinishShopping(
        finishSummary.boughtItems,
        foodDraftsToSync,
        finishSummary.missingItems,
        parsedReceipt
      );
      setLastFinishBanner(result);
      setShowFinishPreview(false);
    } catch (err) {
      setFinishError(
        err instanceof Error
          ? err.message
          : 'Nie udało się zatwierdzić wyjścia ze sklepu. Spróbuj ponownie.'
      );
    } finally {
      setFinishing(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Top 3-way Segmented Control */}
      <div
        role="tablist"
        aria-label="Sekcje zakupów"
        className="grid grid-cols-3 gap-1 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-1"
      >
        {SUB_TABS.map((tab) => {
          const isActive = subTab === tab.id;
          return (
            <button
              key={tab.id}
              role="tab"
              type="button"
              aria-selected={isActive}
              onClick={() => setSubTab(tab.id)}
              className={`relative min-h-[42px] rounded-xl px-2 py-2 text-xs font-medium whitespace-nowrap transition-colors sm:text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring-focus)] ${
                isActive
                  ? 'text-[var(--text-primary)]'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              {isActive && (
                <motion.span
                  layoutId="shopping-segmented-pill"
                  transition={{ type: 'spring', stiffness: 460, damping: 36 }}
                  className="absolute inset-0 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-strong)]"
                />
              )}
              <span className="relative z-10">{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: LISTA */}
      {subTab === 'list' && (
        <div className="space-y-4">
          {/* Post-checkout confirmation banner */}
          <AnimatePresence>
            {lastFinishBanner && (
              <motion.div
                initial={{ opacity: 0, y: -8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                className="rounded-2xl border border-[var(--accent-border)] bg-[var(--accent-soft)] p-4 text-xs"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="space-y-1">
                    <p className="text-sm font-semibold text-[var(--text-primary)]">
                      Wyjście ze sklepu zapisane! ({lastFinishBanner.removedBoughtCount} kupiono)
                    </p>
                    {lastFinishBanner.syncedPantryCount > 0 && (
                      <p className="text-[var(--text-primary)]">
                        • Zaktualizowano Spiżarnię ({lastFinishBanner.syncedPantryCount} prod. spożywczych · PulseForge).
                      </p>
                    )}
                    {lastFinishBanner.syncedPulseForgeIds.length > 0 && (
                      <p className="text-[var(--text-primary)]">
                        • Dodano {lastFinishBanner.syncedPulseForgeIds.length} produktów do Szybkiego Dopięcia w PulseForge.
                      </p>
                    )}
                    {lastFinishBanner.loggedExpenseAmount !== null && (
                      <p className="text-[var(--text-primary)]">
                        • Zapisano wydatek: {formatPln(lastFinishBanner.loggedExpenseAmount)} (po połowie).
                      </p>
                    )}
                    {lastFinishBanner.notificationCreated && (
                      <p className="text-[var(--text-primary)]">
                        • Wysłano podsumowanie zakupów do {partnerName ?? 'partnera'}
                        {lastFinishBanner.missingCount > 0
                          ? ` (${lastFinishBanner.missingCount} niekupionych).`
                          : '.'}
                      </p>
                    )}
                    {lastFinishBanner.pulseForgeWarning && (
                      <p className="text-amber-300">
                        Uwaga PulseForge: {lastFinishBanner.pulseForgeWarning}
                      </p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => setLastFinishBanner(null)}
                    className="shrink-0 rounded-lg px-2 py-1 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  >
                    Zamknij
                  </button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Sleek Secondary AI Action Bar: AI Planer Posiłków + Skaner */}
          {(onOpenMealPlanner || onOpenScanner) && (
            <div className="flex flex-wrap items-center gap-2">
              {onOpenMealPlanner && (
                <button
                  type="button"
                  onClick={onOpenMealPlanner}
                  className="inline-flex min-h-[44px] flex-1 sm:flex-initial items-center justify-center gap-2 rounded-xl border border-indigo-400/30 bg-indigo-500/[0.1] px-3.5 py-2 text-xs font-semibold text-[#F4F4F5] transition-colors hover:border-indigo-400/50 hover:bg-indigo-500/[0.16] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring-focus)]"
                >
                  <ChefHat className="h-4 w-4 text-indigo-300" strokeWidth={1.75} />
                  <span>Zaplanuj posiłki z AI</span>
                  <Sparkles className="h-3.5 w-3.5 text-indigo-300/80" strokeWidth={1.75} />
                </button>
              )}
              {onOpenScanner && (
                <button
                  type="button"
                  onClick={onOpenScanner}
                  className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3.5 py-2 text-xs font-medium text-[var(--text-secondary)] transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring-focus)]"
                >
                  <ScanLine className="h-4 w-4 text-[var(--accent)]" strokeWidth={1.75} />
                  <span>Skanuj kod / paragon</span>
                </button>
              )}
            </div>
          )}

          {/* 1-tap "Często kupowane" horizontal strip */}
          <section aria-label="Często kupowane">
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-[var(--text-secondary)]">
                Często kupowane
              </span>
              <span className="text-[11px] text-[var(--text-muted)]">1 dotknięcie</span>
            </div>
            <div className="flex gap-2 overflow-x-auto pb-1 no-scrollbar">
              {FREQUENTLY_BOUGHT_PRESETS.map((preset) => (
                <button
                  key={preset.name}
                  type="button"
                  onClick={() => void handleQuickPresetAdd(preset)}
                  className="inline-flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 py-1.5 text-xs font-medium text-[var(--text-primary)] whitespace-nowrap transition-colors hover:border-[var(--accent-border)] hover:bg-[var(--accent-soft)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring-focus)]"
                >
                  <Plus className="h-3.5 w-3.5 text-[var(--accent)]" />
                  <span>{preset.name}</span>
                </button>
              ))}
            </div>
          </section>

          {/* Fast Product Add Form with Auto-Categorization */}
          <form
            onSubmit={(e) => void handleAddSubmit(e)}
            className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4 space-y-3"
          >
            <div className="grid gap-2.5 sm:grid-cols-12">
              <div className="sm:col-span-5">
                <label htmlFor="shopping-item-name" className="sr-only">
                  Nazwa produktu
                </label>
                <input
                  id="shopping-item-name"
                  type="text"
                  value={newName}
                  onChange={(e) => handleNameChange(e.target.value)}
                  placeholder="Dodaj produkt (np. Kurczak, Skyr, Żwirek)..."
                  className="min-h-[44px] w-full min-w-0 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3.5 py-2.5 text-base text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-12 gap-2 sm:col-span-5">
                <div className="col-span-3 min-w-0">
                  <label htmlFor="shopping-item-qty" className="sr-only">
                    Ilość
                  </label>
                  <input
                    id="shopping-item-qty"
                    type="text"
                    inputMode="decimal"
                    value={newQtyValue}
                    onChange={(e) => setNewQtyValue(e.target.value)}
                    placeholder="1"
                    className="min-h-[44px] w-full min-w-0 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-2 text-center text-base text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
                  />
                </div>
                <div className="col-span-4 min-w-0">
                  <label htmlFor="shopping-item-unit" className="sr-only">
                    Jednostka
                  </label>
                  <select
                    id="shopping-item-unit"
                    value={newUnit}
                    onChange={(e) => setNewUnit(e.target.value as ShoppingUnit)}
                    className="min-h-[44px] w-full min-w-0 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2 py-2 text-base text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
                  >
                    {SHOPPING_UNITS.map((u) => (
                      <option key={u} value={u}>
                        {u}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="col-span-5 min-w-0">
                  <label htmlFor="shopping-item-category" className="sr-only">
                    Dział / Kategoria
                  </label>
                  <select
                    id="shopping-item-category"
                    value={newCategory}
                    onChange={(e) =>
                      handleCategoryChange(e.target.value as ShoppingCategory)
                    }
                    className="min-h-[44px] w-full min-w-0 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-2 text-base text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
                  >
                    {SHOPPING_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <button
                type="submit"
                disabled={addingItem}
                className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-[var(--accent-solid)] px-4 py-2.5 text-sm font-semibold text-[var(--accent-solid-text)] transition-opacity hover:opacity-90 disabled:opacity-50 sm:col-span-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring-focus)]"
              >
                {addingItem ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Plus className="h-4 w-4" />
                )}
                <span>Dodaj</span>
              </button>
            </div>

            {/* Compact row: Priority + Store + Food toggle */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() =>
                    setNewPriority((p) =>
                      p === 'Pilne na dziś' ? 'Przy okazji' : 'Pilne na dziś'
                    )
                  }
                  aria-pressed={newPriority === 'Pilne na dziś'}
                  className={`inline-flex min-h-[34px] items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors ${
                    newPriority === 'Pilne na dziś'
                      ? 'border-amber-400/40 bg-amber-500/15 text-amber-200'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)]/60 text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <Zap className="h-3 w-3" />
                  <span>{newPriority}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setNewIsFood((v) => !v)}
                  aria-pressed={newIsFood}
                  className={`inline-flex min-h-[34px] items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors ${
                    newIsFood
                      ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent)]'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)]/60 text-[var(--text-secondary)]'
                  }`}
                >
                  <Flame className="h-3 w-3" />
                  <span>{newIsFood ? 'Spożywcze (Spiżarnia)' : 'Niespożywcze'}</span>
                </button>
              </div>

              <button
                type="button"
                onClick={() => setShowAdvancedAdd((v) => !v)}
                className="inline-flex min-h-[34px] items-center gap-1 rounded-lg px-2 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              >
                <Store className="h-3.5 w-3.5 text-[var(--accent)]" />
                <span>
                  {newStoreTag && newStoreTag !== '__custom__'
                    ? `Sklep: ${newStoreTag}`
                    : newStoreTag === '__custom__' && customStoreTag.trim()
                      ? `Sklep: ${customStoreTag.trim()}`
                      : 'Sklep (opcj.)'}
                </span>
                {showAdvancedAdd ? (
                  <ChevronUp className="h-3.5 w-3.5" />
                ) : (
                  <ChevronDown className="h-3.5 w-3.5" />
                )}
              </button>
            </div>

            {showAdvancedAdd && (
              <div className="flex flex-wrap items-center gap-2 border-t border-[var(--border-subtle)] pt-3">
                <button
                  type="button"
                  onClick={() => setNewStoreTag('')}
                  className={`min-h-[34px] rounded-lg border px-2.5 py-1 text-xs font-medium ${
                    newStoreTag === ''
                      ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent)]'
                      : 'border-[var(--border-subtle)] text-[var(--text-secondary)]'
                  }`}
                >
                  Dowolny
                </button>
                {STORE_TAG_PRESETS.map((store) => (
                  <button
                    key={store}
                    type="button"
                    onClick={() => setNewStoreTag(store)}
                    className={`min-h-[34px] rounded-lg border px-2.5 py-1 text-xs font-medium ${
                      newStoreTag === store
                        ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent)]'
                        : 'border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {store}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => setNewStoreTag('__custom__')}
                  className={`min-h-[34px] rounded-lg border px-2.5 py-1 text-xs font-medium ${
                    newStoreTag === '__custom__'
                      ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent)]'
                      : 'border-[var(--border-subtle)] text-[var(--text-secondary)]'
                  }`}
                >
                  Inny sklep
                </button>

                {newStoreTag === '__custom__' && (
                  <input
                    type="text"
                    value={customStoreTag}
                    onChange={(e) => setCustomStoreTag(e.target.value)}
                    placeholder="Wpisz nazwę sklepu (np. Żabka)..."
                    maxLength={40}
                    className="min-h-[38px] min-w-0 flex-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-1.5 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] focus:outline-none"
                  />
                )}
              </div>
            )}

            {formError && (
              <p role="alert" className="text-xs text-rose-400">
                {formError}
              </p>
            )}
          </form>

          {/* Optional Store Filter Chips */}
          {items.length > 0 && (
            <div
              className="flex gap-2 overflow-x-auto pb-0.5 no-scrollbar"
              role="group"
              aria-label="Filtruj według sklepu"
            >
              {availableStoreFilters.map((store) => {
                const active = selectedStoreFilter === store;
                const count =
                  store === 'Wszystkie'
                    ? items.length
                    : items.filter(
                        (i) =>
                          (i.storeHint ?? '').trim().toLowerCase() === store.toLowerCase()
                      ).length;

                if (store !== 'Wszystkie' && count === 0 && !STORE_TAG_PRESETS.includes(store as (typeof STORE_TAG_PRESETS)[number])) {
                  return null;
                }

                return (
                  <button
                    key={store}
                    type="button"
                    onClick={() => setSelectedStoreFilter(store)}
                    aria-pressed={active}
                    className={`inline-flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
                      active
                        ? 'border-[var(--accent-border)] bg-[var(--accent-solid)] text-[var(--accent-solid-text)]'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    <span>{store}</span>
                    {count > 0 && (
                      <span
                        className={`font-mono text-[10px] tabular-nums ${
                          active ? 'opacity-80' : 'text-[var(--text-muted)]'
                        }`}
                      >
                        {count}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          )}

          {/* Active (Unchecked) Items Grouped by Store Section */}
          {groupedActive.length === 0 && inCartItems.length === 0 ? (
            <EmptyState
              icon={ShoppingBag}
              tone={selectedStoreFilter === 'Wszystkie' ? 'indigo' : 'amber'}
              title={
                selectedStoreFilter === 'Wszystkie'
                  ? 'Wspólna lista zakupów jest pusta'
                  : `Brak produktów dla sklepu ${selectedStoreFilter}`
              }
              description={
                selectedStoreFilter === 'Wszystkie'
                  ? 'Dodaj pierwszy produkt powyżej albo wybierz szybki skrót z paska „Często kupowane”.'
                  : 'Wyczyść filtr sklepu, aby zobaczyć pozostałe produkty na liście, albo dopisz nowy produkt.'
              }
              action={
                selectedStoreFilter === 'Wszystkie'
                  ? {
                      label: 'Dodaj produkt',
                      icon: Plus,
                      onClick: () => {
                        const input = document.getElementById('shopping-item-name');
                        input?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                        input?.focus();
                      },
                    }
                  : {
                      label: 'Pokaż wszystkie sklepy',
                      onClick: () => setSelectedStoreFilter('Wszystkie'),
                    }
              }
            />
          ) : (
            <>
              {groupedActive.length > 0 && (
                <div className="grid gap-4 lg:grid-cols-2">
                  {groupedActive.map((section) => (
                    <section
                      key={section.category}
                      className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4"
                    >
                      <div className="mb-2 flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <h3 className="truncate text-sm font-semibold text-[var(--text-primary)]">
                            {section.category}
                          </h3>
                          {isFoodShoppingCategory(section.category) && (
                            <span className="shrink-0 rounded-md bg-[var(--accent-soft)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--accent)]">
                              Spiżarnia
                            </span>
                          )}
                        </div>
                        <span className="shrink-0 font-mono text-xs text-[var(--text-muted)] tabular-nums">
                          {section.items.length}
                        </span>
                      </div>

                      <ul className="divide-y divide-[var(--border-subtle)]">
                        <AnimatePresence initial={false}>
                          {section.items.map((item) => {
                            const isUrgent = item.priority === 'Pilne na dziś';
                            const initials =
                              item.addedByInitials ||
                              item.addedBy.slice(0, 2).toUpperCase();

                            return (
                              <motion.li
                                key={item.id}
                                initial={{ opacity: 0, y: 6 }}
                                animate={{ opacity: 1, y: 0 }}
                                exit={{ opacity: 0, scale: 0.98 }}
                                transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                                className="flex items-center gap-2"
                              >
                                <button
                                  type="button"
                                  onClick={() => void onToggleItem(item.id)}
                                  aria-pressed={false}
                                  className="flex min-h-[54px] flex-1 items-center justify-between gap-3 py-2.5 text-left transition-opacity hover:opacity-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring-focus)] min-w-0"
                                >
                                  <div className="flex items-center gap-3 min-w-0">
                                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] text-transparent transition-colors">
                                      <Check className="h-3.5 w-3.5" strokeWidth={1.75} />
                                    </span>
                                    <div className="min-w-0">
                                      <div className="flex flex-wrap items-center gap-1.5">
                                        <p className="truncate text-sm font-medium text-[var(--text-primary)]">
                                          {item.name}
                                        </p>
                                        {isUrgent && (
                                          <span className="inline-flex shrink-0 items-center gap-0.5 rounded-md bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-amber-300">
                                            <Zap className="h-2.5 w-2.5" />
                                            Pilne
                                          </span>
                                        )}
                                        {item.assignedToName && (
                                          <span className="inline-flex shrink-0 items-center rounded-md border border-[var(--accent-border)] bg-[var(--accent-soft)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--accent)]">
                                            Dokupi: {item.assignedToName}
                                          </span>
                                        )}
                                        {typeof item.promoPrice === 'number' &&
                                          item.promoPrice > 0 && (
                                            <span className="inline-flex shrink-0 items-center gap-0.5 rounded-md border border-emerald-400/30 bg-emerald-500/12 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-emerald-300 tabular-nums">
                                              <Tag className="h-2.5 w-2.5" />
                                              <span>{formatPln(item.promoPrice)}</span>
                                            </span>
                                          )}
                                      </div>
                                      <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-[var(--text-secondary)]">
                                        <span>{item.quantity}</span>
                                        {item.storeHint && (
                                          <span className="text-[var(--text-muted)]">
                                            · {item.storeHint}
                                          </span>
                                        )}
                                      </div>
                                    </div>
                                  </div>

                                  {/* Tiny creator avatar initial */}
                                  <span
                                    title={`Dodał(a): ${item.addedBy}`}
                                    className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[10px] font-semibold text-[var(--text-secondary)]"
                                  >
                                    {initials}
                                  </span>
                                </button>

                                {onRemoveItem && (
                                  <button
                                    type="button"
                                    onClick={() => void onRemoveItem(item.id)}
                                    aria-label={`Usuń ${item.name}`}
                                    className="flex h-11 w-11 sm:h-9 sm:w-9 shrink-0 items-center justify-center rounded-lg text-[var(--text-muted)] transition-colors hover:bg-rose-500/10 hover:text-rose-400"
                                  >
                                    <Trash2 className="h-4 w-4" strokeWidth={1.75} />
                                  </button>
                                )}
                              </motion.li>
                            );
                          })}
                        </AnimatePresence>
                      </ul>
                    </section>
                  ))}
                </div>
              )}

              {/* Collapsible "W koszyku (X)" Section at bottom */}
              {inCartItems.length > 0 && (
                <section
                  aria-label="Produkty w koszyku"
                  className="rounded-2xl border border-[var(--accent-border)]/50 bg-[var(--bg-card)]/80 overflow-hidden"
                >
                  <button
                    type="button"
                    onClick={() => setCartExpanded((v) => !v)}
                    aria-expanded={cartExpanded}
                    className="flex min-h-[50px] w-full items-center justify-between gap-3 px-4 py-3 text-left transition-colors hover:bg-white/[0.02]"
                  >
                    <div className="flex items-center gap-2.5">
                      <ShoppingCart className="h-4 w-4 text-[var(--accent)]" strokeWidth={1.75} />
                      <span className="text-sm font-semibold text-[var(--text-primary)] tabular-nums">
                        W koszyku ({inCartItems.length})
                      </span>
                    </div>
                    {cartExpanded ? (
                      <ChevronUp className="h-4 w-4 text-[var(--text-muted)]" strokeWidth={1.75} />
                    ) : (
                      <ChevronDown className="h-4 w-4 text-[var(--text-muted)]" strokeWidth={1.75} />
                    )}
                  </button>

                  <AnimatePresence initial={false}>
                    {cartExpanded && (
                      <motion.div
                        initial={{ opacity: 0, y: -4 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -4 }}
                        transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                        className="overflow-hidden border-t border-[var(--border-subtle)]"
                      >
                        <ul className="divide-y divide-[var(--border-subtle)] px-4">
                          <AnimatePresence initial={false}>
                            {inCartItems.map((item) => (
                              <motion.li
                                key={item.id}
                                initial={{ opacity: 0, y: 4 }}
                                animate={{ opacity: 1, y: 0 }}
                                exit={{ opacity: 0, scale: 0.98 }}
                                transition={{ duration: 0.15 }}
                                className="flex items-center gap-2"
                              >
                                <button
                                  type="button"
                                  onClick={() => void onToggleItem(item.id)}
                                  aria-pressed={true}
                                  className="flex min-h-[48px] flex-1 items-center gap-3 py-2 text-left min-w-0"
                                >
                                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg border border-[var(--accent)] bg-[var(--accent)] text-[#0A0A0C]">
                                    <Check className="h-3.5 w-3.5" strokeWidth={1.75} />
                                  </span>
                                  <div className="min-w-0">
                                    <p className="truncate text-sm text-[var(--text-muted)] line-through">
                                      {item.name}
                                    </p>
                                    <p className="text-xs text-[var(--text-muted)]">
                                      {item.quantity}
                                      {item.checkedByName
                                        ? ` · ${item.checkedByName}`
                                        : ''}
                                    </p>
                                  </div>
                                </button>
                              </motion.li>
                            ))}
                          </AnimatePresence>
                        </ul>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </section>
              )}
            </>
          )}

          {/* Prominent Sticky "Zakończ zakupy (X w koszyku)" Bar */}
          {checkedCount > 0 && (
            <div className="sticky bottom-[calc(5.25rem+env(safe-area-inset-bottom))] z-20 md:bottom-6">
              <div className="obsidian-glass flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--accent-border)] p-3.5 shadow-xl shadow-black/50">
                <div className="text-xs text-[var(--text-secondary)] tabular-nums">
                  <span className="font-semibold text-[var(--text-primary)]">
                    Gotowe do wyjścia ze sklepu
                  </span>
                  {checkedFoodItems.length > 0 && (
                    <span className="ml-2 text-[var(--accent)]">
                      · {checkedFoodItems.length} do Spiżarni/PulseForge
                    </span>
                  )}
                  {finishSummary.missingItems.length > 0 && (
                    <span className="ml-2 hidden sm:inline">
                      · {finishSummary.missingItems.length} niekupionych
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={openFinishModal}
                  className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-[var(--accent-solid)] px-5 py-2.5 text-sm font-semibold text-[var(--accent-solid-text)] tabular-nums transition-opacity hover:opacity-90 sm:w-auto focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring-focus)]"
                >
                  <CheckCircle2 className="h-4 w-4" strokeWidth={1.75} />
                  <span>Zakończ zakupy ({checkedCount} w koszyku)</span>
                </button>
              </div>
            </div>
          )}

          {/* Checkout Summary Modal ("Zakończ zakupy / Wyjdź ze sklepu") */}
          <AnimatePresence>
            {showFinishPreview && (
              <div
                className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-4 backdrop-blur-sm sm:items-center"
                role="dialog"
                aria-modal="true"
                aria-labelledby="finish-shopping-title"
              >
                <motion.div
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: 16 }}
                  transition={{ duration: 0.18 }}
                  className="obsidian-modal flex max-h-[90vh] w-full max-w-lg flex-col overflow-hidden rounded-t-3xl sm:rounded-2xl"
                >
                  <div className="shrink-0 border-b border-[var(--border-subtle)] px-5 py-4">
                    <h3
                      id="finish-shopping-title"
                      className="text-base font-semibold tracking-tight text-[var(--text-primary)]"
                    >
                      Wyjście ze sklepu — podsumowanie
                    </h3>
                    <p className="mt-1 text-xs text-[var(--text-secondary)]">
                      Kupione jedzenie automatycznie zsynchronizuje się ze Spiżarnią i PulseForge,
                      a {partnerName ?? 'partner'} dostanie raport z zakupów.
                    </p>
                  </div>

                  <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
                    {/* LIST A: Kupione (X) */}
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--text-primary)]">
                          <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                          <span>Kupione ({finishSummary.boughtItems.length})</span>
                        </span>
                        {checkedFoodItems.length > 0 && (
                          <span className="rounded-md bg-[var(--accent-soft)] px-2 py-0.5 text-[11px] font-medium text-[var(--accent)]">
                            {checkedFoodItems.length} → Spiżarnia & PulseForge
                          </span>
                        )}
                      </div>

                      {checkedFoodItems.length > 0 && (
                        <div className="space-y-2">
                          {checkedFoodItems.map((item) => {
                            const draft =
                              foodDraftsByItemId[item.id] ?? estimatePulseForgeDraft(item);
                            const isExpanded = expandedDraftId === item.id;

                            return (
                              <div
                                key={item.id}
                                className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/70 p-3"
                              >
                                <button
                                  type="button"
                                  onClick={() =>
                                    setExpandedDraftId(isExpanded ? null : item.id)
                                  }
                                  className="flex w-full items-center justify-between gap-2 text-left"
                                >
                                  <div className="min-w-0">
                                    <p className="truncate text-sm font-medium text-[var(--text-primary)]">
                                      {draft.name}{' '}
                                      <span className="text-xs font-normal text-[var(--text-muted)]">
                                        ({item.quantity})
                                      </span>
                                    </p>
                                    <p className="mt-0.5 font-mono text-[11px] text-[var(--text-secondary)] tabular-nums">
                                      {PF_CATEGORY_LABELS[draft.category]} · {draft.portionLabel} ·{' '}
                                      {draft.calories} kcal · B:{draft.protein} W:{draft.carbs} T:
                                      {draft.fat}
                                    </p>
                                  </div>
                                  {isExpanded ? (
                                    <ChevronUp className="h-4 w-4 shrink-0 text-[var(--text-muted)]" />
                                  ) : (
                                    <ChevronDown className="h-4 w-4 shrink-0 text-[var(--text-muted)]" />
                                  )}
                                </button>

                                {isExpanded && (
                                  <div className="mt-3 grid grid-cols-2 gap-2 border-t border-[var(--border-subtle)] pt-3 text-xs">
                                    <label className="col-span-2 space-y-1">
                                      <span className="text-[11px] text-[var(--text-secondary)]">
                                        Nazwa w PulseForge
                                      </span>
                                      <input
                                        type="text"
                                        maxLength={80}
                                        value={draft.name}
                                        onChange={(e) =>
                                          updateFoodDraft(item.id, { name: e.target.value })
                                        }
                                        className="w-full min-w-0 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2.5 py-1.5 text-sm text-[var(--text-primary)]"
                                      />
                                    </label>

                                    <label className="space-y-1">
                                      <span className="text-[11px] text-[var(--text-secondary)]">
                                        Kategoria makro
                                      </span>
                                      <select
                                        value={draft.category}
                                        onChange={(e) =>
                                          updateFoodDraft(item.id, {
                                            category: e.target.value as PulseForgeCategory,
                                          })
                                        }
                                        className="w-full min-w-0 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2.5 py-1.5 text-sm text-[var(--text-primary)]"
                                      >
                                        <option value="protein">Białko</option>
                                        <option value="carbs">Węglowodany</option>
                                        <option value="fat">Tłuszcze</option>
                                      </select>
                                    </label>

                                    <label className="space-y-1">
                                      <span className="text-[11px] text-[var(--text-secondary)]">
                                        Etykieta porcji
                                      </span>
                                      <input
                                        type="text"
                                        maxLength={40}
                                        value={draft.portionLabel}
                                        onChange={(e) =>
                                          updateFoodDraft(item.id, {
                                            portionLabel: e.target.value,
                                          })
                                        }
                                        className="w-full min-w-0 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2.5 py-1.5 text-sm text-[var(--text-primary)]"
                                      />
                                    </label>

                                    <label className="space-y-1">
                                      <span className="text-[11px] text-[var(--text-secondary)]">
                                        Gramatura (g)
                                      </span>
                                      <input
                                        type="number"
                                        min={1}
                                        max={2000}
                                        value={draft.baseGrams}
                                        onChange={(e) =>
                                          updateFoodDraft(item.id, {
                                            baseGrams: Number(e.target.value),
                                          })
                                        }
                                        className="w-full min-w-0 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2.5 py-1.5 text-sm text-[var(--text-primary)]"
                                      />
                                    </label>

                                    <label className="space-y-1">
                                      <span className="text-[11px] text-[var(--text-secondary)]">
                                        Kalorie (kcal)
                                      </span>
                                      <input
                                        type="number"
                                        min={0}
                                        max={5000}
                                        value={draft.calories}
                                        onChange={(e) =>
                                          updateFoodDraft(item.id, {
                                            calories: Number(e.target.value),
                                          })
                                        }
                                        className="w-full min-w-0 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2.5 py-1.5 text-sm text-[var(--text-primary)]"
                                      />
                                    </label>

                                    <label className="space-y-1">
                                      <span className="text-[11px] text-[var(--text-secondary)]">
                                        Białko (g)
                                      </span>
                                      <input
                                        type="number"
                                        step="0.1"
                                        min={0}
                                        max={300}
                                        value={draft.protein}
                                        onChange={(e) =>
                                          updateFoodDraft(item.id, {
                                            protein: Number(e.target.value),
                                          })
                                        }
                                        className="w-full min-w-0 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2.5 py-1.5 text-sm text-[var(--text-primary)]"
                                      />
                                    </label>

                                    <label className="space-y-1">
                                      <span className="text-[11px] text-[var(--text-secondary)]">
                                        Węgle (g)
                                      </span>
                                      <input
                                        type="number"
                                        step="0.1"
                                        min={0}
                                        max={600}
                                        value={draft.carbs}
                                        onChange={(e) =>
                                          updateFoodDraft(item.id, {
                                            carbs: Number(e.target.value),
                                          })
                                        }
                                        className="w-full min-w-0 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2.5 py-1.5 text-sm text-[var(--text-primary)]"
                                      />
                                    </label>

                                    <label className="space-y-1">
                                      <span className="text-[11px] text-[var(--text-secondary)]">
                                        Tłuszcze (g)
                                      </span>
                                      <input
                                        type="number"
                                        step="0.1"
                                        min={0}
                                        max={300}
                                        value={draft.fat}
                                        onChange={(e) =>
                                          updateFoodDraft(item.id, {
                                            fat: Number(e.target.value),
                                          })
                                        }
                                        className="w-full min-w-0 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2.5 py-1.5 text-sm text-[var(--text-primary)]"
                                      />
                                    </label>
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      )}

                      {checkedNonFoodItems.length > 0 && (
                        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/50 p-3 text-xs text-[var(--text-secondary)]">
                          <p className="font-medium text-[var(--text-primary)]">
                            Pozostałe kupione ({checkedNonFoodItems.length}, niespożywcze):
                          </p>
                          <p className="mt-1">
                            {checkedNonFoodItems.map((i) => i.name).join(', ')}
                          </p>
                        </div>
                      )}
                    </div>

                    {/* Optional Receipt Amount -> Log Expense */}
                    <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/70 p-3.5">
                      <label
                        htmlFor="checkout-receipt-amount"
                        className="flex items-center gap-1.5 text-xs font-medium text-[var(--text-primary)]"
                      >
                        <Receipt className="h-3.5 w-3.5 text-[var(--accent)]" />
                        <span>Kwota z paragonu (opcjonalnie)</span>
                      </label>
                      <p className="mt-0.5 text-[11px] text-[var(--text-secondary)]">
                        Wpisz sumę w zł, aby od razu zapisać wspólny wydatek w zakładce Finanse.
                      </p>
                      <div className="mt-2 flex items-center gap-2">
                        <input
                          id="checkout-receipt-amount"
                          type="text"
                          inputMode="decimal"
                          value={receiptAmountInput}
                          onChange={(e) => {
                            setReceiptAmountInput(e.target.value);
                            if (finishError) setFinishError(null);
                          }}
                          placeholder="np. 142.50"
                          className="min-h-[42px] min-w-0 flex-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 py-2 font-mono text-base text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] focus:outline-none"
                        />
                        <span className="shrink-0 font-mono text-sm font-semibold text-[var(--text-secondary)]">
                          zł
                        </span>
                      </div>
                    </div>

                    {/* LIST B: Nie kupione / Zabrakło (Y) */}
                    <div
                      className={`rounded-2xl border p-3.5 space-y-2 ${
                        finishSummary.missingItems.length > 0
                          ? 'border-amber-500/25 bg-amber-500/5'
                          : 'border-emerald-500/25 bg-emerald-500/5'
                      }`}
                    >
                      <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--text-primary)]">
                        <Bell
                          className={`h-3.5 w-3.5 ${
                            finishSummary.missingItems.length > 0
                              ? 'text-amber-400'
                              : 'text-emerald-400'
                          }`}
                        />
                        <span>
                          Nie kupione / Zabrakło ({finishSummary.missingItems.length})
                        </span>
                      </div>

                      {finishSummary.missingItems.length === 0 ? (
                        <p className="text-xs text-[var(--text-secondary)]">
                          Wszystkie produkty z listy są w koszyku! Wyślemy {partnerName ?? 'partnerowi'} krótkie potwierdzenie.
                        </p>
                      ) : (
                        <>
                          <p className="text-xs text-[var(--text-secondary)]">
                            Zostaną na liście, a {partnerName ?? 'partner'} dostanie powiadomienie z możliwością kliknięcia „Ja dokupię po drodze”:
                          </p>
                          <ul className="space-y-1 text-xs text-[var(--text-primary)]">
                            {finishSummary.missingItems.map((item) => (
                              <li key={item.id} className="flex items-center gap-2">
                                <span className="text-amber-400">•</span>
                                <span>
                                  {item.name}{' '}
                                  <span className="text-[var(--text-muted)]">
                                    ({item.quantity})
                                  </span>
                                </span>
                              </li>
                            ))}
                          </ul>
                        </>
                      )}
                    </div>

                    {finishError && (
                      <div
                        role="alert"
                        className="flex items-start gap-2 rounded-2xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-200"
                      >
                        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
                        <span>{finishError}</span>
                      </div>
                    )}
                  </div>

                  <div className="flex shrink-0 items-center justify-end gap-2.5 border-t border-[var(--border-subtle)] px-5 py-4">
                    <button
                      type="button"
                      disabled={finishing}
                      onClick={() => setShowFinishPreview(false)}
                      className="min-h-[44px] rounded-xl border border-[var(--border-subtle)] px-4 py-2 text-sm font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] disabled:opacity-40"
                    >
                      Anuluj
                    </button>
                    <button
                      type="button"
                      disabled={finishing}
                      onClick={() => void handleConfirmFinish()}
                      className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[var(--accent-solid)] px-4 py-2 text-sm font-semibold text-[var(--accent-solid-text)] disabled:opacity-50"
                    >
                      {finishing && <Loader2 className="h-4 w-4 animate-spin" />}
                      <span>
                        {finishing ? 'Zapisywanie...' : 'Zatwierdź wyjście ze sklepu'}
                      </span>
                    </button>
                  </div>
                </motion.div>
              </div>
            )}
          </AnimatePresence>
        </div>
      )}

      {/* TAB 2: DO MIESZKANIA */}
      {subTab === 'wishlist' && (
        <ApartmentWishlistView
          items={wishlist}
          comparisons={comparisons}
          onAddItem={onAddWishlistItem}
          onUpdateItem={onUpdateWishlistItem}
          onDeleteItem={onDeleteWishlistItem}
          onAddExpense={onAddExpense}
          onSaveComparison={onSaveComparison}
          onDeleteComparison={onDeleteComparison}
        />
      )}

      {/* TAB 3: PROMOCJE AI */}
      {subTab === 'promos' && (
        <PromoHunterView
          favoriteStores={favoriteStores}
          onUpdateFavoriteStores={onUpdateFavoriteStores}
          shoppingItems={items}
          wishlistItems={wishlist}
          remainingWeeklyBudgetPln={remainingWeeklyBudgetPln}
          onAddPromoDealToList={onAddPromoDealToList}
        />
      )}
    </div>
  );
}

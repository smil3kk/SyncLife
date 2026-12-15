import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  Check,
  ExternalLink,
  Link2,
  Loader2,
  Plus,
  Scale,
  Search,
  Sparkles,
  Trash2,
  Wallet,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';
import type {
  ApartmentRoom,
  Expense,
  HomeRoom,
  ProductComparison,
  WishlistItem,
  WishlistPriority,
  WishlistStatus,
  WishlistStoreLink,
} from '../../types/synclife';
import {
  ProductComparatorModal,
  type SaveComparisonPayload,
} from './ProductComparatorModal';
import { formatPln } from '../../utils/householdLogic';
import {
  APARTMENT_ROOMS,
  buildPolishStoreSearchUrls,
  calculateWishlistSummary,
  normalizeStoreUrl,
  WISHLIST_PRIORITIES,
  WISHLIST_ROOM_TABS,
  WISHLIST_STATUSES,
} from '../../utils/wishlistHelpers';
import {
  findCheapestDealWithGemini,
  isMissingApiKeyError,
  suggestMissingApartmentEssentialsWithGemini,
  type AiDealFinderResult,
  type EssentialsRoomScope,
  type SuggestedApartmentEssential,
} from '../../services/aiService';
import { useAiKey } from '../../context/AiKeyContext';
import { AiContentSkeleton } from '../common/ViewSkeleton';
import { EmptyState } from '../common/EmptyState';

export interface NewWishlistItemPayload {
  name: string;
  room: ApartmentRoom;
  estimatedPrice: number;
  priority: WishlistPriority;
  status?: WishlistStatus;
  notes?: string;
  links?: WishlistStoreLink[];
}

export type WishlistItemPatch = Partial<{
  name: string;
  room: ApartmentRoom;
  estimatedPrice: number;
  links: WishlistStoreLink[];
  priority: WishlistPriority;
  status: WishlistStatus;
  notes: string;
}>;

interface ApartmentWishlistViewProps {
  items: WishlistItem[];
  comparisons: ProductComparison[];
  onAddItem: (payload: NewWishlistItemPayload) => void | Promise<void>;
  onUpdateItem: (id: string, patch: WishlistItemPatch) => void | Promise<void>;
  onDeleteItem: (id: string) => void | Promise<void>;
  onAddExpense: (
    title: string,
    amount: number,
    category: Expense['category']
  ) => void | Promise<void>;
  onSaveComparison: (payload: SaveComparisonPayload) => Promise<void>;
  onDeleteComparison: (id: string) => Promise<void>;
}

const PRIORITY_STYLES: Record<WishlistPriority, string> = {
  Pilne: 'border-rose-400/35 bg-rose-500/12 text-rose-200',
  Średnie: 'border-amber-400/35 bg-amber-500/12 text-amber-200',
  'Na później': 'border-[var(--border-subtle)] bg-[var(--bg-canvas)]/70 text-[var(--text-secondary)]',
};

const STATUS_STYLES: Record<WishlistStatus, string> = {
  'Do kupienia':
    'border-[var(--border-subtle)] bg-[var(--bg-canvas)]/80 text-[var(--text-primary)]',
  'Szukamy okazji':
    'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent)]',
  Kupione:
    'border-emerald-400/35 bg-emerald-500/15 text-emerald-200',
};

export function ApartmentWishlistView({
  items,
  comparisons,
  onAddItem,
  onUpdateItem,
  onDeleteItem,
  onAddExpense,
  onSaveComparison,
  onDeleteComparison,
}: ApartmentWishlistViewProps) {
  const { openApiKeyModal } = useAiKey();
  const [selectedRoom, setSelectedRoom] = useState<HomeRoom>('Wszystkie');
  const [comparatorOpen, setComparatorOpen] = useState(false);

  // New item form state
  const [showAddForm, setShowAddForm] = useState(false);
  const [newName, setNewName] = useState('');
  const [newRoom, setNewRoom] = useState<ApartmentRoom>('Salon');
  const [newPrice, setNewPrice] = useState('');
  const [newPriority, setNewPriority] = useState<WishlistPriority>('Średnie');
  const [newStatus, setNewStatus] = useState<WishlistStatus>('Do kupienia');
  const [newNotes, setNewNotes] = useState('');
  const [newLinkLabel, setNewLinkLabel] = useState('');
  const [newLinkUrl, setNewLinkUrl] = useState('');
  const [newLinkPrice, setNewLinkPrice] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [submittingNew, setSubmittingNew] = useState(false);

  // Per-card inline "+ Dodaj link" state
  const [addingLinkForId, setAddingLinkForId] = useState<string | null>(null);
  const [linkLabelDraft, setLinkLabelDraft] = useState('');
  const [linkUrlDraft, setLinkUrlDraft] = useState('');
  const [linkPriceDraft, setLinkPriceDraft] = useState('');
  const [linkError, setLinkError] = useState<string | null>(null);

  // Expense sync confirmation modal when marking an item "Kupione"
  const [expensePromptItem, setExpensePromptItem] = useState<{
    name: string;
    amount: string;
  } | null>(null);
  const [expenseSyncedToast, setExpenseSyncedToast] = useState<string | null>(null);

  // AI Deal Finder bottom sheet state
  const [dealTargetItem, setDealTargetItem] = useState<WishlistItem | null>(null);
  const [dealLoading, setDealLoading] = useState(false);
  const [dealError, setDealError] = useState<string | null>(null);
  const [dealResult, setDealResult] = useState<AiDealFinderResult | null>(null);

  // AI Missing Essentials bottom sheet state
  const [essentialsOpen, setEssentialsOpen] = useState(false);
  const [essentialsScope, setEssentialsScope] = useState<EssentialsRoomScope>(
    'Całe mieszkanie 68 m²'
  );
  const [essentialsLoading, setEssentialsLoading] = useState(false);
  const [essentialsError, setEssentialsError] = useState<string | null>(null);
  const [essentialsList, setEssentialsList] = useState<
    SuggestedApartmentEssential[] | null
  >(null);
  const [savingEssentials, setSavingEssentials] = useState(false);

  const summary = useMemo(() => calculateWishlistSummary(items), [items]);

  const filteredItems = useMemo(() => {
    if (selectedRoom === 'Wszystkie') return items;
    return items.filter((item) => item.room === selectedRoom);
  }, [items, selectedRoom]);

  const showToast = (msg: string) => {
    setExpenseSyncedToast(msg);
    window.setTimeout(() => {
      setExpenseSyncedToast((prev) => (prev === msg ? null : prev));
    }, 3200);
  };

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = newName.trim();
    if (!trimmedName) {
      setFormError('Wpisz nazwę wyposażenia lub produktu do mieszkania.');
      return;
    }

    const parsedPrice = newPrice.trim()
      ? Number(newPrice.replace(',', '.'))
      : 0;
    if (Number.isNaN(parsedPrice) || parsedPrice < 0) {
      setFormError('Podaj poprawną szacunkową cenę w zł.');
      return;
    }

    const initialLinks: WishlistStoreLink[] = [];
    if (newLinkUrl.trim() || newLinkLabel.trim()) {
      const normalized = normalizeStoreUrl(newLinkUrl);
      if (!normalized) {
        setFormError('Podaj poprawny adres URL sklepu (np. https://allegro.pl/...).');
        return;
      }
      const linkPriceNum = newLinkPrice.trim()
        ? Number(newLinkPrice.replace(',', '.'))
        : null;
      initialLinks.push({
        label: newLinkLabel.trim() || 'Sklep',
        url: normalized,
        pricePln:
          linkPriceNum !== null && Number.isFinite(linkPriceNum) && linkPriceNum >= 0
            ? Math.round(linkPriceNum * 100) / 100
            : undefined,
      });
    }

    setFormError(null);
    setSubmittingNew(true);
    try {
      await onAddItem({
        name: trimmedName,
        room: newRoom,
        estimatedPrice: Math.round(parsedPrice * 100) / 100,
        priority: newPriority,
        status: newStatus,
        notes: newNotes.trim(),
        links: initialLinks,
      });

      if (newStatus === 'Kupione' && parsedPrice > 0) {
        setExpensePromptItem({
          name: trimmedName,
          amount: String(Math.round(parsedPrice * 100) / 100),
        });
      }

      setNewName('');
      setNewPrice('');
      setNewNotes('');
      setNewLinkLabel('');
      setNewLinkUrl('');
      setNewLinkPrice('');
      setNewStatus('Do kupienia');
      setShowAddForm(false);
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : 'Nie udało się zapisać pozycji.'
      );
    } finally {
      setSubmittingNew(false);
    }
  };

  const handleStatusChange = async (item: WishlistItem, nextStatus: WishlistStatus) => {
    if (item.status === nextStatus) return;
    await onUpdateItem(item.id, { status: nextStatus });

    if (nextStatus === 'Kupione') {
      const linkPrices = item.links
        .map((l) => l.pricePln)
        .filter((v): v is number => typeof v === 'number' && v > 0);
      const bestPrice =
        linkPrices.length > 0
          ? Math.min(...linkPrices)
          : item.estimatedPrice > 0
            ? item.estimatedPrice
            : 0;

      setExpensePromptItem({
        name: item.name,
        amount: bestPrice > 0 ? String(bestPrice) : '',
      });
    }
  };

  const handleConfirmExpenseSync = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!expensePromptItem) return;
    const num = Number(expensePromptItem.amount.replace(',', '.'));
    if (!Number.isFinite(num) || num <= 0) {
      setExpensePromptItem(null);
      return;
    }
    await onAddExpense(
      `Do mieszkania · ${expensePromptItem.name}`,
      Math.round(num * 100) / 100,
      'Dom'
    );
    showToast(`Dodano wydatek „${expensePromptItem.name}” (${formatPln(num)}) do Finansów!`);
    setExpensePromptItem(null);
  };

  const handleAddLinkSubmit = async (e: React.FormEvent, item: WishlistItem) => {
    e.preventDefault();
    const normalizedUrl = normalizeStoreUrl(linkUrlDraft);
    if (!normalizedUrl) {
      setLinkError('Wpisz poprawny link do sklepu (np. allegro.pl/...).');
      return;
    }

    let fallbackLabel = 'Oferta';
    try {
      fallbackLabel = new URL(normalizedUrl).hostname
        .replace(/^www\./i, '')
        .split('.')[0];
      fallbackLabel =
        fallbackLabel.charAt(0).toUpperCase() + fallbackLabel.slice(1);
    } catch {
      // Keep default
    }

    const parsedPrice = linkPriceDraft.trim()
      ? Number(linkPriceDraft.replace(',', '.'))
      : null;
    if (parsedPrice !== null && (Number.isNaN(parsedPrice) || parsedPrice < 0)) {
      setLinkError('Podaj poprawną cenę w zł lub zostaw puste.');
      return;
    }

    const nextLink: WishlistStoreLink = {
      label: (linkLabelDraft.trim() || fallbackLabel).slice(0, 60),
      url: normalizedUrl,
      ...(parsedPrice !== null
        ? { pricePln: Math.round(parsedPrice * 100) / 100 }
        : {}),
    };

    setLinkError(null);
    await onUpdateItem(item.id, {
      links: [...item.links, nextLink].slice(0, 15),
    });
    setAddingLinkForId(null);
    setLinkLabelDraft('');
    setLinkUrlDraft('');
    setLinkPriceDraft('');
  };

  const handleRemoveLink = async (item: WishlistItem, indexToRemove: number) => {
    const nextLinks = item.links.filter((_, idx) => idx !== indexToRemove);
    await onUpdateItem(item.id, { links: nextLinks });
  };

  // AI Deal Finder trigger
  const openDealFinder = async (item: WishlistItem) => {
    setDealTargetItem(item);
    setDealResult(null);
    setDealError(null);

    setDealLoading(true);
    try {
      const res = await findCheapestDealWithGemini({
        name: item.name,
        notes: item.notes,
        estimatedPrice: item.estimatedPrice,
      });
      setDealResult(res);
    } catch (err) {
      if (isMissingApiKeyError(err)) {
        setDealError(
          'Brak klucza Gemini API — dodaj swój klucz, aby uruchomić wyszukiwanie AI z Google Search, lub kliknij bezpośrednie linki sklepów poniżej.'
        );
        openApiKeyModal({
          reason:
            'Aby wyszukać najtańszą ofertę przez Gemini AI z Google Search, dodaj swój własny klucz Gemini API.',
          onKeySaved: () => {
            setDealError(null);
            void openDealFinder(item);
          },
        });
      } else {
        setDealError(
          err instanceof Error
            ? err.message
            : 'Nie udało się wyszukać najtańszej oferty AI.'
        );
      }
    } finally {
      setDealLoading(false);
    }
  };

  const handleSaveGroundedDealToItem = async (
    item: WishlistItem,
    sourceUrl: string,
    storeLabel: string,
    pricePln: number | null
  ) => {
    const nextLink: WishlistStoreLink = {
      label: storeLabel.slice(0, 60) || 'Oferta AI',
      url: sourceUrl,
      ...(pricePln !== null && pricePln > 0 ? { pricePln } : {}),
    };
    await onUpdateItem(item.id, {
      links: [...item.links, nextLink].slice(0, 15),
    });
    showToast(`Zapisano ofertę „${nextLink.label}” na karcie produktu!`);
  };

  // AI Missing Essentials trigger
  const runMissingEssentialsAi = async (scopeToRun: EssentialsRoomScope) => {
    setEssentialsError(null);
    setEssentialsList(null);
    setEssentialsLoading(true);
    try {
      const existingNames = items.map((i) => i.name);
      const suggestions = await suggestMissingApartmentEssentialsWithGemini(
        scopeToRun,
        existingNames
      );
      setEssentialsList(suggestions);
    } catch (err) {
      if (isMissingApiKeyError(err)) {
        setEssentialsError(err.message);
        openApiKeyModal({
          reason:
            'Aby wygenerować propozycje brakujących rzeczy do mieszkania, dodaj swój własny klucz Gemini API.',
          onKeySaved: () => {
            setEssentialsError(null);
            void runMissingEssentialsAi(scopeToRun);
          },
        });
      } else {
        setEssentialsError(
          err instanceof Error
            ? err.message
            : 'Nie udało się wygenerować listy brakujących rzeczy.'
        );
      }
    } finally {
      setEssentialsLoading(false);
    }
  };

  const handleAddSelectedEssentials = async () => {
    if (!essentialsList) return;
    const selected = essentialsList.filter((s) => s.selected);
    if (selected.length === 0) return;

    setSavingEssentials(true);
    try {
      for (const item of selected) {
        await onAddItem({
          name: item.name,
          room: item.room,
          estimatedPrice: item.estimatedPrice,
          priority: item.priority,
          status: 'Do kupienia',
          notes: item.reason,
          links: [],
        });
      }
      showToast(`Dodano ${selected.length} propozycji AI do listy Do Mieszkania!`);
      setEssentialsOpen(false);
      setEssentialsList(null);
    } catch (err) {
      setEssentialsError(
        err instanceof Error ? err.message : 'Nie udało się zapisać wybranych pozycji.'
      );
    } finally {
      setSavingEssentials(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Toast notification */}
      <AnimatePresence>
        {expenseSyncedToast && (
          <motion.div
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            role="status"
            className="flex items-center gap-2 rounded-2xl border border-emerald-500/30 bg-emerald-500/12 px-4 py-3 text-xs font-medium text-emerald-200"
          >
            <Check className="h-4 w-4 shrink-0 text-emerald-400" />
            <span>{expenseSyncedToast}</span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* 1. BUDGET PROGRESS HEADER + AI MISSING ESSENTIALS & ADD BUTTONS */}
      <section
        aria-label="Podsumowanie budżetu wyposażenia mieszkania"
        className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4 sm:p-5 space-y-4"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="grid grid-cols-2 gap-4 sm:gap-8">
            <div>
              <p className="text-xs text-[var(--text-secondary)]">Do wydania</p>
              <p className="mt-0.5 font-mono text-lg font-semibold text-[var(--text-primary)] tabular-nums sm:text-xl">
                {formatPln(summary.toSpendPln)}
              </p>
            </div>
            <div>
              <p className="text-xs text-[var(--text-secondary)]">Kupione</p>
              <p className="mt-0.5 font-mono text-lg font-semibold text-emerald-400 tabular-nums sm:text-xl">
                {formatPln(summary.boughtPln)}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setComparatorOpen(true)}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-3.5 py-2 text-xs font-semibold text-[var(--text-primary)] transition-colors hover:border-[var(--accent-border)] hover:text-[var(--accent)]"
            >
              <Scale className="h-3.5 w-3.5 text-[var(--accent)]" />
              <span>AI Porównywarka</span>
              {comparisons.length > 0 && (
                <span className="rounded-md bg-[var(--accent-soft)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--accent)] tabular-nums">
                  {comparisons.length}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => {
                setEssentialsOpen(true);
                setEssentialsError(null);
              }}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[var(--accent-border)] bg-[var(--accent-soft)] px-3.5 py-2 text-xs font-semibold text-[var(--accent)] transition-opacity hover:opacity-90"
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span>AI: Czego nam brakuje?</span>
            </button>

            <button
              type="button"
              onClick={() => {
                if (selectedRoom !== 'Wszystkie') setNewRoom(selectedRoom);
                setShowAddForm((v) => !v);
                setFormError(null);
              }}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[var(--accent-solid)] px-3.5 py-2 text-xs font-semibold text-[var(--accent-solid-text)] transition-opacity hover:opacity-90"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>{showAddForm ? 'Zamknij formularz' : 'Dodaj rzecz'}</span>
            </button>
          </div>
        </div>

        {/* Visual completion bar */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
            <span>
              Postęp urządzania: {summary.boughtCount} z {summary.totalCount} kupione
            </span>
            <span className="font-mono font-semibold text-[var(--accent)] tabular-nums">
              {summary.percentComplete}%
            </span>
          </div>
          <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--bg-canvas)]">
            <motion.div
              initial={{ width: 0 }}
              animate={{ width: `${summary.percentComplete}%` }}
              transition={{ duration: 0.35, ease: 'easeOut' }}
              className="h-full rounded-full bg-[var(--accent)]"
            />
          </div>
        </div>
      </section>

      {/* Inline Add New Wishlist Item Form */}
      <AnimatePresence>
        {showAddForm && (
          <motion.form
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            onSubmit={(e) => void handleCreateSubmit(e)}
            className="rounded-2xl border border-[var(--accent-border)] bg-[var(--bg-card)] p-4 sm:p-5 space-y-3.5"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                Nowa rzecz do mieszkania (68 m²)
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
              <div className="sm:col-span-6">
                <label
                  htmlFor="wish-new-name"
                  className="mb-1 block text-xs text-[var(--text-secondary)]"
                >
                  Nazwa rzeczy
                </label>
                <input
                  id="wish-new-name"
                  type="text"
                  value={newName}
                  onChange={(e) => {
                    setNewName(e.target.value);
                    if (formError) setFormError(null);
                  }}
                  placeholder="np. Regał KALLAX, Czajnik z regulacją temp."
                  maxLength={120}
                  className="min-h-[44px] w-full min-w-0 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3.5 py-2 text-base text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] focus:outline-none"
                />
              </div>

              <div className="sm:col-span-3">
                <label
                  htmlFor="wish-new-room"
                  className="mb-1 block text-xs text-[var(--text-secondary)]"
                >
                  Pomieszczenie
                </label>
                <select
                  id="wish-new-room"
                  value={newRoom}
                  onChange={(e) => setNewRoom(e.target.value as ApartmentRoom)}
                  className="min-h-[44px] w-full min-w-0 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 text-base text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
                >
                  {APARTMENT_ROOMS.map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </select>
              </div>

              <div className="sm:col-span-3">
                <label
                  htmlFor="wish-new-price"
                  className="mb-1 block text-xs text-[var(--text-secondary)]"
                >
                  Szacowana cena (zł)
                </label>
                <input
                  id="wish-new-price"
                  type="text"
                  inputMode="decimal"
                  value={newPrice}
                  onChange={(e) => setNewPrice(e.target.value)}
                  placeholder="np. 199"
                  className="min-h-[44px] w-full min-w-0 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 font-mono text-base text-[var(--text-primary)] placeholder:font-sans placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] focus:outline-none"
                />
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-12">
              <div className="sm:col-span-3">
                <label
                  htmlFor="wish-new-priority"
                  className="mb-1 block text-xs text-[var(--text-secondary)]"
                >
                  Priorytet
                </label>
                <select
                  id="wish-new-priority"
                  value={newPriority}
                  onChange={(e) =>
                    setNewPriority(e.target.value as WishlistPriority)
                  }
                  className="min-h-[44px] w-full min-w-0 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 text-base text-[var(--text-primary)]"
                >
                  {WISHLIST_PRIORITIES.map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </select>
              </div>

              <div className="sm:col-span-3">
                <label
                  htmlFor="wish-new-status"
                  className="mb-1 block text-xs text-[var(--text-secondary)]"
                >
                  Status
                </label>
                <select
                  id="wish-new-status"
                  value={newStatus}
                  onChange={(e) =>
                    setNewStatus(e.target.value as WishlistStatus)
                  }
                  className="min-h-[44px] w-full min-w-0 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 text-base text-[var(--text-primary)]"
                >
                  {WISHLIST_STATUSES.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>

              <div className="sm:col-span-6">
                <label
                  htmlFor="wish-new-notes"
                  className="mb-1 block text-xs text-[var(--text-secondary)]"
                >
                  Notatka (wymiary, kolor, model)
                </label>
                <input
                  id="wish-new-notes"
                  type="text"
                  value={newNotes}
                  onChange={(e) => setNewNotes(e.target.value)}
                  placeholder="np. Szerokość max 80 cm, biały mat"
                  maxLength={600}
                  className="min-h-[44px] w-full min-w-0 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3.5 py-2 text-base text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
                />
              </div>
            </div>

            {/* Optional initial store link */}
            <div className="grid gap-2.5 border-t border-[var(--border-subtle)] pt-3 sm:grid-cols-12">
              <div className="sm:col-span-3">
                <input
                  type="text"
                  value={newLinkLabel}
                  onChange={(e) => setNewLinkLabel(e.target.value)}
                  placeholder="Sklep (np. IKEA)"
                  maxLength={60}
                  className="min-h-[40px] w-full min-w-0 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-1.5 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
                />
              </div>
              <div className="sm:col-span-6">
                <input
                  type="text"
                  value={newLinkUrl}
                  onChange={(e) => setNewLinkUrl(e.target.value)}
                  placeholder="Link do sklepu (opcjonalnie, https://...)"
                  className="min-h-[40px] w-full min-w-0 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-1.5 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
                />
              </div>
              <div className="sm:col-span-3">
                <input
                  type="text"
                  inputMode="decimal"
                  value={newLinkPrice}
                  onChange={(e) => setNewLinkPrice(e.target.value)}
                  placeholder="Cena w linku (zł)"
                  className="min-h-[40px] w-full min-w-0 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-1.5 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
                />
              </div>
            </div>

            {formError && (
              <p role="alert" className="text-xs text-rose-400">
                {formError}
              </p>
            )}

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowAddForm(false)}
                className="min-h-[42px] rounded-xl border border-[var(--border-subtle)] px-4 py-2 text-xs font-medium text-[var(--text-secondary)]"
              >
                Anuluj
              </button>
              <button
                type="submit"
                disabled={submittingNew}
                className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-[var(--accent-solid)] px-4 py-2 text-xs font-semibold text-[var(--accent-solid-text)] disabled:opacity-50"
              >
                {submittingNew && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                <span>Zapisz na liście</span>
              </button>
            </div>
          </motion.form>
        )}
      </AnimatePresence>

      {/* EXPENSE SYNC PROMPT ("Dodać tę kwotę do Wydatków?") */}
      <AnimatePresence>
        {expensePromptItem && (
          <motion.form
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            onSubmit={(e) => void handleConfirmExpenseSync(e)}
            className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-400/35 bg-emerald-500/10 p-4"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-500/20 text-emerald-300">
                <Wallet className="h-4 w-4" />
              </span>
              <div className="min-w-0">
                <p className="text-sm font-semibold text-[var(--text-primary)]">
                  Dodać tę kwotę do Wydatków?
                </p>
                <p className="truncate text-xs text-[var(--text-secondary)]">
                  Kupiono: {expensePromptItem.name}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1.5">
                <input
                  type="text"
                  inputMode="decimal"
                  value={expensePromptItem.amount}
                  onChange={(e) =>
                    setExpensePromptItem((prev) =>
                      prev ? { ...prev, amount: e.target.value } : prev
                    )
                  }
                  placeholder="Kwota"
                  className="h-10 w-24 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-2.5 text-right font-mono text-sm text-[var(--text-primary)]"
                />
                <span className="text-xs text-[var(--text-secondary)]">zł</span>
              </div>
              <button
                type="submit"
                className="min-h-[40px] rounded-xl bg-[var(--accent-solid)] px-3.5 py-1.5 text-xs font-semibold text-[var(--accent-solid-text)]"
              >
                Dodaj do Wydatków
              </button>
              <button
                type="button"
                onClick={() => setExpensePromptItem(null)}
                className="min-h-[40px] rounded-xl border border-[var(--border-subtle)] px-3 py-1.5 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              >
                Pomiń
              </button>
            </div>
          </motion.form>
        )}
      </AnimatePresence>

      {/* 2. SCROLLABLE 9-ROOM FILTER PILLS */}
      <div
        className="flex gap-2 overflow-x-auto pb-1 no-scrollbar"
        role="group"
        aria-label="Filtruj według pomieszczenia"
      >
        {WISHLIST_ROOM_TABS.map((room) => {
          const isSelected = selectedRoom === room;
          const count =
            room === 'Wszystkie'
              ? items.length
              : items.filter((w) => w.room === room).length;

          return (
            <button
              key={room}
              type="button"
              onClick={() => setSelectedRoom(room)}
              aria-pressed={isSelected}
              className={`inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-medium whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring-focus)] ${
                isSelected
                  ? 'bg-[var(--accent-solid)] text-[var(--accent-solid-text)]'
                  : 'border border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <span>{room}</span>
              {count > 0 && (
                <span
                  className={`font-mono text-[10px] tabular-nums ${
                    isSelected ? 'opacity-80' : 'text-[var(--text-muted)]'
                  }`}
                >
                  {count}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* 3. RICH WISHLIST CARDS */}
      {filteredItems.length === 0 ? (
        <EmptyState
          icon={Sparkles}
          tone="indigo"
          title={
            selectedRoom === 'Wszystkie'
              ? 'Lista zakupów do mieszkania jest pusta'
              : `Brak pozycji w sekcji „${selectedRoom}”`
          }
          description="Dodaj wymarzone meble lub sprzęt powyżej albo pozwól AI podpowiedzieć brakujące wyposażenie."
          action={
            selectedRoom !== 'Wszystkie'
              ? {
                  label: 'Pokaż wszystkie pokoje',
                  onClick: () => setSelectedRoom('Wszystkie'),
                }
              : {
                  label: 'Uruchom podpowiedzi AI',
                  icon: Sparkles,
                  onClick: () => setEssentialsOpen(true),
                }
          }
        />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          {filteredItems.map((item) => {
            const isBought = item.status === 'Kupione';
            const isAddingLink = addingLinkForId === item.id;

            return (
              <article
                key={item.id}
                className={`flex flex-col justify-between rounded-2xl border bg-[var(--bg-card)] p-4 sm:p-5 transition-opacity ${
                  isBought
                    ? 'border-[var(--border-subtle)] opacity-80'
                    : 'border-[var(--border-subtle)]'
                }`}
              >
                <div className="space-y-3">
                  {/* Top row: Name + Estimated Price + Delete */}
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h3
                        className={`text-sm font-semibold leading-snug ${
                          isBought
                            ? 'text-[var(--text-muted)] line-through'
                            : 'text-[var(--text-primary)]'
                        }`}
                      >
                        {item.name}
                      </h3>
                      <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[11px]">
                        <span className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/70 px-2 py-0.5 text-[var(--text-secondary)]">
                          {item.room}
                        </span>
                        <span
                          className={`rounded-md border px-2 py-0.5 font-medium ${PRIORITY_STYLES[item.priority]}`}
                        >
                          {item.priority}
                        </span>
                        {item.addedByName && (
                          <span className="text-[var(--text-muted)]">
                            · {item.addedByName}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-1.5">
                      <span className="font-mono text-sm font-semibold text-[var(--accent)] tabular-nums">
                        {item.estimatedPrice > 0
                          ? formatPln(item.estimatedPrice)
                          : '— zł'}
                      </span>
                      <button
                        type="button"
                        onClick={() => void onDeleteItem(item.id)}
                        aria-label={`Usuń ${item.name}`}
                        className="flex h-8 w-8 items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-rose-500/10 hover:text-rose-400"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Notes */}
                  {item.notes && (
                    <p className="rounded-xl bg-[var(--bg-canvas)]/60 px-3 py-2 text-xs leading-relaxed text-[var(--text-secondary)]">
                      {item.notes}
                    </p>
                  )}

                  {/* Multiple Clickable Store Links */}
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {item.links.map((link, idx) => (
                        <div
                          key={`${link.url}-${idx}`}
                          className="inline-flex items-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/70 text-xs"
                        >
                          <a
                            href={link.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex min-h-[34px] items-center gap-1.5 px-2.5 py-1 font-medium text-[var(--text-primary)] hover:text-[var(--accent)]"
                          >
                            <span>
                              {link.label}
                              {typeof link.pricePln === 'number'
                                ? ` – ${formatPln(link.pricePln)}`
                                : ''}
                            </span>
                            <ExternalLink className="h-3 w-3 text-[var(--text-muted)]" />
                          </a>
                          <button
                            type="button"
                            onClick={() => void handleRemoveLink(item, idx)}
                            aria-label={`Usuń link ${link.label}`}
                            className="pr-2 text-[var(--text-muted)] hover:text-rose-400"
                          >
                            <X className="h-3 w-3" />
                          </button>
                        </div>
                      ))}

                      <button
                        type="button"
                        onClick={() => {
                          setAddingLinkForId(isAddingLink ? null : item.id);
                          setLinkLabelDraft('');
                          setLinkUrlDraft('');
                          setLinkPriceDraft('');
                          setLinkError(null);
                        }}
                        className="inline-flex min-h-[34px] items-center gap-1 rounded-xl border border-dashed border-[var(--border-strong)] px-2.5 py-1 text-xs font-medium text-[var(--text-secondary)] hover:border-[var(--accent)] hover:text-[var(--accent)]"
                      >
                        <Link2 className="h-3 w-3" />
                        <span>+ Dodaj link</span>
                      </button>
                    </div>

                    {/* Inline "+ Dodaj link" form */}
                    {isAddingLink && (
                      <form
                        onSubmit={(e) => void handleAddLinkSubmit(e, item)}
                        className="space-y-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/80 p-2.5"
                      >
                        <div className="grid grid-cols-2 gap-2">
                          <input
                            type="text"
                            value={linkLabelDraft}
                            onChange={(e) => setLinkLabelDraft(e.target.value)}
                            placeholder="Sklep (np. Allegro)"
                            maxLength={60}
                            className="min-h-[36px] min-w-0 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2.5 py-1 text-xs text-[var(--text-primary)]"
                          />
                          <input
                            type="text"
                            inputMode="decimal"
                            value={linkPriceDraft}
                            onChange={(e) => setLinkPriceDraft(e.target.value)}
                            placeholder="Cena w zł (opcj.)"
                            className="min-h-[36px] min-w-0 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2.5 py-1 font-mono text-xs text-[var(--text-primary)]"
                          />
                        </div>
                        <div className="flex gap-2">
                          <input
                            type="text"
                            value={linkUrlDraft}
                            onChange={(e) => {
                              setLinkUrlDraft(e.target.value);
                              if (linkError) setLinkError(null);
                            }}
                            placeholder="https://allegro.pl/oferta/..."
                            className="min-h-[36px] min-w-0 flex-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2.5 py-1 text-xs text-[var(--text-primary)]"
                          />
                          <button
                            type="submit"
                            className="min-h-[36px] shrink-0 rounded-lg bg-[var(--accent-solid)] px-3 text-xs font-semibold text-[var(--accent-solid-text)]"
                          >
                            Dodaj
                          </button>
                        </div>
                        {linkError && (
                          <p className="text-[11px] text-rose-400">{linkError}</p>
                        )}
                      </form>
                    )}
                  </div>
                </div>

                {/* Card Footer: Status selector + "Szukaj najtaniej (AI)" */}
                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-subtle)] pt-3.5">
                  <select
                    aria-label={`Status dla ${item.name}`}
                    value={item.status}
                    onChange={(e) =>
                      void handleStatusChange(
                        item,
                        e.target.value as WishlistStatus
                      )
                    }
                    className={`min-h-[38px] rounded-xl border px-2.5 py-1.5 text-xs font-semibold focus:outline-none ${STATUS_STYLES[item.status]}`}
                  >
                    {WISHLIST_STATUSES.map((st) => (
                      <option
                        key={st}
                        value={st}
                        className="bg-[var(--bg-card)] text-[var(--text-primary)]"
                      >
                        {st}
                      </option>
                    ))}
                  </select>

                  <button
                    type="button"
                    onClick={() => void openDealFinder(item)}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[var(--accent-border)] bg-[var(--accent-soft)] px-3 py-1.5 text-xs font-semibold text-[var(--accent)] transition-opacity hover:opacity-90"
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    <span>Szukaj najtaniej (AI)</span>
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* ================================================================= */}
      {/* BOTTOM SHEET 1: AI DEAL FINDER ("Szukaj najtaniej (AI)")           */}
      {/* ================================================================= */}
      <AnimatePresence>
        {dealTargetItem && (
          <div
            className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-4"
            role="dialog"
            aria-modal="true"
            aria-labelledby="ai-deal-finder-title"
          >
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setDealTargetItem(null)}
              className="fixed inset-0 bg-black/75 backdrop-blur-sm"
            />

            <motion.div
              initial={{ opacity: 0, y: 28 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 20 }}
              transition={{ duration: 0.18 }}
              className="obsidian-modal relative z-10 flex max-h-[88vh] w-full max-w-lg flex-col overflow-hidden rounded-t-3xl sm:rounded-2xl"
            >
              <div className="flex shrink-0 items-center justify-between border-b border-[var(--border-subtle)] px-5 py-4">
                <div className="min-w-0">
                  <h3
                    id="ai-deal-finder-title"
                    className="truncate text-base font-semibold tracking-tight text-[var(--text-primary)]"
                  >
                    Szukaj najtaniej (AI)
                  </h3>
                  <p className="truncate text-xs text-[var(--text-secondary)]">
                    {dealTargetItem.name}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setDealTargetItem(null)}
                  aria-label="Zamknij wyszukiwarkę ofert"
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4 safe-bottom">
                {dealLoading && (
                  <AiContentSkeleton label="Gemini przeszukuje polskie sklepy (Ceneo, Allegro, IKEA, Pepper)..." />
                )}

                {dealError && (
                  <div
                    role="alert"
                    className="flex items-start gap-2.5 rounded-2xl border border-amber-500/30 bg-amber-500/10 p-3.5 text-xs leading-relaxed text-amber-200"
                  >
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
                    <span>{dealError}</span>
                  </div>
                )}

                {dealResult && (
                  <div className="space-y-3.5">
                    {/* Lowest price & store highlight */}
                    <div className="rounded-2xl border border-[var(--accent-border)] bg-[var(--accent-soft)] p-4">
                      <div className="flex flex-wrap items-baseline justify-between gap-2">
                        <div>
                          <p className="text-[11px] font-medium uppercase tracking-wider text-[var(--text-secondary)]">
                            Najniższa znaleziona cena
                          </p>
                          <p className="mt-1 font-mono text-2xl font-bold text-[var(--accent)] tabular-nums">
                            {dealResult.lowestPricePln !== null
                              ? formatPln(dealResult.lowestPricePln)
                              : 'Sprawdź linki'}
                          </p>
                        </div>
                        <span className="rounded-xl bg-[var(--bg-card)]/80 px-3 py-1.5 text-xs font-semibold text-[var(--text-primary)]">
                          {dealResult.storeName}
                        </span>
                      </div>

                      <div className="mt-3 border-t border-[var(--accent-border)]/50 pt-3">
                        <p className="text-[11px] font-semibold text-[var(--text-primary)]">
                          Czy to dobra cena i na co uważać?
                        </p>
                        <p className="mt-1 text-xs leading-relaxed text-[var(--text-primary)]/90">
                          {dealResult.verdict}
                        </p>
                      </div>
                    </div>

                    {/* Verified Grounded URLs */}
                    {dealResult.sources.length > 0 && (
                      <div className="space-y-2">
                        <p className="text-xs font-semibold text-[var(--text-primary)]">
                          Zweryfikowane źródła z Google Search ({dealResult.sources.length})
                        </p>
                        <ul className="space-y-1.5">
                          {dealResult.sources.map((src) => (
                            <li
                              key={src.url}
                              className="flex items-center justify-between gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/75 px-3 py-2"
                            >
                              <a
                                href={src.url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="flex min-w-0 flex-1 items-center gap-2 text-xs font-medium text-[var(--text-primary)] hover:text-[var(--accent)]"
                              >
                                <ExternalLink className="h-3.5 w-3.5 shrink-0 text-[var(--accent)]" />
                                <span className="truncate">{src.title}</span>
                              </a>
                              <button
                                type="button"
                                onClick={() =>
                                  void handleSaveGroundedDealToItem(
                                    dealTargetItem,
                                    src.url,
                                    src.title,
                                    dealResult.lowestPricePln
                                  )
                                }
                                className="shrink-0 rounded-lg bg-[var(--accent-soft)] px-2.5 py-1 text-[11px] font-semibold text-[var(--accent)] hover:opacity-90"
                              >
                                + Zapisz link
                              </button>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>
                )}

                {/* Always-visible 1-tap Backup Polish Store Search Buttons */}
                <div className="border-t border-[var(--border-subtle)] pt-3.5 space-y-2">
                  <p className="text-xs font-medium text-[var(--text-secondary)]">
                    Otwórz bezpośrednie wyszukiwanie w sklepach:
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    {buildPolishStoreSearchUrls(dealTargetItem.name).map((store) => (
                      <a
                        key={store.id}
                        href={store.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex min-h-[42px] items-center justify-between gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/80 px-3 py-2 text-xs font-semibold text-[var(--text-primary)] transition-colors hover:border-[var(--accent-border)] hover:text-[var(--accent)]"
                      >
                        <span className="flex items-center gap-1.5">
                          <Search className="h-3.5 w-3.5 text-[var(--accent)]" />
                          <span>{store.label}</span>
                        </span>
                        <ExternalLink className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                      </a>
                    ))}
                  </div>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* ================================================================= */}
      {/* BOTTOM SHEET 2: AI MISSING ESSENTIALS ("AI: Czego nam brakuje?")   */}
      {/* ================================================================= */}
      <AnimatePresence>
        {essentialsOpen && (
          <div
            className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-4"
            role="dialog"
            aria-modal="true"
            aria-labelledby="ai-essentials-title"
          >
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setEssentialsOpen(false)}
              className="fixed inset-0 bg-black/75 backdrop-blur-sm"
            />

            <motion.div
              initial={{ opacity: 0, y: 28 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 20 }}
              transition={{ duration: 0.18 }}
              className="obsidian-modal relative z-10 flex max-h-[90vh] w-full max-w-lg flex-col overflow-hidden rounded-t-3xl sm:rounded-2xl"
            >
              <div className="flex shrink-0 items-center justify-between border-b border-[var(--border-subtle)] px-5 py-4">
                <div>
                  <h3
                    id="ai-essentials-title"
                    className="text-base font-semibold tracking-tight text-[var(--text-primary)]"
                  >
                    AI: Czego nam brakuje?
                  </h3>
                  <p className="text-xs text-[var(--text-secondary)]">
                    Praktyczne rzeczy do mieszkania 68 m², których nie macie jeszcze na liście
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setEssentialsOpen(false)}
                  aria-label="Zamknij podpowiedzi AI"
                  className="flex h-10 w-10 items-center justify-center rounded-xl text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4 safe-bottom">
                <div>
                  <p className="mb-2 text-xs font-medium text-[var(--text-secondary)]">
                    Wybierz strefę mieszkania
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {(
                      ['Całe mieszkanie 68 m²', ...APARTMENT_ROOMS] as EssentialsRoomScope[]
                    ).map((scope) => {
                      const active = essentialsScope === scope;
                      return (
                        <button
                          key={scope}
                          type="button"
                          onClick={() => setEssentialsScope(scope)}
                          aria-pressed={active}
                          className={`min-h-[34px] rounded-xl border px-3 py-1.5 text-xs font-medium transition-colors ${
                            active
                              ? 'border-[var(--accent-border)] bg-[var(--accent-solid)] text-[var(--accent-solid-text)]'
                              : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)]/70 text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                          }`}
                        >
                          {scope}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <button
                  type="button"
                  disabled={essentialsLoading}
                  onClick={() => void runMissingEssentialsAi(essentialsScope)}
                  className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-[var(--accent-solid)] px-4 py-2.5 text-sm font-semibold text-[var(--accent-solid-text)] transition-opacity hover:opacity-90 disabled:opacity-50"
                >
                  {essentialsLoading ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      <span>Generowanie listy dla „{essentialsScope}”...</span>
                    </>
                  ) : (
                    <>
                      <Sparkles className="h-4 w-4" />
                      <span>Generuj propozycje AI</span>
                    </>
                  )}
                </button>

                {essentialsLoading && (
                  <AiContentSkeleton label={`AI dobiera brakujące wyposażenie dla „${essentialsScope}”...`} />
                )}

                {essentialsError && (
                  <div
                    role="alert"
                    className="flex items-start gap-2.5 rounded-2xl border border-amber-500/30 bg-amber-500/10 p-3.5 text-xs leading-relaxed text-amber-200"
                  >
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
                    <span>{essentialsError}</span>
                  </div>
                )}

                {essentialsList && essentialsList.length > 0 && (
                  <div className="space-y-3">
                    <ul className="space-y-2">
                      {essentialsList.map((suggestion) => (
                        <li key={suggestion.id}>
                          <button
                            type="button"
                            aria-pressed={suggestion.selected}
                            onClick={() =>
                              setEssentialsList((prev) =>
                                prev
                                  ? prev.map((entry) =>
                                      entry.id === suggestion.id
                                        ? { ...entry, selected: !entry.selected }
                                        : entry
                                    )
                                  : prev
                              )
                            }
                            className={`flex w-full items-start gap-3 rounded-2xl border p-3.5 text-left transition-colors ${
                              suggestion.selected
                                ? 'border-[var(--accent-border)] bg-[var(--accent-soft)]/50'
                                : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)]/60 opacity-75'
                            }`}
                          >
                            <span
                              className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-lg border ${
                                suggestion.selected
                                  ? 'border-[var(--accent)] bg-[var(--accent)] text-[#0A0A0C]'
                                  : 'border-[var(--border-strong)] bg-[var(--bg-card)] text-transparent'
                              }`}
                            >
                              <Check className="h-3.5 w-3.5" strokeWidth={1.75} />
                            </span>
                            <div className="min-w-0 flex-1">
                              <div className="flex items-baseline justify-between gap-2">
                                <p className="text-sm font-semibold text-[var(--text-primary)]">
                                  {suggestion.name}
                                </p>
                                <span className="shrink-0 font-mono text-xs font-semibold text-[var(--accent)] tabular-nums">
                                  ~{formatPln(suggestion.estimatedPrice)}
                                </span>
                              </div>
                              <p className="mt-0.5 text-[11px] text-[var(--text-muted)]">
                                {suggestion.room} · {suggestion.priority}
                              </p>
                              <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">
                                {suggestion.reason}
                              </p>
                            </div>
                          </button>
                        </li>
                      ))}
                    </ul>

                    <button
                      type="button"
                      disabled={
                        savingEssentials ||
                        essentialsList.filter((s) => s.selected).length === 0
                      }
                      onClick={() => void handleAddSelectedEssentials()}
                      className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-[var(--accent-solid)] px-4 py-2.5 text-sm font-semibold text-[var(--accent-solid-text)] disabled:opacity-40"
                    >
                      {savingEssentials ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Plus className="h-4 w-4" />
                      )}
                      <span>
                        Dodaj zaznaczone (
                        {essentialsList.filter((s) => s.selected).length})
                      </span>
                    </button>
                  </div>
                )}
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* ================================================================= */}
      {/* MODAL 3: AI PORÓWNYWARKA PRODUKTÓW                                 */}
      {/* ================================================================= */}
      <ProductComparatorModal
        open={comparatorOpen}
        onClose={() => setComparatorOpen(false)}
        comparisons={comparisons}
        onSaveComparison={onSaveComparison}
        onDeleteComparison={onDeleteComparison}
        onAddToWishlist={onAddItem}
      />
    </div>
  );
}

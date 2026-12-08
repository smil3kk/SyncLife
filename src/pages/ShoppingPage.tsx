import React, { useState } from 'react';
import {
  Check,
  CheckCircle2,
  ExternalLink,
  Plus,
  ShoppingBag,
  Sparkles,
  Store,
} from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';
import type {
  HomeRoom,
  ShoppingCategory,
  ShoppingItem,
  WishlistItem,
} from '../types/synclife';
import {
  buildShoppingFinishSummary,
  formatPln,
  groupShoppingItems,
} from '../utils/householdLogic';

// TODO (Antigravity): Connect to Firestore collections `shoppingItems`, `wishlistItems`, and Gemini AI promotions Cloud Function

type ShoppingSubTab = 'list' | 'wishlist' | 'promos';

interface ShoppingPageProps {
  items: ShoppingItem[];
  onToggleItem: (id: string) => void;
  onAddItem: (name: string, quantity: string, category: ShoppingCategory) => void;
  onFinishShopping: (boughtIds: string[], missingNames: string[]) => void;
  wishlist: WishlistItem[];
  onToggleWishlistPurchased: (id: string) => void;
  favoriteStores: string[];
}

const SUB_TABS: { id: ShoppingSubTab; label: string }[] = [
  { id: 'list', label: 'Lista' },
  { id: 'wishlist', label: 'Do Mieszkania' },
  { id: 'promos', label: 'Promocje AI' },
];

const ROOM_FILTERS: HomeRoom[] = ['Wszystkie', 'Salon', 'Kuchnia', 'Sypialnia', 'Łazienka'];

const CATEGORIES: ShoppingCategory[] = [
  'Warzywa i owoce',
  'Nabiał i jajka',
  'Pieczywo i suche',
  'Dla kota',
  'Chemia i dom',
];

export function ShoppingPage({
  items,
  onToggleItem,
  onAddItem,
  onFinishShopping,
  wishlist,
  onToggleWishlistPurchased,
  favoriteStores,
}: ShoppingPageProps) {
  const [subTab, setSubTab] = useState<ShoppingSubTab>('list');

  // Lista state
  const [newName, setNewName] = useState('');
  const [newQty, setNewQty] = useState('1 szt.');
  const [newCategory, setNewCategory] = useState<ShoppingCategory>('Warzywa i owoce');
  const [formError, setFormError] = useState('');
  const [showFinishPreview, setShowFinishPreview] = useState(false);

  // Do Mieszkania state
  const [selectedRoom, setSelectedRoom] = useState<HomeRoom>('Wszystkie');

  // Promocje AI state
  const [selectedStores, setSelectedStores] = useState<string[]>(['Biedronka', 'Lidl']);
  const [promoPreviewTriggered, setPromoPreviewTriggered] = useState(false);

  const grouped = groupShoppingItems(items);
  const finishSummary = buildShoppingFinishSummary(items);
  const checkedCount = finishSummary.boughtItems.length;

  const filteredWishlist =
    selectedRoom === 'Wszystkie'
      ? wishlist
      : wishlist.filter((w) => w.room === selectedRoom);

  const handleAddSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newName.trim();
    if (!trimmed) {
      setFormError('Wpisz nazwę produktu przed dodaniem.');
      return;
    }
    setFormError('');
    onAddItem(trimmed, newQty.trim() || '1 szt.', newCategory);
    setNewName('');
    setNewQty('1 szt.');
  };

  const handleConfirmFinish = () => {
    // TODO (Antigravity): Batch-archive checked shopping items in Firestore and create shopping_report notification
    onFinishShopping(
      finishSummary.boughtItems.map((i) => i.id),
      finishSummary.missingItems.map((i) => i.name)
    );
    setShowFinishPreview(false);
  };

  const toggleStore = (store: string) => {
    setSelectedStores((prev) =>
      prev.includes(store) ? prev.filter((s) => s !== store) : [...prev, store]
    );
    setPromoPreviewTriggered(false);
  };

  return (
    <div className="space-y-6">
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
                isActive ? 'text-[var(--text-primary)]' : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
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
        <div className="space-y-5">
          {/* Quick add item form */}
          <form
            onSubmit={handleAddSubmit}
            className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4"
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
                  onChange={(e) => {
                    setNewName(e.target.value);
                    if (formError) setFormError('');
                  }}
                  placeholder="Dodaj produkt (np. Masło, Żwirek)..."
                  className="min-h-[44px] w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3.5 py-2.5 text-base text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-5 gap-2.5 sm:col-span-5">
                <div className="col-span-2">
                  <label htmlFor="shopping-item-qty" className="sr-only">
                    Ilość
                  </label>
                  <input
                    id="shopping-item-qty"
                    type="text"
                    value={newQty}
                    onChange={(e) => setNewQty(e.target.value)}
                    placeholder="Ilość"
                    className="min-h-[44px] w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2.5 text-base text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] focus:outline-none"
                  />
                </div>
                <div className="col-span-3">
                  <label htmlFor="shopping-item-category" className="sr-only">
                    Kategoria
                  </label>
                  <select
                    id="shopping-item-category"
                    value={newCategory}
                    onChange={(e) => setNewCategory(e.target.value as ShoppingCategory)}
                    className="min-h-[44px] w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2.5 text-base text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
                  >
                    {CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <button
                type="submit"
                className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-[var(--accent-solid)] px-4 py-2.5 text-sm font-semibold text-[var(--accent-solid-text)] transition-opacity hover:opacity-90 sm:col-span-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring-focus)]"
              >
                <Plus className="h-4 w-4" />
                <span>Dodaj</span>
              </button>
            </div>
            {formError && (
              <p role="alert" className="mt-2 text-xs text-rose-400">
                {formError}
              </p>
            )}
          </form>

          {/* Grouped shopping sections */}
          {grouped.length === 0 ? (
            <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-8 text-center">
              <ShoppingBag className="mx-auto h-8 w-8 text-[var(--text-muted)]" />
              <p className="mt-3 text-sm font-medium text-[var(--text-primary)]">
                Lista zakupów jest pusta
              </p>
              <p className="mt-1 text-xs text-[var(--text-secondary)]">
                Dodaj brakujące produkty powyżej, aby zsynchronizować je z partnerem.
              </p>
            </div>
          ) : (
            <div className="grid gap-4 lg:grid-cols-2">
              {grouped.map((section) => (
                <section
                  key={section.category}
                  className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4"
                >
                  <div className="mb-2 flex items-center justify-between">
                    <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                      {section.category}
                    </h3>
                    <span className="font-mono text-xs text-[var(--text-muted)] tabular-nums">
                      {section.checkedCount}/{section.items.length}
                    </span>
                  </div>

                  <ul className="divide-y divide-[var(--border-subtle)]">
                    {section.items.map((item) => (
                      <li key={item.id}>
                        <button
                          type="button"
                          onClick={() => onToggleItem(item.id)}
                          aria-pressed={item.checked}
                          className="flex min-h-[52px] w-full items-center justify-between gap-3 py-2.5 text-left transition-opacity hover:opacity-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring-focus)]"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <span
                              className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-lg border transition-colors ${
                                item.checked
                                  ? 'border-[var(--accent)] bg-[var(--accent)] text-[#0A0A0C]'
                                  : 'border-[var(--border-strong)] bg-[var(--bg-canvas)] text-transparent'
                              }`}
                            >
                              <Check className="h-3.5 w-3.5" strokeWidth={2.6} />
                            </span>
                            <div className="min-w-0">
                              <p
                                className={`truncate text-sm font-medium ${
                                  item.checked
                                    ? 'text-[var(--text-muted)] line-through'
                                    : 'text-[var(--text-primary)]'
                                }`}
                              >
                                {item.name}
                              </p>
                              <p className="text-xs text-[var(--text-secondary)]">
                                {item.quantity} · {item.addedBy}
                                {item.storeHint ? ` · ${item.storeHint}` : ''}
                              </p>
                            </div>
                          </div>
                        </button>
                      </li>
                    ))}
                  </ul>
                </section>
              ))}
            </div>
          )}

          {/* Sticky Zakończ zakupy bar */}
          {items.length > 0 && (
            <div className="sticky bottom-20 z-20 lg:bottom-6">
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-elevated)]/95 p-3.5 shadow-xl shadow-black/40 backdrop-blur-xl">
                <div className="text-xs text-[var(--text-secondary)]">
                  <span className="font-semibold text-[var(--text-primary)] tabular-nums">
                    W koszyku: {checkedCount} z {items.length}
                  </span>
                  <span className="ml-2 hidden sm:inline">
                    · Po zakończeniu wyślemy raport brakujących rzeczy
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setShowFinishPreview(true)}
                  disabled={checkedCount === 0}
                  className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[var(--accent-solid)] px-4 py-2 text-sm font-semibold text-[var(--accent-solid-text)] transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring-focus)]"
                >
                  <CheckCircle2 className="h-4 w-4" />
                  <span>Zakończ zakupy</span>
                </button>
              </div>
            </div>
          )}

          {/* Finish Shopping Preview Modal */}
          <AnimatePresence>
            {showFinishPreview && (
              <div
                className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 p-4 backdrop-blur-sm sm:items-center"
                role="dialog"
                aria-modal="true"
                aria-labelledby="finish-shopping-title"
              >
                <motion.div
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: 16 }}
                  transition={{ duration: 0.18 }}
                  className="w-full max-w-md rounded-3xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-5 shadow-2xl"
                >
                  <h3 id="finish-shopping-title" className="text-base font-semibold text-[var(--text-primary)]">
                    Podsumowanie zakupów
                  </h3>
                  <p className="mt-1 text-xs text-[var(--text-secondary)]">
                    Kupione pozycje znikną z listy, a brakujące trafią do raportu w powiadomieniach.
                  </p>

                  <div className="mt-4 space-y-3 rounded-2xl bg-[var(--bg-canvas)]/70 p-3.5 text-sm">
                    <div className="flex items-center justify-between">
                      <span className="text-[var(--text-secondary)]">Kupiono</span>
                      <span className="font-mono font-semibold text-[var(--accent)] tabular-nums">
                        {finishSummary.boughtItems.length} szt.
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-[var(--text-secondary)]">Brakuje na liście</span>
                      <span className="font-mono font-semibold text-[var(--text-primary)] tabular-nums">
                        {finishSummary.missingItems.length} szt.
                      </span>
                    </div>
                  </div>

                  <div className="mt-5 flex items-center justify-end gap-2.5">
                    <button
                      type="button"
                      onClick={() => setShowFinishPreview(false)}
                      className="min-h-[44px] rounded-xl border border-[var(--border-subtle)] px-4 py-2 text-sm font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                    >
                      Anuluj
                    </button>
                    <button
                      type="button"
                      onClick={handleConfirmFinish}
                      className="min-h-[44px] rounded-xl bg-[var(--accent-solid)] px-4 py-2 text-sm font-semibold text-[var(--accent-solid-text)]"
                    >
                      Zatwierdź i wyślij raport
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
        <div className="space-y-5">
          <div className="flex flex-wrap gap-2" role="group" aria-label="Filtruj według pomieszczenia">
            {ROOM_FILTERS.map((room) => {
              const isSelected = selectedRoom === room;
              return (
                <button
                  key={room}
                  type="button"
                  onClick={() => setSelectedRoom(room)}
                  aria-pressed={isSelected}
                  className={`min-h-[40px] rounded-xl px-3.5 py-2 text-xs font-medium whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring-focus)] ${
                    isSelected
                      ? 'bg-[var(--accent-solid)] text-[var(--accent-solid-text)]'
                      : 'border border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {room}
                </button>
              );
            })}
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            {filteredWishlist.map((item) => (
              <article
                key={item.id}
                className="flex flex-col justify-between rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4 sm:p-5"
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <h3
                      className={`text-sm font-semibold leading-snug ${
                        item.purchased
                          ? 'text-[var(--text-muted)] line-through'
                          : 'text-[var(--text-primary)]'
                      }`}
                    >
                      {item.name}
                    </h3>
                    <span className="shrink-0 font-mono text-sm font-semibold text-[var(--accent)] tabular-nums">
                      {formatPln(item.price)}
                    </span>
                  </div>

                  <p className="mt-1.5 text-xs text-[var(--text-secondary)]">
                    {item.room} · {item.store} · {item.priority}
                  </p>
                </div>

                <div className="mt-4 flex items-center justify-between gap-2 border-t border-[var(--border-subtle)] pt-3.5">
                  <a
                    href={item.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/70 px-3 py-1.5 text-xs font-medium text-[var(--text-primary)] transition-colors hover:border-[var(--border-strong)]"
                  >
                    <span>Link do sklepu</span>
                    <ExternalLink className="h-3.5 w-3.5 text-[var(--text-secondary)]" />
                  </a>

                  <button
                    type="button"
                    onClick={() => onToggleWishlistPurchased(item.id)}
                    aria-pressed={item.purchased}
                    className={`min-h-[40px] rounded-xl px-3 py-1.5 text-xs font-medium transition-colors ${
                      item.purchased
                        ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                        : 'text-[var(--text-secondary)] hover:bg-white/[0.04] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {item.purchased ? 'Kupione' : 'Oznacz jako kupione'}
                  </button>
                </div>
              </article>
            ))}
          </div>
        </div>
      )}

      {/* TAB 3: PROMOCJE AI */}
      {subTab === 'promos' && (
        <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-5 sm:p-6">
          <div className="flex items-start gap-3.5">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[var(--accent-soft)] text-[var(--accent)]">
              <Sparkles className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-[var(--text-primary)]">
                Promocje AI z gazetek
              </h2>
              <p className="mt-1 text-sm text-[var(--text-secondary)]">
                Wybierz ulubione sklepy. W etapie 2 Gemini AI dopasuje aktualne promocje bezpośrednio do Waszej listy zakupów.
              </p>
            </div>
          </div>

          <div className="mt-5">
            <p className="mb-2.5 text-xs font-medium text-[var(--text-secondary)]">
              Ulubione sklepy
            </p>
            <div className="flex flex-wrap gap-2">
              {favoriteStores.map((store) => {
                const active = selectedStores.includes(store);
                return (
                  <button
                    key={store}
                    type="button"
                    onClick={() => toggleStore(store)}
                    aria-pressed={active}
                    className={`inline-flex min-h-[44px] items-center gap-2 rounded-xl border px-3.5 py-2 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring-focus)] ${
                      active
                        ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--text-primary)]'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)]/70 text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    <Store className="h-4 w-4 text-[var(--accent)]" />
                    <span>{store}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="mt-6">
            <button
              type="button"
              onClick={() => setPromoPreviewTriggered(true)}
              disabled={selectedStores.length === 0}
              className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[var(--accent-solid)] px-5 py-3 text-sm font-semibold text-[var(--accent-solid-text)] transition-opacity hover:opacity-90 disabled:opacity-40 sm:w-auto focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring-focus)]"
            >
              <Sparkles className="h-4 w-4" />
              <span>Szukaj promocji AI</span>
            </button>
          </div>

          {promoPreviewTriggered && (
            <div className="mt-5 rounded-2xl border border-[var(--accent-border)] bg-[var(--accent-soft)] p-4">
              <p className="text-sm font-semibold text-[var(--text-primary)]">
                Gotowe do podpięcia Gemini AI (Etap 2)
              </p>
              <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">
                Wybrane sklepy: {selectedStores.join(', ')}. Po połączeniu z backendem w Antigravity tutaj pojawią się dopasowane oferty dla produktów z listy ({items.filter((i) => !i.checked).length} niekupionych pozycji).
              </p>
            </div>
          )}
        </section>
      )}
    </div>
  );
}

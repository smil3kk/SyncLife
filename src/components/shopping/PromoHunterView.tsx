import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  Check,
  ExternalLink,
  Loader2,
  Plus,
  ShoppingCart,
  Sparkles,
  Store,
  Tag,
  Wallet,
} from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';
import type {
  ShoppingCategory,
  ShoppingItem,
  ShoppingUnit,
  WishlistItem,
} from '../../types/synclife';
import { formatPln } from '../../utils/householdLogic';
import { AiContentSkeleton } from '../common/ViewSkeleton';
import {
  DEFAULT_FAVORITE_STORES,
  estimateBaselineCartCost,
  PROMO_STORE_PRESETS,
  type CheaperSwapSuggestion,
} from '../../utils/promoHelpers';
import {
  estimateCartCostWithGemini,
  huntStorePromosWithGemini,
  isMissingApiKeyError,
  type PromoDealCardItem,
} from '../../services/aiService';
import { useAiKey } from '../../context/AiKeyContext';

export interface PromoDealUpsertPayload {
  productName: string;
  storeName: string;
  promoPricePln: number | null;
  quantityValue: number;
  unit: ShoppingUnit;
  category: ShoppingCategory;
  isFood: boolean;
}

interface PromoHunterViewProps {
  favoriteStores: string[];
  onUpdateFavoriteStores: (stores: string[]) => void | Promise<void>;
  shoppingItems: ShoppingItem[];
  wishlistItems: WishlistItem[];
  remainingWeeklyBudgetPln: number;
  onAddPromoDealToList: (
    deal: PromoDealUpsertPayload
  ) => Promise<'updated' | 'added'>;
}

export function PromoHunterView({
  favoriteStores,
  onUpdateFavoriteStores,
  shoppingItems,
  wishlistItems,
  remainingWeeklyBudgetPln,
  onAddPromoDealToList,
}: PromoHunterViewProps) {
  const { hasApiKey, openApiKeyModal } = useAiKey();
  const activeStores =
    favoriteStores.length > 0 ? favoriteStores : DEFAULT_FAVORITE_STORES;

  const [customStoreInput, setCustomStoreInput] = useState('');
  const [hunting, setHunting] = useState(false);
  const [promoError, setPromoError] = useState<string | null>(null);
  const [deals, setDeals] = useState<PromoDealCardItem[] | null>(null);
  const [addedDealIds, setAddedDealIds] = useState<Record<string, 'added' | 'updated'>>({});

  // Smart Cart Estimator AI override state
  const [estimatingCartAi, setEstimatingCartAi] = useState(false);
  const [cartAiError, setCartAiError] = useState<string | null>(null);
  const [aiCartOverride, setAiCartOverride] = useState<{
    estimatedTotalPln: number;
    swaps: CheaperSwapSuggestion[];
    loyaltyAppNote: string;
  } | null>(null);

  const uncheckedItems = useMemo(
    () => shoppingItems.filter((i) => !i.checked),
    [shoppingItems]
  );

  const urgentWishlistNames = useMemo(
    () =>
      wishlistItems
        .filter((w) => w.status !== 'Kupione' && w.priority === 'Pilne')
        .map((w) => w.name),
    [wishlistItems]
  );

  const baselineCart = useMemo(
    () => estimateBaselineCartCost(shoppingItems, remainingWeeklyBudgetPln),
    [shoppingItems, remainingWeeklyBudgetPln]
  );

  const displayedTotalPln =
    aiCartOverride?.estimatedTotalPln ?? baselineCart.estimatedTotalPln;
  const displayedSwaps = aiCartOverride?.swaps ?? baselineCart.swaps;
  const displayedLoyaltyNote =
    aiCartOverride?.loyaltyAppNote ?? baselineCart.loyaltyAppNote;
  const displayedDelta =
    Math.round((remainingWeeklyBudgetPln - displayedTotalPln) * 100) / 100;
  const displayedWithinBudget = displayedTotalPln <= Math.max(0, remainingWeeklyBudgetPln);

  const allStoreChips = useMemo(() => {
    const set = new Set<string>([...PROMO_STORE_PRESETS, ...activeStores]);
    return Array.from(set);
  }, [activeStores]);

  const toggleStore = (store: string) => {
    const exists = activeStores.includes(store);
    const next = exists
      ? activeStores.filter((s) => s !== store)
      : [...activeStores, store];
    void onUpdateFavoriteStores(next);
  };

  const handleAddCustomStore = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = customStoreInput.trim().slice(0, 40);
    if (!trimmed) return;
    if (!activeStores.some((s) => s.toLowerCase() === trimmed.toLowerCase())) {
      void onUpdateFavoriteStores([...activeStores, trimmed]);
    }
    setCustomStoreInput('');
  };

  const handleHuntPromos = async () => {
    setPromoError(null);
    setHunting(true);
    try {
      const res = await huntStorePromosWithGemini({
        stores: activeStores,
        activeShoppingNames: uncheckedItems.map((i) => i.name),
        urgentWishlistNames,
      });
      setDeals(res.deals);
      if (res.deals.length === 0) {
        setPromoError(
          'Nie znaleziono dzisiaj konkretnych promocji dla wybranych sklepów — spróbuj zaznaczyć więcej sieci (np. Biedronka, Lidl).'
        );
      }
    } catch (err) {
      if (isMissingApiKeyError(err)) {
        setPromoError(err.message);
        openApiKeyModal({
          reason:
            'Aby uruchomić Łowcę Promocji AI, dodaj swój własny klucz Gemini API.',
          onKeySaved: () => {
            setPromoError(null);
            void handleHuntPromos();
          },
        });
      } else {
        setPromoError(
          err instanceof Error
            ? err.message
            : 'Nie udało się wyszukać aktualnych promocji.'
        );
      }
    } finally {
      setHunting(false);
    }
  };

  const handleApplyDeal = async (deal: PromoDealCardItem) => {
    const outcome = await onAddPromoDealToList({
      productName: deal.productName,
      storeName: deal.storeName,
      promoPricePln: deal.promoPricePln,
      quantityValue: deal.quantityValue,
      unit: deal.unit,
      category: deal.category,
      isFood: deal.isFood,
    });
    setAddedDealIds((prev) => ({ ...prev, [deal.id]: outcome }));
  };

  const handleRefineCartEstimateAi = async () => {
    setCartAiError(null);
    setEstimatingCartAi(true);
    try {
      const result = await estimateCartCostWithGemini(uncheckedItems);
      setAiCartOverride(result);
    } catch (err) {
      if (isMissingApiKeyError(err)) {
        setCartAiError(err.message);
        openApiKeyModal({
          reason:
            'Aby doprecyzować koszt koszyka z AI, dodaj swój własny klucz Gemini API.',
          onKeySaved: () => {
            setCartAiError(null);
            void handleRefineCartEstimateAi();
          },
        });
      } else {
        setCartAiError(
          err instanceof Error
            ? err.message
            : 'Nie udało się przeliczyć koszyka przez AI.'
        );
      }
    } finally {
      setEstimatingCartAi(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* 1. SMART CART COST ESTIMATOR */}
      <section
        aria-labelledby="smart-cart-estimator-heading"
        className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4 sm:p-5 space-y-4"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--accent-soft)] text-[var(--accent)]">
              <Wallet className="h-5 w-5" />
            </div>
            <div>
              <h2
                id="smart-cart-estimator-heading"
                className="text-sm font-semibold text-[var(--text-primary)]"
              >
                Szacowany koszt koszyka ({uncheckedItems.length} poz.)
              </h2>
              <p className="text-xs text-[var(--text-secondary)]">
                Porównanie niekupionej listy z pozostałym budżetem tygodnia
              </p>
            </div>
          </div>

          {uncheckedItems.length > 0 && (
            <button
              type="button"
              disabled={estimatingCartAi}
              onClick={() => void handleRefineCartEstimateAi()}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-[var(--accent-border)] bg-[var(--accent-soft)] px-3 py-1.5 text-xs font-semibold text-[var(--accent)] transition-opacity hover:opacity-90 disabled:opacity-50"
            >
              {estimatingCartAi ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Sparkles className="h-3.5 w-3.5" />
              )}
              <span>{aiCartOverride ? 'Przeliczono AI' : 'Doprecyzuj z AI'}</span>
            </button>
          )}
        </div>

        <div className="grid gap-3 rounded-2xl bg-[var(--bg-canvas)]/70 p-3.5 sm:grid-cols-2">
          <div>
            <p className="text-[11px] text-[var(--text-secondary)]">
              Orientacyjna suma zakupów
            </p>
            <p className="mt-0.5 font-mono text-xl font-bold text-[var(--text-primary)] tabular-nums">
              ~{formatPln(displayedTotalPln)}
            </p>
          </div>
          <div>
            <p className="text-[11px] text-[var(--text-secondary)]">
              Pozostały budżet tygodnia
            </p>
            <div className="mt-0.5 flex flex-wrap items-baseline gap-2">
              <span className="font-mono text-xl font-bold text-[var(--accent)] tabular-nums">
                {formatPln(Math.max(0, remainingWeeklyBudgetPln))}
              </span>
              <span
                className={`rounded-md px-2 py-0.5 text-[11px] font-semibold ${
                  displayedWithinBudget
                    ? 'bg-emerald-500/15 text-emerald-300'
                    : 'bg-rose-500/15 text-rose-300'
                }`}
              >
                {displayedWithinBudget
                  ? `Zostanie ~${formatPln(displayedDelta)}`
                  : `Ponad budżet o ~${formatPln(Math.abs(displayedDelta))}`}
              </span>
            </div>
          </div>
        </div>

        {cartAiError && (
          <p className="text-xs text-amber-300">{cartAiError}</p>
        )}

        {displayedSwaps.length > 0 && (
          <div className="space-y-2">
            <p className="text-xs font-semibold text-[var(--text-primary)]">
              Tańsze zamienniki dla Twojej listy
            </p>
            <ul className="space-y-1.5">
              {displayedSwaps.map((swap, idx) => (
                <li
                  key={`${swap.originalItem}-${idx}`}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/55 px-3 py-2 text-xs"
                >
                  <div className="min-w-0">
                    <span className="text-[var(--text-muted)]">
                      {swap.originalItem} →{' '}
                    </span>
                    <span className="font-medium text-[var(--text-primary)]">
                      {swap.cheaperAlternative}
                    </span>
                  </div>
                  <span className="shrink-0 font-mono text-[11px] font-semibold text-emerald-300 tabular-nums">
                    -{formatPln(swap.estimatedSavingPln)}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}

        <div className="rounded-xl border border-[var(--accent-border)]/50 bg-[var(--accent-soft)]/50 px-3.5 py-2.5 text-xs leading-relaxed text-[var(--text-primary)]">
          <span className="font-semibold text-[var(--accent)]">
            Aplikacje (Moja Biedronka / Lidl Plus):{' '}
          </span>
          {displayedLoyaltyNote}
        </div>
      </section>

      {/* 2. FAVORITE STORES SELECTOR & PROMO HUNTER */}
      <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4 sm:p-5 space-y-4">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--accent-soft)] text-[var(--accent)]">
            <Tag className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-base font-semibold text-[var(--text-primary)]">
              Łowca Promocji i Gazetek AI
            </h2>
            <p className="mt-0.5 text-xs leading-relaxed text-[var(--text-secondary)]">
              Wybierz ulubione sklepy — AI przeszuka aktualne gazetki pod kątem Waszej
              listy zakupów, pilnych rzeczy do mieszkania oraz kurczaka, skyru i karmy dla kota.
            </p>
          </div>
        </div>

        {/* Toggle chips synced to households/{householdId}.favoriteStores */}
        <div className="space-y-2.5">
          <div className="flex flex-wrap gap-2" role="group" aria-label="Ulubione sklepy">
            {allStoreChips.map((store) => {
              const active = activeStores.includes(store);
              return (
                <button
                  key={store}
                  type="button"
                  onClick={() => toggleStore(store)}
                  aria-pressed={active}
                  className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring-focus)] ${
                    active
                      ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--text-primary)]'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)]/70 text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <Store className="h-3.5 w-3.5 text-[var(--accent)]" />
                  <span>{store}</span>
                </button>
              );
            })}
          </div>

          <form onSubmit={handleAddCustomStore} className="flex gap-2">
            <label htmlFor="custom-promo-store" className="sr-only">
              Dodaj własny sklep
            </label>
            <input
              id="custom-promo-store"
              type="text"
              value={customStoreInput}
              onChange={(e) => setCustomStoreInput(e.target.value)}
              placeholder="Dodaj inny sklep (np. Kaufland, Carrefour, Hebe)..."
              maxLength={40}
              className="min-h-[40px] min-w-0 flex-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-1.5 text-sm text-[var(--text-primary)] placeholder:text-xs placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] focus:outline-none"
            />
            <button
              type="submit"
              disabled={!customStoreInput.trim()}
              className="inline-flex min-h-[40px] shrink-0 items-center gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-1.5 text-xs font-semibold text-[var(--text-primary)] disabled:opacity-40"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Dodaj</span>
            </button>
          </form>
        </div>

        {!hasApiKey && (
          <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-200">
            <div className="flex items-start gap-2 min-w-0">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
              <span>
                Dodaj swój klucz Gemini API, aby wyszukiwać aktualne gazetki AI w Google Search.
              </span>
            </div>
            <button
              type="button"
              onClick={() =>
                openApiKeyModal({
                  reason:
                    'Dodaj swój klucz Gemini API, aby uruchomić Łowcę Promocji AI.',
                  onKeySaved: () => setPromoError(null),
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
          onClick={() => void handleHuntPromos()}
          disabled={hunting || activeStores.length === 0}
          className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[var(--accent-solid)] px-5 py-3 text-sm font-semibold text-[var(--accent-solid-text)] transition-opacity hover:opacity-90 disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring-focus)]"
        >
          {hunting ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              <span>Przeszukiwanie gazetek w Google Search...</span>
            </>
          ) : (
            <>
              <Sparkles className="h-4 w-4" />
              <span>Szukaj promocji na nasze potrzeby</span>
            </>
          )}
        </button>

        {hunting && (
          <AiContentSkeleton label="Przeszukiwanie gazetek i porównywanie cen..." />
        )}

        {promoError && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-2xl border border-amber-500/30 bg-amber-500/10 p-3.5 text-xs text-amber-200"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
            <span>{promoError}</span>
          </div>
        )}

        {/* Deal Cards Grid */}
        <AnimatePresence>
          {deals && deals.length > 0 && (
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              className="grid gap-3 pt-1 sm:grid-cols-2"
            >
              {deals.map((deal) => {
                const status = addedDealIds[deal.id];
                return (
                  <article
                    key={deal.id}
                    className="flex flex-col justify-between rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/75 p-4"
                  >
                    <div className="space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <span className="inline-flex items-center gap-1 rounded-lg border border-[var(--accent-border)] bg-[var(--accent-soft)] px-2 py-0.5 text-[11px] font-semibold text-[var(--accent)]">
                          <Store className="h-3 w-3" />
                          {deal.storeName}
                        </span>
                        <span className="text-[11px] text-[var(--text-muted)]">
                          {deal.validityLabel}
                        </span>
                      </div>

                      <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                        {deal.productName}
                      </h3>

                      <div className="flex flex-wrap items-baseline gap-2">
                        {deal.promoPricePln !== null && (
                          <span className="font-mono text-base font-bold text-emerald-400 tabular-nums">
                            {formatPln(deal.promoPricePln)}
                          </span>
                        )}
                        <span className="rounded-md bg-emerald-500/12 px-2 py-0.5 text-xs font-medium text-emerald-200">
                          {deal.discountLabel}
                        </span>
                      </div>

                      {deal.sourceUrl && (
                        <a
                          href={deal.sourceUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-xs font-medium text-[var(--accent)] hover:underline"
                        >
                          <span>Źródło oferty</span>
                          <ExternalLink className="h-3 w-3" />
                        </a>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => void handleApplyDeal(deal)}
                      className={`mt-4 flex min-h-[42px] w-full items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold transition-colors ${
                        status
                          ? 'border border-emerald-400/35 bg-emerald-500/15 text-emerald-200'
                          : 'bg-[var(--accent-solid)] text-[var(--accent-solid-text)] hover:opacity-90'
                      }`}
                    >
                      {status ? (
                        <>
                          <Check className="h-3.5 w-3.5" />
                          <span>
                            {status === 'updated'
                              ? 'Zaktualizowano sklep i cenę!'
                              : 'Dodano na listę z tym sklepem!'}
                          </span>
                        </>
                      ) : (
                        <>
                          <ShoppingCart className="h-3.5 w-3.5" />
                          <span>+ Wrzuć na listę z tym sklepem</span>
                        </>
                      )}
                    </button>
                  </article>
                );
              })}
            </motion.div>
          )}
        </AnimatePresence>
      </section>
    </div>
  );
}

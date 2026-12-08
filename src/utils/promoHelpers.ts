import type { ShoppingCategory, ShoppingItem } from '../types/synclife';
import { parseNumericQuantity } from './shoppingHelpers';

export const PROMO_STORE_PRESETS = [
  'Biedronka',
  'Lidl',
  'Dino',
  'Rossmann',
  'Action',
  'Pepco',
  'Auchan',
  'Netto',
  'Zooplus / Maxi Zoo',
  'IKEA',
] as const;

export const DEFAULT_FAVORITE_STORES: string[] = [
  'Biedronka',
  'Lidl',
  'Rossmann',
  'Zooplus / Maxi Zoo',
];

export const HOUSEHOLD_STAPLE_PROMO_TARGETS = [
  'Pierś z kurczaka',
  'Skyr naturalny',
  'Jajka z wolnego wybiegu',
  'Mokra karma dla kota',
  'Żwirek dla kota',
] as const;

export interface CheaperSwapSuggestion {
  originalItem: string;
  cheaperAlternative: string;
  estimatedSavingPln: number;
}

export interface SmartCartEstimate {
  uncheckedCount: number;
  estimatedTotalPln: number;
  remainingBudgetPln: number;
  withinBudget: boolean;
  budgetDeltaPln: number;
  swaps: CheaperSwapSuggestion[];
  loyaltyAppNote: string;
}

const CATEGORY_UNIT_PRICE_PLN: Record<ShoppingCategory, number> = {
  'Mięso i ryby': 18.5,
  'Nabiał i jajka': 6.2,
  'Warzywa i owoce': 6.5,
  'Pieczywo i suche': 6.8,
  'Dla kota': 19.0,
  'Chemia i dom': 16.5,
  Inne: 12.0,
};

export function estimateSingleShoppingItemPln(item: ShoppingItem): number {
  if (
    typeof item.promoPrice === 'number' &&
    Number.isFinite(item.promoPrice) &&
    item.promoPrice > 0
  ) {
    return Math.round(item.promoPrice * 100) / 100;
  }

  const qty = parseNumericQuantity(item);
  const unit = item.unit ?? 'szt';
  const base = CATEGORY_UNIT_PRICE_PLN[item.category] ?? 10;

  if (unit === 'g') {
    // e.g. 500 g chicken -> 0.5 * 26 zł
    const perKg = item.category === 'Mięso i ryby' ? 25.9 : base * 2.2;
    return Math.round(Math.max(2.5, (qty / 1000) * perKg) * 100) / 100;
  }
  if (unit === 'ml') {
    return Math.round(Math.max(2.5, (qty / 1000) * (base * 1.1)) * 100) / 100;
  }
  if (unit === 'kg') {
    const perKg = item.category === 'Mięso i ryby' ? 25.9 : base * 1.8;
    return Math.round(Math.max(3, qty * perKg) * 100) / 100;
  }

  // For 'szt' / 'opak.', large counts like 10 eggs are 1 pack (~11.99 zł), not 10 × 6.20 zł
  if (item.name.toLowerCase().includes('jajk') && qty >= 6) {
    return Math.round((qty / 10) * 11.9 * 100) / 100;
  }

  const multiplier = Math.min(qty, 12);
  return Math.round(base * multiplier * 100) / 100;
}

/**
 * Computes an instant local baseline PLN estimate for all unchecked shopping items,
 * compares it against remaining weekly budget, and builds practical Polish swap tips.
 */
export function estimateBaselineCartCost(
  items: ShoppingItem[],
  remainingBudgetPln: number
): SmartCartEstimate {
  const unchecked = items.filter((i) => !i.checked);
  const rawTotal = unchecked.reduce(
    (sum, item) => sum + estimateSingleShoppingItemPln(item),
    0
  );
  const estimatedTotalPln = Math.round(rawTotal * 100) / 100;
  const budgetDeltaPln =
    Math.round((remainingBudgetPln - estimatedTotalPln) * 100) / 100;
  const withinBudget = estimatedTotalPln <= Math.max(0, remainingBudgetPln);

  const swaps: CheaperSwapSuggestion[] = [];

  for (const item of unchecked) {
    const lower = item.name.toLowerCase();
    if (swaps.length >= 3) break;

    if (lower.includes('barista') || lower.includes('napój owsiany')) {
      swaps.push({
        originalItem: item.name,
        cheaperAlternative: 'Napój owsiany Vemondo (Lidl) lub GoVege (Biedronka)',
        estimatedSavingPln: 4.5,
      });
    } else if (lower.includes('kurczak') || lower.includes('pierś')) {
      swaps.push({
        originalItem: item.name,
        cheaperAlternative: 'Mega paka fileta z kurczaka 1 kg w promocji z aplikacją',
        estimatedSavingPln: 7.0,
      });
    } else if (lower.includes('tabletki do zmywarki') || lower.includes('kapsułk')) {
      swaps.push({
        originalItem: item.name,
        cheaperAlternative: 'Tabletki W5 (Lidl) / Kraft (Biedronka) zamiast markowych',
        estimatedSavingPln: 14.0,
      });
    } else if (lower.includes('karma') || lower.includes('żwirek')) {
      swaps.push({
        originalItem: item.name,
        cheaperAlternative: 'Wielopak 12–24 szt. na Zooplus zamiast pojedynczych sztuk',
        estimatedSavingPln: 9.0,
      });
    } else if (lower.includes('skyr') || lower.includes('jogurt') || lower.includes('serek')) {
      swaps.push({
        originalItem: item.name,
        cheaperAlternative: 'Marka własna Pilos / Fruvita w wielopaku 2+1 gratis',
        estimatedSavingPln: 3.5,
      });
    }
  }

  if (swaps.length < 2 && unchecked.length > 0) {
    swaps.push({
      originalItem: unchecked[0].name,
      cheaperAlternative: 'Odpowiednik marki własnej dyskontu (Pilos / Nasza Spiżarnia / Kania)',
      estimatedSavingPln: 4.0,
    });
  }
  if (swaps.length < 2 && unchecked.length > 1) {
    swaps.push({
      originalItem: unchecked[1].name,
      cheaperAlternative: 'Większe opakowanie zbiorcze (niższa cena za 100 g / 1 l)',
      estimatedSavingPln: 5.0,
    });
  }

  return {
    uncheckedCount: unchecked.length,
    estimatedTotalPln,
    remainingBudgetPln: Math.round(remainingBudgetPln * 100) / 100,
    withinBudget,
    budgetDeltaPln,
    swaps: swaps.slice(0, 3),
    loyaltyAppNote:
      'Przed kasą aktywuj kupony w Moja Biedronka (Shakeomat) oraz Lidl Plus — przy mięsie, nabiale i chemii domowej dają zwykle dodatkowe 15–30% rabatu.',
  };
}

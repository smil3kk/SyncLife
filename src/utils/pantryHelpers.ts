import type {
  PantryItem,
  PantryStockLevel,
  PantryZone,
  PantryZoneTab,
  ShoppingCategory,
  ShoppingPriority,
  ShoppingUnit,
} from '../types/synclife';
import {
  autoCategorizePolishProduct,
  formatShoppingQuantity,
} from './shoppingHelpers';
import { getTodayLocalDateKey } from './petCareHelpers';

export const EXPIRY_WARNING_DAYS = 3;

export const PANTRY_ZONE_TABS: { id: PantryZoneTab; label: string }[] = [
  { id: 'wszystkie', label: 'Wszystkie' },
  { id: 'lodowka', label: 'Lodówka' },
  { id: 'zamrazarka', label: 'Zamrażarka' },
  { id: 'spizarnia', label: 'Szafki' },
  { id: 'inne', label: 'Chemia / Dom' },
];

export const PANTRY_ZONE_LABELS: Record<PantryZone, string> = {
  lodowka: 'Lodówka',
  zamrazarka: 'Zamrażarka',
  spizarnia: 'Szafki',
  inne: 'Chemia / Dom',
};

export const PANTRY_UNITS = ['szt', 'g', 'kg', 'ml', 'l', 'opak.'] as const;
export type PantryUnit = (typeof PANTRY_UNITS)[number];

export const PANTRY_STOCK_OPTIONS: {
  value: PantryStockLevel;
  label: string;
}[] = [
  { value: 'duzo', label: 'Dużo' },
  { value: 'konczy_sie', label: 'Kończy się' },
  { value: 'brak', label: 'Brak' },
];

export const FRIDGE_CHEF_FILTERS = [
  'Pod siłownię (dużo białka)',
  'Air Fryer / Patelnia',
  'Do 20 minut',
  'Studencko (tanio i szybko)',
] as const;

export type FridgeChefFilter = (typeof FRIDGE_CHEF_FILTERS)[number];

export function normalizePantryZone(raw: unknown): PantryZone {
  if (
    raw === 'lodowka' ||
    raw === 'zamrazarka' ||
    raw === 'spizarnia' ||
    raw === 'inne'
  ) {
    return raw;
  }
  return 'spizarnia';
}

export function normalizePantryStockLevel(raw: unknown): PantryStockLevel {
  if (raw === 'brak') return 'brak';
  if (raw === 'konczy_sie' || raw === 'malo' || raw === 'medium' || raw === 'low') {
    return 'konczy_sie';
  }
  return 'duzo';
}

export function stockLevelToLegacyLevel(
  stockLevel: PantryStockLevel
): PantryItem['level'] {
  if (stockLevel === 'brak') return 'brak';
  if (stockLevel === 'konczy_sie') return 'kończy się';
  return 'dużo';
}

export interface PantryExpiryWarning {
  daysUntil: number;
  label: string;
  tone: 'expired' | 'urgent' | 'soon';
}

export function getPantryExpiryWarning(
  expiryDate: string | null | undefined,
  todayKey: string = getTodayLocalDateKey()
): PantryExpiryWarning | null {
  if (!expiryDate || !/^\d{4}-\d{2}-\d{2}$/.test(expiryDate)) return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(todayKey)) return null;

  const [ty, tm, td] = todayKey.split('-').map(Number);
  const [ey, em, ed] = expiryDate.split('-').map(Number);
  const todayUtc = Date.UTC(ty, tm - 1, td);
  const expiryUtc = Date.UTC(ey, em - 1, ed);
  const daysUntil = Math.round((expiryUtc - todayUtc) / 86_400_000);

  if (daysUntil > EXPIRY_WARNING_DAYS) return null;

  if (daysUntil < 0) {
    return {
      daysUntil,
      label: 'Po terminie – sprawdź!',
      tone: 'expired',
    };
  }
  if (daysUntil === 0) {
    return {
      daysUntil: 0,
      label: 'Kończy się dziś – zużyj dzisiaj!',
      tone: 'urgent',
    };
  }
  if (daysUntil === 1) {
    return {
      daysUntil: 1,
      label: 'Kończy się jutro – zużyj dzisiaj!',
      tone: 'urgent',
    };
  }
  return {
    daysUntil,
    label: `Zostały ${daysUntil} dni`,
    tone: 'soon',
  };
}

export function getExpiringSoonPantryItems(
  items: PantryItem[],
  todayKey: string = getTodayLocalDateKey()
): { item: PantryItem; warning: PantryExpiryWarning }[] {
  const results: { item: PantryItem; warning: PantryExpiryWarning }[] = [];
  for (const item of items) {
    if (item.stockLevel === 'brak') continue;
    const warning = getPantryExpiryWarning(item.expiryDate, todayKey);
    if (warning) {
      results.push({ item, warning });
    }
  }
  return results.sort((a, b) => a.warning.daysUntil - b.warning.daysUntil);
}

export function normalizePantryUnitForFirestore(unit: string): PantryUnit {
  const trimmed = unit.trim().toLowerCase();
  if (trimmed === 'g' || trimmed === 'gr') return 'g';
  if (trimmed === 'kg') return 'kg';
  if (trimmed === 'ml') return 'ml';
  if (trimmed === 'l' || trimmed === 'litr') return 'l';
  if (trimmed.startsWith('opak') || trimmed === 'worek' || trimmed === 'but.') {
    return 'opak.';
  }
  return 'szt';
}

export function buildShoppingFromPantryItem(item: PantryItem): {
  name: string;
  quantity: string;
  quantityValue: number;
  unit: ShoppingUnit;
  category: ShoppingCategory;
  priority: ShoppingPriority;
  isFood: boolean;
} {
  const detectedCategory =
    autoCategorizePolishProduct(item.name) ??
    (item.zone === 'inne' ? 'Chemia i dom' : 'Pieczywo i suche');
  const isFood =
    detectedCategory !== 'Chemia i dom' &&
    detectedCategory !== 'Dla kota' &&
    item.zone !== 'inne';

  const safeUnit: ShoppingUnit =
    item.unit === 'g' ||
    item.unit === 'kg' ||
    item.unit === 'ml' ||
    item.unit === 'opak.'
      ? item.unit
      : 'szt';
  const defaultQty = safeUnit === 'g' ? 500 : safeUnit === 'ml' ? 1000 : 1;

  return {
    name: item.name.trim(),
    quantity: formatShoppingQuantity(defaultQty, safeUnit),
    quantityValue: defaultQty,
    unit: safeUnit,
    category: detectedCategory,
    priority: item.stockLevel === 'brak' ? 'Pilne na dziś' : 'Przy okazji',
    isFood,
  };
}

export function buildRelativeDateKey(offsetDays: number, now: Date = new Date()): string {
  const target = new Date(now.getFullYear(), now.getMonth(), now.getDate() + offsetDays);
  const y = target.getFullYear();
  const m = String(target.getMonth() + 1).padStart(2, '0');
  const d = String(target.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

import type { ShoppingCategory, ShoppingItem, ShoppingUnit } from '../types/synclife';
import {
  autoCategorizePolishProduct,
  SHOPPING_CATEGORIES,
} from './shoppingHelpers';

export const MEAL_PLAN_STORAGE_KEY = 'synclife_last_meal_plan';

export const MEAL_PLAN_DAYS_OPTIONS = [2, 3, 5] as const;
export type MealPlanDays = (typeof MEAL_PLAN_DAYS_OPTIONS)[number];

export const MEAL_PLAN_STYLE_OPTIONS = [
  'Szybkie (do 25 min)',
  'Budżetowe',
  'Zdrowe / Fit',
  'Wege',
  'Weekendowe',
] as const;
export type MealPlanStyle = (typeof MEAL_PLAN_STYLE_OPTIONS)[number];

export interface MealPlanDayItem {
  dayLabel: string;
  title: string;
  prepMinutes: number;
  estimatedCostPln: number;
  shortDescription: string;
}

export interface MealPlanIngredient {
  id: string;
  name: string;
  quantity: string;
  category: ShoppingCategory;
}

export interface MealPlanData {
  meals: MealPlanDayItem[];
  totalEstimatedCostPln: number;
  ingredients: MealPlanIngredient[];
  days: MealPlanDays;
  style: MealPlanStyle;
  note: string;
  generatedAtIso: string;
}

export interface GenerateMealPlanRequest {
  days: MealPlanDays;
  style: MealPlanStyle;
  note?: string;
  existingShoppingItems?: Pick<ShoppingItem, 'name' | 'checked'>[];
}

function getSafeStorage(): Storage | null {
  try {
    if (typeof globalThis !== 'undefined' && 'localStorage' in globalThis) {
      return globalThis.localStorage;
    }
  } catch {
    // Restricted storage environment
  }
  return null;
}

const POLISH_DIACRITICS_MAP: Record<string, string> = {
  ą: 'a',
  ć: 'c',
  ę: 'e',
  ł: 'l',
  ń: 'n',
  ó: 'o',
  ś: 's',
  ź: 'z',
  ż: 'z',
};

/**
 * Normalizes Polish product/ingredient names for reliable case-insensitive
 * and diacritic-insensitive matching against existing shopping items.
 */
export function normalizePolishIngredientKey(raw: string): string {
  const lower = raw.trim().toLowerCase();
  let folded = '';
  for (let i = 0; i < lower.length; i += 1) {
    const ch = lower[i];
    folded += POLISH_DIACRITICS_MAP[ch] ?? ch;
  }
  return folded
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function hasWordBoundaryMatch(haystack: string, needle: string): boolean {
  if (!haystack || !needle) return false;
  if (haystack === needle) return true;
  if (needle.length < 4) return false;
  const escaped = needle.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`(?:^|\\s)${escaped}(?:\\s|$)`).test(haystack);
}

/**
 * Checks whether a planned ingredient already exists among the household's
 * current UNCHECKED Firestore shopping list items (case- and diacritic-insensitive).
 */
export function isIngredientAlreadyOnShoppingList(
  ingredientName: string,
  shoppingItems: Pick<ShoppingItem, 'name' | 'checked'>[]
): boolean {
  const targetKey = normalizePolishIngredientKey(ingredientName);
  if (!targetKey) return false;

  for (const item of shoppingItems) {
    if (item.checked) continue;
    const itemKey = normalizePolishIngredientKey(item.name);
    if (!itemKey) continue;
    if (
      itemKey === targetKey ||
      hasWordBoundaryMatch(itemKey, targetKey) ||
      hasWordBoundaryMatch(targetKey, itemKey)
    ) {
      return true;
    }
  }
  return false;
}

function normalizeShoppingCategory(
  rawCategory: unknown,
  ingredientName: string
): ShoppingCategory {
  if (typeof rawCategory === 'string') {
    const trimmed = rawCategory.trim();
    const exact = SHOPPING_CATEGORIES.find(
      (c) => c.toLowerCase() === trimmed.toLowerCase()
    );
    if (exact) return exact;

    const lower = trimmed.toLowerCase();
    if (lower.includes('warzyw') || lower.includes('owoc')) {
      return 'Warzywa i owoce';
    }
    if (lower.includes('nabiał') || lower.includes('nabial') || lower.includes('jaj')) {
      return 'Nabiał i jajka';
    }
    if (lower.includes('mięso') || lower.includes('mieso') || lower.includes('ryb')) {
      return 'Mięso i ryby';
    }
    if (
      lower.includes('pieczyw') ||
      lower.includes('suche') ||
      lower.includes('makaron') ||
      lower.includes('przypraw')
    ) {
      return 'Pieczywo i suche';
    }
    if (lower.includes('kot')) return 'Dla kota';
    if (lower.includes('chemi') || lower.includes('dom')) return 'Chemia i dom';
  }

  return autoCategorizePolishProduct(ingredientName) ?? 'Inne';
}

/**
 * Defensively validates and normalizes raw JSON returned by `gemini-4-hydrogen`
 * before rendering meal cards or pushing ingredients to Firestore.
 */
export function sanitizeMealPlanResponse(
  raw: unknown,
  meta: {
    days: MealPlanDays;
    style: MealPlanStyle;
    note?: string;
    generatedAtIso?: string;
  }
): MealPlanData {
  const obj =
    raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};

  const rawMeals = Array.isArray(obj.meals) ? obj.meals : [];
  const meals: MealPlanDayItem[] = [];

  rawMeals.slice(0, 7).forEach((entry, index) => {
    if (!entry || typeof entry !== 'object') return;
    const m = entry as Record<string, unknown>;
    const title =
      typeof m.title === 'string' ? m.title.trim().slice(0, 110) : '';
    if (!title) return;

    const dayLabel =
      typeof m.dayLabel === 'string' && m.dayLabel.trim()
        ? m.dayLabel.trim().slice(0, 32)
        : `Dzień ${index + 1}`;

    const parsedPrep = Number(m.prepMinutes);
    const prepMinutes =
      Number.isFinite(parsedPrep) && parsedPrep > 0
        ? Math.min(180, Math.max(5, Math.round(parsedPrep)))
        : 25;

    const parsedCost = Number(m.estimatedCostPln);
    const estimatedCostPln =
      Number.isFinite(parsedCost) && parsedCost > 0
        ? Math.min(500, Math.max(5, Math.round(parsedCost)))
        : 28;

    const shortDescription =
      typeof m.shortDescription === 'string' && m.shortDescription.trim()
        ? m.shortDescription.trim().slice(0, 180)
        : 'Domowy posiłek dla dwóch osób.';

    meals.push({
      dayLabel,
      title,
      prepMinutes,
      estimatedCostPln,
      shortDescription,
    });
  });

  if (meals.length === 0) {
    throw new Error(
      'Model AI zwrócił niekompletny plan posiłków. Spróbuj wygenerować ponownie.'
    );
  }

  const rawIngredients = Array.isArray(obj.ingredients) ? obj.ingredients : [];
  const ingredients: MealPlanIngredient[] = [];
  const seenKeys = new Set<string>();

  rawIngredients.slice(0, 45).forEach((entry, index) => {
    if (!entry || typeof entry !== 'object') return;
    const item = entry as Record<string, unknown>;
    const name =
      typeof item.name === 'string' ? item.name.trim().slice(0, 80) : '';
    if (!name) return;

    const dedupKey = normalizePolishIngredientKey(name);
    if (!dedupKey || seenKeys.has(dedupKey)) return;
    seenKeys.add(dedupKey);

    const quantity =
      typeof item.quantity === 'string' && item.quantity.trim()
        ? item.quantity.trim().slice(0, 36)
        : '1 szt';

    const category = normalizeShoppingCategory(item.category, name);

    ingredients.push({
      id: `meal-ing-${index}-${dedupKey.replace(/\s+/g, '-')}`,
      name,
      quantity,
      category,
    });
  });

  const sumMealsCost = meals.reduce((acc, m) => acc + m.estimatedCostPln, 0);
  const parsedTotal = Number(obj.totalEstimatedCostPln);
  const totalEstimatedCostPln =
    Number.isFinite(parsedTotal) && parsedTotal > 0
      ? Math.round(parsedTotal)
      : Math.round(sumMealsCost);

  return {
    meals,
    totalEstimatedCostPln,
    ingredients,
    days: meta.days,
    style: meta.style,
    note: (meta.note ?? '').trim().slice(0, 200),
    generatedAtIso: meta.generatedAtIso ?? new Date().toISOString(),
  };
}

/**
 * Extracts optional numeric quantity & ShoppingUnit from an AI quantity label
 * (e.g. "400 g" -> { quantityValue: 400, unit: "g" }) without mutating the display string.
 */
export function parseMealIngredientQuantity(rawQuantity: string): {
  quantityValue?: number;
  unit?: ShoppingUnit;
} {
  const match = /^(\d+(?:[.,]\d+)?)\s*(szt\.?|g|kg|ml|opak\.?)$/i.exec(
    rawQuantity.trim()
  );
  if (!match) return {};
  const val = Number(match[1].replace(',', '.'));
  if (!Number.isFinite(val) || val <= 0) return {};

  const u = match[2].toLowerCase();
  if (u === 'szt' || u === 'szt.') return { quantityValue: val, unit: 'szt' };
  if (u === 'g') return { quantityValue: val, unit: 'g' };
  if (u === 'kg') return { quantityValue: val, unit: 'kg' };
  if (u === 'ml') return { quantityValue: val, unit: 'ml' };
  if (u === 'opak' || u === 'opak.') return { quantityValue: val, unit: 'opak.' };
  return {};
}

export function readCachedMealPlan(): MealPlanData | null {
  const storage = getSafeStorage();
  if (!storage) return null;
  try {
    const raw = storage.getItem(MEAL_PLAN_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<MealPlanData>;
    if (!Array.isArray(parsed.meals) || parsed.meals.length === 0) return null;
    const safeDays: MealPlanDays =
      parsed.days === 2 || parsed.days === 5 ? parsed.days : 3;
    const safeStyle: MealPlanStyle = (
      MEAL_PLAN_STYLE_OPTIONS as readonly string[]
    ).includes(String(parsed.style))
      ? (parsed.style as MealPlanStyle)
      : 'Szybkie (do 25 min)';

    return sanitizeMealPlanResponse(parsed, {
      days: safeDays,
      style: safeStyle,
      note: typeof parsed.note === 'string' ? parsed.note : '',
      generatedAtIso:
        typeof parsed.generatedAtIso === 'string'
          ? parsed.generatedAtIso
          : new Date().toISOString(),
    });
  } catch {
    return null;
  }
}

export function writeCachedMealPlan(plan: MealPlanData): void {
  const storage = getSafeStorage();
  if (!storage) return;
  try {
    storage.setItem(MEAL_PLAN_STORAGE_KEY, JSON.stringify(plan));
  } catch {
    // Ignore storage quota errors
  }
}

export function clearCachedMealPlan(): void {
  const storage = getSafeStorage();
  if (!storage) return;
  try {
    storage.removeItem(MEAL_PLAN_STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
}

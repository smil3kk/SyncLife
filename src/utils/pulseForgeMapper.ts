import type {
  PulseForgeCategory,
  PulseForgeQuickProductDraft,
  ShoppingCategory,
  ShoppingItem,
} from '../types/synclife';

export const FOOD_SHOPPING_CATEGORIES: ReadonlySet<ShoppingCategory> = new Set([
  'Warzywa i owoce',
  'Nabiał i jajka',
  'Mięso i ryby',
  'Pieczywo i suche',
]);

export const PULSEFORGE_ALLOWED_CATEGORIES: readonly PulseForgeCategory[] = [
  'protein',
  'carbs',
  'fat',
];

export const PULSEFORGE_DOC_ID_REGEX = /^[a-zA-Z0-9_-]{1,128}$/;

export interface PulseForgeQuickProductFields {
  userId: string;
  name: string;
  category: PulseForgeCategory;
  portionLabel: string;
  baseGrams: number;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
}

interface NutritionPreset {
  keywords: string[];
  category: PulseForgeCategory;
  defaultGrams: number;
  portionLabel?: string;
  /** Nutrition per 100g */
  kcalPer100g: number;
  proteinPer100g: number;
  carbsPer100g: number;
  fatPer100g: number;
}

const NUTRITION_PRESETS: NutritionPreset[] = [
  {
    keywords: ['serek wiejski', 'wiejski'],
    category: 'protein',
    defaultGrams: 200,
    portionLabel: '1 opakowanie (200g)',
    kcalPer100g: 97,
    proteinPer100g: 11,
    carbsPer100g: 2.5,
    fatPer100g: 5,
  },
  {
    keywords: ['skyr'],
    category: 'protein',
    defaultGrams: 150,
    portionLabel: '1 kubek (150g)',
    kcalPer100g: 64,
    proteinPer100g: 12,
    carbsPer100g: 4,
    fatPer100g: 0.2,
  },
  {
    keywords: ['twaróg', 'twarog', 'ser biały', 'ser bialy'],
    category: 'protein',
    defaultGrams: 100,
    kcalPer100g: 99,
    proteinPer100g: 18,
    carbsPer100g: 3.5,
    fatPer100g: 1,
  },
  {
    keywords: ['jogurt grecki', 'jogurt naturalny', 'jogurt'],
    category: 'protein',
    defaultGrams: 150,
    portionLabel: '1 porcja (150g)',
    kcalPer100g: 75,
    proteinPer100g: 5.5,
    carbsPer100g: 4.5,
    fatPer100g: 4,
  },
  {
    keywords: ['jajk', 'jaja'],
    category: 'protein',
    defaultGrams: 110,
    portionLabel: '2 jajka (110g)',
    kcalPer100g: 143,
    proteinPer100g: 12.6,
    carbsPer100g: 0.7,
    fatPer100g: 9.5,
  },
  {
    keywords: ['kurczak', 'pierś z kurczaka', 'piers z kurczaka', 'filet z kurczaka'],
    category: 'protein',
    defaultGrams: 150,
    portionLabel: '1 porcja (150g)',
    kcalPer100g: 110,
    proteinPer100g: 23,
    carbsPer100g: 0,
    fatPer100g: 1.5,
  },
  {
    keywords: ['indyk', 'pierś z indyka', 'piers z indyka'],
    category: 'protein',
    defaultGrams: 150,
    portionLabel: '1 porcja (150g)',
    kcalPer100g: 105,
    proteinPer100g: 23.5,
    carbsPer100g: 0,
    fatPer100g: 1,
  },
  {
    keywords: ['łosoś', 'losos'],
    category: 'fat',
    defaultGrams: 125,
    portionLabel: '1 filet (125g)',
    kcalPer100g: 208,
    proteinPer100g: 20,
    carbsPer100g: 0,
    fatPer100g: 13.4,
  },
  {
    keywords: ['tuńczyk', 'tunczyk'],
    category: 'protein',
    defaultGrams: 120,
    portionLabel: '1 puszka (120g)',
    kcalPer100g: 116,
    proteinPer100g: 26,
    carbsPer100g: 0,
    fatPer100g: 1,
  },
  {
    keywords: ['tofu'],
    category: 'protein',
    defaultGrams: 180,
    portionLabel: '1 kostka (180g)',
    kcalPer100g: 125,
    proteinPer100g: 13,
    carbsPer100g: 2,
    fatPer100g: 7,
  },
  {
    keywords: ['mozzarella'],
    category: 'protein',
    defaultGrams: 125,
    portionLabel: '1 kulka (125g)',
    kcalPer100g: 250,
    proteinPer100g: 18,
    carbsPer100g: 2,
    fatPer100g: 19,
  },
  {
    keywords: ['ser żółty', 'ser zolty', 'gouda', 'cheddar'],
    category: 'fat',
    defaultGrams: 30,
    portionLabel: '1 plaster (30g)',
    kcalPer100g: 350,
    proteinPer100g: 25,
    carbsPer100g: 1,
    fatPer100g: 27,
  },
  {
    keywords: ['szynk', 'polędwic', 'poledwic', 'wędlin', 'wedlin'],
    category: 'protein',
    defaultGrams: 50,
    portionLabel: '2 plastry (50g)',
    kcalPer100g: 115,
    proteinPer100g: 20,
    carbsPer100g: 1,
    fatPer100g: 3,
  },
  {
    keywords: ['napój owsiany', 'napoj owsiany', 'mleko owsiane'],
    category: 'carbs',
    defaultGrams: 250,
    portionLabel: '1 szklanka (250ml)',
    kcalPer100g: 48,
    proteinPer100g: 1,
    carbsPer100g: 7.2,
    fatPer100g: 1.6,
  },
  {
    keywords: ['mleko'],
    category: 'protein',
    defaultGrams: 250,
    portionLabel: '1 szklanka (250ml)',
    kcalPer100g: 51,
    proteinPer100g: 3.3,
    carbsPer100g: 4.8,
    fatPer100g: 2,
  },
  {
    keywords: ['masło', 'maslo'],
    category: 'fat',
    defaultGrams: 10,
    portionLabel: '1 łyżeczka (10g)',
    kcalPer100g: 735,
    proteinPer100g: 0.7,
    carbsPer100g: 0.7,
    fatPer100g: 82,
  },
  {
    keywords: ['oliwa', 'olej'],
    category: 'fat',
    defaultGrams: 10,
    portionLabel: '1 łyżka (10g)',
    kcalPer100g: 884,
    proteinPer100g: 0,
    carbsPer100g: 0,
    fatPer100g: 100,
  },
  {
    keywords: ['awokado'],
    category: 'fat',
    defaultGrams: 140,
    portionLabel: '1 sztuka (140g)',
    kcalPer100g: 160,
    proteinPer100g: 2,
    carbsPer100g: 8.5,
    fatPer100g: 14.7,
  },
  {
    keywords: ['orzech', 'migdał', 'migdal', 'masło orzechowe', 'maslo orzechowe'],
    category: 'fat',
    defaultGrams: 30,
    portionLabel: '1 garść (30g)',
    kcalPer100g: 600,
    proteinPer100g: 20,
    carbsPer100g: 15,
    fatPer100g: 52,
  },
  {
    keywords: ['chleb', 'bułk', 'bulk', 'bagietk', 'pieczywo'],
    category: 'carbs',
    defaultGrams: 70,
    portionLabel: '2 kromki (70g)',
    kcalPer100g: 235,
    proteinPer100g: 7,
    carbsPer100g: 47,
    fatPer100g: 1.5,
  },
  {
    keywords: ['makaron', 'ryż', 'ryz', 'kasz', 'płatki owsiane', 'platki owsiane', 'owsiank'],
    category: 'carbs',
    defaultGrams: 100,
    portionLabel: '100g suchego',
    kcalPer100g: 355,
    proteinPer100g: 11,
    carbsPer100g: 71,
    fatPer100g: 2.5,
  },
  {
    keywords: ['banan'],
    category: 'carbs',
    defaultGrams: 120,
    portionLabel: '1 sztuka (120g)',
    kcalPer100g: 89,
    proteinPer100g: 1.1,
    carbsPer100g: 22.8,
    fatPer100g: 0.3,
  },
  {
    keywords: ['jabłk', 'jablk'],
    category: 'carbs',
    defaultGrams: 180,
    portionLabel: '1 sztuka (180g)',
    kcalPer100g: 52,
    proteinPer100g: 0.3,
    carbsPer100g: 13.8,
    fatPer100g: 0.2,
  },
  {
    keywords: ['pomidor'],
    category: 'carbs',
    defaultGrams: 150,
    portionLabel: '1 porcja (150g)',
    kcalPer100g: 18,
    proteinPer100g: 0.9,
    carbsPer100g: 3.9,
    fatPer100g: 0.2,
  },
  {
    keywords: ['ziemniak', 'batat'],
    category: 'carbs',
    defaultGrams: 200,
    portionLabel: '1 porcja (200g)',
    kcalPer100g: 80,
    proteinPer100g: 2,
    carbsPer100g: 18,
    fatPer100g: 0.1,
  },
];

const CATEGORY_FALLBACKS: Record<
  ShoppingCategory,
  Omit<NutritionPreset, 'keywords'>
> = {
  'Nabiał i jajka': {
    category: 'protein',
    defaultGrams: 100,
    kcalPer100g: 110,
    proteinPer100g: 11,
    carbsPer100g: 4.5,
    fatPer100g: 5,
  },
  'Mięso i ryby': {
    category: 'protein',
    defaultGrams: 150,
    kcalPer100g: 145,
    proteinPer100g: 22,
    carbsPer100g: 0,
    fatPer100g: 6,
  },
  'Warzywa i owoce': {
    category: 'carbs',
    defaultGrams: 100,
    kcalPer100g: 45,
    proteinPer100g: 1.2,
    carbsPer100g: 9.5,
    fatPer100g: 0.3,
  },
  'Pieczywo i suche': {
    category: 'carbs',
    defaultGrams: 100,
    kcalPer100g: 260,
    proteinPer100g: 8.5,
    carbsPer100g: 50,
    fatPer100g: 2.5,
  },
  'Dla kota': {
    category: 'protein',
    defaultGrams: 100,
    kcalPer100g: 0,
    proteinPer100g: 0,
    carbsPer100g: 0,
    fatPer100g: 0,
  },
  'Chemia i dom': {
    category: 'carbs',
    defaultGrams: 100,
    kcalPer100g: 0,
    proteinPer100g: 0,
    carbsPer100g: 0,
    fatPer100g: 0,
  },
  Inne: {
    category: 'carbs',
    defaultGrams: 100,
    kcalPer100g: 0,
    proteinPer100g: 0,
    carbsPer100g: 0,
    fatPer100g: 0,
  },
};

export function isFoodShoppingCategory(category: ShoppingCategory): boolean {
  return FOOD_SHOPPING_CATEGORIES.has(category);
}

export function isFoodShoppingItem(item: Pick<ShoppingItem, 'category'>): boolean {
  return isFoodShoppingCategory(item.category);
}

function parseExplicitGrams(quantity: string): number | null {
  const normalized = quantity.toLowerCase().replace(',', '.').trim();

  const kgMatch = normalized.match(/(\d+(?:\.\d+)?)\s*(kg|l)\b/);
  if (kgMatch) {
    const val = Math.round(Number(kgMatch[1]) * 1000);
    if (Number.isFinite(val) && val >= 1 && val <= 2000) return val;
  }

  const gMatch = normalized.match(/(\d+(?:\.\d+)?)\s*(g|ml)\b/);
  if (gMatch) {
    const val = Math.round(Number(gMatch[1]));
    if (Number.isFinite(val) && val >= 1 && val <= 2000) return val;
  }

  return null;
}

function roundOneDecimal(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round(value * 10) / 10;
}

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.max(min, Math.min(max, value));
}

/**
 * Estimates a PulseForge Szybkie Dopięcie product draft from a SyncLife shopping item.
 */
export function estimatePulseForgeDraft(
  item: Pick<ShoppingItem, 'name' | 'quantity' | 'category' | 'nutrition'>
): PulseForgeQuickProductDraft {
  if (item.nutrition) {
    return {
      ...item.nutrition,
      name: item.nutrition.name.trim() || item.name.trim(),
    };
  }

  const lowerName = item.name.toLowerCase();
  const matchedPreset = NUTRITION_PRESETS.find((preset) =>
    preset.keywords.some((kw) => lowerName.includes(kw))
  );
  const preset = matchedPreset ?? CATEGORY_FALLBACKS[item.category];

  const explicitGrams = parseExplicitGrams(item.quantity);
  const baseGrams = clamp(Math.round(explicitGrams ?? preset.defaultGrams), 1, 2000);
  const ratio = baseGrams / 100;

  const trimmedQty = item.quantity.trim();
  const portionLabel = explicitGrams
    ? `${baseGrams}g`
    : preset.portionLabel ??
      (trimmedQty ? `${trimmedQty} (${baseGrams}g)` : `${baseGrams}g`);

  return {
    name: item.name.trim().slice(0, 80) || 'Własny produkt',
    category: preset.category,
    portionLabel: portionLabel.trim().slice(0, 40) || `${baseGrams}g`,
    baseGrams,
    calories: clamp(Math.round(preset.kcalPer100g * ratio), 0, 5000),
    protein: clamp(roundOneDecimal(preset.proteinPer100g * ratio), 0, 300),
    carbs: clamp(roundOneDecimal(preset.carbsPer100g * ratio), 0, 600),
    fat: clamp(roundOneDecimal(preset.fatPer100g * ratio), 0, 300),
  };
}

/**
 * Generates a Firestore document ID compliant with PulseForge firestore.rules:
 * ^[a-zA-Z0-9_-]+$, length 1..128.
 */
export function generatePulseForgeProductId(index = 0): string {
  const rand = Math.random()
    .toString(36)
    .replace(/[^a-z0-9]/gi, '')
    .slice(0, 8);
  const suffix = rand || 'sync';
  const id = `cqp_${Date.now()}_${index}_${suffix}`.slice(0, 128);
  return PULSEFORGE_DOC_ID_REGEX.test(id) ? id : `cqp_${Date.now()}_${index}`;
}

/**
 * Builds the strict data payload (excluding serverTimestamp() fields createdAt & updatedAt)
 * complying 100% with INTEGRACJA.md Section 2.1 & 2.2 (hasAll + hasOnly, ranges, lengths).
 */
export function buildPulseForgeProductFields(
  uid: string,
  draft: PulseForgeQuickProductDraft
): PulseForgeQuickProductFields {
  const cleanUid = uid.trim();
  if (!PULSEFORGE_DOC_ID_REGEX.test(cleanUid)) {
    throw new Error('Nieprawidłowy identyfikator użytkownika (uid) dla PulseForge.');
  }

  const safeCategory: PulseForgeCategory = PULSEFORGE_ALLOWED_CATEGORIES.includes(
    draft.category
  )
    ? draft.category
    : 'carbs';

  const baseGrams = clamp(Math.round(Number(draft.baseGrams) || 100), 1, 2000);
  const name = (draft.name ?? '').trim().slice(0, 80) || 'Własny produkt';
  const portionLabel =
    (draft.portionLabel ?? '').trim().slice(0, 40) || `${baseGrams}g`;

  return {
    userId: cleanUid,
    name,
    category: safeCategory,
    portionLabel,
    baseGrams,
    calories: clamp(Math.round(Number(draft.calories) || 0), 0, 5000),
    protein: clamp(roundOneDecimal(Number(draft.protein) || 0), 0, 300),
    carbs: clamp(roundOneDecimal(Number(draft.carbs) || 0), 0, 600),
    fat: clamp(roundOneDecimal(Number(draft.fat) || 0), 0, 300),
  };
}

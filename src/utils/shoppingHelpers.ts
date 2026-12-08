import type {
  ShoppingCategory,
  ShoppingItem,
  ShoppingUnit,
} from '../types/synclife';
import { isFoodShoppingCategory } from './pulseForgeMapper';

export const SHOPPING_UNITS: readonly ShoppingUnit[] = [
  'szt',
  'g',
  'kg',
  'ml',
  'opak.',
];

export const SHOPPING_CATEGORIES: readonly ShoppingCategory[] = [
  'Mięso i ryby',
  'Nabiał i jajka',
  'Warzywa i owoce',
  'Pieczywo i suche',
  'Dla kota',
  'Chemia i dom',
  'Inne',
];

export const STORE_TAG_PRESETS = [
  'Biedronka',
  'Lidl',
  'Dino',
  'Rossmann',
  'Zooplus',
] as const;

export interface FrequentlyBoughtPreset {
  name: string;
  quantityValue: number;
  unit: ShoppingUnit;
  category: ShoppingCategory;
  storeHint?: string;
}

export const FREQUENTLY_BOUGHT_PRESETS: readonly FrequentlyBoughtPreset[] = [
  { name: 'Kurczak', quantityValue: 500, unit: 'g', category: 'Mięso i ryby' },
  { name: 'Skyr', quantityValue: 2, unit: 'szt', category: 'Nabiał i jajka' },
  { name: 'Jajka', quantityValue: 10, unit: 'szt', category: 'Nabiał i jajka' },
  { name: 'Chleb', quantityValue: 1, unit: 'szt', category: 'Pieczywo i suche' },
  { name: 'Mleko', quantityValue: 1, unit: 'opak.', category: 'Nabiał i jajka' },
  { name: 'Woda', quantityValue: 6, unit: 'szt', category: 'Pieczywo i suche' },
  { name: 'Karma', quantityValue: 6, unit: 'opak.', category: 'Dla kota', storeHint: 'Zooplus' },
  { name: 'Żwirek', quantityValue: 1, unit: 'opak.', category: 'Dla kota', storeHint: 'Zooplus' },
];

const CATEGORY_KEYWORDS: {
  category: ShoppingCategory;
  keywords: string[];
}[] = [
  {
    category: 'Dla kota',
    keywords: [
      'karma',
      'żwirek',
      'zwirek',
      'koci',
      'kota',
      'saszetk',
      'przysmak dla',
      'drapak',
      'dolina noteci',
      'cat',
    ],
  },
  {
    category: 'Chemia i dom',
    keywords: [
      'tabletki do',
      'zmywark',
      'płyn',
      'plyn',
      'proszek',
      'kapsułk',
      'kapsulk',
      'papier toalet',
      'ręcznik papier',
      'recznik papier',
      'gąbk',
      'gabk',
      'mydło',
      'mydlo',
      'szampon',
      'żel pod',
      'zel pod',
      'pasta do zęb',
      'worki na',
      'domestos',
      'chemia',
      'ściereczk',
      'folia alum',
    ],
  },
  {
    category: 'Mięso i ryby',
    keywords: [
      'kurczak',
      'indyk',
      'wołow',
      'wolow',
      'wieprz',
      'schab',
      'karkówk',
      'mielon',
      'łosoś',
      'losos',
      'tuńczyk',
      'tunczyk',
      'dorsz',
      'makrel',
      'ryb',
      'krewetk',
      'szynk',
      'polędwic',
      'poledwic',
      'kabanos',
      'boczek',
      'parówk',
      'parowk',
      'filet',
      'pierś',
      'piers',
      'mięs',
      'mies',
    ],
  },
  {
    category: 'Nabiał i jajka',
    keywords: [
      'skyr',
      'jajk',
      'jaja',
      'mlek',
      'napój owsiany',
      'napoj owsiany',
      'serek',
      'ser ',
      'ser żółt',
      'ser zolt',
      'twaróg',
      'twarog',
      'jogurt',
      'masło',
      'maslo',
      'śmietan',
      'smietan',
      'kefir',
      'maślank',
      'maslank',
      'mozzarella',
      'feta',
      'parmezan',
      'ricotta',
      'mascarpone',
      'tofu',
    ],
  },
  {
    category: 'Warzywa i owoce',
    keywords: [
      'pomidor',
      'ogór',
      'ogor',
      'banan',
      'jabłk',
      'jablk',
      'awokado',
      'papryk',
      'ziemniak',
      'batat',
      'marchew',
      'sałat',
      'salat',
      'rukol',
      'szpinak',
      'cebul',
      'czosn',
      'cytryn',
      'limonk',
      'pomarańcz',
      'pomarancz',
      'mandarynk',
      'winogron',
      'truskawk',
      'borówk',
      'borowk',
      'malin',
      'gruszk',
      'brokuł',
      'brokul',
      'kalafior',
      'cukini',
      'pieczark',
      'por ',
      'pietruszk',
      'koperek',
      'owoc',
      'warzyw',
    ],
  },
  {
    category: 'Pieczywo i suche',
    keywords: [
      'chleb',
      'bułk',
      'bulk',
      'bagietk',
      'tortill',
      'makaron',
      'ryż',
      'ryz',
      'kasz',
      'płatk',
      'platk',
      'owsian',
      'mąk',
      'mak',
      'cukier',
      'sól',
      'sol',
      'oliw',
      'olej',
      'kawa',
      'herbat',
      'woda',
      'sok',
      'passat',
      'sos ',
      'ketchup',
      'musztard',
      'majonez',
      'orzech',
      'migdał',
      'migdal',
      'masło orzech',
      'dżem',
      'dzem',
      'miód',
      'miod',
      'czekolad',
      'ciast',
      'pieczyw',
      'fasol',
      'ciecierzyc',
      'soczewic',
      'przypraw',
    ],
  },
];

/**
 * Auto-categorizes a Polish grocery product name on the fly.
 * Returns null if no keyword matched so caller can keep user's current selection.
 */
export function autoCategorizePolishProduct(name: string): ShoppingCategory | null {
  const normalized = name.trim().toLowerCase();
  if (normalized.length < 2) return null;

  for (const group of CATEGORY_KEYWORDS) {
    if (group.keywords.some((kw) => normalized.includes(kw))) {
      return group.category;
    }
  }
  return null;
}

export function detectIsFoodItem(item: Pick<ShoppingItem, 'category' | 'isFood'>): boolean {
  if (typeof item.isFood === 'boolean') return item.isFood;
  return isFoodShoppingCategory(item.category);
}

export function formatShoppingQuantity(value: number, unit: ShoppingUnit): string {
  const cleanVal = Number.isFinite(value) && value > 0 ? Math.round(value * 100) / 100 : 1;
  return `${cleanVal} ${unit}`;
}

export function parseNumericQuantity(item: Pick<ShoppingItem, 'quantity' | 'quantityValue'>): number {
  if (typeof item.quantityValue === 'number' && Number.isFinite(item.quantityValue) && item.quantityValue > 0) {
    return item.quantityValue;
  }
  const match = item.quantity.replace(',', '.').match(/(\d+(?:\.\d+)?)/);
  if (match) {
    const num = Number(match[1]);
    if (Number.isFinite(num) && num > 0) return num;
  }
  return 1;
}

export function inferPantryUnit(
  item: Pick<ShoppingItem, 'quantity' | 'unit'>
): 'szt.' | 'g' | 'kg' | 'ml' | 'l' | 'opak.' {
  if (item.unit === 'szt') return 'szt.';
  if (item.unit) return item.unit;

  const q = item.quantity.toLowerCase();
  if (q.includes('kg')) return 'kg';
  if (q.includes('ml')) return 'ml';
  if (/\bl\b/.test(q)) return 'l';
  if (q.includes('opak') || q.includes('kart') || q.includes('sasz')) return 'opak.';
  if (/\bg\b/.test(q)) return 'g';
  return 'szt.';
}

export function inferPantryZone(
  category: ShoppingCategory,
  name: string
): 'lodowka' | 'zamrazarka' | 'spizarnia' | 'inne' {
  const lower = name.toLowerCase();
  if (lower.includes('mrożon') || lower.includes('mrozon') || lower.includes('lody')) {
    return 'zamrazarka';
  }
  if (
    category === 'Mięso i ryby' ||
    category === 'Nabiał i jajka' ||
    category === 'Warzywa i owoce'
  ) {
    return 'lodowka';
  }
  if (category === 'Pieczywo i suche') {
    return 'spizarnia';
  }
  return 'inne';
}

export function buildPantryDocId(householdId: string, productName: string): string {
  const slug = productName
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 48);
  const safeHousehold = householdId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 48);
  return `pan_${safeHousehold}_${slug || 'item'}`.slice(0, 128);
}

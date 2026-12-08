import type { ShoppingCategory, ShoppingUnit } from '../types/synclife';
import { isFoodShoppingCategory } from './pulseForgeMapper';
import { autoCategorizePolishProduct } from './shoppingHelpers';

export interface BarcodeLookupResult {
  found: boolean;
  barcode: string;
  name: string;
  brand: string;
  quantityValue: number;
  unit: ShoppingUnit;
  category: ShoppingCategory;
  isFood: boolean;
}

export function sanitizeBarcode(raw: string): string {
  return raw.replace(/[^0-9]/g, '').slice(0, 18);
}

export function parseOpenFoodFactsQuantity(rawQty: string | undefined): {
  quantityValue: number;
  unit: ShoppingUnit;
} {
  if (!rawQty) return { quantityValue: 1, unit: 'szt' };
  const normalized = rawQty.toLowerCase().replace(',', '.').trim();

  const kgMatch = normalized.match(/(\d+(?:\.\d+)?)\s*kg\b/);
  if (kgMatch) {
    const val = Number(kgMatch[1]);
    if (Number.isFinite(val) && val > 0) return { quantityValue: val, unit: 'kg' };
  }

  const lMatch = normalized.match(/(\d+(?:\.\d+)?)\s*l\b/);
  if (lMatch) {
    const val = Number(lMatch[1]);
    if (Number.isFinite(val) && val > 0) {
      return val <= 2
        ? { quantityValue: Math.round(val * 1000), unit: 'ml' }
        : { quantityValue: 1, unit: 'opak.' };
    }
  }

  const gMatch = normalized.match(/(\d+(?:\.\d+)?)\s*g\b/);
  if (gMatch) {
    const val = Math.round(Number(gMatch[1]));
    if (Number.isFinite(val) && val > 0) return { quantityValue: val, unit: 'g' };
  }

  const mlMatch = normalized.match(/(\d+(?:\.\d+)?)\s*ml\b/);
  if (mlMatch) {
    const val = Math.round(Number(mlMatch[1]));
    if (Number.isFinite(val) && val > 0) return { quantityValue: val, unit: 'ml' };
  }

  return { quantityValue: 1, unit: 'opak.' };
}

function mapOffCategoryTags(
  tags: unknown,
  fullName: string
): ShoppingCategory {
  const fromPolish = autoCategorizePolishProduct(fullName);
  if (fromPolish) return fromPolish;

  if (Array.isArray(tags)) {
    const joined = tags.join(' ').toLowerCase();
    if (joined.includes('cat-food') || joined.includes('pet-food')) return 'Dla kota';
    if (joined.includes('cleaning') || joined.includes('detergent')) return 'Chemia i dom';
    if (joined.includes('meats') || joined.includes('fishes') || joined.includes('poultry') || joined.includes('seafood')) {
      return 'Mięso i ryby';
    }
    if (joined.includes('dairies') || joined.includes('cheeses') || joined.includes('yogurts') || joined.includes('milks') || joined.includes('eggs')) {
      return 'Nabiał i jajka';
    }
    if (joined.includes('fruits') || joined.includes('vegetables') || joined.includes('produce')) {
      return 'Warzywa i owoce';
    }
    if (joined.includes('breads') || joined.includes('cereals') || joined.includes('pastas') || joined.includes('beverages') || joined.includes('snacks')) {
      return 'Pieczywo i suche';
    }
  }

  return 'Pieczywo i suche';
}

/**
 * Looks up an EAN-13 / EAN-8 / UPC barcode in the free Open Food Facts v2 API.
 */
export async function lookupOpenFoodFactsBarcode(
  rawBarcode: string
): Promise<BarcodeLookupResult> {
  const barcode = sanitizeBarcode(rawBarcode);
  if (barcode.length < 6) {
    throw new Error('Kod kreskowy jest za krótki — wpisz poprawny kod EAN/UPC.');
  }

  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 6500);

  try {
    const response = await fetch(
      `https://world.openfoodfacts.org/api/v2/product/${encodeURIComponent(barcode)}.json?fields=product_name,product_name_pl,generic_name_pl,brands,quantity,categories_tags`,
      { signal: controller.signal }
    );

    if (response.ok) {
      const json = (await response.json()) as {
        status?: number;
        product?: Record<string, unknown>;
      };

      if (json.status === 1 && json.product) {
        const p = json.product;
        const rawName =
          (typeof p.product_name_pl === 'string' && p.product_name_pl.trim()) ||
          (typeof p.product_name === 'string' && p.product_name.trim()) ||
          (typeof p.generic_name_pl === 'string' && p.generic_name_pl.trim()) ||
          '';
        const brand =
          typeof p.brands === 'string'
            ? p.brands.split(',')[0].trim().slice(0, 32)
            : '';

        if (rawName) {
          const combinedName =
            brand && !rawName.toLowerCase().includes(brand.toLowerCase())
              ? `${rawName} (${brand})`.slice(0, 80)
              : rawName.slice(0, 80);
          const { quantityValue, unit } = parseOpenFoodFactsQuantity(
            typeof p.quantity === 'string' ? p.quantity : undefined
          );
          const category = mapOffCategoryTags(p.categories_tags, combinedName);

          return {
            found: true,
            barcode,
            name: combinedName,
            brand,
            quantityValue,
            unit,
            category,
            isFood: isFoodShoppingCategory(category),
          };
        }
      }
    }
  } catch {
    // Graceful fallback to manual entry when offline or product missing
  } finally {
    window.clearTimeout(timeout);
  }

  return {
    found: false,
    barcode,
    name: '',
    brand: '',
    quantityValue: 1,
    unit: 'szt',
    category: 'Pieczywo i suche',
    isFood: true,
  };
}

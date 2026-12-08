import type {
  ApartmentRoom,
  HomeRoom,
  WishlistItem,
  WishlistPriority,
  WishlistStatus,
} from '../types/synclife';

export const WISHLIST_ROOM_TABS: readonly HomeRoom[] = [
  'Wszystkie',
  'Kuchnia',
  'Salon',
  'Łazienka',
  'Sypialnia',
  'Biurko / Elektronika',
  'AGD i Sprzątanie',
  'Przedpokój',
  'Balkon',
];

export const APARTMENT_ROOMS: readonly ApartmentRoom[] = [
  'Kuchnia',
  'Salon',
  'Łazienka',
  'Sypialnia',
  'Biurko / Elektronika',
  'AGD i Sprzątanie',
  'Przedpokój',
  'Balkon',
];

export const WISHLIST_PRIORITIES: readonly WishlistPriority[] = [
  'Pilne',
  'Średnie',
  'Na później',
];

export const WISHLIST_STATUSES: readonly WishlistStatus[] = [
  'Do kupienia',
  'Szukamy okazji',
  'Kupione',
];

export interface WishlistBudgetSummary {
  toSpendPln: number;
  boughtPln: number;
  totalPln: number;
  boughtCount: number;
  totalCount: number;
  percentComplete: number;
}

export function calculateWishlistSummary(
  items: WishlistItem[]
): WishlistBudgetSummary {
  let toSpend = 0;
  let bought = 0;
  let boughtCount = 0;

  for (const item of items) {
    const price = Number.isFinite(item.estimatedPrice)
      ? Math.max(0, item.estimatedPrice)
      : 0;
    if (item.status === 'Kupione') {
      bought += price;
      boughtCount += 1;
    } else {
      toSpend += price;
    }
  }

  const toSpendPln = Math.round(toSpend * 100) / 100;
  const boughtPln = Math.round(bought * 100) / 100;
  const totalPln = Math.round((toSpendPln + boughtPln) * 100) / 100;
  const totalCount = items.length;
  const percentComplete =
    totalCount > 0 ? Math.round((boughtCount / totalCount) * 100) : 0;

  return {
    toSpendPln,
    boughtPln,
    totalPln,
    boughtCount,
    totalCount,
    percentComplete,
  };
}

export function normalizeStoreUrl(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const withProtocol = /^https?:\/\//i.test(trimmed)
    ? trimmed
    : `https://${trimmed}`;
  try {
    const parsed = new URL(withProtocol);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null;
    }
    return parsed.toString().slice(0, 512);
  } catch {
    return null;
  }
}

export interface BackupStoreSearchLink {
  id: string;
  label: string;
  url: string;
}

export function buildPolishStoreSearchUrls(
  productName: string
): BackupStoreSearchLink[] {
  const q = encodeURIComponent(productName.trim());
  return [
    {
      id: 'ceneo',
      label: 'Ceneo.pl',
      url: `https://www.ceneo.pl/;szukaj-${q}`,
    },
    {
      id: 'allegro',
      label: 'Allegro.pl',
      url: `https://allegro.pl/listing?string=${q}`,
    },
    {
      id: 'pepper',
      label: 'Pepper.pl',
      url: `https://www.pepper.pl/search?q=${q}`,
    },
    {
      id: 'google-shopping',
      label: 'Google Zakupy',
      url: `https://www.google.pl/search?tbm=shop&q=${q}`,
    },
  ];
}

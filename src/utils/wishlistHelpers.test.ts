import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildPolishStoreSearchUrls,
  calculateWishlistSummary,
  normalizeStoreUrl,
  WISHLIST_ROOM_TABS,
} from './wishlistHelpers';
import type { WishlistItem } from '../types/synclife';

test('WISHLIST_ROOM_TABS includes all 9 required apartment room tabs in Polish', () => {
  assert.deepEqual(WISHLIST_ROOM_TABS, [
    'Wszystkie',
    'Kuchnia',
    'Salon',
    'Łazienka',
    'Sypialnia',
    'Biurko / Elektronika',
    'AGD i Sprzątanie',
    'Przedpokój',
    'Balkon',
  ]);
});

test('calculateWishlistSummary splits Do wydania vs Kupione and computes completion percentage', () => {
  const items: WishlistItem[] = [
    {
      id: 'w1',
      householdId: 'h1',
      name: 'Lampa',
      room: 'Salon',
      estimatedPrice: 300,
      links: [],
      priority: 'Pilne',
      status: 'Do kupienia',
      notes: '',
      addedByUid: 'u1',
    },
    {
      id: 'w2',
      householdId: 'h1',
      name: 'Odkurzacz',
      room: 'AGD i Sprzątanie',
      estimatedPrice: 700,
      links: [],
      priority: 'Pilne',
      status: 'Szukamy okazji',
      notes: '',
      addedByUid: 'u1',
    },
    {
      id: 'w3',
      householdId: 'h1',
      name: 'Listwa USB-C',
      room: 'Biurko / Elektronika',
      estimatedPrice: 150,
      links: [],
      priority: 'Średnie',
      status: 'Kupione',
      notes: '',
      addedByUid: 'u2',
    },
    {
      id: 'w4',
      householdId: 'h1',
      name: 'Mata łazienkowa',
      room: 'Łazienka',
      estimatedPrice: 100,
      links: [],
      priority: 'Na później',
      status: 'Kupione',
      notes: '',
      addedByUid: 'u2',
    },
  ];

  const summary = calculateWishlistSummary(items);
  assert.equal(summary.toSpendPln, 1000);
  assert.equal(summary.boughtPln, 250);
  assert.equal(summary.totalPln, 1250);
  assert.equal(summary.boughtCount, 2);
  assert.equal(summary.totalCount, 4);
  assert.equal(summary.percentComplete, 50);
});

test('normalizeStoreUrl auto-prefixes https:// and rejects invalid protocols', () => {
  assert.equal(
    normalizeStoreUrl('allegro.pl/oferta/lampa-123'),
    'https://allegro.pl/oferta/lampa-123'
  );
  assert.equal(
    normalizeStoreUrl('https://www.ikea.com/pl/pl/'),
    'https://www.ikea.com/pl/pl/'
  );
  assert.equal(normalizeStoreUrl('javascript:alert(1)'), null);
  assert.equal(normalizeStoreUrl('   '), null);
});

test('buildPolishStoreSearchUrls builds encoded backup search links for 4 Polish platforms', () => {
  const links = buildPolishStoreSearchUrls('Odkurzacz pionowy');
  assert.equal(links.length, 4);
  assert.deepEqual(
    links.map((l) => l.label),
    ['Ceneo.pl', 'Allegro.pl', 'Pepper.pl', 'Google Zakupy']
  );
  for (const link of links) {
    assert.equal(link.url.includes('Odkurzacz%20pionowy'), true);
  }
});

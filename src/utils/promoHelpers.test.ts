import assert from 'node:assert/strict';
import test from 'node:test';
import {
  DEFAULT_FAVORITE_STORES,
  estimateBaselineCartCost,
  estimateSingleShoppingItemPln,
  PROMO_STORE_PRESETS,
} from './promoHelpers.ts';
import type { ShoppingItem } from '../types/synclife.ts';

function makeItem(overrides: Partial<ShoppingItem>): ShoppingItem {
  return {
    id: 'item-1',
    householdId: 'hh-1',
    name: 'Testowy produkt',
    quantity: '1 szt',
    quantityValue: 1,
    unit: 'szt',
    category: 'Inne',
    checked: false,
    addedBy: 'Szymon',
    ...overrides,
  };
}

test('PROMO_STORE_PRESETS includes key Polish student stores', () => {
  for (const store of ['Biedronka', 'Lidl', 'Dino', 'Rossmann', 'Action', 'Pepco', 'IKEA']) {
    assert.ok(
      PROMO_STORE_PRESETS.includes(store as (typeof PROMO_STORE_PRESETS)[number]),
      `Expected ${store} in PROMO_STORE_PRESETS`
    );
  }
  assert.ok(DEFAULT_FAVORITE_STORES.length >= 2);
});

test('estimateSingleShoppingItemPln prefers explicit promoPrice over heuristics', () => {
  const item = makeItem({
    name: 'Pierś z kurczaka',
    quantity: '1 kg',
    quantityValue: 1,
    unit: 'kg',
    category: 'Mięso i ryby',
    promoPrice: 14.99,
  });
  assert.equal(estimateSingleShoppingItemPln(item), 14.99);
});

test('estimateSingleShoppingItemPln applies egg pack heuristic instead of multiplying 10x dairy unit', () => {
  const eggs = makeItem({
    name: 'Jajka z wolnego wybiegu',
    quantity: '10 szt',
    quantityValue: 10,
    unit: 'szt',
    category: 'Nabiał i jajka',
  });
  assert.equal(estimateSingleShoppingItemPln(eggs), 11.9);
});

test('estimateSingleShoppingItemPln handles grams for meat cleanly', () => {
  const chicken = makeItem({
    name: 'Pierś z kurczaka',
    quantity: '500 g',
    quantityValue: 500,
    unit: 'g',
    category: 'Mięso i ryby',
  });
  assert.equal(estimateSingleShoppingItemPln(chicken), 12.95);
});

test('estimateBaselineCartCost excludes checked items, compares budget, and produces swaps', () => {
  const items: ShoppingItem[] = [
    makeItem({
      id: '1',
      name: 'Pierś z kurczaka',
      quantity: '1 kg',
      quantityValue: 1,
      unit: 'kg',
      category: 'Mięso i ryby',
    }),
    makeItem({
      id: '2',
      name: 'Skyr naturalny',
      quantity: '2 szt',
      quantityValue: 2,
      unit: 'szt',
      category: 'Nabiał i jajka',
    }),
    makeItem({
      id: '3',
      name: 'Woda mineralna (już w koszyku)',
      quantity: '6 szt',
      quantityValue: 6,
      unit: 'szt',
      category: 'Inne',
      checked: true,
    }),
  ];

  const estimate = estimateBaselineCartCost(items, 100);
  assert.equal(estimate.uncheckedCount, 2);
  assert.equal(estimate.estimatedTotalPln, 38.3);
  assert.equal(estimate.withinBudget, true);
  assert.equal(estimate.budgetDeltaPln, 61.7);
  assert.ok(estimate.swaps.length >= 2);
  assert.ok(estimate.loyaltyAppNote.includes('Moja Biedronka'));

  const tightEstimate = estimateBaselineCartCost(items, 20);
  assert.equal(tightEstimate.withinBudget, false);
  assert.ok(tightEstimate.budgetDeltaPln < 0);
});

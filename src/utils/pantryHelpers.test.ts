import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildShoppingFromPantryItem,
  FRIDGE_CHEF_FILTERS,
  getExpiringSoonPantryItems,
  getPantryExpiryWarning,
  normalizePantryStockLevel,
  PANTRY_ZONE_TABS,
} from './pantryHelpers.ts';
import type { PantryItem } from '../types/synclife.ts';

function makePantryItem(overrides: Partial<PantryItem>): PantryItem {
  return {
    id: 'p-1',
    householdId: 'hh-1',
    name: 'Test',
    quantity: 1,
    unit: 'szt',
    zone: 'lodowka',
    stockLevel: 'duzo',
    level: 'dużo',
    expiryDate: null,
    updatedAt: 'Dzisiaj',
    ...overrides,
  };
}

test('PANTRY_ZONE_TABS and FRIDGE_CHEF_FILTERS include all required Polish labels', () => {
  assert.deepEqual(
    PANTRY_ZONE_TABS.map((t) => t.label),
    ['Wszystkie', 'Lodówka', 'Zamrażarka', 'Szafki', 'Chemia / Dom']
  );
  assert.deepEqual([...FRIDGE_CHEF_FILTERS], [
    'Pod siłownię (dużo białka)',
    'Air Fryer / Patelnia',
    'Do 20 minut',
    'Studencko (tanio i szybko)',
  ]);
});

test('normalizePantryStockLevel maps PulseForge legacy levels cleanly to 3 Polish states', () => {
  assert.equal(normalizePantryStockLevel('high'), 'duzo');
  assert.equal(normalizePantryStockLevel('duzo'), 'duzo');
  assert.equal(normalizePantryStockLevel('medium'), 'konczy_sie');
  assert.equal(normalizePantryStockLevel('low'), 'konczy_sie');
  assert.equal(normalizePantryStockLevel('malo'), 'konczy_sie');
  assert.equal(normalizePantryStockLevel('konczy_sie'), 'konczy_sie');
  assert.equal(normalizePantryStockLevel('brak'), 'brak');
});

test('getPantryExpiryWarning warns within 3 days with natural Polish copy', () => {
  const today = '2026-12-08';

  assert.equal(getPantryExpiryWarning('2026-12-12', today), null);
  assert.equal(getPantryExpiryWarning(null, today), null);

  assert.deepEqual(getPantryExpiryWarning('2026-12-11', today), {
    daysUntil: 3,
    label: 'Zostały 3 dni',
    tone: 'soon',
  });
  assert.deepEqual(getPantryExpiryWarning('2026-12-10', today), {
    daysUntil: 2,
    label: 'Zostały 2 dni',
    tone: 'soon',
  });
  assert.deepEqual(getPantryExpiryWarning('2026-12-09', today), {
    daysUntil: 1,
    label: 'Kończy się jutro – zużyj dzisiaj!',
    tone: 'urgent',
  });
  assert.deepEqual(getPantryExpiryWarning('2026-12-08', today), {
    daysUntil: 0,
    label: 'Kończy się dziś – zużyj dzisiaj!',
    tone: 'urgent',
  });
  assert.deepEqual(getPantryExpiryWarning('2026-12-07', today), {
    daysUntil: -1,
    label: 'Po terminie – sprawdź!',
    tone: 'expired',
  });
});

test('getExpiringSoonPantryItems excludes brak items and sorts earliest expiry first', () => {
  const today = '2026-12-08';
  const items: PantryItem[] = [
    makePantryItem({ id: '1', name: 'Skyr', expiryDate: '2026-12-10', stockLevel: 'duzo' }),
    makePantryItem({ id: '2', name: 'Kurczak', expiryDate: '2026-12-09', stockLevel: 'konczy_sie' }),
    makePantryItem({ id: '3', name: 'Skończone mleko', expiryDate: '2026-12-09', stockLevel: 'brak' }),
    makePantryItem({ id: '4', name: 'Ryż', expiryDate: '2027-06-01', stockLevel: 'duzo' }),
  ];

  const expiring = getExpiringSoonPantryItems(items, today);
  assert.equal(expiring.length, 2);
  assert.equal(expiring[0].item.name, 'Kurczak');
  assert.equal(expiring[1].item.name, 'Skyr');
});

test('buildShoppingFromPantryItem maps stockLevel brak to Pilne na dziś and categorizes cleanly', () => {
  const tabs = makePantryItem({
    name: 'Tabletki do zmywarki',
    zone: 'inne',
    unit: 'opak.',
    stockLevel: 'brak',
  });
  const payload = buildShoppingFromPantryItem(tabs);
  assert.equal(payload.category, 'Chemia i dom');
  assert.equal(payload.priority, 'Pilne na dziś');
  assert.equal(payload.isFood, false);

  const skyr = makePantryItem({
    name: 'Skyr naturalny',
    zone: 'lodowka',
    unit: 'szt',
    stockLevel: 'konczy_sie',
  });
  const skyrPayload = buildShoppingFromPantryItem(skyr);
  assert.equal(skyrPayload.category, 'Nabiał i jajka');
  assert.equal(skyrPayload.priority, 'Przy okazji');
  assert.equal(skyrPayload.isFood, true);
});

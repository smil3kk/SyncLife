import test from 'node:test';
import assert from 'node:assert/strict';
import {
  autoCategorizePolishProduct,
  buildPantryDocId,
  detectIsFoodItem,
  formatShoppingQuantity,
  FREQUENTLY_BOUGHT_PRESETS,
  inferPantryUnit,
  inferPantryZone,
  parseNumericQuantity,
} from './shoppingHelpers';
import { PULSEFORGE_DOC_ID_REGEX } from './pulseForgeMapper';

test('autoCategorizePolishProduct categorizes common Polish groceries and household items', () => {
  assert.equal(autoCategorizePolishProduct('Pierś z kurczaka'), 'Mięso i ryby');
  assert.equal(autoCategorizePolishProduct('Skyr naturalny'), 'Nabiał i jajka');
  assert.equal(autoCategorizePolishProduct('Pomidorki koktajlowe'), 'Warzywa i owoce');
  assert.equal(autoCategorizePolishProduct('Chleb żytni'), 'Pieczywo i suche');
  assert.equal(autoCategorizePolishProduct('Żwirek bentonitowy'), 'Dla kota');
  assert.equal(autoCategorizePolishProduct('Tabletki do zmywarki'), 'Chemia i dom');
  assert.equal(autoCategorizePolishProduct('xyz123'), null);
});

test('detectIsFoodItem respects explicit boolean override and category defaults', () => {
  assert.equal(detectIsFoodItem({ category: 'Mięso i ryby' }), true);
  assert.equal(detectIsFoodItem({ category: 'Dla kota' }), false);
  assert.equal(detectIsFoodItem({ category: 'Inne' }), false);
  assert.equal(detectIsFoodItem({ category: 'Inne', isFood: true }), true);
  assert.equal(detectIsFoodItem({ category: 'Nabiał i jajka', isFood: false }), false);
});

test('FREQUENTLY_BOUGHT_PRESETS includes all 8 core quick-add items', () => {
  const names = FREQUENTLY_BOUGHT_PRESETS.map((p) => p.name);
  assert.deepEqual(names, [
    'Kurczak',
    'Skyr',
    'Jajka',
    'Chleb',
    'Mleko',
    'Woda',
    'Karma',
    'Żwirek',
  ]);
});

test('pantry helpers infer valid units, zones, numeric quantities, and Firestore doc IDs', () => {
  assert.equal(formatShoppingQuantity(2.5, 'kg'), '2.5 kg');
  assert.equal(parseNumericQuantity({ quantity: '500 g' }), 500);
  assert.equal(parseNumericQuantity({ quantity: '1 opak.', quantityValue: 3 }), 3);
  assert.equal(inferPantryUnit({ quantity: '2 szt', unit: 'szt' }), 'szt.');
  assert.equal(inferPantryUnit({ quantity: '500 ml' }), 'ml');
  assert.equal(inferPantryZone('Nabiał i jajka', 'Skyr'), 'lodowka');
  assert.equal(inferPantryZone('Pieczywo i suche', 'Makaron'), 'spizarnia');
  assert.equal(inferPantryZone('Warzywa i owoce', 'Mrożone maliny'), 'zamrazarka');

  const docId = buildPantryDocId('hh_12345', 'Śmietana 18% Piątnica');
  assert.equal(PULSEFORGE_DOC_ID_REGEX.test(docId), true, `Invalid pantry doc ID: ${docId}`);
  assert.equal(docId, buildPantryDocId('hh_12345', 'śmietana 18% piątnica'));
});

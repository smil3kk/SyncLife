import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildPulseForgeProductFields,
  estimatePulseForgeDraft,
  generatePulseForgeProductId,
  isFoodShoppingItem,
  PULSEFORGE_ALLOWED_CATEGORIES,
  PULSEFORGE_DOC_ID_REGEX,
} from './pulseForgeMapper';

test('isFoodShoppingItem includes only human food categories and excludes cat/household chemicals', () => {
  assert.equal(isFoodShoppingItem({ category: 'Warzywa i owoce' }), true);
  assert.equal(isFoodShoppingItem({ category: 'Nabiał i jajka' }), true);
  assert.equal(isFoodShoppingItem({ category: 'Mięso i ryby' }), true);
  assert.equal(isFoodShoppingItem({ category: 'Pieczywo i suche' }), true);
  assert.equal(isFoodShoppingItem({ category: 'Dla kota' }), false);
  assert.equal(isFoodShoppingItem({ category: 'Chemia i dom' }), false);
});

test('estimatePulseForgeDraft maps known Polish grocery items and parses explicit gram quantities', () => {
  const cottageCheese = estimatePulseForgeDraft({
    name: 'Serek wiejski Piątnica',
    quantity: '1 opak.',
    category: 'Nabiał i jajka',
  });
  assert.equal(cottageCheese.category, 'protein');
  assert.equal(cottageCheese.baseGrams, 200);
  assert.equal(cottageCheese.calories, 194);
  assert.equal(cottageCheese.protein, 22);

  const chicken = estimatePulseForgeDraft({
    name: 'Pierś z kurczaka',
    quantity: '500g',
    category: 'Mięso i ryby',
  });
  assert.equal(chicken.category, 'protein');
  assert.equal(chicken.baseGrams, 500);
  assert.equal(chicken.portionLabel, '500g');
  assert.equal(chicken.protein, 115);

  const avocado = estimatePulseForgeDraft({
    name: 'Awokado dojrzałe',
    quantity: '2 szt.',
    category: 'Warzywa i owoce',
  });
  assert.equal(avocado.category, 'fat');
  assert.equal(avocado.baseGrams, 140);
});

test('buildPulseForgeProductFields strictly enforces INTEGRACJA.md schema, whitelist keys, lengths, and numeric bounds', () => {
  const fields = buildPulseForgeProductFields('user_ABC-123', {
    name: `  ${'A'.repeat(120)}  `,
    category: 'protein',
    portionLabel: `  ${'P'.repeat(60)}  `,
    baseGrams: 9999.7,
    calories: -42,
    protein: 123.456,
    carbs: Number.NaN,
    fat: Number.POSITIVE_INFINITY,
  });

  // Exact 9 data fields (plus createdAt & updatedAt added at write time = 11 total)
  assert.deepEqual(Object.keys(fields).sort(), [
    'baseGrams',
    'calories',
    'carbs',
    'category',
    'fat',
    'name',
    'portionLabel',
    'protein',
    'userId',
  ]);

  assert.equal(fields.userId, 'user_ABC-123');
  assert.equal(fields.name.length, 80);
  assert.equal(fields.portionLabel.length, 40);
  assert.equal(PULSEFORGE_ALLOWED_CATEGORIES.includes(fields.category), true);
  assert.equal(fields.baseGrams, 2000);
  assert.equal(Number.isInteger(fields.baseGrams), true);
  assert.equal(fields.calories, 0);
  assert.equal(fields.protein, 123.5);
  assert.equal(fields.carbs, 0);
  assert.equal(fields.fat, 0);

  // Verify no undefined or non-finite values
  for (const val of Object.values(fields)) {
    assert.notEqual(val, undefined);
    if (typeof val === 'number') {
      assert.equal(Number.isFinite(val), true);
    }
  }
});

test('buildPulseForgeProductFields applies fallbacks for empty strings and invalid category', () => {
  const fields = buildPulseForgeProductFields('uid42', {
    name: '   ',
    category: 'invalid' as 'protein',
    portionLabel: '   ',
    baseGrams: 0,
    calories: 6000,
    protein: 400,
    carbs: 700,
    fat: 400,
  });

  assert.equal(fields.name, 'Własny produkt');
  assert.equal(fields.category, 'carbs');
  assert.equal(fields.baseGrams, 100);
  assert.equal(fields.portionLabel, '100g');
  assert.equal(fields.calories, 5000);
  assert.equal(fields.protein, 300);
  assert.equal(fields.carbs, 600);
  assert.equal(fields.fat, 300);
});

test('generatePulseForgeProductId matches ^[a-zA-Z0-9_-]{1,128}$', () => {
  const ids = new Set<string>();
  for (let i = 0; i < 20; i += 1) {
    const id = generatePulseForgeProductId(i);
    assert.equal(PULSEFORGE_DOC_ID_REGEX.test(id), true, `Invalid ID: ${id}`);
    assert.equal(id.startsWith('cqp_'), true);
    ids.add(id);
  }
  assert.equal(ids.size, 20);
});

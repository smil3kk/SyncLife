import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isIngredientAlreadyOnShoppingList,
  normalizePolishIngredientKey,
  parseMealIngredientQuantity,
  sanitizeMealPlanResponse,
} from './mealPlannerHelpers';

test('normalizePolishIngredientKey folds Polish diacritics and punctuation cleanly', () => {
  assert.equal(normalizePolishIngredientKey('Pierś z kurczaka!'), 'piers z kurczaka');
  assert.equal(normalizePolishIngredientKey('  Żółty  SER  '), 'zolty ser');
  assert.equal(normalizePolishIngredientKey('Mąka pszenna'), 'maka pszenna');
});

test('isIngredientAlreadyOnShoppingList detects duplicates case/diacritic-insensitively and ignores checked items', () => {
  const list = [
    { name: 'Mleko 3,2%', checked: false },
    { name: 'Pierś z kurczaka', checked: false },
    { name: 'Pomidory koktajlowe', checked: true }, // already in cart -> not blocking
    { name: 'Deser czekoladowy', checked: false },
  ];

  assert.equal(isIngredientAlreadyOnShoppingList('mleko', list), true);
  assert.equal(isIngredientAlreadyOnShoppingList('piers z kurczaka', list), true);
  assert.equal(isIngredientAlreadyOnShoppingList('Pomidory koktajlowe', list), false);
  // Must NOT false-match short substring inside another word ("ser" in "deser")
  assert.equal(isIngredientAlreadyOnShoppingList('ser', list), false);
  assert.equal(isIngredientAlreadyOnShoppingList('Makaron penne', list), false);
});

test('sanitizeMealPlanResponse validates fields defensively, deduplicates ingredients, and normalizes categories', () => {
  const result = sanitizeMealPlanResponse(
    {
      meals: [
        {
          dayLabel: 'Dzień 1',
          title: 'Makaron z pesto i kurczakiem',
          prepMinutes: 20,
          estimatedCostPln: 29.4,
          shortDescription: 'Szybki obiad na jednej patelni dla dwojga.',
        },
        {
          dayLabel: '',
          title: 'Shakshuka z fetą',
          prepMinutes: -5,
          estimatedCostPln: Number.NaN,
          shortDescription: '',
        },
        { title: '   ' }, // invalid empty meal dropped
      ],
      totalEstimatedCostPln: 0, // falls back to sum of valid meals
      ingredients: [
        { name: 'Makaron penne', quantity: '400 g', category: 'Pieczywo i suche' },
        { name: 'makaron penne', quantity: '200 g', category: 'Inne' }, // duplicate dropped
        { name: 'Piersi z kurczaka', quantity: '500 g', category: 'Mięso' },
        { name: 'Pomidory krojone', quantity: '', category: 'nieznana' },
      ],
    },
    { days: 2, style: 'Szybkie (do 25 min)', note: 'Mamy makaron' }
  );

  assert.equal(result.meals.length, 2);
  assert.equal(result.meals[0].estimatedCostPln, 29);
  assert.equal(result.meals[1].dayLabel, 'Dzień 2');
  assert.equal(result.meals[1].prepMinutes, 25); // clamped default
  assert.equal(result.meals[1].estimatedCostPln, 28); // safe default
  assert.equal(result.totalEstimatedCostPln, 57); // sum of 29 + 28

  assert.equal(result.ingredients.length, 3);
  assert.equal(result.ingredients[0].category, 'Pieczywo i suche');
  assert.equal(result.ingredients[1].category, 'Mięso i ryby');
  assert.equal(result.ingredients[2].quantity, '1 szt');
  assert.equal(result.ingredients[2].category, 'Warzywa i owoce');
});

test('parseMealIngredientQuantity parses standard Polish units cleanly', () => {
  assert.deepEqual(parseMealIngredientQuantity('400 g'), { quantityValue: 400, unit: 'g' });
  assert.deepEqual(parseMealIngredientQuantity('1,5 kg'), { quantityValue: 1.5, unit: 'kg' });
  assert.deepEqual(parseMealIngredientQuantity('2 szt.'), { quantityValue: 2, unit: 'szt' });
  assert.deepEqual(parseMealIngredientQuantity('1 opak.'), { quantityValue: 1, unit: 'opak.' });
  assert.deepEqual(parseMealIngredientQuantity('pęczek'), {});
});

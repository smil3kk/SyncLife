import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatPolishCount,
  PL_NOUNS,
  selectPolishPluralForm,
} from './polishPlurals';

test('selectPolishPluralForm applies Polish plural grammar rules across all edge cases', () => {
  assert.equal(selectPolishPluralForm(0, PL_NOUNS.task), 'zadań');
  assert.equal(selectPolishPluralForm(1, PL_NOUNS.task), 'zadanie');
  assert.equal(selectPolishPluralForm(2, PL_NOUNS.task), 'zadania');
  assert.equal(selectPolishPluralForm(3, PL_NOUNS.task), 'zadania');
  assert.equal(selectPolishPluralForm(4, PL_NOUNS.task), 'zadania');
  assert.equal(selectPolishPluralForm(5, PL_NOUNS.task), 'zadań');
  assert.equal(selectPolishPluralForm(11, PL_NOUNS.task), 'zadań');
  assert.equal(selectPolishPluralForm(12, PL_NOUNS.task), 'zadań');
  assert.equal(selectPolishPluralForm(13, PL_NOUNS.task), 'zadań');
  assert.equal(selectPolishPluralForm(14, PL_NOUNS.task), 'zadań');
  assert.equal(selectPolishPluralForm(21, PL_NOUNS.task), 'zadań');
  assert.equal(selectPolishPluralForm(22, PL_NOUNS.task), 'zadania');
  assert.equal(selectPolishPluralForm(24, PL_NOUNS.task), 'zadania');
  assert.equal(selectPolishPluralForm(25, PL_NOUNS.task), 'zadań');
  assert.equal(selectPolishPluralForm(102, PL_NOUNS.task), 'zadania');
  assert.equal(selectPolishPluralForm(112, PL_NOUNS.task), 'zadań');
});

test('formatPolishCount formats Polish counts for products, transactions, and actions', () => {
  assert.equal(formatPolishCount(1, PL_NOUNS.product), '1 produkt');
  assert.equal(formatPolishCount(2, PL_NOUNS.product), '2 produkty');
  assert.equal(formatPolishCount(5, PL_NOUNS.product), '5 produktów');

  assert.equal(formatPolishCount(1, PL_NOUNS.transaction), '1 transakcja');
  assert.equal(formatPolishCount(3, PL_NOUNS.transaction), '3 transakcje');
  assert.equal(formatPolishCount(12, PL_NOUNS.transaction), '12 transakcji');

  assert.equal(formatPolishCount(1, PL_NOUNS.action), '1 akcja');
  assert.equal(formatPolishCount(4, PL_NOUNS.action), '4 akcje');
  assert.equal(formatPolishCount(0, PL_NOUNS.action), '0 akcji');
});

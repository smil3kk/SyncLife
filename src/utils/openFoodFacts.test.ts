import test from 'node:test';
import assert from 'node:assert/strict';
import {
  parseOpenFoodFactsQuantity,
  sanitizeBarcode,
} from './openFoodFacts';

test('sanitizeBarcode strips non-digits and clamps barcode length', () => {
  assert.equal(sanitizeBarcode(' 5900-5123 00108 '), '5900512300108');
  assert.equal(sanitizeBarcode('EAN: 4008400404127'), '4008400404127');
});

test('parseOpenFoodFactsQuantity parses Polish/metric product package strings', () => {
  assert.deepEqual(parseOpenFoodFactsQuantity('200 g'), {
    quantityValue: 200,
    unit: 'g',
  });
  assert.deepEqual(parseOpenFoodFactsQuantity('0,5 kg'), {
    quantityValue: 0.5,
    unit: 'kg',
  });
  assert.deepEqual(parseOpenFoodFactsQuantity('1,5 l'), {
    quantityValue: 1500,
    unit: 'ml',
  });
  assert.deepEqual(parseOpenFoodFactsQuantity('330 ml'), {
    quantityValue: 330,
    unit: 'ml',
  });
  assert.deepEqual(parseOpenFoodFactsQuantity(undefined), {
    quantityValue: 1,
    unit: 'szt',
  });
});

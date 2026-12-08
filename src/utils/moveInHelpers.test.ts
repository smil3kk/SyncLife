import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildDefaultMoveInChecklist,
  buildMoveInWishlistPayload,
  calculateMoveInProgress,
} from './moveInHelpers.ts';

test('buildDefaultMoveInChecklist includes all 6 move-in protection steps and calculates progress', () => {
  const list = buildDefaultMoveInChecklist();
  assert.equal(list.length, 6);
  const progress = calculateMoveInProgress(list);
  assert.equal(progress.total, 6);
  assert.equal(progress.completed, 4);
  assert.equal(progress.percent, 67);
});

test('buildMoveInWishlistPayload converts AI interior suggestion to apartment_wishlist payload', () => {
  const payload = buildMoveInWishlistPayload(
    {
      id: 'item-1',
      name: 'Regał KALLAX 2x4 biały',
      storeHint: 'IKEA',
      estimatedPricePln: 299.4,
      dimensionsNote: '77x147 cm, zmieści się przy ścianie 170 cm',
    },
    'Salon'
  );

  assert.equal(payload.name, 'Regał KALLAX 2x4 biały');
  assert.equal(payload.room, 'Salon');
  assert.equal(payload.estimatedPrice, 299);
  assert.equal(payload.status, 'Do kupienia');
  assert.ok(payload.notes?.includes('IKEA'));
  assert.ok(payload.notes?.includes('77x147 cm'));
});

import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildDefaultAwayChecklist,
  buildDefaultFamilyTrip,
  buildPantryInputsFromJars,
  DEFAULT_EMERGENCY_INFO,
  isAwayChecklistComplete,
  resetAwayChecklist,
} from './awayHelpers.ts';

test('buildDefaultAwayChecklist includes all 7 apartment safety items and resets cleanly', () => {
  const list = buildDefaultAwayChecklist();
  assert.equal(list.length, 7);
  assert.equal(isAwayChecklistComplete(list), false);

  const allChecked = list.map((item) => ({ ...item, checked: true }));
  assert.equal(isAwayChecklistComplete(allChecked), true);

  const reset = resetAwayChecklist(allChecked);
  assert.equal(isAwayChecklistComplete(reset), false);
  assert.equal(reset.every((i) => !i.checked), true);
});

test('buildDefaultFamilyTrip pre-fills all 7 student packing essentials and jar items', () => {
  const trip = buildDefaultFamilyTrip('u-1', 'u-2', true);
  assert.equal(trip.title, 'Weekend w domu rodzinnym');
  assert.equal(trip.packingItems.length, 7);
  assert.ok(trip.packingItems.some((p) => p.ownerUid === 'shared'));
  assert.ok(trip.packingItems.some((p) => p.ownerUid === 'u-1'));
  assert.ok(trip.packingItems.some((p) => p.ownerUid === 'u-2'));

  const pantryInputs = buildPantryInputsFromJars(trip.jarItems);
  assert.equal(pantryInputs.length, 2);
  assert.equal(pantryInputs[0].zone, 'lodowka');
  assert.equal(pantryInputs[1].zone, 'zamrazarka');
});

test('DEFAULT_EMERGENCY_INFO contains 4 key emergency contacts and all 3 apartment location notes', () => {
  assert.equal(DEFAULT_EMERGENCY_INFO.contacts.length, 4);
  assert.ok(DEFAULT_EMERGENCY_INFO.waterValveLocation.length > 0);
  assert.ok(DEFAULT_EMERGENCY_INFO.fuseBoxLocation.length > 0);
  assert.ok(DEFAULT_EMERGENCY_INFO.insurancePolicyNumber.length > 0);
});

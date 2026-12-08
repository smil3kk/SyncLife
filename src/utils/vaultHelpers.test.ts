import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildNoteCopyText,
  DEMO_SHARED_NOTES,
  filterAndSortSharedNotes,
  formatFileSizeLabel,
  getDocumentExpiryAlert,
  normalizeSharedNoteCategory,
  normalizeVaultCategory,
} from './vaultHelpers';

test('normalizeVaultCategory maps both Step 15 and legacy categories cleanly', () => {
  assert.equal(
    normalizeVaultCategory('Mieszkanie (Umowa / Protokół)'),
    'Mieszkanie (Umowa / Protokół)'
  );
  assert.equal(normalizeVaultCategory('Najem'), 'Mieszkanie (Umowa / Protokół)');
  assert.equal(normalizeVaultCategory('Ubezpieczenia'), 'Mieszkanie (Umowa / Protokół)');
  assert.equal(normalizeVaultCategory('Gwarancje'), 'Gwarancje AGD/RTV');
  assert.equal(normalizeVaultCategory('Weterynarz'), 'Kot');
  assert.equal(normalizeVaultCategory('unknown'), 'Inne');
});

test('normalizeSharedNoteCategory defaults invalid values to Inne', () => {
  assert.equal(
    normalizeSharedNoteCategory('Ważne kody i dane'),
    'Ważne kody i dane'
  );
  assert.equal(normalizeSharedNoteCategory('Filmy i seriale'), 'Filmy i seriale');
  assert.equal(normalizeSharedNoteCategory('bad-value'), 'Inne');
});

test('getDocumentExpiryAlert triggers within 30 days and stays null beyond 30 days', () => {
  const today = '2026-12-08';

  // > 30 days -> no alert
  assert.equal(getDocumentExpiryAlert('2027-01-15', today), null);

  // Exactly 30 days -> soon alert
  const at30 = getDocumentExpiryAlert('2027-01-07', today);
  assert.ok(at30);
  assert.equal(at30.daysUntil, 30);
  assert.equal(at30.tone, 'soon');
  assert.equal(at30.label, 'Kończy się za 30 dni!');

  // 5 days -> urgent alert
  const at5 = getDocumentExpiryAlert('2026-12-13', today);
  assert.ok(at5);
  assert.equal(at5.tone, 'urgent');
  assert.equal(at5.label, 'Kończy się za 5 dni!');

  // 1 day -> singular Polish phrasing
  const at1 = getDocumentExpiryAlert('2026-12-09', today);
  assert.ok(at1);
  assert.equal(at1.label, 'Kończy się za 1 dzień!');

  // Same day
  const at0 = getDocumentExpiryAlert('2026-12-08', today);
  assert.ok(at0);
  assert.equal(at0.label, 'Kończy się dziś!');

  // Past expiry
  const expired = getDocumentExpiryAlert('2026-12-01', today);
  assert.ok(expired);
  assert.equal(expired.tone, 'expired');
  assert.equal(expired.label, 'Wygasł!');
});

test('formatFileSizeLabel formats KB and MB with Polish decimal comma', () => {
  assert.equal(formatFileSizeLabel(840 * 1024, 'application/pdf'), 'PDF · 840 KB');
  assert.equal(
    formatFileSizeLabel(Math.round(2.4 * 1024 * 1024), 'application/pdf'),
    'PDF · 2,4 MB'
  );
  assert.equal(formatFileSizeLabel(512 * 1024, 'image/jpeg'), 'JPG · 512 KB');
});

test('filterAndSortSharedNotes keeps pinned notes first and searches title, content, and checklist', () => {
  const allSorted = filterAndSortSharedNotes(DEMO_SHARED_NOTES, '', 'Wszystkie');
  assert.equal(allSorted[0].id, 'note-wifi');
  assert.equal(allSorted[0].isPinned, true);

  // Search inside checklist item
  const severance = filterAndSortSharedNotes(
    DEMO_SHARED_NOTES,
    'Severance',
    'Wszystkie'
  );
  assert.equal(severance.length, 1);
  assert.equal(severance[0].id, 'note-movies');

  // Category filter + search
  const codes = filterAndSortSharedNotes(
    DEMO_SHARED_NOTES,
    'domofon',
    'Ważne kody i dane'
  );
  assert.equal(codes.length, 1);
  assert.equal(codes[0].id, 'note-wifi');
});

test('buildNoteCopyText formats plain text and checklist items cleanly for 1-tap copy', () => {
  const movieText = buildNoteCopyText(DEMO_SHARED_NOTES[2]);
  assert.ok(movieText.includes('[x] Diuna: Część druga (powtórka)'));
  assert.ok(movieText.includes('[ ] Severance sezon 2'));

  const wifiText = buildNoteCopyText(DEMO_SHARED_NOTES[0]);
  assert.ok(wifiText.includes('Mruczek2026!'));
  assert.ok(wifiText.includes('#12*4821'));
});

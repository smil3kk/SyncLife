import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildDefaultPetSupplies,
  formatDueDateCountdown,
  formatPolishDateKey,
  getLowPetSupplies,
  getShoppingPayloadForPetSupply,
  normalizePetDailyTasks,
  percentToStockLevel,
  PET_HEALTH_RECORD_TYPES,
  sanitizeTelHref,
} from './petCareHelpers.ts';
import type { PetCare } from '../types/synclife.ts';

test('percentToStockLevel and getLowPetSupplies flag supplies strictly below 20%', () => {
  assert.equal(percentToStockLevel(0), 'brak');
  assert.equal(percentToStockLevel(15), 'konczy_sie');
  assert.equal(percentToStockLevel(20), 'malo');
  assert.equal(percentToStockLevel(55), 'duzo');

  const supplies = buildDefaultPetSupplies({ wetFood: 60, dryFood: 20, litter: 15 });
  const low = getLowPetSupplies(supplies);
  assert.equal(low.length, 1);
  assert.equal(low[0].key, 'litter');
  assert.equal(low[0].name, 'Żwirek');
});

test('getShoppingPayloadForPetSupply builds urgent Dla kota shopping item', () => {
  const [wetFood, , litter] = buildDefaultPetSupplies({
    wetFood: 10,
    dryFood: 50,
    litter: 10,
  });

  const litterPayload = getShoppingPayloadForPetSupply(litter);
  assert.equal(litterPayload.category, 'Dla kota');
  assert.equal(litterPayload.isFood, false);
  assert.equal(litterPayload.priority, 'Pilne na dziś');
  assert.ok(litterPayload.name.toLowerCase().includes('żwirek'));

  const wetPayload = getShoppingPayloadForPetSupply(wetFood);
  assert.equal(wetPayload.category, 'Dla kota');
  assert.equal(wetPayload.storeHint, 'Zooplus');
});

test('formatDueDateCountdown returns natural Polish countdown pills', () => {
  const today = '2026-12-08';

  const in14 = formatDueDateCountdown('2026-12-22', today);
  assert.deepEqual(in14, { daysUntil: 14, label: 'Za 14 dni', tone: 'soon' });

  const tomorrow = formatDueDateCountdown('2026-12-09', today);
  assert.deepEqual(tomorrow, { daysUntil: 1, label: 'Jutro', tone: 'soon' });

  const sameDay = formatDueDateCountdown('2026-12-08', today);
  assert.deepEqual(sameDay, { daysUntil: 0, label: 'Dzisiaj', tone: 'soon' });

  const overdueOne = formatDueDateCountdown('2026-12-07', today);
  assert.deepEqual(overdueOne, {
    daysUntil: -1,
    label: 'Zaległe o 1 dzień',
    tone: 'overdue',
  });

  const overdueThree = formatDueDateCountdown('2026-12-05', today);
  assert.deepEqual(overdueThree, {
    daysUntil: -3,
    label: 'Zaległe o 3 dni',
    tone: 'overdue',
  });

  assert.equal(formatDueDateCountdown(null, today), null);
});

test('normalizePetDailyTasks auto-resets completed tasks when dateKey !== today', () => {
  const yesterdayPet: PetCare = {
    id: 'hh-1',
    householdId: 'hh-1',
    petName: 'Mruczek',
    breed: 'Kot domowy',
    weightKg: 4.5,
    lastVetVisit: 'Brak',
    nextDeworming: 'Brak',
    vetPhone: '+48 22 644 12 80',
    dateKey: '2026-12-07',
    tasks: [
      {
        key: 'foodMorning',
        label: 'Karma Rano',
        subtitle: 'Poranna porcja',
        completed: true,
        completedBy: 'Maja',
        completedAt: '07:40',
      },
      {
        key: 'foodEvening',
        label: 'Karma Wieczór',
        subtitle: 'Kolacja',
        completed: true,
        completedBy: 'Szymon',
        completedAt: '19:10',
      },
      {
        key: 'water',
        label: 'Świeża woda',
        subtitle: 'Fontanna',
        completed: true,
        completedBy: 'Maja',
        completedAt: '08:00',
      },
      {
        key: 'litter',
        label: 'Kuweta ogarnięta',
        subtitle: 'Sprzątanie',
        completed: false,
      },
    ],
    supplies: buildDefaultPetSupplies(),
    healthRecords: [],
    vetInfo: {
      clinicName: 'Klinika',
      phone: '+48 22 644 12 80',
      address: 'ul. Puławska 112',
      patientNumber: '',
    },
  };

  const resetTasks = normalizePetDailyTasks(yesterdayPet, '2026-12-08');
  assert.equal(resetTasks.every((t) => !t.completed && !t.completedBy && !t.completedAt), true);

  const sameDayTasks = normalizePetDailyTasks(yesterdayPet, '2026-12-07');
  assert.equal(sameDayTasks.filter((t) => t.completed).length, 3);
});

test('health record types, Polish date formatting, and tel href sanitization work cleanly', () => {
  assert.deepEqual(PET_HEALTH_RECORD_TYPES, [
    'Szczepienie',
    'Odrobaczanie',
    'Sterylizacja / Kastracja',
    'Waga',
    'Wizyta u weta',
  ]);
  assert.equal(formatPolishDateKey('2026-12-22'), '22.12.2026');
  assert.equal(sanitizeTelHref('+48 22 644-12-80'), 'tel:+48226441280');
});

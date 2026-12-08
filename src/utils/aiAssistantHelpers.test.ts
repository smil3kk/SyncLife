import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildHouseholdAiSnapshot,
  buildLocalWeeklyBriefingFallback,
  isLikelyPolishQuestion,
  runLocalAssistantFallback,
} from './aiAssistantHelpers';
import {
  MOCK_CHORES,
  MOCK_EXPENSES,
  MOCK_HOUSEHOLD,
  MOCK_PANTRY_ITEMS,
  MOCK_PARTNERS,
  MOCK_PET_CARE,
  MOCK_SCHEDULE_EVENTS,
  MOCK_SHOPPING_ITEMS,
  MOCK_WISHLIST_ITEMS,
} from '../data/mockData';
import { buildDemoStudyExams } from './studentLifestyleHelpers';

function createSampleSnapshot() {
  const todayKey = '2026-12-08';
  return buildHouseholdAiSnapshot({
    householdName: MOCK_HOUSEHOLD.name,
    partners: MOCK_PARTNERS,
    scheduleEvents: MOCK_SCHEDULE_EVENTS,
    expenses: MOCK_EXPENSES,
    weeklyBudgetLimit: 550,
    petCare: { ...MOCK_PET_CARE, dateKey: todayKey },
    pantryItems: MOCK_PANTRY_ITEMS,
    chores: MOCK_CHORES,
    studyExams: buildDemoStudyExams(MOCK_HOUSEHOLD.id, todayKey),
    wishlist: MOCK_WISHLIST_ITEMS,
    shoppingItems: MOCK_SHOPPING_ITEMS,
    todayKey,
  });
}

test('runLocalAssistantFallback parses the Step 18 multi-action Polish sentence into all 4 structured action types', () => {
  const snapshot = createSampleSnapshot();
  const sentence =
    'Kup kurczaka i żwirek dla kota, wydałem 65 zł w Lidlu, jutro o 18 siłownia i nakarmiłem kota rano';

  const result = runLocalAssistantFallback(sentence, snapshot);
  assert.equal(result.mode, 'actions');

  const shopping = result.actions.filter((a) => a.type === 'shopping_add');
  assert.equal(shopping.length, 2);
  assert.equal(shopping[0].name.toLowerCase().includes('kurczak'), true);
  assert.equal(shopping[0].isFood, true);
  assert.equal(shopping[1].name.toLowerCase().includes('żwirek'), true);
  assert.equal(shopping[1].isFood, false);

  const expenses = result.actions.filter((a) => a.type === 'expense_add');
  assert.equal(expenses.length, 1);
  assert.equal(expenses[0].amount, 65);
  assert.equal(expenses[0].category, 'Zakupy');

  const schedules = result.actions.filter((a) => a.type === 'schedule_add');
  assert.equal(schedules.length, 1);
  assert.equal(schedules[0].date, '2026-12-09');
  assert.equal(schedules[0].startTime, '18:00');
  assert.equal(schedules[0].category, 'Siłownia');

  const petUpdates = result.actions.filter((a) => a.type === 'pet_update');
  assert.equal(petUpdates.length, 1);
  assert.equal(petUpdates[0].field, 'fedMorning');
  assert.equal(petUpdates[0].taskKey, 'foodMorning');
  assert.equal(petUpdates[0].done, true);
});

test('runLocalAssistantFallback answers Smart Household Q&A questions accurately from snapshot', () => {
  const snapshot = createSampleSnapshot();

  assert.equal(isLikelyPolishQuestion('Kiedy mamy razem wolne?'), true);
  const freeReply = runLocalAssistantFallback('Kiedy mamy razem wolne?', snapshot);
  assert.equal(freeReply.mode, 'qa');
  assert.equal(freeReply.actions.length, 0);
  assert.ok(freeReply.summary.includes('oboje wolni'));

  const budgetReply = runLocalAssistantFallback(
    'Ile zostało nam budżetu w tym tygodniu?',
    snapshot
  );
  assert.equal(budgetReply.mode, 'qa');
  assert.ok(budgetReply.summary.includes('zł'));

  const catReply = runLocalAssistantFallback('Czy kot jadł dzisiaj?', snapshot);
  assert.equal(catReply.mode, 'qa');
  assert.ok(catReply.summary.includes(snapshot.catStatus.petName));
});

test('buildLocalWeeklyBriefingFallback generates all 4 Polish briefing sections with timestamp', () => {
  const snapshot = createSampleSnapshot();
  const briefing = buildLocalWeeklyBriefingFallback(snapshot, 'Szymon');

  assert.equal(briefing.generatedByName, 'Szymon');
  assert.ok(briefing.updatedAtLabel.length > 0);
  assert.ok(briefing.bestDayForShoppingAndChores.length > 10);
  assert.ok(briefing.moneyAndWishlist.includes('zł'));
  assert.ok(briefing.fridgeAndDinners.length > 10);
  assert.ok(briefing.catAndDeadlines.includes(snapshot.catStatus.petName));
});

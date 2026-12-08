import type {
  ApartmentRoom,
  Chore,
  ChoreEffortPoints,
  ChoreRoom,
  Expense,
  ExpenseCategory,
  PantryItem,
  PetCare,
  PetCareTaskKey,
  ScheduleCategory,
  ScheduleEvent,
  ShoppingCategory,
  ShoppingItem,
  StudyExam,
  StudyExamStressLevel,
  StudyExamType,
  UserProfile,
  WeeklyBriefingCache,
  WishlistItem,
  WishlistPriority,
} from '../types/synclife';
import { getTodayLocalDateKey } from './petCareHelpers';
import { getLowPetSupplies, normalizePetDailyTasks } from './petCareHelpers';
import {
  addDaysToDateKey,
  findSharedFreeTimeWindows,
  formatPolishDayHeading,
} from './planHelpers';
import { calculateStudentWeeklyBudget } from './financeHelpers';
import { getExpiringSoonPantryItems } from './pantryHelpers';
import { getChoreDueCountdown } from './choresHelpers';
import { autoCategorizePolishProduct, detectIsFoodItem } from './shoppingHelpers';
import { getExamCountdown, sortStudyExams } from './studentLifestyleHelpers';

export type AssistantPetField =
  | 'fedMorning'
  | 'fedEvening'
  | 'freshWater'
  | 'litterCleaned';

export const PET_FIELD_TO_TASK_KEY: Record<AssistantPetField, PetCareTaskKey> = {
  fedMorning: 'foodMorning',
  fedEvening: 'foodEvening',
  freshWater: 'water',
  litterCleaned: 'litter',
};

export const PET_FIELD_LABELS: Record<AssistantPetField, string> = {
  fedMorning: 'Karma Rano',
  fedEvening: 'Karma Wieczór',
  freshWater: 'Świeża woda',
  litterCleaned: 'Kuweta ogarnięta',
};

export type AssistantParsedAction =
  | {
      id: string;
      type: 'shopping_add';
      selected: boolean;
      name: string;
      quantity: string;
      category: ShoppingCategory;
      isFood: boolean;
    }
  | {
      id: string;
      type: 'expense_add';
      selected: boolean;
      title: string;
      amount: number;
      category: ExpenseCategory;
    }
  | {
      id: string;
      type: 'schedule_add';
      selected: boolean;
      title: string;
      category: ScheduleCategory;
      date: string; // YYYY-MM-DD
      startTime: string; // HH:MM
      endTime: string; // HH:MM
      isShared: boolean;
    }
  | {
      id: string;
      type: 'pet_update';
      selected: boolean;
      field: AssistantPetField;
      taskKey: PetCareTaskKey;
      done: boolean;
    }
  | {
      id: string;
      type: 'chore_add';
      selected: boolean;
      title: string;
      room: ChoreRoom;
      frequencyDays: number;
      effortPoints: ChoreEffortPoints;
    }
  | {
      id: string;
      type: 'exam_add';
      selected: boolean;
      subject: string;
      examType: StudyExamType;
      date: string;
      stressLevel: StudyExamStressLevel;
      notes: string;
    }
  | {
      id: string;
      type: 'wishlist_add';
      selected: boolean;
      name: string;
      room: ApartmentRoom;
      estimatedPrice: number;
      priority: WishlistPriority;
    };

export interface AssistantTurnResult {
  mode: 'actions' | 'qa';
  summary: string;
  actions: AssistantParsedAction[];
  source: 'gemini' | 'local_fallback';
}

export interface HouseholdAiSnapshot {
  todayKey: string;
  tomorrowKey: string;
  todayPolishLabel: string;
  householdName: string;
  partners: Array<{ name: string; status: string; returnHint: string | null }>;
  weeklyBudget: {
    limitPln: number;
    spentPln: number;
    remainingPln: number;
    dailyAllowancePln: number;
    daysLeftInWeek: number;
  };
  freeTimeWindowsNext7Days: Array<{
    dateKey: string;
    summary: string;
    durationMinutes: number;
  }>;
  catStatus: {
    petName: string;
    fedMorning: boolean;
    fedEvening: boolean;
    freshWater: boolean;
    litterCleaned: boolean;
    lowSupplies: Array<{ name: string; percent: number }>;
  };
  expiringPantry: Array<{ name: string; expiryDate: string | null }>;
  fridgeItems: string[];
  openChores: Array<{ title: string; room: string; status: string }>;
  upcomingExams: Array<{
    subject: string;
    examType: string;
    ownerName: string;
    date: string;
    countdown: string;
    stressLevel: string;
  }>;
  urgentWishlist: Array<{
    name: string;
    room: string;
    estimatedPricePln: number;
  }>;
  openShoppingItems: string[];
}

export function buildHouseholdAiSnapshot(params: {
  householdName: string;
  partners: UserProfile[];
  scheduleEvents: ScheduleEvent[];
  expenses: Expense[];
  weeklyBudgetLimit: number;
  petCare: PetCare;
  pantryItems: PantryItem[];
  chores: Chore[];
  studyExams: StudyExam[];
  wishlist: WishlistItem[];
  shoppingItems: ShoppingItem[];
  todayKey?: string;
}): HouseholdAiSnapshot {
  const todayKey = params.todayKey ?? getTodayLocalDateKey();
  const tomorrowKey = addDaysToDateKey(todayKey, 1);

  const budget = calculateStudentWeeklyBudget(
    params.expenses,
    params.weeklyBudgetLimit
  );

  const freeWindows = findSharedFreeTimeWindows(
    params.scheduleEvents,
    todayKey,
    7
  );

  const normalizedPetTasks = normalizePetDailyTasks(params.petCare, todayKey);
  const taskDone = (key: PetCareTaskKey) =>
    Boolean(normalizedPetTasks.find((t) => t.key === key)?.completed);
  const lowSupplies = getLowPetSupplies(params.petCare.supplies ?? []).map(
    (s) => ({ name: s.name, percent: s.percent })
  );

  const expiringPantry = getExpiringSoonPantryItems(params.pantryItems).map(
    (entry) => ({
      name: entry.item.name,
      expiryDate: entry.item.expiryDate ?? null,
    })
  );

  const fridgeItems = params.pantryItems
    .filter((i) => i.stockLevel !== 'brak' && i.zone === 'lodowka')
    .slice(0, 12)
    .map((i) => i.name);

  const openChores = params.chores
    .map((c) => ({
      chore: c,
      countdown: getChoreDueCountdown(c.nextDueDate ?? todayKey, todayKey),
    }))
    .filter(({ countdown }) => countdown.daysUntil <= 2)
    .slice(0, 8)
    .map(({ chore, countdown }) => ({
      title: chore.title,
      room: chore.room,
      status: countdown.label,
    }));

  const upcomingExams = sortStudyExams(params.studyExams)
    .filter((e) => !e.passed)
    .slice(0, 6)
    .map((e) => ({
      subject: e.subject,
      examType: e.examType,
      ownerName: e.ownerName,
      date: e.date,
      countdown: getExamCountdown(e.date, todayKey).label,
      stressLevel: e.stressLevel,
    }));

  const urgentWishlist = params.wishlist
    .filter((w) => w.status !== 'Kupione' && w.priority === 'Pilne')
    .slice(0, 5)
    .map((w) => ({
      name: w.name,
      room: w.room,
      estimatedPricePln: w.estimatedPrice,
    }));

  const openShoppingItems = params.shoppingItems
    .filter((i) => !i.checked)
    .slice(0, 12)
    .map((i) => i.name);

  return {
    todayKey,
    tomorrowKey,
    todayPolishLabel: formatPolishDayHeading(todayKey),
    householdName: params.householdName,
    partners: params.partners.map((p) => ({
      name: p.firstName,
      status: p.status,
      returnHint: p.returnHint ?? null,
    })),
    weeklyBudget: {
      limitPln: Math.round(budget.limit),
      spentPln: Math.round(budget.spent),
      remainingPln: Math.round(budget.remaining),
      dailyAllowancePln: Math.round(budget.dailySafeAllowancePln),
      daysLeftInWeek: budget.daysLeftIncludingToday,
    },
    freeTimeWindowsNext7Days: freeWindows.slice(0, 8).map((w) => ({
      dateKey: w.dateKey,
      summary: w.summaryText,
      durationMinutes: w.durationMinutes,
    })),
    catStatus: {
      petName: params.petCare.petName,
      fedMorning: taskDone('foodMorning'),
      fedEvening: taskDone('foodEvening'),
      freshWater: taskDone('water'),
      litterCleaned: taskDone('litter'),
      lowSupplies,
    },
    expiringPantry,
    fridgeItems,
    openChores,
    upcomingExams,
    urgentWishlist,
    openShoppingItems,
  };
}

export function mapPetFieldToTaskKey(field: unknown): AssistantPetField | null {
  if (field === 'fedMorning' || field === 'foodMorning') return 'fedMorning';
  if (field === 'fedEvening' || field === 'foodEvening') return 'fedEvening';
  if (field === 'freshWater' || field === 'water') return 'freshWater';
  if (field === 'litterCleaned' || field === 'litter') return 'litterCleaned';
  return null;
}

export function normalizeAssistantScheduleCategory(raw: unknown): ScheduleCategory {
  if (typeof raw !== 'string') return 'Wspólne';
  const low = raw.toLowerCase();
  if (low === 'gym' || low.includes('siłow') || low.includes('silow') || low.includes('trening')) {
    return 'Siłownia';
  }
  if (low === 'uni' || low.includes('uczel') || low.includes('zaję') || low.includes('wykład')) {
    return 'Uczelnia';
  }
  if (low === 'work' || low.includes('prac') || low.includes('zmian') || low.includes('biur')) {
    return 'Praca';
  }
  if (low === 'family' || low.includes('rodzin') || low.includes('rodzic')) {
    return 'Dom rodzinny';
  }
  return 'Wspólne';
}

export function normalizeAssistantExpenseCategory(raw: unknown): ExpenseCategory {
  if (typeof raw !== 'string') return 'Zakupy';
  const low = raw.toLowerCase();
  if (low.includes('kot') || low.includes('zooplus') || low.includes('żwirek')) {
    return 'Dla Kota';
  }
  if (low.includes('chem') || low.includes('rossmann')) return 'Chemia';
  if (low.includes('jedzen') || low.includes('restaur') || low.includes('kaw') || low.includes('obiad')) {
    return 'Jedzenie na mieście';
  }
  if (low.includes('rozryw') || low.includes('kino') || low.includes('wyjś')) {
    return 'Rozrywka';
  }
  if (low.includes('rachun') || low.includes('czynsz') || low.includes('prąd')) {
    return 'Rachunki';
  }
  return 'Zakupy';
}

export function isLikelyPolishQuestion(input: string): boolean {
  const clean = input.trim().toLowerCase();
  if (!clean) return false;
  if (clean.endsWith('?')) return true;
  return /^(kiedy|ile|czy|co |jak |gdzie|kto |jaki|jakie|który|która)\b/.test(clean);
}

function makeActionId(prefix: string, idx: number): string {
  return `${prefix}_${Date.now().toString(36)}_${idx}`;
}

/**
 * Deterministic Polish local parser & Q&A responder used when VITE_GEMINI_API_KEY
 * is not configured (e.g. Demo Mode / offline testing).
 */
export function runLocalAssistantFallback(
  userText: string,
  snapshot: HouseholdAiSnapshot
): AssistantTurnResult {
  const trimmed = userText.trim();
  const lower = trimmed.toLowerCase();

  // 1. Smart Household Q&A fallback
  if (isLikelyPolishQuestion(trimmed)) {
    if (lower.includes('wolne') || lower.includes('czas') || lower.includes('kiedy')) {
      const top = snapshot.freeTimeWindowsNext7Days.slice(0, 3);
      return {
        mode: 'qa',
        summary:
          top.length > 0
            ? `Najbliższe wspólne wolne okna (min. 2 godz.): ${top
                .map((w) => w.summary)
                .join(' • ')}.`
            : 'W najbliższych 7 dniach kalendarz nie pokazuje wspólnego wolnego okna dłuższego niż 2 godziny między 08:00 a 23:00.',
        actions: [],
        source: 'local_fallback',
      };
    }

    if (lower.includes('budżet') || lower.includes('budzet') || lower.includes('kas') || lower.includes('pieni')) {
      return {
        mode: 'qa',
        summary: `W tym tygodniu zostało Wam ${snapshot.weeklyBudget.remainingPln} zł z limitu ${snapshot.weeklyBudget.limitPln} zł (wydano ${snapshot.weeklyBudget.spentPln} zł). To ok. ${snapshot.weeklyBudget.dailyAllowancePln} zł dziennie do niedzieli.`,
        actions: [],
        source: 'local_fallback',
      };
    }

    if (lower.includes('kot') || lower.includes('jadł') || lower.includes('jadl') || lower.includes('karm') || lower.includes('kuwet')) {
      const c = snapshot.catStatus;
      return {
        mode: 'qa',
        summary: `${c.petName} dziś: Karma Rano — ${c.fedMorning ? 'tak ✓' : 'jeszcze nie'}, Karma Wieczór — ${c.fedEvening ? 'tak ✓' : 'jeszcze nie'}, Świeża woda — ${c.freshWater ? 'tak ✓' : 'nie'}, Kuweta — ${c.litterCleaned ? 'ogarnięta ✓' : 'do ogarnięcia'}.${
          c.lowSupplies.length > 0
            ? ` Uwaga, kończą się zapasy: ${c.lowSupplies.map((s) => `${s.name} (${s.percent}%)`).join(', ')}.`
            : ''
        }`,
        actions: [],
        source: 'local_fallback',
      };
    }

    if (lower.includes('egzamin') || lower.includes('kolokw') || lower.includes('zaliczen')) {
      return {
        mode: 'qa',
        summary:
          snapshot.upcomingExams.length > 0
            ? `Najbliższe zaliczenia: ${snapshot.upcomingExams
                .slice(0, 3)
                .map((e) => `${e.subject} (${e.ownerName}, ${e.countdown})`)
                .join(' • ')}.`
            : 'Nie macie aktualnie wpisanych zaległych ani nadchodzących zaliczeń.',
        actions: [],
        source: 'local_fallback',
      };
    }

    return {
      mode: 'qa',
      summary: `Budżet tygodnia: zostało ${snapshot.weeklyBudget.remainingPln} zł. Lista zakupów: ${snapshot.openShoppingItems.length} pozycji. ${snapshot.catStatus.petName} (karma rano): ${snapshot.catStatus.fedMorning ? 'nakarmiony' : 'do nakarmienia'}.`,
      actions: [],
      source: 'local_fallback',
    };
  }

  // 2. Multi-Action Polish Command Extraction Fallback
  const actions: AssistantParsedAction[] = [];
  let idx = 0;

  // 2a. Shopping items after "kup ..."
  const buyMatch = trimmed.match(/(?:kup|dokup|wrzuć na zakupy|dodaj do zakupów)\s+([^,.;]+)/i);
  if (buyMatch) {
    const rawList = buyMatch[1]
      .split(/\s+i\s+|\s+oraz\s+/i)
      .map((s) => s.trim())
      .filter((s) => s.length >= 2);
    for (const rawItem of rawList) {
      const cleanName = rawItem.charAt(0).toUpperCase() + rawItem.slice(1);
      const category: ShoppingCategory =
        autoCategorizePolishProduct(cleanName) ?? 'Inne';
      actions.push({
        id: makeActionId('shop', idx++),
        type: 'shopping_add',
        selected: true,
        name: cleanName,
        quantity: '1 szt.',
        category,
        isFood: detectIsFoodItem({ category }),
      });
    }
  }

  // 2b. Expense ("wydałem 65 zł w Lidlu" / "zapłaciłam 120 zł za ...")
  const expMatch = trimmed.match(
    /(?:wydałe[mś]|wydała[mś]|zapłaciłe[mś]|zapłaciła[mś]|kosztowało)\s+(\d+(?:[.,]\d{1,2})?)\s*(?:zł|zl|pln)?(?:\s+(?:w|za|na)\s+([^,.;]+))?/i
  );
  if (expMatch) {
    const amount = Number(expMatch[1].replace(',', '.'));
    const placeRaw = (expMatch[2] ?? 'Zakupy').trim();
    const title = placeRaw.replace(/\s+i\s+.*$/i, '').trim() || 'Wydatek';
    const capitalizedTitle = title.charAt(0).toUpperCase() + title.slice(1);
    if (Number.isFinite(amount) && amount > 0) {
      actions.push({
        id: makeActionId('exp', idx++),
        type: 'expense_add',
        selected: true,
        title: capitalizedTitle,
        amount,
        category: normalizeAssistantExpenseCategory(capitalizedTitle),
      });
    }
  }

  // 2c. Schedule ("jutro o 18 siłownia" / "dziś o 19:30 kolacja")
  const schedMatch = trimmed.match(
    /(dziś|dzisiaj|jutro)\s+o\s+(\d{1,2})(?::(\d{2}))?\s+([^,.;]+)/i
  );
  if (schedMatch) {
    const isTomorrow = schedMatch[1].toLowerCase() === 'jutro';
    const h = Math.max(0, Math.min(23, Number(schedMatch[2])));
    const m = Math.max(0, Math.min(59, Number(schedMatch[3] ?? '0')));
    const endH = Math.min(23, h + 1);
    const pad = (n: number) => String(n).padStart(2, '0');
    const titleRaw = schedMatch[4].replace(/\s+i\s+(?:nakarmi|posprząt|woda|kuwet).*$/i, '').trim();
    const title = titleRaw.charAt(0).toUpperCase() + titleRaw.slice(1);
    const category = normalizeAssistantScheduleCategory(title);
    actions.push({
      id: makeActionId('sched', idx++),
      type: 'schedule_add',
      selected: true,
      title: title || 'Wydarzenie',
      category,
      date: isTomorrow ? snapshot.tomorrowKey : snapshot.todayKey,
      startTime: `${pad(h)}:${pad(m)}`,
      endTime: `${pad(endH)}:${pad(m)}`,
      isShared: category === 'Wspólne',
    });
  }

  // 2d. Pet care updates
  if (/nakarmi.*rano|karma rano/i.test(lower)) {
    actions.push({
      id: makeActionId('pet', idx++),
      type: 'pet_update',
      selected: true,
      field: 'fedMorning',
      taskKey: 'foodMorning',
      done: true,
    });
  } else if (/nakarmi.*wiecz|karma wiecz|kolacj.*kot/i.test(lower)) {
    actions.push({
      id: makeActionId('pet', idx++),
      type: 'pet_update',
      selected: true,
      field: 'fedEvening',
      taskKey: 'foodEvening',
      done: true,
    });
  }
  if (/śwież.*wod|wymieni.*wod.*kot/i.test(lower)) {
    actions.push({
      id: makeActionId('pet', idx++),
      type: 'pet_update',
      selected: true,
      field: 'freshWater',
      taskKey: 'water',
      done: true,
    });
  }
  if (/kuwet.*(?:czyst|ogarn|posprząt)/i.test(lower)) {
    actions.push({
      id: makeActionId('pet', idx++),
      type: 'pet_update',
      selected: true,
      field: 'litterCleaned',
      taskKey: 'litter',
      done: true,
    });
  }

  // 2e. Exam add
  const examMatch = trimmed.match(/(egzamin|kolokwium|zaliczenie|projekt)\s+(?:z\s+)?([^,.;]+)/i);
  if (examMatch) {
    const rawType = examMatch[1].toLowerCase();
    const examType: StudyExamType =
      rawType.includes('egzamin')
        ? 'Egzamin'
        : rawType.includes('kolokw')
          ? 'Kolokwium'
          : rawType.includes('projekt')
            ? 'Projekt / Oddanie'
            : 'Zaliczenie';
    actions.push({
      id: makeActionId('exam', idx++),
      type: 'exam_add',
      selected: true,
      subject: examMatch[2].trim().slice(0, 80),
      examType,
      date: addDaysToDateKey(snapshot.todayKey, 3),
      stressLevel: lower.includes('ciężk') || lower.includes('sesj') ? 'Ciężkie / Sesja' : 'Średnie',
      notes: '',
    });
  }

  // 2f. Wishlist add
  const wishMatch = trimmed.match(/(?:na wishlist[ęe]|do mieszkania)\s+([^,.;]+)/i);
  if (wishMatch) {
    actions.push({
      id: makeActionId('wish', idx++),
      type: 'wishlist_add',
      selected: true,
      name: wishMatch[1].trim().slice(0, 100),
      room: 'Salon',
      estimatedPrice: 150,
      priority: 'Średnie',
    });
  }

  if (actions.length === 0) {
    return {
      mode: 'qa',
      summary:
        'Nie rozpoznałem konkretnych akcji w tym zdaniu. Spróbuj np.: „Kup kurczaka i żwirek dla kota, wydałem 65 zł w Lidlu, jutro o 18 siłownia i nakarmiłem kota rano” albo zadaj pytanie o budżet lub wolny czas.',
      actions: [],
      source: 'local_fallback',
    };
  }

  return {
    mode: 'actions',
    summary: `Rozpoznano ${actions.length} ${
      actions.length === 1 ? 'akcję' : actions.length <= 4 ? 'akcje' : 'akcji'
    } do zatwierdzenia.`,
    actions,
    source: 'local_fallback',
  };
}

/**
 * Deterministic fallback for "AI: Ogarnij nam tydzień" when Gemini API key is missing.
 */
export function buildLocalWeeklyBriefingFallback(
  snapshot: HouseholdAiSnapshot,
  generatedByName: string
): WeeklyBriefingCache {
  const now = new Date();
  const updatedAtLabel = `${now.toLocaleDateString('pl-PL', {
    day: '2-digit',
    month: '2-digit',
  })}, ${now.toLocaleTimeString('pl-PL', { hour: '2-digit', minute: '2-digit' })}`;

  const bestWindow = snapshot.freeTimeWindowsNext7Days[0];
  const chorePreview = snapshot.openChores
    .slice(0, 2)
    .map((c) => c.title)
    .join(' i ');

  const bestDayForShoppingAndChores = bestWindow
    ? `${bestWindow.summary} — idealne okno na wspólne zakupy (${snapshot.openShoppingItems.length} poz. na liście)${
        chorePreview ? ` i szybkie ogarnięcie: ${chorePreview}` : ''
      }.`
    : `W tym tygodniu macie napięty grafik — rozbijcie zakupy (${snapshot.openShoppingItems.length} poz.) po drodze z uczelni${
        chorePreview ? ` i odhaczcie ${chorePreview}` : ''
      }.`;

  const topWish = snapshot.urgentWishlist[0];
  const moneyAndWishlist = `Na co dzień zostało Wam ${snapshot.weeklyBudget.remainingPln} zł do niedzieli (ok. ${snapshot.weeklyBudget.dailyAllowancePln} zł/dzień).${
    topWish
      ? ` Najpilniejszy cel do mieszkania: „${topWish.name}” (${topWish.estimatedPricePln} zł) — warto upolować promocję.`
      : ' Brak pilnych zakupów do mieszkania na wishliście.'
  }`;

  const expiringNames = snapshot.expiringPantry
    .slice(0, 3)
    .map((p) => p.name)
    .join(', ');
  const fridgeNames = snapshot.fridgeItems.slice(0, 3).join(', ');
  const fridgeAndDinners = expiringNames
    ? `Zużyjcie najpierw produkty z krótką datą: ${expiringNames}. Szybki studencki obiad z jednej patelni lub makaron załatwi temat bez marnowania jedzenia!`
    : fridgeNames
      ? `W lodówce czekają m.in. ${fridgeNames} — zaplanujcie 2 szybkie obiady na 2 dni, żeby nie zamawiać na mieście.`
      : 'Lodówka świeci pustkami — dorzućcie bazę obiadową (kurczak, ryż/makaron, warzywa) przy najbliższych zakupach.';

  const lowCatText =
    snapshot.catStatus.lowSupplies.length > 0
      ? `Kończą się zapasy dla ${snapshot.catStatus.petName}: ${snapshot.catStatus.lowSupplies
          .map((s) => `${s.name} (${s.percent}%)`)
          .join(', ')}!`
      : `Zapasy dla ${snapshot.catStatus.petName} są pod kontrolą.`;
  const examText =
    snapshot.upcomingExams.length > 0
      ? ` Najbliższe zaliczenie: ${snapshot.upcomingExams[0].subject} (${snapshot.upcomingExams[0].ownerName}, ${snapshot.upcomingExams[0].countdown}).`
      : ' Brak pilnych kolokwiów i egzaminów w najbliższych dniach.';

  return {
    updatedAtLabel,
    generatedByName,
    bestDayForShoppingAndChores,
    moneyAndWishlist,
    fridgeAndDinners,
    catAndDeadlines: `${lowCatText}${examText}`,
  };
}

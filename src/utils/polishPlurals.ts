export interface PolishPluralForms {
  /** 1 (e.g. "zadanie", "produkt", "wydatek") */
  one: string;
  /** 2–4, 22–24, ... (e.g. "zadania", "produkty", "wydatki") */
  few: string;
  /** 0, 5–21, 25–31, ... (e.g. "zadań", "produktów", "wydatków") */
  many: string;
}

/**
 * Returns the grammatically correct Polish noun form for any integer count:
 * - 1 -> `one` (e.g. "zadanie")
 * - ends in 2, 3, 4 (excluding 12, 13, 14) -> `few` (e.g. "zadania")
 * - everything else (0, 5–21, 25–31, ...) -> `many` (e.g. "zadań")
 */
export function selectPolishPluralForm(
  count: number,
  forms: PolishPluralForms
): string {
  const abs = Math.abs(Math.trunc(Number.isFinite(count) ? count : 0));
  if (abs === 1) return forms.one;
  const mod10 = abs % 10;
  const mod100 = abs % 100;
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) {
    return forms.few;
  }
  return forms.many;
}

/**
 * Formats an integer count together with its grammatically correct Polish noun,
 * e.g. `formatPolishCount(1, PL_NOUNS.task)` -> `"1 zadanie"`,
 * `formatPolishCount(3, PL_NOUNS.task)` -> `"3 zadania"`,
 * `formatPolishCount(5, PL_NOUNS.task)` -> `"5 zadań"`.
 */
export function formatPolishCount(
  count: number,
  forms: PolishPluralForms
): string {
  const safe = Math.trunc(Number.isFinite(count) ? count : 0);
  return `${safe.toLocaleString('pl-PL')} ${selectPolishPluralForm(safe, forms)}`;
}

export const PL_NOUNS = {
  task: { one: 'zadanie', few: 'zadania', many: 'zadań' },
  openTask: { one: 'otwarte zadanie', few: 'otwarte zadania', many: 'otwartych zadań' },
  product: { one: 'produkt', few: 'produkty', many: 'produktów' },
  expense: { one: 'wydatek', few: 'wydatki', many: 'wydatków' },
  transaction: { one: 'transakcja', few: 'transakcje', many: 'transakcji' },
  action: { one: 'akcja', few: 'akcje', many: 'akcji' },
  goal: { one: 'cel', few: 'cele', many: 'celów' },
  event: { one: 'wydarzenie', few: 'wydarzenia', many: 'wydarzeń' },
  notification: {
    one: 'nieprzeczytane powiadomienie',
    few: 'nieprzeczytane powiadomienia',
    many: 'nieprzeczytanych powiadomień',
  },
  item: { one: 'pozycja', few: 'pozycje', many: 'pozycji' },
  day: { one: 'dzień', few: 'dni', many: 'dni' },
  chore: { one: 'obowiązek', few: 'obowiązki', many: 'obowiązków' },
  activity: { one: 'aktywność', few: 'aktywności', many: 'aktywności' },
  ingredient: { one: 'składnik', few: 'składniki', many: 'składników' },
} as const satisfies Record<string, PolishPluralForms>;

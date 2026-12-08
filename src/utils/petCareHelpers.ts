import type {
  PetCare,
  PetCareTask,
  PetHealthRecord,
  PetHealthRecordType,
  PetSupplyItem,
  PetSupplyKey,
  PetSupplyStockLevel,
  ShoppingCategory,
  ShoppingPriority,
  ShoppingUnit,
} from '../types/synclife';

export const LOW_SUPPLY_THRESHOLD_PERCENT = 20;

export const PET_HEALTH_RECORD_TYPES: PetHealthRecordType[] = [
  'Szczepienie',
  'Odrobaczanie',
  'Sterylizacja / Kastracja',
  'Waga',
  'Wizyta u weta',
];

export const PET_SUPPLY_SLOTS: {
  key: PetSupplyKey;
  name: string;
  shoppingName: string;
  defaultQuantityValue: number;
  defaultUnit: ShoppingUnit;
  defaultStore: string;
}[] = [
  {
    key: 'wetFood',
    name: 'Karma mokra',
    shoppingName: 'Karma mokra dla kota',
    defaultQuantityValue: 12,
    defaultUnit: 'szt',
    defaultStore: 'Zooplus',
  },
  {
    key: 'dryFood',
    name: 'Karma sucha',
    shoppingName: 'Karma sucha dla kota',
    defaultQuantityValue: 1,
    defaultUnit: 'opak.',
    defaultStore: 'Zooplus',
  },
  {
    key: 'litter',
    name: 'Żwirek',
    shoppingName: 'Żwirek dla kota',
    defaultQuantityValue: 1,
    defaultUnit: 'opak.',
    defaultStore: 'Zooplus',
  },
];

export function clampSupplyPercent(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(100, Math.round(value)));
}

export function percentToStockLevel(percent: number): PetSupplyStockLevel {
  const safe = clampSupplyPercent(percent);
  if (safe === 0) return 'brak';
  if (safe < LOW_SUPPLY_THRESHOLD_PERCENT) return 'konczy_sie';
  if (safe < 50) return 'malo';
  return 'duzo';
}

export function stockLevelToFallbackPercent(level: unknown): number {
  if (level === 'brak') return 0;
  if (level === 'konczy_sie') return 15;
  if (level === 'malo') return 35;
  return 75;
}

export function buildDefaultPetSupplies(
  percents?: Partial<Record<PetSupplyKey, number>>
): PetSupplyItem[] {
  return PET_SUPPLY_SLOTS.map((slot) => {
    const percent = clampSupplyPercent(percents?.[slot.key] ?? 80);
    return {
      key: slot.key,
      name: slot.name,
      percent,
      stockLevel: percentToStockLevel(percent),
      daysLeft: null,
    };
  });
}

export function getLowPetSupplies(supplies: PetSupplyItem[]): PetSupplyItem[] {
  return supplies.filter((item) => item.percent < LOW_SUPPLY_THRESHOLD_PERCENT);
}

export function getShoppingPayloadForPetSupply(supply: PetSupplyItem): {
  name: string;
  quantity: string;
  quantityValue: number;
  unit: ShoppingUnit;
  category: ShoppingCategory;
  storeHint: string;
  priority: ShoppingPriority;
  isFood: boolean;
} {
  const slot = PET_SUPPLY_SLOTS.find((s) => s.key === supply.key);
  const name = slot?.shoppingName ?? `${supply.name} dla kota`;
  const quantityValue = slot?.defaultQuantityValue ?? 1;
  const unit: ShoppingUnit = slot?.defaultUnit ?? 'opak.';
  const quantity = `${quantityValue} ${unit}`;

  return {
    name,
    quantity,
    quantityValue,
    unit,
    category: 'Dla kota',
    storeHint: slot?.defaultStore ?? 'Zooplus',
    priority: 'Pilne na dziś',
    isFood: false,
  };
}

export interface DueCountdownInfo {
  daysUntil: number;
  label: string;
  tone: 'overdue' | 'soon' | 'upcoming';
}

export function getTodayLocalDateKey(now: Date = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function formatDueDateCountdown(
  nextDueDate: string | null | undefined,
  todayKey: string = getTodayLocalDateKey()
): DueCountdownInfo | null {
  if (!nextDueDate || !/^\d{4}-\d{2}-\d{2}$/.test(nextDueDate)) {
    return null;
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(todayKey)) {
    return null;
  }

  const [ty, tm, td] = todayKey.split('-').map(Number);
  const [ny, nm, nd] = nextDueDate.split('-').map(Number);
  const todayUtc = Date.UTC(ty, tm - 1, td);
  const dueUtc = Date.UTC(ny, nm - 1, nd);
  const daysUntil = Math.round((dueUtc - todayUtc) / 86_400_000);

  if (daysUntil < 0) {
    const overdue = Math.abs(daysUntil);
    return {
      daysUntil,
      label: overdue === 1 ? 'Zaległe o 1 dzień' : `Zaległe o ${overdue} dni`,
      tone: 'overdue',
    };
  }
  if (daysUntil === 0) {
    return { daysUntil: 0, label: 'Dzisiaj', tone: 'soon' };
  }
  if (daysUntil === 1) {
    return { daysUntil: 1, label: 'Jutro', tone: 'soon' };
  }
  if (daysUntil <= 14) {
    return { daysUntil, label: `Za ${daysUntil} dni`, tone: 'soon' };
  }
  return { daysUntil, label: `Za ${daysUntil} dni`, tone: 'upcoming' };
}

export function formatPolishDateKey(dateKey: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) return dateKey;
  const [y, m, d] = dateKey.split('-');
  return `${d}.${m}.${y}`;
}

export function sanitizeTelHref(phone: string): string {
  const cleaned = phone.replace(/[^+\d]/g, '');
  return cleaned ? `tel:${cleaned}` : '';
}

export function normalizePetHealthRecordType(raw: unknown): PetHealthRecordType {
  if (typeof raw !== 'string') return 'Wizyta u weta';
  switch (raw) {
    case 'Szczepienie':
    case 'szczepienie':
      return 'Szczepienie';
    case 'Odrobaczanie':
    case 'odrobaczanie':
      return 'Odrobaczanie';
    case 'Sterylizacja / Kastracja':
      return 'Sterylizacja / Kastracja';
    case 'Waga':
      return 'Waga';
    case 'Wizyta u weta':
    case 'wizyta':
    case 'lek':
    case 'inne':
    default:
      return 'Wizyta u weta';
  }
}

export function normalizePetDailyTasks(
  petCare: PetCare,
  todayKey: string = getTodayLocalDateKey()
): PetCareTask[] {
  if (petCare.dateKey === todayKey) {
    return petCare.tasks;
  }
  return petCare.tasks.map((task) => ({
    ...task,
    completed: false,
    completedBy: undefined,
    completedAt: undefined,
  }));
}

export function findNextUpcomingHealthRecord(
  records: PetHealthRecord[],
  todayKey: string = getTodayLocalDateKey()
): { record: PetHealthRecord; countdown: DueCountdownInfo } | null {
  let best: { record: PetHealthRecord; countdown: DueCountdownInfo } | null = null;
  for (const record of records) {
    const countdown = formatDueDateCountdown(record.nextDueDate, todayKey);
    if (!countdown) continue;
    if (!best || countdown.daysUntil < best.countdown.daysUntil) {
      best = { record, countdown };
    }
  }
  return best;
}

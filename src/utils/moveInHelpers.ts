import type {
  ApartmentRoom,
  MoveInChecklistItem,
  MoveInIssueEntry,
} from '../types/synclife';
import type { NewWishlistItemPayload } from '../components/shopping/ApartmentWishlistView';

export const DEFAULT_MOVEIN_CHECKLIST: MoveInChecklistItem[] = [
  { id: 'mi_contract', label: 'Podpisanie umowy najmu', done: true },
  { id: 'mi_protocol', label: 'Protokół zdawczo-odbiorczy', done: true },
  { id: 'mi_meters', label: 'Spisanie liczników na start', done: true },
  { id: 'mi_internet', label: 'Zamówienie internetu', done: false },
  { id: 'mi_keys', label: 'Komplet kluczy', done: true },
  { id: 'mi_insurance', label: 'Ubezpieczenie OC najemcy', done: false },
];

export function buildDefaultMoveInChecklist(): MoveInChecklistItem[] {
  return DEFAULT_MOVEIN_CHECKLIST.map((item) => ({ ...item }));
}

export function calculateMoveInProgress(items: MoveInChecklistItem[]): {
  completed: number;
  total: number;
  percent: number;
} {
  const total = items.length;
  if (total === 0) return { completed: 0, total: 0, percent: 0 };
  const completed = items.filter((item) => item.done).length;
  return {
    completed,
    total,
    percent: Math.round((completed / total) * 100),
  };
}

export interface InteriorSuggestedProduct {
  id: string;
  name: string;
  storeHint: string;
  estimatedPricePln: number;
  dimensionsNote: string;
}

export interface InteriorArrangementIdea {
  id: string;
  title: string;
  conceptSummary: string;
  totalEstimatedPln: number;
  items: InteriorSuggestedProduct[];
}

export function buildMoveInWishlistPayload(
  item: InteriorSuggestedProduct,
  room: ApartmentRoom
): NewWishlistItemPayload {
  const noteParts = [
    item.storeHint ? `Sklep: ${item.storeHint}` : '',
    item.dimensionsNote ? item.dimensionsNote : '',
  ].filter(Boolean);

  return {
    name: item.name.trim().slice(0, 120),
    room,
    estimatedPrice: Math.max(0, Math.round(item.estimatedPricePln)),
    priority: 'Średnie',
    status: 'Do kupienia',
    notes: noteParts.join(' · '),
    links: [],
  };
}

export const DEMO_MOVEIN_ISSUES: MoveInIssueEntry[] = [
  {
    id: 'issue_demo_1',
    householdId: 'dom-mokotow-01',
    room: 'Salon',
    description:
      'Drobna rysa na panelu podłogowym ok. 40 cm od drzwi balkonowych — stan przy odbiorze mieszkania.',
    photoUrl: null,
    recordedDateKey: '2026-09-01',
    recordedAt: '01.09.2026, 11:20',
    recordedByName: 'Szymon',
  },
  {
    id: 'issue_demo_2',
    householdId: 'dom-mokotow-01',
    room: 'Łazienka',
    description:
      'Startowy stan liczników wody: zimna 118,2 m³, ciepła 71,0 m³ (spisane przy przekazaniu kluczy).',
    photoUrl: null,
    recordedDateKey: '2026-09-01',
    recordedAt: '01.09.2026, 11:35',
    recordedByName: 'Maja',
  },
];

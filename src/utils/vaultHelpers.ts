import type {
  SharedNote,
  SharedNoteCategory,
  VaultDocumentCategory,
} from '../types/synclife';
import { getTodayLocalDateKey } from './petCareHelpers';

export const DOCUMENT_EXPIRY_WARNING_DAYS = 30;

export const VAULT_CATEGORIES: readonly VaultDocumentCategory[] = [
  'Mieszkanie (Umowa / Protokół)',
  'Gwarancje AGD/RTV',
  'Kot',
  'Inne',
];

export const VAULT_CATEGORY_TABS = [
  'Wszystkie',
  ...VAULT_CATEGORIES,
] as const;

export type VaultCategoryTab = (typeof VAULT_CATEGORY_TABS)[number];

export const SHARED_NOTE_CATEGORIES: readonly SharedNoteCategory[] = [
  'Ważne kody i dane',
  'Filmy i seriale',
  'Pomysły na wyjścia',
  'Inne',
];

export const SHARED_NOTE_CATEGORY_TABS = [
  'Wszystkie',
  ...SHARED_NOTE_CATEGORIES,
] as const;

export type SharedNoteCategoryTab = (typeof SHARED_NOTE_CATEGORY_TABS)[number];

export function normalizeVaultCategory(raw: unknown): VaultDocumentCategory {
  if (typeof raw !== 'string') return 'Inne';
  if (
    raw === 'Mieszkanie (Umowa / Protokół)' ||
    raw === 'Najem' ||
    raw === 'Ubezpieczenia'
  ) {
    return 'Mieszkanie (Umowa / Protokół)';
  }
  if (raw === 'Gwarancje AGD/RTV' || raw === 'Gwarancje') {
    return 'Gwarancje AGD/RTV';
  }
  if (raw === 'Kot' || raw === 'Weterynarz') {
    return 'Kot';
  }
  return 'Inne';
}

export function normalizeSharedNoteCategory(raw: unknown): SharedNoteCategory {
  if (
    raw === 'Ważne kody i dane' ||
    raw === 'Filmy i seriale' ||
    raw === 'Pomysły na wyjścia' ||
    raw === 'Inne'
  ) {
    return raw;
  }
  return 'Inne';
}

export interface DocumentExpiryAlert {
  daysUntil: number;
  label: string;
  tone: 'expired' | 'urgent' | 'soon';
}

export function getDocumentExpiryAlert(
  expiresAt: string | null | undefined,
  todayKey: string = getTodayLocalDateKey()
): DocumentExpiryAlert | null {
  if (!expiresAt || !/^\d{4}-\d{2}-\d{2}$/.test(expiresAt)) return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(todayKey)) return null;

  const [ty, tm, td] = todayKey.split('-').map(Number);
  const [ey, em, ed] = expiresAt.split('-').map(Number);
  const daysUntil = Math.round(
    (Date.UTC(ey, em - 1, ed) - Date.UTC(ty, tm - 1, td)) / 86_400_000
  );

  if (daysUntil > DOCUMENT_EXPIRY_WARNING_DAYS) return null;

  if (daysUntil < 0) {
    return {
      daysUntil,
      label: 'Wygasł!',
      tone: 'expired',
    };
  }
  if (daysUntil === 0) {
    return {
      daysUntil: 0,
      label: 'Kończy się dziś!',
      tone: 'urgent',
    };
  }
  if (daysUntil === 1) {
    return {
      daysUntil: 1,
      label: 'Kończy się za 1 dzień!',
      tone: 'urgent',
    };
  }
  return {
    daysUntil,
    label: `Kończy się za ${daysUntil} dni!`,
    tone: daysUntil <= 7 ? 'urgent' : 'soon',
  };
}

export function formatFileSizeLabel(bytes: number, mimeType?: string): string {
  const ext = mimeType?.includes('pdf')
    ? 'PDF'
    : mimeType?.includes('png')
      ? 'PNG'
      : mimeType?.includes('jpeg') || mimeType?.includes('jpg')
        ? 'JPG'
        : 'Plik';
  if (!Number.isFinite(bytes) || bytes <= 0) return ext;
  if (bytes >= 1024 * 1024) {
    return `${ext} · ${(bytes / (1024 * 1024)).toFixed(1).replace('.', ',')} MB`;
  }
  return `${ext} · ${Math.max(1, Math.round(bytes / 1024))} KB`;
}

export function filterAndSortSharedNotes(
  notes: SharedNote[],
  query: string,
  category: SharedNoteCategoryTab
): SharedNote[] {
  const q = query.trim().toLowerCase();
  const filtered = notes.filter((note) => {
    if (category !== 'Wszystkie' && note.category !== category) return false;
    if (!q) return true;
    const inTitle = note.title.toLowerCase().includes(q);
    const inContent = note.content.toLowerCase().includes(q);
    const inCat = note.category.toLowerCase().includes(q);
    const inChecklist = note.checklist.some((c) =>
      c.text.toLowerCase().includes(q)
    );
    return inTitle || inContent || inCat || inChecklist;
  });

  return [...filtered].sort((a, b) => {
    if (a.isPinned !== b.isPinned) return a.isPinned ? -1 : 1;
    return 0;
  });
}

export function buildNoteCopyText(note: SharedNote): string {
  const parts: string[] = [];
  if (note.content.trim()) {
    parts.push(note.content.trim());
  }
  if (note.checklist.length > 0) {
    parts.push(
      note.checklist
        .map((item) => `${item.done ? '[x]' : '[ ]'} ${item.text}`)
        .join('\n')
    );
  }
  return parts.join('\n') || note.title;
}

export const DEMO_SHARED_NOTES: SharedNote[] = [
  {
    id: 'note-wifi',
    householdId: 'dom-mokotow-01',
    title: 'Wi-Fi, Domofon i Konto Właściciela',
    category: 'Ważne kody i dane',
    content:
      'Wi-Fi: SyncLife_5G / Hasło: Mruczek2026!\nDomofon klatka: #12*4821\nKonto czynsz (Marek Kowalczyk): 48 1140 2004 0000 3202 8194 1120',
    checklist: [],
    isPinned: true,
    authorName: 'Szymon',
    updatedAt: 'Dzisiaj',
  },
  {
    id: 'note-dims',
    householdId: 'dom-mokotow-01',
    title: 'Wymiary wnęk i okien (68 m²)',
    category: 'Ważne kody i dane',
    content:
      'Wnęka w przedpokoju: 118 × 245 cm\nŚciana pod regał w salonie: 170 cm\nBalkon (siatka dla kota): 320 × 150 cm',
    checklist: [],
    isPinned: false,
    authorName: 'Maja',
    updatedAt: '3 dni temu',
  },
  {
    id: 'note-movies',
    householdId: 'dom-mokotow-01',
    title: 'Filmy i seriale na wieczór',
    category: 'Filmy i seriale',
    content: '',
    checklist: [
      { id: 'c1', text: 'Diuna: Część druga (powtórka)', done: true },
      { id: 'c2', text: 'Severance sezon 2', done: false },
      { id: 'c3', text: 'The Bear — nowe odcinki', done: false },
    ],
    isPinned: false,
    authorName: 'Maja',
    updatedAt: 'Wczoraj',
  },
  {
    id: 'note-dates',
    householdId: 'dom-mokotow-01',
    title: 'Pomysły na wyjścia w weekend',
    category: 'Pomysły na wyjścia',
    content: 'Kawiarnia Relaks na Mokotowie, spacer po Łazienkach, ramen na Zbawiciela.',
    checklist: [
      { id: 'd1', text: 'Ramen na Placu Zbawiciela', done: false },
      { id: 'd2', text: 'Kino Iluzjon — wieczorny seans', done: false },
    ],
    isPinned: false,
    authorName: 'Szymon',
    updatedAt: '5 dni temu',
  },
];

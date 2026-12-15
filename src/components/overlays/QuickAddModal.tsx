import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  CalendarPlus,
  Camera,
  ShoppingBag,
  Sparkles,
  Wallet,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';
import type {
  Expense,
  ScheduleCategory,
  ShoppingCategory,
} from '../../types/synclife';

export type QuickAddMode =
  | 'menu'
  | 'shopping'
  | 'scan'
  | 'expense'
  | 'event'
  | 'ai';

interface QuickAddModalProps {
  open: boolean;
  initialMode?: QuickAddMode;
  onClose: () => void;
  onAddShopping: (
    name: string,
    quantity: string,
    category: ShoppingCategory
  ) => void | Promise<void>;
  onAddExpense: (
    title: string,
    amount: number,
    category: Expense['category']
  ) => void;
  onAddEvent: (payload: {
    title: string;
    startTime: string;
    endTime: string;
    category: ScheduleCategory;
    isShared: boolean;
    location?: string;
  }) => void | Promise<void>;
  onNavigateShopping?: () => void;
  onOpenScanner?: () => void;
  onOpenVoiceAssistant?: () => void;
}

const SHOPPING_CATEGORIES: ShoppingCategory[] = [
  'Warzywa i owoce',
  'Nabiał i jajka',
  'Mięso i ryby',
  'Pieczywo i suche',
  'Dla kota',
  'Chemia i dom',
];

const SCHEDULE_CATEGORIES: ScheduleCategory[] = [
  'Wspólne',
  'Uczelnia',
  'Praca',
  'Siłownia',
];

const SHORTCUTS: {
  id: Exclude<QuickAddMode, 'menu'>;
  label: string;
  subtitle: string;
  icon: typeof ShoppingBag;
}[] = [
  {
    id: 'shopping',
    label: 'Dodaj produkt',
    subtitle: 'Szybki wpis na wspólną listę zakupów',
    icon: ShoppingBag,
  },
  {
    id: 'scan',
    label: 'Skanuj aparatem',
    subtitle: 'Zrób zdjęcie paragonu lub etykiety',
    icon: Camera,
  },
  {
    id: 'expense',
    label: 'Dodaj wydatek',
    subtitle: 'Zapisz wspólny koszt w finansach',
    icon: Wallet,
  },
  {
    id: 'event',
    label: 'Dodaj wydarzenie',
    subtitle: 'Nowy wpis do planu na dziś',
    icon: CalendarPlus,
  },
  {
    id: 'ai',
    label: 'Asystent AI',
    subtitle: 'Pomysły na obiad, zakupy i plan dnia',
    icon: Sparkles,
  },
];

export function QuickAddModal({
  open,
  initialMode = 'menu',
  onClose,
  onAddShopping,
  onAddExpense,
  onAddEvent,
  onNavigateShopping,
  onOpenScanner,
  onOpenVoiceAssistant,
}: QuickAddModalProps) {
  const [mode, setMode] = useState<QuickAddMode>(initialMode);
  const [text, setText] = useState('');
  const [secondary, setSecondary] = useState('');
  const [shoppingCategory, setShoppingCategory] =
    useState<ShoppingCategory>('Warzywa i owoce');
  const [eventStart, setEventStart] = useState('18:00');
  const [eventEnd, setEventEnd] = useState('19:30');
  const [eventCategory, setEventCategory] = useState<ScheduleCategory>('Wspólne');
  const [eventShared, setEventShared] = useState(true);
  const [scanFileName, setScanFileName] = useState<string | null>(null);
  const [aiPrompt, setAiPrompt] = useState('');
  const [aiReply, setAiReply] = useState<string | null>(null);
  const [error, setError] = useState('');
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (open) {
      setMode(initialMode);
      setText('');
      setSecondary('');
      setError('');
      setScanFileName(null);
      setAiPrompt('');
      setAiReply(null);
    }
  }, [open, initialMode]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = text.trim();

    if (mode === 'shopping' || mode === 'scan') {
      if (!trimmed) {
        setError('Wpisz nazwę produktu przed dodaniem.');
        return;
      }
      await onAddShopping(trimmed, secondary.trim() || '1 szt.', shoppingCategory);
      onClose();
      return;
    }

    if (mode === 'expense') {
      if (!trimmed) {
        setError('Wpisz opis wydatku.');
        return;
      }
      const num = Number(secondary.replace(',', '.'));
      if (!secondary.trim() || Number.isNaN(num) || num <= 0) {
        setError('Podaj poprawną kwotę w zł.');
        return;
      }
      onAddExpense(trimmed, Math.round(num * 100) / 100, 'Zakupy');
      onClose();
      return;
    }

    if (mode === 'event') {
      if (!trimmed) {
        setError('Wpisz nazwę wydarzenia.');
        return;
      }
      await onAddEvent({
        title: trimmed,
        startTime: eventStart || '18:00',
        endTime: eventEnd || eventStart || '19:00',
        category: eventCategory,
        isShared: eventShared,
        location: secondary.trim() || undefined,
      });
      onClose();
    }
  };

  const handleRunAiPreview = (promptText: string) => {
    const clean = promptText.trim();
    if (!clean) return;
    setAiPrompt(clean);
    setAiReply(
      `Zapytanie „${clean}” jest gotowe pod integrację Gemini AI — w kolejnym etapie Asystent AI automatycznie połączy Twoją spiżarnię, listę zakupów i plan dnia.`
    );
  };

  const titleByMode: Record<QuickAddMode, string> = {
    menu: 'Szybkie akcje',
    shopping: 'Dodaj produkt',
    scan: 'Skanuj aparatem',
    expense: 'Dodaj wydatek',
    event: 'Dodaj wydarzenie na dziś',
    ai: 'Asystent AI · SyncLife',
  };

  return (
    <AnimatePresence>
      {open && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="quick-add-title"
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            onClick={onClose}
            className="fixed inset-0 bg-black/70 backdrop-blur-sm"
          />

          <motion.div
            initial={{ opacity: 0, y: 36 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 28 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            className="obsidian-modal relative z-10 max-h-[88vh] w-full max-w-md overflow-y-auto rounded-t-3xl p-5 sm:rounded-2xl safe-bottom"
          >
            {/* Mobile grabber handle */}
            <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-white/15 sm:hidden" />

            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                {mode !== 'menu' && (
                  <button
                    type="button"
                    onClick={() => {
                      setMode('menu');
                      setError('');
                    }}
                    aria-label="Wróć do skrótów"
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
                  >
                    <ArrowLeft className="h-4 w-4" strokeWidth={1.75} />
                  </button>
                )}
                <h2
                  id="quick-add-title"
                  className="truncate text-base font-semibold tracking-tight text-[var(--text-primary)]"
                >
                  {titleByMode[mode]}
                </h2>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Zamknij panel szybkich akcji"
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
              >
                <X className="h-5 w-5" strokeWidth={1.75} />
              </button>
            </div>

            {/* 5-Shortcut Bottom Sheet Launcher */}
            {mode === 'menu' && (
              <div className="mt-4 space-y-2">
                {SHORTCUTS.map(({ id, label, subtitle, icon: Icon }) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => {
                      if (id === 'scan' && onOpenScanner) {
                        onClose();
                        onOpenScanner();
                        return;
                      }
                      if (id === 'ai' && onOpenVoiceAssistant) {
                        onClose();
                        onOpenVoiceAssistant();
                        return;
                      }
                      setMode(id);
                      setError('');
                    }}
                    className="flex min-h-[58px] w-full items-center gap-3.5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-3 text-left transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--bg-elevated)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring-focus)]"
                  >
                    <span className="obsidian-icon-box flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-[var(--accent)]">
                      <Icon className="h-5 w-5" strokeWidth={1.75} />
                    </span>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[var(--text-primary)]">
                        {label}
                      </p>
                      <p className="truncate text-xs text-[var(--text-secondary)]">
                        {subtitle}
                      </p>
                    </div>
                  </button>
                ))}
              </div>
            )}

            {/* Shopping & Camera Scan Forms */}
            {(mode === 'shopping' || mode === 'scan') && (
              <form onSubmit={(e) => void handleSubmit(e)} className="mt-4 space-y-3.5">
                {mode === 'scan' && (
                  <div className="rounded-2xl border border-dashed border-[var(--accent-border)] bg-[var(--accent-soft)]/50 p-4 text-center">
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/*"
                      capture="environment"
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) {
                          setScanFileName(file.name);
                        }
                      }}
                    />
                    <Camera className="mx-auto h-7 w-7 text-[var(--accent)]" />
                    <p className="mt-2 text-xs font-medium text-[var(--text-primary)]">
                      {scanFileName
                        ? `Wybrano zdjęcie: ${scanFileName}`
                        : 'Zrób zdjęcie produktu lub paragonu'}
                    </p>
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="mt-3 inline-flex min-h-[40px] items-center gap-2 rounded-xl bg-[var(--accent-solid)] px-4 py-2 text-xs font-semibold text-[var(--accent-solid-text)]"
                    >
                      <Camera className="h-3.5 w-3.5" />
                      <span>{scanFileName ? 'Zmień zdjęcie' : 'Otwórz aparat'}</span>
                    </button>
                  </div>
                )}

                <div>
                  <label
                    htmlFor="quick-add-product-name"
                    className="mb-1.5 block text-xs text-[var(--text-secondary)]"
                  >
                    Produkt do kupienia
                  </label>
                  <input
                    id="quick-add-product-name"
                    type="text"
                    value={text}
                    onChange={(e) => {
                      setText(e.target.value);
                      if (error) setError('');
                    }}
                    placeholder="np. Serek wiejski, Chleb żytni"
                    className="min-h-[44px] w-full min-w-0 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3.5 py-2.5 text-base text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] focus:outline-none"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label
                      htmlFor="quick-add-qty"
                      className="mb-1.5 block text-xs text-[var(--text-secondary)]"
                    >
                      Ilość
                    </label>
                    <input
                      id="quick-add-qty"
                      type="text"
                      value={secondary}
                      onChange={(e) => setSecondary(e.target.value)}
                      placeholder="np. 2 szt."
                      className="min-h-[44px] w-full min-w-0 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 text-base text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="quick-add-cat"
                      className="mb-1.5 block text-xs text-[var(--text-secondary)]"
                    >
                      Kategoria
                    </label>
                    <select
                      id="quick-add-cat"
                      value={shoppingCategory}
                      onChange={(e) =>
                        setShoppingCategory(e.target.value as ShoppingCategory)
                      }
                      className="min-h-[44px] w-full min-w-0 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 text-base text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
                    >
                      {SHOPPING_CATEGORIES.map((cat) => (
                        <option key={cat} value={cat}>
                          {cat}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {error && (
                  <p role="alert" className="text-xs text-rose-400">
                    {error}
                  </p>
                )}

                <button
                  type="submit"
                  className="min-h-[48px] w-full rounded-xl bg-[var(--accent-solid)] px-4 py-3 text-sm font-semibold text-[var(--accent-solid-text)] transition-opacity hover:opacity-90"
                >
                  Dodaj na listę zakupów
                </button>
              </form>
            )}

            {/* Expense Form */}
            {mode === 'expense' && (
              <form onSubmit={(e) => void handleSubmit(e)} className="mt-4 space-y-3.5">
                <div>
                  <label
                    htmlFor="quick-add-expense-title"
                    className="mb-1.5 block text-xs text-[var(--text-secondary)]"
                  >
                    Opis wydatku
                  </label>
                  <input
                    id="quick-add-expense-title"
                    type="text"
                    value={text}
                    onChange={(e) => {
                      setText(e.target.value);
                      if (error) setError('');
                    }}
                    placeholder="np. Zakupy w Biedronce"
                    className="min-h-[44px] w-full min-w-0 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3.5 py-2.5 text-base text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] focus:outline-none"
                  />
                </div>
                <div>
                  <label
                    htmlFor="quick-add-expense-amount"
                    className="mb-1.5 block text-xs text-[var(--text-secondary)]"
                  >
                    Kwota w zł
                  </label>
                  <input
                    id="quick-add-expense-amount"
                    type="text"
                    inputMode="decimal"
                    value={secondary}
                    onChange={(e) => {
                      setSecondary(e.target.value);
                      if (error) setError('');
                    }}
                    placeholder="np. 48.50"
                    className="min-h-[44px] w-full min-w-0 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3.5 py-2.5 text-base text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] focus:outline-none"
                  />
                </div>
                {error && (
                  <p role="alert" className="text-xs text-rose-400">
                    {error}
                  </p>
                )}
                <button
                  type="submit"
                  className="min-h-[48px] w-full rounded-xl bg-[var(--accent-solid)] px-4 py-3 text-sm font-semibold text-[var(--accent-solid-text)] transition-opacity hover:opacity-90"
                >
                  Zapisz wydatek
                </button>
              </form>
            )}

            {/* Schedule Event Form */}
            {mode === 'event' && (
              <form onSubmit={(e) => void handleSubmit(e)} className="mt-4 space-y-3.5">
                <div>
                  <label
                    htmlFor="quick-add-event-title"
                    className="mb-1.5 block text-xs text-[var(--text-secondary)]"
                  >
                    Nazwa wydarzenia
                  </label>
                  <input
                    id="quick-add-event-title"
                    type="text"
                    value={text}
                    onChange={(e) => {
                      setText(e.target.value);
                      if (error) setError('');
                    }}
                    placeholder="np. Wspólna kolacja, Wykład"
                    maxLength={120}
                    className="min-h-[44px] w-full min-w-0 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3.5 py-2.5 text-base text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] focus:outline-none"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label
                      htmlFor="quick-add-event-start"
                      className="mb-1.5 block text-xs text-[var(--text-secondary)]"
                    >
                      Początek
                    </label>
                    <input
                      id="quick-add-event-start"
                      type="time"
                      value={eventStart}
                      onChange={(e) => setEventStart(e.target.value)}
                      className="min-h-[44px] w-full min-w-0 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 text-base text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="quick-add-event-end"
                      className="mb-1.5 block text-xs text-[var(--text-secondary)]"
                    >
                      Koniec
                    </label>
                    <input
                      id="quick-add-event-end"
                      type="time"
                      value={eventEnd}
                      onChange={(e) => setEventEnd(e.target.value)}
                      className="min-h-[44px] w-full min-w-0 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 text-base text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label
                      htmlFor="quick-add-event-cat"
                      className="mb-1.5 block text-xs text-[var(--text-secondary)]"
                    >
                      Kategoria
                    </label>
                    <select
                      id="quick-add-event-cat"
                      value={eventCategory}
                      onChange={(e) =>
                        setEventCategory(e.target.value as ScheduleCategory)
                      }
                      className="min-h-[44px] w-full min-w-0 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 text-base text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
                    >
                      {SCHEDULE_CATEGORIES.map((cat) => (
                        <option key={cat} value={cat}>
                          {cat}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <span className="mb-1.5 block text-xs text-[var(--text-secondary)]">
                      Dla kogo
                    </span>
                    <button
                      type="button"
                      onClick={() => setEventShared((v) => !v)}
                      className={`min-h-[44px] w-full rounded-xl border px-3 py-2 text-xs font-semibold transition-colors ${
                        eventShared
                          ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent)]'
                          : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)]'
                      }`}
                    >
                      {eventShared ? 'Wspólne (Razem)' : 'Tylko moje'}
                    </button>
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="quick-add-event-location"
                    className="mb-1.5 block text-xs text-[var(--text-secondary)]"
                  >
                    Miejsce (opcjonalnie)
                  </label>
                  <input
                    id="quick-add-event-location"
                    type="text"
                    value={secondary}
                    onChange={(e) => setSecondary(e.target.value)}
                    placeholder="np. W domu, Kampus"
                    maxLength={120}
                    className="min-h-[44px] w-full min-w-0 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3.5 py-2 text-base text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] focus:outline-none"
                  />
                </div>

                {error && (
                  <p role="alert" className="text-xs text-rose-400">
                    {error}
                  </p>
                )}

                <button
                  type="submit"
                  className="min-h-[48px] w-full rounded-xl bg-[var(--accent-solid)] px-4 py-3 text-sm font-semibold text-[var(--accent-solid-text)] transition-opacity hover:opacity-90"
                >
                  Dodaj do planu dnia
                </button>
              </form>
            )}

            {/* AI Assistant Quick View */}
            {mode === 'ai' && (
              <div className="mt-4 space-y-3.5">
                <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
                  Zapytaj Asystenta SyncLife o szybki obiad z produktów w domu, brakujące zakupy albo plan tygodnia.
                </p>

                <div className="flex flex-wrap gap-2">
                  {[
                    'Co zrobić dziś na szybki obiad?',
                    'Sprawdź promocje do naszej listy',
                    'Podziel obowiązki na weekend',
                  ].map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => handleRunAiPreview(preset)}
                      className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/80 px-3 py-2 text-xs text-[var(--text-primary)] hover:border-[var(--accent-border)]"
                    >
                      {preset}
                    </button>
                  ))}
                </div>

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    handleRunAiPreview(aiPrompt);
                  }}
                  className="flex gap-2"
                >
                  <input
                    type="text"
                    value={aiPrompt}
                    onChange={(e) => setAiPrompt(e.target.value)}
                    placeholder="Wpisz pytanie dla AI..."
                    className="min-h-[44px] min-w-0 flex-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3.5 py-2 text-base text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={!aiPrompt.trim()}
                    className="min-h-[44px] shrink-0 rounded-xl bg-[var(--accent-solid)] px-4 py-2 text-xs font-semibold text-[var(--accent-solid-text)] disabled:opacity-40"
                  >
                    Zapytaj
                  </button>
                </form>

                {aiReply && (
                  <div className="rounded-2xl border border-[var(--accent-border)] bg-[var(--accent-soft)] p-3.5 text-xs leading-relaxed text-[var(--text-primary)]">
                    {aiReply}
                  </div>
                )}

                {onNavigateShopping && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onNavigateShopping();
                    }}
                    className="min-h-[44px] w-full rounded-xl border border-[var(--border-subtle)] px-4 py-2 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  >
                    Przejdź do Zakupy → Promocje AI
                  </button>
                )}
              </div>
            )}
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}

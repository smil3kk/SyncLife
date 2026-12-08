import React, { useEffect, useState } from 'react';
import { CheckSquare, ShoppingBag, Wallet, X } from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';
import type { Expense, ShoppingCategory } from '../../types/synclife';

type QuickAddMode = 'shopping' | 'expense' | 'todo';

interface QuickAddModalProps {
  open: boolean;
  onClose: () => void;
  onAddShopping: (name: string, quantity: string, category: ShoppingCategory) => void;
  onAddExpense: (title: string, amount: number, category: Expense['category']) => void;
  onAddTodo: (title: string) => void;
}

export function QuickAddModal({
  open,
  onClose,
  onAddShopping,
  onAddExpense,
  onAddTodo,
}: QuickAddModalProps) {
  const [mode, setMode] = useState<QuickAddMode>('shopping');
  const [text, setText] = useState('');
  const [secondary, setSecondary] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = text.trim();
    if (!trimmed) {
      setError('Uzupełnij pole przed zapisaniem.');
      return;
    }

    if (mode === 'shopping') {
      onAddShopping(trimmed, secondary.trim() || '1 szt.', 'Warzywa i owoce');
    } else if (mode === 'expense') {
      const num = Number(secondary.replace(',', '.'));
      if (!secondary.trim() || Number.isNaN(num) || num <= 0) {
        setError('Podaj poprawną kwotę w zł.');
        return;
      }
      onAddExpense(trimmed, Math.round(num * 100) / 100, 'Zakupy');
    } else {
      onAddTodo(trimmed);
    }

    setText('');
    setSecondary('');
    setError('');
    onClose();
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
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 18 }}
            transition={{ duration: 0.18 }}
            className="relative z-10 w-full max-w-md rounded-t-3xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-5 shadow-2xl sm:rounded-3xl safe-bottom"
          >
            <div className="flex items-center justify-between">
              <h2 id="quick-add-title" className="text-base font-semibold text-[var(--text-primary)]">
                Szybkie dodawanie
              </h2>
              <button
                type="button"
                onClick={onClose}
                aria-label="Zamknij szybkie dodawanie"
                className="flex h-11 w-11 items-center justify-center rounded-xl text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-4 grid grid-cols-3 gap-1.5 rounded-xl bg-[var(--bg-canvas)] p-1">
              {(
                [
                  { id: 'shopping', label: 'Zakup', icon: ShoppingBag },
                  { id: 'expense', label: 'Wydatek', icon: Wallet },
                  { id: 'todo', label: 'Zadanie', icon: CheckSquare },
                ] as const
              ).map(({ id, label, icon: Icon }) => {
                const active = mode === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => {
                      setMode(id);
                      setError('');
                    }}
                    className={`flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg text-xs font-medium transition-colors ${
                      active
                        ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)]'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    <span>{label}</span>
                  </button>
                );
              })}
            </div>

            <form onSubmit={handleSubmit} className="mt-4 space-y-3">
              <div>
                <label htmlFor="quick-add-main" className="mb-1.5 block text-xs text-[var(--text-secondary)]">
                  {mode === 'shopping'
                    ? 'Produkt do kupienia'
                    : mode === 'expense'
                      ? 'Opis wydatku'
                      : 'Treść zadania'}
                </label>
                <input
                  id="quick-add-main"
                  type="text"
                  value={text}
                  onChange={(e) => {
                    setText(e.target.value);
                    if (error) setError('');
                  }}
                  placeholder={
                    mode === 'shopping'
                      ? 'Np. Mleko, Chleb'
                      : mode === 'expense'
                        ? 'Np. Zakupy w Żabce'
                        : 'Np. Odebrać paczkę'
                  }
                  className="min-h-[44px] w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3.5 py-2.5 text-base text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] focus:outline-none"
                />
              </div>

              {mode !== 'todo' && (
                <div>
                  <label
                    htmlFor="quick-add-secondary"
                    className="mb-1.5 block text-xs text-[var(--text-secondary)]"
                  >
                    {mode === 'shopping' ? 'Ilość (opcjonalnie)' : 'Kwota w zł'}
                  </label>
                  <input
                    id="quick-add-secondary"
                    type="text"
                    inputMode={mode === 'expense' ? 'decimal' : 'text'}
                    value={secondary}
                    onChange={(e) => {
                      setSecondary(e.target.value);
                      if (error) setError('');
                    }}
                    placeholder={mode === 'shopping' ? 'Np. 2 szt.' : 'Np. 45.50'}
                    className="min-h-[44px] w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3.5 py-2.5 text-base text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] focus:outline-none"
                  />
                </div>
              )}

              {error && (
                <p role="alert" className="text-xs text-rose-400">
                  {error}
                </p>
              )}

              <button
                type="submit"
                className="min-h-[48px] w-full rounded-xl bg-[var(--accent-solid)] px-4 py-3 text-sm font-semibold text-[var(--accent-solid-text)] transition-opacity hover:opacity-90"
              >
                Zapisz
              </button>
            </form>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}

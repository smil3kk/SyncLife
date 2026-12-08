import React, { useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronUp,
  FileText,
  Plus,
  Receipt,
  Scale,
} from 'lucide-react';
import { motion } from 'framer-motion';
import type { Expense, UserProfile, VaultDocument } from '../types/synclife';
import {
  calculatePartnerSettlement,
  calculateWeeklyBudget,
  formatPln,
} from '../utils/householdLogic';

// TODO (Antigravity): Connect to Firestore collections `expenses` and `vaultDocuments` (with Firebase Storage for PDF files)

type FinanceSubTab = 'budget' | 'vault';

interface FinancePageProps {
  expenses: Expense[];
  weeklyBudgetLimit: number;
  partners: UserProfile[];
  currentUserId: string;
  onToggleBillPaid: (id: string) => void;
  onAddExpense: (title: string, amount: number, category: Expense['category']) => void;
  documents: VaultDocument[];
}

export function FinancePage({
  expenses,
  weeklyBudgetLimit,
  partners,
  currentUserId,
  onToggleBillPaid,
  onAddExpense,
  documents,
}: FinancePageProps) {
  const [subTab, setSubTab] = useState<FinanceSubTab>('budget');
  const [expandedDocId, setExpandedDocId] = useState<string | null>(documents[0]?.id ?? null);

  // Quick add expense form
  const [title, setTitle] = useState('');
  const [amount, setAmount] = useState('');
  const [category, setCategory] = useState<Expense['category']>('Zakupy');
  const [formError, setFormError] = useState('');

  const budget = calculateWeeklyBudget(expenses, weeklyBudgetLimit);
  const settlement = calculatePartnerSettlement(expenses, partners);

  const recurringBills = expenses.filter((e) => e.isRecurringBill);
  const recentEveryday = expenses.filter((e) => !e.isRecurringBill);

  const getPartnerName = (id: string) =>
    partners.find((p) => p.id === id)?.firstName ?? 'Partner';

  const handleAddExpense = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedTitle = title.trim();
    const numericAmount = Number(amount.replace(',', '.'));
    if (!trimmedTitle) {
      setFormError('Wpisz opis wydatku.');
      return;
    }
    if (!amount.trim() || Number.isNaN(numericAmount) || numericAmount <= 0) {
      setFormError('Podaj poprawną kwotę w zł.');
      return;
    }
    setFormError('');
    onAddExpense(trimmedTitle, Math.round(numericAmount * 100) / 100, category);
    setTitle('');
    setAmount('');
  };

  return (
    <div className="space-y-6">
      {/* Top 2-way Segmented Control */}
      <div
        role="tablist"
        aria-label="Sekcje finansów"
        className="grid grid-cols-2 gap-1 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-1"
      >
        {(
          [
            { id: 'budget', label: 'Budżet' },
            { id: 'vault', label: 'Teczka' },
          ] as { id: FinanceSubTab; label: string }[]
        ).map((tab) => {
          const isActive = subTab === tab.id;
          return (
            <button
              key={tab.id}
              role="tab"
              type="button"
              aria-selected={isActive}
              onClick={() => setSubTab(tab.id)}
              className={`relative min-h-[42px] rounded-xl px-3 py-2 text-sm font-medium whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring-focus)] ${
                isActive
                  ? 'text-[var(--text-primary)]'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              {isActive && (
                <motion.span
                  layoutId="finance-segmented-pill"
                  transition={{ type: 'spring', stiffness: 460, damping: 36 }}
                  className="absolute inset-0 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-strong)]"
                />
              )}
              <span className="relative z-10">{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: BUDŻET */}
      {subTab === 'budget' && (
        <div className="space-y-6">
          <div className="grid gap-4 lg:grid-cols-2">
            {/* Weekly Budget Bar Card */}
            <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                    Budżet tygodniowy
                  </h2>
                  <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                    Wydatki bieżące bez rachunków stałych
                  </p>
                </div>
                <span className="font-mono text-xs font-medium text-[var(--text-secondary)] tabular-nums">
                  {budget.percentUsed}%
                </span>
              </div>

              <div className="mt-4 flex items-baseline justify-between gap-2">
                <p className="font-mono text-2xl font-semibold text-[var(--text-primary)] tabular-nums">
                  {formatPln(budget.spent)}
                </p>
                <p className="font-mono text-xs text-[var(--text-secondary)] tabular-nums">
                  z {formatPln(budget.limit)}
                </p>
              </div>

              <div
                className="mt-3 h-2.5 w-full overflow-hidden rounded-full bg-[var(--bg-elevated)]"
                role="progressbar"
                aria-valuenow={budget.percentUsed}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-label="Wykorzystanie budżetu tygodniowego"
              >
                <div
                  className={`h-full rounded-full transition-all duration-300 ${
                    budget.isOverBudget ? 'bg-rose-500' : 'bg-[var(--accent)]'
                  }`}
                  style={{ width: `${budget.percentUsed}%` }}
                />
              </div>

              <p className="mt-3 text-xs text-[var(--text-secondary)] tabular-nums">
                {budget.isOverBudget
                  ? `Przekroczono budżet o ${formatPln(Math.abs(budget.remaining))}`
                  : `Zostało ${formatPln(budget.remaining)} na ten tydzień`}
              </p>
            </section>

            {/* Partner Balance Card */}
            <section className="flex flex-col justify-between rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-5">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--accent-soft)] text-[var(--accent)]">
                  <Scale className="h-4 w-4" />
                </div>
                <div>
                  <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                    Rozliczenie pary (50/50)
                  </h2>
                  <p className="text-xs text-[var(--text-secondary)]">
                    Na podstawie opłaconych wydatków
                  </p>
                </div>
              </div>

              <div className="mt-4 rounded-xl bg-[var(--bg-elevated)]/70 p-3.5">
                {settlement.isSettled ? (
                  <p className="text-sm font-medium text-[var(--text-primary)]">
                    Jesteście rozliczeni na zero.
                  </p>
                ) : (
                  <p className="text-sm text-[var(--text-secondary)]">
                    <span className="font-semibold text-[var(--text-primary)]">
                      {settlement.debtorName}
                    </span>{' '}
                    do zwrotu dla{' '}
                    <span className="font-semibold text-[var(--text-primary)]">
                      {settlement.creditorName}
                    </span>
                    :{' '}
                    <span className="font-mono font-semibold text-[var(--accent)] tabular-nums">
                      {formatPln(settlement.amount)}
                    </span>
                  </p>
                )}
              </div>

              <div className="mt-3 flex items-center justify-between text-xs text-[var(--text-secondary)] tabular-nums">
                {partners.map((p) => (
                  <span key={p.id}>
                    {p.firstName}: {formatPln(settlement.totalsByPartner[p.id] ?? 0)}
                  </span>
                ))}
              </div>
            </section>
          </div>

          {/* Quick Add Expense */}
          <form
            onSubmit={handleAddExpense}
            className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4"
          >
            <div className="grid gap-2.5 sm:grid-cols-12">
              <div className="sm:col-span-5">
                <label htmlFor="expense-title" className="sr-only">
                  Opis wydatku
                </label>
                <input
                  id="expense-title"
                  type="text"
                  value={title}
                  onChange={(e) => {
                    setTitle(e.target.value);
                    if (formError) setFormError('');
                  }}
                  placeholder="Dodaj wydatek (np. Biedronka, Apteka)..."
                  className="min-h-[44px] w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3.5 py-2 text-base text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5 sm:col-span-5">
                <div>
                  <label htmlFor="expense-amount" className="sr-only">
                    Kwota w zł
                  </label>
                  <input
                    id="expense-amount"
                    type="text"
                    inputMode="decimal"
                    value={amount}
                    onChange={(e) => {
                      setAmount(e.target.value);
                      if (formError) setFormError('');
                    }}
                    placeholder="Kwota (zł)"
                    className="min-h-[44px] w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3.5 py-2 text-base text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="expense-cat" className="sr-only">
                    Kategoria wydatku
                  </label>
                  <select
                    id="expense-cat"
                    value={category}
                    onChange={(e) => setCategory(e.target.value as Expense['category'])}
                    className="min-h-[44px] w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-2 text-base text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
                  >
                    <option value="Zakupy">Zakupy</option>
                    <option value="Kot">Kot</option>
                    <option value="Dom">Dom</option>
                    <option value="Wyjścia">Wyjścia</option>
                  </select>
                </div>
              </div>

              <button
                type="submit"
                className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-[var(--accent-solid)] px-4 py-2 text-sm font-semibold text-[var(--accent-solid-text)] sm:col-span-2"
              >
                <Plus className="h-4 w-4" />
                <span>Dodaj</span>
              </button>
            </div>
            {formError && (
              <p role="alert" className="mt-2 text-xs text-rose-400">
                {formError}
              </p>
            )}
          </form>

          {/* Monthly Bills & Recent Expenses */}
          <div className="grid gap-4 lg:grid-cols-2">
            <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4 sm:p-5">
              <div className="flex items-center gap-2">
                <Receipt className="h-4 w-4 text-[var(--accent)]" />
                <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                  Rachunki miesięczne
                </h3>
              </div>

              <ul className="mt-3 divide-y divide-[var(--border-subtle)]">
                {recurringBills.map((bill) => (
                  <li key={bill.id}>
                    <button
                      type="button"
                      onClick={() => onToggleBillPaid(bill.id)}
                      aria-pressed={Boolean(bill.isPaid)}
                      className="flex min-h-[54px] w-full items-center justify-between gap-3 py-2.5 text-left"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span
                          className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-lg border ${
                            bill.isPaid
                              ? 'border-[var(--accent)] bg-[var(--accent)] text-[#0A0A0C]'
                              : 'border-[var(--border-strong)] text-transparent'
                          }`}
                        >
                          <Check className="h-3.5 w-3.5" strokeWidth={2.5} />
                        </span>
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium text-[var(--text-primary)]">
                            {bill.title}
                          </p>
                          <p className="text-xs text-[var(--text-secondary)]">
                            Termin: {bill.dueDay ?? 10}. dzień ·{' '}
                            {bill.isPaid ? 'Opłacono' : 'Do zapłaty'}
                          </p>
                        </div>
                      </div>
                      <span className="shrink-0 font-mono text-sm font-semibold text-[var(--text-primary)] tabular-nums">
                        {formatPln(bill.amount)}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </section>

            <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4 sm:p-5">
              <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                Ostatnie wydatki
              </h3>
              <ul className="mt-3 divide-y divide-[var(--border-subtle)]">
                {recentEveryday.map((item) => (
                  <li
                    key={item.id}
                    className="flex min-h-[52px] items-center justify-between gap-3 py-2.5"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-[var(--text-primary)]">
                        {item.title}
                      </p>
                      <p className="text-xs text-[var(--text-secondary)]">
                        {item.category} ·{' '}
                        {item.paidById === currentUserId
                          ? `${getPartnerName(item.paidById)} (Ty)`
                          : getPartnerName(item.paidById)}{' '}
                        · {item.date}
                      </p>
                    </div>
                    <span className="shrink-0 font-mono text-sm font-semibold text-[var(--text-primary)] tabular-nums">
                      {formatPln(item.amount)}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          </div>
        </div>
      )}

      {/* TAB 2: TECZKA */}
      {subTab === 'vault' && (
        <div className="grid gap-3.5 sm:grid-cols-2">
          {documents.map((doc) => {
            const isOpen = expandedDocId === doc.id;
            return (
              <article
                key={doc.id}
                className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4 sm:p-5"
              >
                <button
                  type="button"
                  onClick={() => setExpandedDocId(isOpen ? null : doc.id)}
                  aria-expanded={isOpen}
                  className="flex w-full items-start justify-between gap-3 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring-focus)] rounded-xl"
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--accent-soft)] text-[var(--accent)]">
                      <FileText className="h-5 w-5" />
                    </div>
                    <div className="min-w-0">
                      <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                        {doc.title}
                      </h3>
                      <p className="mt-1 text-xs text-[var(--text-secondary)]">
                        {doc.category} · {doc.issuer}
                      </p>
                      <p className="mt-1 font-mono text-xs text-[var(--text-muted)] tabular-nums">
                        {doc.fileSizeLabel}
                        {doc.expiresAt ? ` · Ważny do ${doc.expiresAt}` : ''}
                      </p>
                    </div>
                  </div>
                  {isOpen ? (
                    <ChevronUp className="h-4 w-4 shrink-0 text-[var(--text-muted)] mt-1" />
                  ) : (
                    <ChevronDown className="h-4 w-4 shrink-0 text-[var(--text-muted)] mt-1" />
                  )}
                </button>

                {isOpen && (
                  <div className="mt-3.5 border-t border-[var(--border-subtle)] pt-3 text-xs leading-relaxed text-[var(--text-secondary)]">
                    <p>{doc.notes}</p>
                    <p className="mt-2 text-[var(--text-muted)]">
                      Podgląd pliku PDF gotowy do podpięcia pod Firebase Storage.
                    </p>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}

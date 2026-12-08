import { useState } from 'react';
import { motion } from 'framer-motion';
import type {
  Expense,
  SavingsGoal,
  SharedNote,
  UserProfile,
  VaultDocument,
  WishlistItem,
} from '../types/synclife';
import type {
  AddHouseholdExpensePayload,
  AddVaultDocumentPayload,
  SaveSharedNotePayload,
  UploadedVaultFileResult,
} from '../services/syncLifeFirestore';
import { BudgetView } from '../components/finance/BudgetView';
import { VaultNotesView } from '../components/finance/VaultNotesView';

type FinanceSubTab = 'budget' | 'vault';

interface FinancePageProps {
  expenses: Expense[];
  weeklyBudgetLimit: number;
  onUpdateWeeklyBudget: (limitPln: number) => void | Promise<void>;
  partners: UserProfile[];
  currentUserId: string;
  onToggleBillPaid: (id: string) => void | Promise<void>;
  onAddExpense: (
    payload: AddHouseholdExpensePayload & { paidByUid?: string }
  ) => void | Promise<void>;
  onDeleteExpense: (id: string) => void | Promise<void>;
  onSettleCouple: (params: {
    creditorName: string;
    debtorName: string;
    amountPln: number;
  }) => void | Promise<void>;
  savingsGoals: SavingsGoal[];
  savingsGoalsLoaded?: boolean;
  wishlist: WishlistItem[];
  onSeedSavingsGoals: () => void | Promise<void>;
  onAddSavingsGoal: (payload: {
    title: string;
    targetAmount: number;
    currentAmount?: number;
    syncWithWishlistUrgent?: boolean;
  }) => void | Promise<void>;
  onDepositSavingsGoal: (goalId: string, deltaPln: number) => void | Promise<void>;
  onToggleSavingsGoalSync: (goalId: string) => void | Promise<void>;
  onDeleteSavingsGoal: (goalId: string) => void | Promise<void>;
  documents: VaultDocument[];
  sharedNotes: SharedNote[];
  onUploadVaultFile: (file: File) => Promise<UploadedVaultFileResult>;
  onAddVaultDocument: (payload: AddVaultDocumentPayload) => void | Promise<void>;
  onDeleteVaultDocument: (docId: string) => void | Promise<void>;
  onAddSharedNote: (payload: SaveSharedNotePayload) => void | Promise<void>;
  onUpdateSharedNote: (
    noteId: string,
    patch: Partial<SaveSharedNotePayload>
  ) => void | Promise<void>;
  onDeleteSharedNote: (noteId: string) => void | Promise<void>;
}

export function FinancePage({
  expenses,
  weeklyBudgetLimit,
  onUpdateWeeklyBudget,
  partners,
  currentUserId,
  onToggleBillPaid,
  onAddExpense,
  onDeleteExpense,
  onSettleCouple,
  savingsGoals,
  savingsGoalsLoaded,
  wishlist,
  onSeedSavingsGoals,
  onAddSavingsGoal,
  onDepositSavingsGoal,
  onToggleSavingsGoalSync,
  onDeleteSavingsGoal,
  documents,
  sharedNotes,
  onUploadVaultFile,
  onAddVaultDocument,
  onDeleteVaultDocument,
  onAddSharedNote,
  onUpdateSharedNote,
  onDeleteSharedNote,
}: FinancePageProps) {
  const [subTab, setSubTab] = useState<FinanceSubTab>('budget');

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
            { id: 'budget', label: 'Budżet i Rachunki' },
            { id: 'vault', label: 'Teczka i Notatki' },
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
              className={`relative min-h-[42px] rounded-xl px-3 py-2 text-xs font-medium whitespace-nowrap transition-colors sm:text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring-focus)] ${
                isActive
                  ? 'text-[var(--text-primary)]'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              {isActive && (
                <motion.span
                  layoutId="finance-segmented-pill"
                  transition={{ type: 'spring', stiffness: 460, damping: 36 }}
                  className="absolute inset-0 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-elevated)]"
                />
              )}
              <span className="relative z-10">{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: BUDŻET I RACHUNKI */}
      {subTab === 'budget' && (
        <BudgetView
          expenses={expenses}
          weeklyBudgetLimit={weeklyBudgetLimit}
          onUpdateWeeklyBudget={onUpdateWeeklyBudget}
          partners={partners}
          currentUserId={currentUserId}
          onAddExpense={onAddExpense}
          onToggleBillPaid={onToggleBillPaid}
          onDeleteExpense={onDeleteExpense}
          onSettleCouple={onSettleCouple}
          savingsGoals={savingsGoals}
          savingsGoalsLoaded={savingsGoalsLoaded}
          wishlist={wishlist}
          onSeedSavingsGoals={onSeedSavingsGoals}
          onAddSavingsGoal={onAddSavingsGoal}
          onDepositSavingsGoal={onDepositSavingsGoal}
          onToggleSavingsGoalSync={onToggleSavingsGoalSync}
          onDeleteSavingsGoal={onDeleteSavingsGoal}
        />
      )}

      {/* TAB 2: TECZKA I NOTATKI */}
      {subTab === 'vault' && (
        <VaultNotesView
          documents={documents}
          notes={sharedNotes}
          onUploadVaultFile={onUploadVaultFile}
          onAddDocument={onAddVaultDocument}
          onDeleteDocument={onDeleteVaultDocument}
          onAddNote={onAddSharedNote}
          onUpdateNote={onUpdateSharedNote}
          onDeleteNote={onDeleteSharedNote}
        />
      )}
    </div>
  );
}

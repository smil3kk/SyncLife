export type SkeletonVariant =
  | 'dashboard'
  | 'shopping'
  | 'home-pet'
  | 'finance'
  | 'plan';

interface ViewSkeletonProps {
  label?: string;
  variant?: SkeletonVariant;
}

function SkeletonBlock({ className = '' }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={`obsidian-skeleton rounded-xl ${className}`}
    />
  );
}

/**
 * Mirrors TodayPage dashboard layout (status strip, AI card, 2-col cards) to prevent CLS.
 */
export function DashboardSkeleton({
  label = 'Wczytywanie SyncLife...',
}: {
  label?: string;
}) {
  return (
    <div role="status" aria-live="polite" className="space-y-5">
      <span className="sr-only">{label}</span>

      {/* Top Partner Status Card */}
      <div className="obsidian-card rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <SkeletonBlock className="h-10 w-10 rounded-full" />
            <div className="space-y-2">
              <SkeletonBlock className="h-4 w-32 rounded-lg" />
              <SkeletonBlock className="h-3 w-24 rounded-lg" />
            </div>
          </div>
          <SkeletonBlock className="h-8 w-24 rounded-xl" />
        </div>
        <div className="flex flex-wrap gap-2">
          <SkeletonBlock className="h-9 w-24 rounded-xl" />
          <SkeletonBlock className="h-9 w-28 rounded-xl" />
          <SkeletonBlock className="h-9 w-24 rounded-xl" />
          <SkeletonBlock className="h-9 w-20 rounded-xl" />
        </div>
      </div>

      {/* Weekly AI Briefing Card */}
      <div className="obsidian-card rounded-2xl p-4 sm:p-5 space-y-3.5">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <SkeletonBlock className="h-9 w-9 rounded-lg" />
            <div className="space-y-1.5">
              <SkeletonBlock className="h-4 w-40 rounded-lg" />
              <SkeletonBlock className="h-3 w-52 rounded-lg" />
            </div>
          </div>
          <SkeletonBlock className="h-9 w-28 rounded-xl" />
        </div>
      </div>

      {/* 2-Column Main Grid */}
      <div className="grid gap-4 lg:grid-cols-12">
        <div className="obsidian-card rounded-2xl p-4 sm:p-5 lg:col-span-7 space-y-3">
          <SkeletonBlock className="h-4 w-36 rounded-lg" />
          <div className="grid grid-cols-2 gap-2.5">
            <SkeletonBlock className="h-14 rounded-xl" />
            <SkeletonBlock className="h-14 rounded-xl" />
            <SkeletonBlock className="h-14 rounded-xl" />
            <SkeletonBlock className="h-14 rounded-xl" />
          </div>
        </div>
        <div className="obsidian-card rounded-2xl p-4 sm:p-5 lg:col-span-5 space-y-3">
          <SkeletonBlock className="h-4 w-28 rounded-lg" />
          <SkeletonBlock className="h-12 rounded-xl" />
          <SkeletonBlock className="h-12 rounded-xl" />
          <SkeletonBlock className="h-12 rounded-xl" />
        </div>
      </div>
    </div>
  );
}

/**
 * Mirrors ShoppingPage (3-way segmented bar + quick add + grouped checklist rows).
 */
export function ShoppingSkeleton({
  label = 'Wczytywanie zakładki Zakupy...',
}: {
  label?: string;
}) {
  return (
    <div role="status" aria-live="polite" className="space-y-5">
      <span className="sr-only">{label}</span>

      <div className="obsidian-card grid grid-cols-3 gap-1.5 rounded-2xl p-1.5">
        <SkeletonBlock className="h-10 rounded-xl" />
        <SkeletonBlock className="h-10 rounded-xl" />
        <SkeletonBlock className="h-10 rounded-xl" />
      </div>

      <div className="obsidian-card rounded-2xl p-4 space-y-3">
        <div className="flex gap-2">
          <SkeletonBlock className="h-11 flex-1 rounded-xl" />
          <SkeletonBlock className="h-11 w-24 rounded-xl" />
        </div>
        <div className="flex gap-2 overflow-hidden">
          <SkeletonBlock className="h-9 w-24 shrink-0 rounded-xl" />
          <SkeletonBlock className="h-9 w-28 shrink-0 rounded-xl" />
          <SkeletonBlock className="h-9 w-24 shrink-0 rounded-xl" />
        </div>
      </div>

      <div className="obsidian-card rounded-2xl p-4 space-y-3">
        <SkeletonBlock className="h-4 w-32 rounded-lg" />
        {[0, 1, 2, 3].map((idx) => (
          <div
            key={idx}
            className="flex items-center justify-between gap-3 py-1.5"
          >
            <div className="flex items-center gap-3 flex-1">
              <SkeletonBlock className="h-6 w-6 shrink-0 rounded-lg" />
              <div className="space-y-1.5 flex-1">
                <SkeletonBlock className="h-3.5 w-2/3 rounded-md" />
                <SkeletonBlock className="h-2.5 w-1/3 rounded-md" />
              </div>
            </div>
            <SkeletonBlock className="h-6 w-14 rounded-lg" />
          </div>
        ))}
      </div>
    </div>
  );
}

/**
 * Mirrors FinancePage (2-way tabs + budget progress card + expense rows).
 */
export function FinanceSkeleton({
  label = 'Wczytywanie zakładki Finanse...',
}: {
  label?: string;
}) {
  return (
    <div role="status" aria-live="polite" className="space-y-5">
      <span className="sr-only">{label}</span>

      <div className="obsidian-card grid grid-cols-2 gap-1.5 rounded-2xl p-1.5">
        <SkeletonBlock className="h-10 rounded-xl" />
        <SkeletonBlock className="h-10 rounded-xl" />
      </div>

      <div className="obsidian-card rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="flex items-center justify-between">
          <SkeletonBlock className="h-4 w-40 rounded-lg" />
          <SkeletonBlock className="h-6 w-20 rounded-lg" />
        </div>
        <div className="grid grid-cols-3 gap-3">
          <SkeletonBlock className="h-16 rounded-xl" />
          <SkeletonBlock className="h-16 rounded-xl" />
          <SkeletonBlock className="h-16 rounded-xl" />
        </div>
        <SkeletonBlock className="h-2.5 w-full rounded-full" />
      </div>

      <div className="obsidian-card rounded-2xl p-4 sm:p-5 space-y-3">
        <SkeletonBlock className="h-4 w-36 rounded-lg" />
        {[0, 1, 2].map((idx) => (
          <div key={idx} className="flex items-center justify-between gap-3 py-1">
            <div className="space-y-1.5 flex-1">
              <SkeletonBlock className="h-3.5 w-44 rounded-md" />
              <SkeletonBlock className="h-2.5 w-28 rounded-md" />
            </div>
            <SkeletonBlock className="h-5 w-16 rounded-lg" />
          </div>
        ))}
      </div>
    </div>
  );
}

/**
 * Mirrors HomePetPage 2-column hub grid.
 */
export function HomePetSkeleton({
  label = 'Wczytywanie zakładki Dom i Kot...',
}: {
  label?: string;
}) {
  return (
    <div role="status" aria-live="polite" className="space-y-4">
      <span className="sr-only">{label}</span>
      <div className="space-y-1.5">
        <SkeletonBlock className="h-5 w-40 rounded-lg" />
        <SkeletonBlock className="h-3.5 w-56 rounded-lg" />
      </div>
      <div className="grid grid-cols-2 gap-3.5 sm:gap-4">
        {[0, 1, 2, 3, 4, 5].map((idx) => (
          <div
            key={idx}
            className="obsidian-card flex min-h-[152px] flex-col justify-between rounded-2xl p-4 sm:p-5"
          >
            <div className="flex items-start justify-between gap-2">
              <SkeletonBlock className="h-10 w-10 rounded-lg" />
              <SkeletonBlock className="h-5 w-14 rounded-lg" />
            </div>
            <div className="space-y-2">
              <SkeletonBlock className="h-4 w-24 rounded-md" />
              <SkeletonBlock className="h-3 w-32 rounded-md" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

/**
 * Mirrors PlanPage (header toolbar + 7-day strip + schedule/todo cards).
 */
export function PlanSkeleton({
  label = 'Wczytywanie zakładki Plan...',
}: {
  label?: string;
}) {
  return (
    <div role="status" aria-live="polite" className="space-y-5">
      <span className="sr-only">{label}</span>

      <div className="obsidian-card rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="flex items-center justify-between gap-3">
          <SkeletonBlock className="h-5 w-44 rounded-lg" />
          <SkeletonBlock className="h-10 w-40 rounded-xl" />
        </div>
        <div className="flex gap-2">
          <SkeletonBlock className="h-9 w-32 rounded-xl" />
          <SkeletonBlock className="h-9 w-28 rounded-xl" />
          <SkeletonBlock className="h-9 w-28 rounded-xl" />
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-12">
        <div className="obsidian-card rounded-2xl p-4 lg:col-span-7 space-y-3">
          <div className="grid grid-cols-7 gap-1.5">
            {[0, 1, 2, 3, 4, 5, 6].map((d) => (
              <SkeletonBlock key={d} className="h-14 rounded-xl" />
            ))}
          </div>
          <SkeletonBlock className="h-16 rounded-xl" />
          <SkeletonBlock className="h-16 rounded-xl" />
        </div>
        <div className="obsidian-card rounded-2xl p-4 lg:col-span-5 space-y-3">
          <SkeletonBlock className="h-4 w-36 rounded-lg" />
          <SkeletonBlock className="h-12 rounded-xl" />
          <SkeletonBlock className="h-12 rounded-xl" />
          <SkeletonBlock className="h-12 rounded-xl" />
        </div>
      </div>
    </div>
  );
}

/**
 * Geometry-matched inline skeleton for Savings Goals / Budget lists while Firestore hydrates.
 */
export function BudgetGoalsSkeleton() {
  return (
    <div role="status" aria-label="Wczytywanie celów oszczędnościowych" className="grid gap-3 sm:grid-cols-2">
      {[0, 1].map((idx) => (
        <div
          key={idx}
          className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-3"
        >
          <div className="flex items-center justify-between gap-2">
            <SkeletonBlock className="h-4 w-32 rounded-md" />
            <SkeletonBlock className="h-4 w-16 rounded-md" />
          </div>
          <SkeletonBlock className="h-2 w-full rounded-full" />
          <div className="flex gap-2">
            <SkeletonBlock className="h-8 w-16 rounded-lg" />
            <SkeletonBlock className="h-8 w-16 rounded-lg" />
          </div>
        </div>
      ))}
    </div>
  );
}

/**
 * Geometry-matched inline skeleton for Chores task list while Firestore hydrates.
 */
export function ChoresListSkeleton() {
  return (
    <div role="status" aria-label="Wczytywanie listy obowiązków" className="space-y-2.5">
      {[0, 1, 2].map((idx) => (
        <div
          key={idx}
          className="flex items-center justify-between gap-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4"
        >
          <div className="flex items-center gap-3 flex-1">
            <SkeletonBlock className="h-10 w-10 shrink-0 rounded-xl" />
            <div className="space-y-1.5 flex-1">
              <SkeletonBlock className="h-4 w-44 rounded-md" />
              <SkeletonBlock className="h-3 w-28 rounded-md" />
            </div>
          </div>
          <SkeletonBlock className="h-9 w-20 rounded-xl" />
        </div>
      ))}
    </div>
  );
}

/**
 * Geometry-matched Obsidian skeleton for AI results (Scanner, Deal Finder, Essentials).
 */
export function AiContentSkeleton({
  label,
  rows = 3,
}: {
  label: string;
  rows?: number;
}) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-3"
    >
      <p className="text-xs font-medium text-[var(--text-secondary)]">{label}</p>
      <div className="space-y-2.5">
        {Array.from({ length: rows }).map((_, idx) => (
          <div
            key={idx}
            className="flex items-center justify-between gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-3"
          >
            <div className="space-y-1.5 flex-1">
              <SkeletonBlock className="h-3.5 w-3/4 rounded-md" />
              <SkeletonBlock className="h-2.5 w-1/2 rounded-md" />
            </div>
            <SkeletonBlock className="h-7 w-16 rounded-lg" />
          </div>
        ))}
      </div>
    </div>
  );
}

/**
 * Unified ViewSkeleton dispatcher for Suspense boundaries across all tabs.
 */
export function ViewSkeleton({
  label = 'Wczytywanie widoku...',
  variant = 'dashboard',
}: ViewSkeletonProps) {
  switch (variant) {
    case 'shopping':
      return <ShoppingSkeleton label={label} />;
    case 'home-pet':
      return <HomePetSkeleton label={label} />;
    case 'finance':
      return <FinanceSkeleton label={label} />;
    case 'plan':
      return <PlanSkeleton label={label} />;
    case 'dashboard':
    default:
      return <DashboardSkeleton label={label} />;
  }
}

export function ModalSkeletonFallback() {
  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 p-4 backdrop-blur-sm sm:items-center"
    >
      <span className="sr-only">Wczytywanie narzędzia...</span>
      <div className="obsidian-modal w-full max-w-md rounded-t-3xl p-5 sm:rounded-2xl space-y-4">
        <div className="flex items-center justify-between">
          <SkeletonBlock className="h-5 w-36 rounded-lg" />
          <SkeletonBlock className="h-8 w-8 rounded-lg" />
        </div>
        <SkeletonBlock className="h-11 w-full rounded-xl" />
        <SkeletonBlock className="h-24 w-full rounded-xl" />
      </div>
    </div>
  );
}

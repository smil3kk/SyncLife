interface ViewSkeletonProps {
  label?: string;
}

/**
 * Lekki szkielet ładowania dopasowany do wszystkich 3 ciemnych motywów SyncLife.
 */
export function ViewSkeleton({ label = 'Wczytywanie widoku...' }: ViewSkeletonProps) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="space-y-4 animate-pulse"
    >
      <span className="sr-only">{label}</span>
      <div className="h-24 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)]" />
      <div className="grid gap-3.5 sm:grid-cols-2">
        <div className="h-32 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)]" />
        <div className="h-32 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)]" />
      </div>
      <div className="h-40 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)]" />
    </div>
  );
}

export function ModalSkeletonFallback() {
  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm"
    >
      <div className="rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-card)] px-5 py-3.5 text-xs font-medium text-[var(--text-secondary)] shadow-2xl">
        Wczytywanie narzędzia...
      </div>
    </div>
  );
}

import type { LucideIcon } from 'lucide-react';

export type EmptyStateTone = 'indigo' | 'emerald' | 'amber' | 'rose' | 'neutral';

interface EmptyStateAction {
  label: string;
  onClick: () => void;
  icon?: LucideIcon;
}

interface EmptyStateProps {
  icon: LucideIcon;
  title: string;
  description: string;
  tone?: EmptyStateTone;
  compact?: boolean;
  action?: EmptyStateAction;
  secondaryAction?: EmptyStateAction;
  className?: string;
}

const TONE_BADGE_CLASSES: Record<EmptyStateTone, string> = {
  indigo: 'border-indigo-400/25 bg-indigo-500/12 text-indigo-300',
  emerald: 'border-emerald-400/25 bg-emerald-500/12 text-emerald-300',
  amber: 'border-amber-400/25 bg-amber-500/12 text-amber-300',
  rose: 'border-rose-400/25 bg-rose-500/12 text-rose-300',
  neutral: 'border-white/[0.1] bg-white/[0.05] text-[var(--text-secondary)]',
};

export function EmptyState({
  icon: Icon,
  title,
  description,
  tone = 'indigo',
  compact = false,
  action,
  secondaryAction,
  className = '',
}: EmptyStateProps) {
  const PrimaryIcon = action?.icon;
  const SecondaryIcon = secondaryAction?.icon;

  return (
    <div
      className={`flex flex-col items-center justify-center rounded-2xl border border-dashed border-white/[0.1] bg-[#0D0D12]/80 text-center ${
        compact ? 'px-4 py-6' : 'px-5 py-9'
      } ${className}`}
    >
      <span
        aria-hidden="true"
        className={`flex shrink-0 items-center justify-center rounded-2xl border shadow-[inset_0_1px_0_0_rgba(255,255,255,0.06)] ${
          compact ? 'h-11 w-11' : 'h-12 w-12'
        } ${TONE_BADGE_CLASSES[tone]}`}
      >
        <Icon
          className={compact ? 'h-5 w-5' : 'h-5 w-5'}
          strokeWidth={1.75}
        />
      </span>

      <h3
        className={`mt-3 font-semibold tracking-tight text-[var(--text-primary)] ${
          compact ? 'text-xs sm:text-sm' : 'text-sm sm:text-[15px]'
        }`}
      >
        {title}
      </h3>

      <p
        className={`mt-1 max-w-sm leading-relaxed text-[var(--text-secondary)] ${
          compact ? 'text-[11px] sm:text-xs' : 'text-xs'
        }`}
      >
        {description}
      </p>

      {(action || secondaryAction) && (
        <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
          {action && (
            <button
              type="button"
              onClick={action.onClick}
              className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-[var(--accent-solid)] px-4 py-2 text-xs font-semibold text-[var(--accent-solid-text)] transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring-focus)]"
            >
              {PrimaryIcon && (
                <PrimaryIcon className="h-4 w-4 shrink-0" strokeWidth={1.75} />
              )}
              <span>{action.label}</span>
            </button>
          )}

          {secondaryAction && (
            <button
              type="button"
              onClick={secondaryAction.onClick}
              className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-white/[0.04] px-4 py-2 text-xs font-medium text-[var(--text-primary)] transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--bg-elevated)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring-focus)]"
            >
              {SecondaryIcon && (
                <SecondaryIcon className="h-4 w-4 shrink-0" strokeWidth={1.75} />
              )}
              <span>{secondaryAction.label}</span>
            </button>
          )}
        </div>
      )}
    </div>
  );
}

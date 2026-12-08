import { Bell, ScanLine, Settings } from 'lucide-react';
import type { NavTabId } from '../../types/synclife';

interface TopHeaderProps {
  activeTab: NavTabId;
  userName: string;
  unreadCount: number;
  onOpenNotifications: () => void;
  onOpenSettings: () => void;
  onOpenScanner?: () => void;
}

const TAB_TITLES: Record<NavTabId, string> = {
  today: 'Dziś',
  shopping: 'Zakupy',
  'home-pet': 'Dom i Kot',
  finance: 'Finanse',
  plan: 'Plan',
};

function getTimeBasedGreeting(userName: string): string {
  const hour = new Date().getHours();
  if (hour >= 5 && hour < 12) return `Dzień dobry, ${userName}!`;
  if (hour >= 12 && hour < 18) return `Cześć, ${userName}!`;
  return `Dobry wieczór, ${userName}!`;
}

function formatTodayLabel(): string {
  const label = new Date().toLocaleDateString('pl-PL', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  });
  return label.charAt(0).toUpperCase() + label.slice(1);
}

export function TopHeader({
  activeTab,
  userName,
  unreadCount,
  onOpenNotifications,
  onOpenSettings,
  onOpenScanner,
}: TopHeaderProps) {
  const isToday = activeTab === 'today';
  const isShopping = activeTab === 'shopping';

  return (
    <header className="sticky top-0 z-30 min-h-14 border-b border-[var(--border-subtle)] bg-[var(--bg-glass)] backdrop-blur-xl safe-top">
      <div className="mx-auto flex min-h-14 max-w-5xl items-center justify-between gap-3 px-4 py-1.5 sm:px-6 lg:px-8">
        <div className="min-w-0">
          {isToday ? (
            <div className="flex flex-col sm:flex-row sm:items-baseline sm:gap-2.5">
              <h1 className="truncate text-base font-semibold tracking-tight text-[var(--text-primary)] sm:text-lg">
                {getTimeBasedGreeting(userName)}
              </h1>
              <span className="truncate text-[11px] text-[var(--text-secondary)] sm:text-xs">
                {formatTodayLabel()}
              </span>
            </div>
          ) : (
            <h1 className="truncate text-lg font-semibold tracking-tight text-[var(--text-primary)]">
              {TAB_TITLES[activeTab]}
            </h1>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          {isShopping && onOpenScanner && (
            <button
              type="button"
              onClick={onOpenScanner}
              aria-label="Otwórz skaner kodów i AI"
              className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-[var(--accent-border)] bg-[var(--accent-soft)] px-3 text-xs font-semibold text-[var(--accent)] transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring-focus)]"
            >
              <ScanLine className="h-4 w-4" strokeWidth={2.1} />
              <span>Skaner</span>
            </button>
          )}

          <button
            type="button"
            onClick={onOpenNotifications}
            aria-label={
              unreadCount > 0
                ? `Powiadomienia (${unreadCount} nieprzeczytane)`
                : 'Powiadomienia'
            }
            className="relative flex h-11 w-11 items-center justify-center rounded-xl border border-transparent text-[var(--text-secondary)] transition-colors hover:border-[var(--border-subtle)] hover:bg-[var(--bg-card)] hover:text-[var(--text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring-focus)]"
          >
            <Bell className="h-5 w-5" strokeWidth={1.9} />
            {unreadCount > 0 && (
              <span
                aria-hidden="true"
                className="absolute right-1.5 top-1.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-bold leading-none text-white shadow-sm shadow-rose-500/40 tabular-nums"
              >
                {unreadCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={onOpenSettings}
            aria-label="Ustawienia"
            className="flex h-11 w-11 items-center justify-center rounded-xl border border-transparent text-[var(--text-secondary)] transition-colors hover:border-[var(--border-subtle)] hover:bg-[var(--bg-card)] hover:text-[var(--text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring-focus)]"
          >
            <Settings className="h-5 w-5" strokeWidth={1.9} />
          </button>
        </div>
      </div>
    </header>
  );
}

import { Bell, Settings } from 'lucide-react';
import type { NavTabId } from '../../types/synclife';

interface TopHeaderProps {
  activeTab: NavTabId;
  userName: string;
  unreadCount: number;
  onOpenNotifications: () => void;
  onOpenSettings: () => void;
}

const TAB_TITLES: Record<NavTabId, string> = {
  today: 'Dziś',
  shopping: 'Zakupy',
  'home-pet': 'Dom i Kot',
  finance: 'Finanse',
  plan: 'Plan',
};

export function TopHeader({
  activeTab,
  userName,
  unreadCount,
  onOpenNotifications,
  onOpenSettings,
}: TopHeaderProps) {
  const isToday = activeTab === 'today';

  return (
    <header className="sticky top-0 z-30 h-14 border-b border-[var(--border-subtle)] bg-[var(--bg-glass)] backdrop-blur-xl safe-top">
      <div className="mx-auto flex h-full max-w-5xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
        <div className="min-w-0">
          {isToday ? (
            <div className="flex items-baseline gap-2.5">
              <h1 className="truncate text-lg font-semibold tracking-tight text-[var(--text-primary)]">
                Cześć, {userName}
              </h1>
              <span className="hidden text-xs text-[var(--text-secondary)] sm:inline whitespace-nowrap">
                Poniedziałek, 7 grudnia
              </span>
            </div>
          ) : (
            <h1 className="truncate text-lg font-semibold tracking-tight text-[var(--text-primary)]">
              {TAB_TITLES[activeTab]}
            </h1>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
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
                className="absolute right-2 top-2 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[var(--accent)] px-1 text-[10px] font-semibold leading-none text-[#0A0A0C] tabular-nums"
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

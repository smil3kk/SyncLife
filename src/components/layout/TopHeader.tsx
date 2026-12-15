import { useEffect, useState } from 'react';
import { Bell, Command, ScanLine, Settings, Sparkles } from 'lucide-react';
import type { NavTabId } from '../../types/synclife';
import { formatPolishCount, PL_NOUNS } from '../../utils/polishPlurals';

interface TopHeaderProps {
  activeTab: NavTabId;
  userName: string;
  unreadCount: number;
  onOpenNotifications: () => void;
  onOpenSettings: () => void;
  onOpenScanner?: () => void;
  onOpenCommandPalette?: () => void;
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
  onOpenCommandPalette,
}: TopHeaderProps) {
  const isToday = activeTab === 'today';
  const isShopping = activeTab === 'shopping';

  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  return (
    <header className="obsidian-glass sticky top-0 z-30 min-h-14 border-b safe-top">
      <div className="mx-auto flex min-h-14 max-w-5xl items-center justify-between gap-3 px-4 py-1.5 sm:px-6 lg:px-8">
        <div className="min-w-0">
          {isToday ? (
            <div className="flex flex-col sm:flex-row sm:items-baseline sm:gap-2.5">
              <h1 className="truncate text-base font-semibold tracking-tight text-[var(--text-primary)] sm:text-lg">
                {getTimeBasedGreeting(userName)}
              </h1>
              <span className="truncate text-[11px] font-medium text-[var(--text-muted)] tabular-nums sm:text-xs">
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
          {/* Live Firestore Sync Status Pill */}
          <div
            role="status"
            aria-live="polite"
            title={
              isOnline
                ? 'Połączono na żywo z Firestore — Zsynchronizowano'
                : 'Brak połączenia z internetem — Tryb offline'
            }
            aria-label={
              isOnline
                ? 'Status synchronizacji: Zsynchronizowano'
                : 'Status synchronizacji: Tryb offline'
            }
            className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-1 text-[11px] font-medium transition-colors sm:px-2.5 ${
              isOnline
                ? 'border-emerald-400/20 bg-emerald-500/[0.08] text-emerald-300/90'
                : 'border-amber-400/30 bg-amber-500/12 text-amber-200'
            }`}
          >
            <span className="relative flex h-2 w-2 shrink-0" aria-hidden="true">
              {isOnline && (
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-60 motion-reduce:animate-none" />
              )}
              <span
                className={`relative inline-flex h-2 w-2 rounded-full ${
                  isOnline ? 'bg-emerald-400' : 'bg-amber-400'
                }`}
              />
            </span>
            <span className={isOnline ? 'hidden sm:inline' : 'inline'}>
              {isOnline ? 'Zsynchronizowano' : 'Tryb offline'}
            </span>
          </div>

          {onOpenCommandPalette && (
            <button
              type="button"
              onClick={onOpenCommandPalette}
              aria-label="Otwórz pasek poleceń AI (Cmd+K)"
              className="hidden md:inline-flex min-h-[38px] items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)]/90 px-3 text-xs font-medium text-[var(--text-secondary)] transition-colors hover:border-[var(--accent-border)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring-focus)]"
            >
              <Sparkles className="h-3.5 w-3.5 text-[var(--accent)]" strokeWidth={1.75} />
              <span>Polecenie AI</span>
              <span className="inline-flex items-center gap-0.5 rounded-md border border-[var(--border-subtle)] bg-white/[0.04] px-1.5 py-0.5 font-mono text-[10px] text-[var(--text-muted)]">
                <Command className="h-2.5 w-2.5" strokeWidth={1.75} />K
              </span>
            </button>
          )}

          {isShopping && onOpenScanner && (
            <button
              type="button"
              onClick={onOpenScanner}
              aria-label="Otwórz skaner kodów i AI"
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[var(--accent-border)] bg-[var(--accent-soft)] px-3.5 text-xs font-semibold text-[var(--accent)] transition-colors hover:bg-[var(--accent-solid)] hover:text-[var(--accent-solid-text)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring-focus)]"
            >
              <ScanLine className="h-4 w-4" strokeWidth={1.75} />
              <span>Skaner</span>
            </button>
          )}

          <button
            type="button"
            onClick={onOpenNotifications}
            aria-label={
              unreadCount > 0
                ? `Powiadomienia (${formatPolishCount(unreadCount, PL_NOUNS.notification)})`
                : 'Powiadomienia'
            }
            className="relative flex h-11 w-11 items-center justify-center rounded-xl border border-transparent text-[var(--text-secondary)] transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring-focus)]"
          >
            <Bell className="h-5 w-5" strokeWidth={1.75} />
            {unreadCount > 0 && (
              <span
                aria-hidden="true"
                className="absolute right-1.5 top-1.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-semibold leading-none text-white tabular-nums"
              >
                {unreadCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={onOpenSettings}
            aria-label="Ustawienia"
            className="flex h-11 w-11 items-center justify-center rounded-xl border border-transparent text-[var(--text-secondary)] transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring-focus)]"
          >
            <Settings className="h-5 w-5" strokeWidth={1.75} />
          </button>
        </div>
      </div>
    </header>
  );
}

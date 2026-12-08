import { Cat, Settings } from 'lucide-react';
import { motion } from 'framer-motion';
import { NAV_ITEMS } from './BottomNav';
import type { NavTabId, UserProfile } from '../../types/synclife';

interface SidebarProps {
  activeTab: NavTabId;
  onSelectTab: (tab: NavTabId) => void;
  householdName: string;
  petName: string;
  partners: UserProfile[];
  demoMode?: boolean;
  onOpenSettings: () => void;
}

export function Sidebar({
  activeTab,
  onSelectTab,
  householdName,
  petName,
  partners,
  demoMode = false,
  onOpenSettings,
}: SidebarProps) {
  return (
    <aside className="hidden lg:fixed lg:inset-y-0 lg:left-0 lg:z-30 lg:flex lg:w-64 lg:flex-col lg:border-r lg:border-[var(--border-subtle)] lg:bg-[var(--bg-card)]/80 lg:backdrop-blur-xl">
      <div className="flex h-14 items-center gap-3 border-b border-[var(--border-subtle)] px-6">
        <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-[var(--accent-soft)] border border-[var(--accent-border)]">
          <span className="text-sm font-bold text-[var(--accent)]">S</span>
        </div>
        <span className="text-base font-semibold tracking-tight text-[var(--text-primary)] whitespace-nowrap">
          SyncLife
        </span>
      </div>

      <nav aria-label="Nawigacja boczna" className="flex-1 space-y-1 px-3 py-5">
        {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
          const isActive = activeTab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => onSelectTab(id)}
              aria-current={isActive ? 'page' : undefined}
              className={`relative flex w-full min-h-[44px] items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring-focus)] ${
                isActive
                  ? 'text-[var(--text-primary)]'
                  : 'text-[var(--text-secondary)] hover:bg-white/[0.04] hover:text-[var(--text-primary)]'
              }`}
            >
              {isActive && (
                <motion.span
                  layoutId="sidebar-active-pill"
                  transition={{ type: 'spring', stiffness: 460, damping: 36 }}
                  className="absolute inset-0 rounded-xl bg-[var(--accent-soft)] border border-[var(--accent-border)]"
                />
              )}
              <Icon
                className={`relative z-10 h-[18px] w-[18px] shrink-0 ${
                  isActive ? 'text-[var(--accent)]' : 'text-[var(--text-muted)]'
                }`}
                strokeWidth={isActive ? 2.2 : 1.8}
              />
              <span className="relative z-10 whitespace-nowrap">{label}</span>
            </button>
          );
        })}
      </nav>

      <div className="border-t border-[var(--border-subtle)] p-4 space-y-3">
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/70 p-3.5">
          <p className="text-xs font-medium text-[var(--text-primary)] truncate">
            {householdName}
          </p>
          <p className="mt-1 text-xs text-[var(--text-secondary)]">
            {partners.map((p) => p.firstName).join(' i ')} · {petName}
          </p>
          <div className="mt-3 flex items-center gap-2 text-xs text-[var(--text-muted)]">
            <Cat className="h-3.5 w-3.5 text-[var(--accent)]" />
            <span>
              {demoMode
                ? 'Tryb Demo (lokalny)'
                : `Firestore na żywo (${partners.length}/2)`}
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={onOpenSettings}
          className="flex w-full min-h-[44px] items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium text-[var(--text-secondary)] transition-colors hover:bg-white/[0.04] hover:text-[var(--text-primary)]"
        >
          <Settings className="h-4 w-4" />
          <span>Motyw i ustawienia</span>
        </button>
      </div>
    </aside>
  );
}

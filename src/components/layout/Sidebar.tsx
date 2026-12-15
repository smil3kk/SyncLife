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
    <aside className="obsidian-glass hidden md:fixed md:inset-y-0 md:left-0 md:z-30 md:flex md:w-64 md:flex-col md:border-r">
      <div className="flex h-14 items-center gap-3 border-b border-[var(--border-subtle)] px-5">
        <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--accent-border)] bg-[var(--accent-soft)]">
          <span className="text-sm font-bold text-[var(--accent)]">S</span>
        </div>
        <span className="text-[15px] font-semibold tracking-tight text-[var(--text-primary)] whitespace-nowrap">
          SyncLife
        </span>
      </div>

      <nav aria-label="Nawigacja boczna" className="flex-1 space-y-1 px-3 py-4">
        {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
          const isActive = activeTab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => onSelectTab(id)}
              aria-current={isActive ? 'page' : undefined}
              className={`relative flex w-full min-h-[42px] items-center gap-3 rounded-xl px-3.5 py-2 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring-focus)] ${
                isActive
                  ? 'text-[var(--text-primary)]'
                  : 'text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]'
              }`}
            >
              {isActive && (
                <motion.span
                  layoutId="sidebar-active-pill"
                  transition={{ type: 'spring', stiffness: 460, damping: 36 }}
                  className="absolute inset-0 rounded-xl border border-[var(--accent-border)] bg-[var(--accent-soft)] shadow-[inset_0_1px_0_0_rgba(255,255,255,0.06)]"
                />
              )}
              <Icon
                className={`relative z-10 h-5 w-5 shrink-0 ${
                  isActive ? 'text-[var(--accent)]' : 'text-[var(--text-muted)]'
                }`}
                strokeWidth={1.75}
              />
              <span className="relative z-10 whitespace-nowrap">{label}</span>
            </button>
          );
        })}
      </nav>

      <div className="border-t border-[var(--border-subtle)] p-4 space-y-2.5">
        <div className="obsidian-card rounded-2xl p-3.5">
          <p className="truncate text-xs font-semibold text-[var(--text-primary)]">
            {householdName}
          </p>
          <p className="mt-1 text-xs text-[var(--text-secondary)]">
            {partners.map((p) => p.firstName).join(' i ')} · {petName}
          </p>
          <div className="mt-3 flex items-center gap-2 text-xs text-[var(--text-muted)] tabular-nums">
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-white/[0.05] text-[var(--accent)]">
              <Cat className="h-3.5 w-3.5" strokeWidth={1.75} />
            </span>
            <span className="truncate">
              {demoMode
                ? 'Tryb Demo (lokalny)'
                : `Firestore na żywo (${partners.length}/2)`}
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={onOpenSettings}
          className="flex w-full min-h-[42px] items-center gap-2.5 rounded-xl border border-transparent px-3 py-2 text-xs font-medium text-[var(--text-secondary)] transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
        >
          <Settings className="h-4 w-4" strokeWidth={1.75} />
          <span>Motyw i ustawienia</span>
        </button>
      </div>
    </aside>
  );
}

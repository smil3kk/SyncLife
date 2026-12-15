import { Calendar, Home, PawPrint, ShoppingCart, Wallet } from 'lucide-react';
import { motion } from 'framer-motion';
import type { NavTabId } from '../../types/synclife';

interface BottomNavProps {
  activeTab: NavTabId;
  onSelectTab: (tab: NavTabId) => void;
}

export const NAV_ITEMS: { id: NavTabId; label: string; icon: typeof Home }[] = [
  { id: 'today', label: 'Dziś', icon: Home },
  { id: 'shopping', label: 'Zakupy', icon: ShoppingCart },
  { id: 'home-pet', label: 'Dom i Kot', icon: PawPrint },
  { id: 'finance', label: 'Finanse', icon: Wallet },
  { id: 'plan', label: 'Plan', icon: Calendar },
];

export function BottomNav({ activeTab, onSelectTab }: BottomNavProps) {
  return (
    <nav
      aria-label="Nawigacja główna"
      className="obsidian-nav-glass fixed bottom-0 left-0 right-0 z-40 border-t px-2 pt-1.5 pb-[calc(env(safe-area-inset-bottom)+0.5rem)] md:hidden"
    >
      <div className="mx-auto grid max-w-lg grid-cols-5 items-center gap-1">
        {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
          const isActive = activeTab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => onSelectTab(id)}
              aria-current={isActive ? 'page' : undefined}
              className="relative flex min-h-[48px] min-w-[44px] flex-col items-center justify-center gap-1 rounded-xl px-1 py-1.5 transition-colors active:scale-[0.96] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring-focus)]"
            >
              {isActive && (
                <motion.span
                  layoutId="bottom-nav-active-pill"
                  transition={{ type: 'spring', stiffness: 460, damping: 36 }}
                  className="absolute inset-x-1 inset-y-0.5 rounded-xl border border-[var(--accent-border)] bg-[var(--accent-soft)] shadow-[inset_0_1px_0_0_rgba(255,255,255,0.06)]"
                />
              )}
              <Icon
                className={`relative z-10 h-5 w-5 transition-colors ${
                  isActive ? 'text-[var(--accent)]' : 'text-[var(--text-muted)]'
                }`}
                strokeWidth={1.75}
              />
              <span
                className={`relative z-10 text-[11px] font-medium leading-none tracking-tight whitespace-nowrap ${
                  isActive ? 'text-[var(--text-primary)]' : 'text-[var(--text-muted)]'
                }`}
              >
                {label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}

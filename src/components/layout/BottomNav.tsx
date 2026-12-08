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
      className="fixed bottom-0 left-0 right-0 z-40 border-t border-[var(--border-subtle)] bg-[var(--bg-nav)] backdrop-blur-xl safe-bottom lg:hidden"
    >
      <div className="mx-auto grid h-16 max-w-lg grid-cols-5 items-center px-1">
        {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
          const isActive = activeTab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => onSelectTab(id)}
              aria-current={isActive ? 'page' : undefined}
              className="relative flex h-full min-h-[44px] flex-col items-center justify-center gap-1 rounded-xl transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring-focus)]"
            >
              {isActive && (
                <motion.span
                  layoutId="bottom-nav-indicator"
                  transition={{ type: 'spring', stiffness: 460, damping: 36 }}
                  className="absolute top-1.5 h-0.5 w-6 rounded-full bg-[var(--accent)]"
                />
              )}
              <Icon
                className={`h-[21px] w-[21px] transition-colors ${
                  isActive ? 'text-[var(--accent)]' : 'text-[var(--text-muted)]'
                }`}
                strokeWidth={isActive ? 2.2 : 1.8}
              />
              <span
                className={`text-[11px] font-medium leading-none tracking-tight whitespace-nowrap ${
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

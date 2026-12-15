import React from 'react';
import { Sparkles } from 'lucide-react';
import { motion } from 'framer-motion';
import { BottomNav } from './BottomNav';
import { Sidebar } from './Sidebar';
import { TopHeader } from './TopHeader';
import { OfflineBanner } from '../common/OfflineBanner';
import type { NavTabId, UserProfile } from '../../types/synclife';

interface AppShellProps {
  activeTab: NavTabId;
  onSelectTab: (tab: NavTabId) => void;
  currentUserName: string;
  householdName: string;
  petName: string;
  partners: UserProfile[];
  unreadNotifications: number;
  demoMode?: boolean;
  onOpenNotifications: () => void;
  onOpenSettings: () => void;
  onOpenScanner?: () => void;
  onOpenCommandPalette?: () => void;
  children: React.ReactNode;
}

export function AppShell({
  activeTab,
  onSelectTab,
  currentUserName,
  householdName,
  petName,
  partners,
  unreadNotifications,
  demoMode = false,
  onOpenNotifications,
  onOpenSettings,
  onOpenScanner,
  onOpenCommandPalette,
  children,
}: AppShellProps) {
  return (
    <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      <Sidebar
        activeTab={activeTab}
        onSelectTab={onSelectTab}
        householdName={householdName}
        petName={petName}
        partners={partners}
        demoMode={demoMode}
        onOpenSettings={onOpenSettings}
      />

      <div className="flex min-h-screen flex-col md:pl-64">
        <TopHeader
          activeTab={activeTab}
          userName={currentUserName}
          unreadCount={unreadNotifications}
          onOpenNotifications={onOpenNotifications}
          onOpenSettings={onOpenSettings}
          onOpenScanner={onOpenScanner}
          onOpenCommandPalette={onOpenCommandPalette}
        />

        <OfflineBanner />

        <main className="mx-auto w-full max-w-5xl flex-1 px-4 pb-[calc(8.5rem+env(safe-area-inset-bottom))] pt-5 sm:px-6 md:pb-12 lg:px-8 lg:pt-7">
          {children}
        </main>
      </div>

      {/* Prominent Thumb-Accessible Mobile AI Sparkles Command Trigger */}
      {onOpenCommandPalette && (
        <motion.button
          type="button"
          whileTap={{ scale: 0.94 }}
          onClick={onOpenCommandPalette}
          aria-label="Otwórz pasek poleceń AI"
          className="fixed bottom-[calc(5.75rem+env(safe-area-inset-bottom))] right-4 z-30 flex h-14 w-14 items-center justify-center rounded-2xl border border-white/15 bg-[var(--accent-solid)] text-[var(--accent-solid-text)] shadow-[0_12px_32px_rgba(0,0,0,0.58),inset_0_1px_0_0_rgba(255,255,255,0.2)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring-focus)] md:hidden"
        >
          <Sparkles className="h-5 w-5" strokeWidth={1.75} />
        </motion.button>
      )}

      <BottomNav activeTab={activeTab} onSelectTab={onSelectTab} />
    </div>
  );
}

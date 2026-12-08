import React from 'react';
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

      <div className="flex min-h-screen flex-col lg:pl-64">
        <TopHeader
          activeTab={activeTab}
          userName={currentUserName}
          unreadCount={unreadNotifications}
          onOpenNotifications={onOpenNotifications}
          onOpenSettings={onOpenSettings}
          onOpenScanner={onOpenScanner}
        />

        <OfflineBanner />

        <main className="mx-auto w-full max-w-5xl flex-1 px-4 pb-28 pt-5 sm:px-6 lg:px-8 lg:pb-12 lg:pt-7">
          {children}
        </main>
      </div>

      <BottomNav activeTab={activeTab} onSelectTab={onSelectTab} />
    </div>
  );
}

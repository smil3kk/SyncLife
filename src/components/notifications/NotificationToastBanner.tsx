import {
  Bell,
  MessageCircle,
  PawPrint,
  ShieldCheck,
  ShoppingBag,
  Wallet,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';
import type { AppNotification } from '../../types/synclife';
import {
  normalizeNotificationKind,
  type CanonicalNotificationKind,
} from '../../utils/notificationHelpers';

interface NotificationToastBannerProps {
  notification: AppNotification | null;
  onDismiss: () => void;
  onOpenDrawer: () => void;
}

const TOAST_ICON: Record<CanonicalNotificationKind, typeof Bell> = {
  shopping_summary: ShoppingBag,
  pet_care: PawPrint,
  away_mode: ShieldCheck,
  expense_added: Wallet,
  quick_ping: MessageCircle,
};

export function NotificationToastBanner({
  notification,
  onDismiss,
  onOpenDrawer,
}: NotificationToastBannerProps) {
  const kind = notification
    ? normalizeNotificationKind(notification.type)
    : 'quick_ping';
  const Icon = TOAST_ICON[kind];

  return (
    <AnimatePresence>
      {notification && (
        <motion.div
          role="status"
          aria-live="polite"
          initial={{ opacity: 0, y: -28, scale: 0.96 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: -24, scale: 0.96 }}
          transition={{ type: 'spring', stiffness: 460, damping: 34 }}
          className="fixed left-1/2 top-4 z-[60] w-[calc(100%-1.5rem)] max-w-md -translate-x-1/2 rounded-2xl border border-[var(--accent-border)] bg-[var(--bg-card)]/95 p-3.5 shadow-2xl backdrop-blur-md"
        >
          <div className="flex items-start gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--accent-soft)] text-[var(--accent)]">
              <Icon className="h-4 w-4" />
            </div>

            <button
              type="button"
              onClick={() => {
                onDismiss();
                onOpenDrawer();
              }}
              className="min-w-0 flex-1 text-left"
            >
              <p className="truncate text-xs font-semibold text-[var(--text-primary)]">
                {notification.title}
              </p>
              <p className="mt-0.5 line-clamp-2 text-xs text-[var(--text-secondary)]">
                {notification.body}
              </p>
              <span className="mt-1 inline-block text-[11px] font-semibold text-[var(--accent)]">
                Dotknij, aby otworzyć →
              </span>
            </button>

            <button
              type="button"
              onClick={onDismiss}
              aria-label="Zamknij powiadomienie"
              className="rounded-lg p-1 text-[var(--text-muted)] hover:bg-white/[0.06] hover:text-[var(--text-primary)]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

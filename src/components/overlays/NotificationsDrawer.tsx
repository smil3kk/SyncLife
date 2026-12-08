import { useEffect } from 'react';
import { Bell, CheckCheck, ShoppingBag, Cat, Send, Wallet, X } from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';
import type { AppNotification } from '../../types/synclife';

interface NotificationsDrawerProps {
  open: boolean;
  onClose: () => void;
  notifications: AppNotification[];
  onMarkAllRead: () => void;
  onMarkRead: (id: string) => void;
}

const ICON_BY_TYPE: Record<AppNotification['type'], typeof Bell> = {
  shopping_report: ShoppingBag,
  pet: Cat,
  signal: Send,
  finance: Wallet,
};

export function NotificationsDrawer({
  open,
  onClose,
  notifications,
  onMarkAllRead,
  onMarkRead,
}: NotificationsDrawerProps) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const unreadCount = notifications.filter((n) => !n.read).length;

  return (
    <AnimatePresence>
      {open && (
        <div
          className="fixed inset-0 z-50 flex justify-end"
          role="dialog"
          aria-modal="true"
          aria-labelledby="notifications-drawer-title"
        >
          {/* Backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            onClick={onClose}
            className="fixed inset-0 bg-black/65 backdrop-blur-sm"
          />

          {/* Slide-over panel */}
          <motion.aside
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ type: 'spring', stiffness: 420, damping: 38 }}
            className="relative z-10 flex h-full w-full max-w-md flex-col border-l border-[var(--border-subtle)] bg-[var(--bg-card)] shadow-2xl"
          >
            <div className="flex items-center justify-between gap-3 border-b border-[var(--border-subtle)] px-5 py-4 safe-top">
              <div>
                <h2
                  id="notifications-drawer-title"
                  className="text-base font-semibold text-[var(--text-primary)]"
                >
                  Powiadomienia
                </h2>
                <p className="text-xs text-[var(--text-secondary)]">
                  {unreadCount > 0
                    ? `Nieprzeczytane: ${unreadCount}`
                    : 'Wszystkie powiadomienia przeczytane'}
                </p>
              </div>

              <div className="flex items-center gap-1.5">
                {unreadCount > 0 && (
                  <button
                    type="button"
                    onClick={onMarkAllRead}
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-medium text-[var(--accent)] hover:bg-[var(--accent-soft)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring-focus)]"
                  >
                    <CheckCheck className="h-4 w-4" />
                    <span>Przeczytaj</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Zamknij powiadomienia"
                  className="flex h-11 w-11 items-center justify-center rounded-xl text-[var(--text-secondary)] hover:bg-white/[0.05] hover:text-[var(--text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring-focus)]"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-3">
              {notifications.length === 0 ? (
                <div className="py-16 text-center">
                  <Bell className="mx-auto h-8 w-8 text-[var(--text-muted)]" />
                  <p className="mt-3 text-sm font-medium text-[var(--text-primary)]">
                    Brak powiadomień
                  </p>
                </div>
              ) : (
                notifications.map((notif) => {
                  const Icon = ICON_BY_TYPE[notif.type];
                  return (
                    <button
                      key={notif.id}
                      type="button"
                      onClick={() => onMarkRead(notif.id)}
                      className={`block w-full rounded-2xl border p-4 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring-focus)] ${
                        notif.read
                          ? 'border-[var(--border-subtle)] bg-[var(--bg-canvas)]/60 opacity-75'
                          : 'border-[var(--accent-border)] bg-[var(--bg-elevated)]/80'
                      }`}
                    >
                      <div className="flex items-start gap-3">
                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--accent-soft)] text-[var(--accent)]">
                          <Icon className="h-4 w-4" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-baseline justify-between gap-2">
                            <p className="text-sm font-semibold text-[var(--text-primary)]">
                              {notif.title}
                            </p>
                            <span className="shrink-0 text-[11px] text-[var(--text-muted)]">
                              {notif.createdAt}
                            </span>
                          </div>
                          <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">
                            {notif.body}
                          </p>

                          {notif.missingItems && notif.missingItems.length > 0 && (
                            <ul className="mt-2.5 space-y-1 rounded-xl bg-[var(--bg-canvas)]/80 px-3 py-2 text-xs text-[var(--text-primary)]">
                              {notif.missingItems.map((missing) => (
                                <li key={missing} className="flex items-center gap-2">
                                  <span className="text-[var(--accent)]">•</span>
                                  <span>{missing}</span>
                                </li>
                              ))}
                            </ul>
                          )}
                        </div>
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </motion.aside>
        </div>
      )}
    </AnimatePresence>
  );
}

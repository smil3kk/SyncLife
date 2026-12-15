import { useEffect, useState } from 'react';
import {
  ArrowRight,
  Bell,
  Check,
  CheckCheck,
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
  extractPlnAmountFromNotification,
  isNotificationUnreadForUser,
  normalizeNotificationKind,
  QUICK_PING_REPLIES,
  type CanonicalNotificationKind,
} from '../../utils/notificationHelpers';

export interface NotificationsDrawerProps {
  open: boolean;
  onClose: () => void;
  notifications: AppNotification[];
  currentUserId: string;
  onMarkAllRead: () => void;
  onMarkRead: (id: string) => void;
  onClaimMissingItems: (notification: AppNotification) => void | Promise<unknown>;
  onQuickReplyPing?: (
    notification: AppNotification,
    replyText: string
  ) => void | Promise<void>;
  onNavigateFinance?: () => void;
}

const BADGE_STYLE_BY_KIND: Record<
  CanonicalNotificationKind,
  { icon: typeof Bell; container: string; label: string }
> = {
  shopping_summary: {
    icon: ShoppingBag,
    container: 'bg-sky-500/15 text-sky-300 border border-sky-400/30',
    label: 'Raport zakupów',
  },
  pet_care: {
    icon: PawPrint,
    container: 'bg-amber-500/15 text-amber-300 border border-amber-400/30',
    label: 'Strefa Kota',
  },
  away_mode: {
    icon: ShieldCheck,
    container: 'bg-emerald-500/15 text-emerald-300 border border-emerald-400/35',
    label: 'Tryb Wyjazd',
  },
  expense_added: {
    icon: Wallet,
    container: 'bg-indigo-500/15 text-indigo-300 border border-indigo-400/30',
    label: 'Finanse',
  },
  quick_ping: {
    icon: MessageCircle,
    container: 'bg-[var(--accent-soft)] text-[var(--accent)] border border-[var(--accent-border)]',
    label: 'Szybki sygnał',
  },
};

export function NotificationsDrawer({
  open,
  onClose,
  notifications,
  currentUserId,
  onMarkAllRead,
  onMarkRead,
  onClaimMissingItems,
  onQuickReplyPing,
  onNavigateFinance,
}: NotificationsDrawerProps) {
  const [repliedIds, setRepliedIds] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const unreadCount = notifications.filter((n) =>
    isNotificationUnreadForUser(n, currentUserId)
  ).length;

  const handleReplyTap = async (notif: AppNotification, reply: string) => {
    if (!onQuickReplyPing) return;
    setRepliedIds((prev) => ({ ...prev, [notif.id]: reply }));
    await onQuickReplyPing(notif, reply);
  };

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
            className="obsidian-modal relative z-10 flex h-full w-full max-w-md flex-col border-l border-y-0 border-r-0"
          >
            {/* Header */}
            <div className="border-b border-[var(--border-subtle)] px-5 py-4 safe-top space-y-2.5">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <h2
                      id="notifications-drawer-title"
                      className="text-base font-semibold tracking-tight text-[var(--text-primary)]"
                    >
                      Centrum Powiadomień
                    </h2>
                    {unreadCount > 0 && (
                      <span className="inline-flex h-5 min-w-[20px] items-center justify-center rounded-full bg-rose-500 px-1.5 font-mono text-[11px] font-semibold text-white tabular-nums">
                        {unreadCount}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-[var(--text-secondary)] tabular-nums">
                    {unreadCount > 0
                      ? `Masz ${unreadCount} ${
                          unreadCount === 1
                            ? 'nowe powiadomienie'
                            : unreadCount <= 4
                              ? 'nowe powiadomienia'
                              : 'nowych powiadomień'
                        }`
                      : 'Wszystkie powiadomienia przeczytane'}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Zamknij powiadomienia"
                  className="flex h-10 w-10 items-center justify-center rounded-xl text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring-focus)]"
                >
                  <X className="h-5 w-5" strokeWidth={1.75} />
                </button>
              </div>

              {unreadCount > 0 && (
                <button
                  type="button"
                  onClick={onMarkAllRead}
                  className="inline-flex min-h-[36px] w-full items-center justify-center gap-1.5 rounded-xl border border-[var(--accent-border)] bg-[var(--accent-soft)] px-3 py-1.5 text-xs font-semibold text-[var(--accent)] transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring-focus)]"
                >
                  <CheckCheck className="h-4 w-4" strokeWidth={1.75} />
                  <span>Oznacz wszystkie jako przeczytane</span>
                </button>
              )}
            </div>

            {/* Notification feed */}
            <div className="flex-1 overflow-y-auto p-4 space-y-3">
              {notifications.length === 0 ? (
                <div className="py-16 text-center">
                  <div className="obsidian-icon-box mx-auto flex h-12 w-12 items-center justify-center rounded-2xl text-[var(--text-muted)]">
                    <Bell className="h-5 w-5" strokeWidth={1.75} />
                  </div>
                  <p className="mt-3 text-sm font-medium text-[var(--text-primary)]">
                    Brak powiadomień
                  </p>
                  <p className="mt-1 text-xs text-[var(--text-secondary)]">
                    Tutaj pojawią się konkretne alerty: raporty z zakupów, opieka nad kotem, wydatki, tryb wyjazd i szybkie pingi od partnera.
                  </p>
                </div>
              ) : (
                notifications.map((notif) => {
                  const kind = normalizeNotificationKind(notif.type);
                  const style = BADGE_STYLE_BY_KIND[kind];
                  const Icon = style.icon;
                  const unreadForMe = isNotificationUnreadForUser(
                    notif,
                    currentUserId
                  );
                  const sentByMe = notif.senderUid === currentUserId;
                  const plnAmount =
                    kind === 'expense_added'
                      ? extractPlnAmountFromNotification(notif)
                      : null;
                  const hasMissingAction =
                    kind === 'shopping_summary' &&
                    notif.missingItems &&
                    notif.missingItems.length > 0 &&
                    !notif.read;
                  const repliedText = repliedIds[notif.id];

                  return (
                    <article
                      key={notif.id}
                      className={`rounded-2xl border p-4 text-left transition-colors ${
                        kind === 'away_mode' && unreadForMe
                          ? 'border-emerald-500/35 bg-emerald-500/10'
                          : unreadForMe
                            ? 'border-[var(--border-strong)] bg-[var(--bg-elevated)]'
                            : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] opacity-80'
                      }`}
                    >
                      <div className="flex items-start gap-3">
                        <div
                          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${style.container}`}
                        >
                          <Icon className="h-4 w-4" strokeWidth={1.75} />
                        </div>

                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-1.5 min-w-0">
                              {unreadForMe && (
                                <span
                                  aria-label="Nieprzeczytane"
                                  className="h-2 w-2 shrink-0 rounded-full bg-rose-500"
                                />
                              )}
                              <p className="truncate text-sm font-semibold text-[var(--text-primary)]">
                                {notif.title}
                              </p>
                            </div>
                            <span className="shrink-0 text-[11px] text-[var(--text-muted)] tabular-nums">
                              {notif.createdAt}
                            </span>
                          </div>

                          <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-[var(--text-muted)] tabular-nums">
                            <span>
                              {sentByMe
                                ? `Wysłano do: ${notif.recipientName ?? 'Partner'}`
                                : `Od: ${notif.senderName}`}
                            </span>
                            {kind === 'shopping_summary' &&
                              typeof notif.boughtCount === 'number' &&
                              notif.boughtCount > 0 && (
                                <span className="rounded-full bg-emerald-500/15 px-1.5 py-0.5 font-semibold text-emerald-300 tabular-nums">
                                  Kupiono: {notif.boughtCount}
                                </span>
                              )}
                            {plnAmount && (
                              <span className="rounded-full bg-indigo-500/20 px-1.5 py-0.5 font-mono font-semibold text-indigo-200 tabular-nums">
                                {plnAmount}
                              </span>
                            )}
                            {notif.syncedToPulseForgeCount &&
                              notif.syncedToPulseForgeCount > 0 && (
                                <span className="rounded-full bg-[var(--bg-card)] px-1.5 py-0.5 text-[10px] tabular-nums">
                                  +{notif.syncedToPulseForgeCount} w PulseForge
                                </span>
                              )}
                          </div>

                          {/* Body — chat-bubble style for quick_ping */}
                          {kind === 'quick_ping' ? (
                            <div className="mt-2 rounded-2xl rounded-tl-md border border-[var(--accent-border)]/60 bg-[var(--accent-soft)] px-3 py-2 text-xs leading-relaxed text-[var(--text-primary)]">
                              {notif.body}
                            </div>
                          ) : (
                            <p className="mt-1.5 text-xs leading-relaxed text-[var(--text-secondary)]">
                              {notif.body}
                            </p>
                          )}

                          {/* Shopping summary: highlighted missingItems list */}
                          {kind === 'shopping_summary' &&
                            notif.missingItems &&
                            notif.missingItems.length > 0 && (
                              <ul className="mt-2.5 space-y-1 rounded-xl border border-amber-400/25 bg-amber-500/10 px-3 py-2 text-xs text-amber-100">
                                {notif.missingItems.map((missing, index) => (
                                  <li
                                    key={`${missing}-${index}`}
                                    className="flex items-center gap-2"
                                  >
                                    <span className="text-amber-300">•</span>
                                    <span>{missing}</span>
                                  </li>
                                ))}
                              </ul>
                            )}

                          {/* Contextual inline actions per notification type */}
                          {hasMissingAction && (
                            <div className="mt-3 flex flex-wrap gap-2">
                              <button
                                type="button"
                                onClick={() => void onClaimMissingItems(notif)}
                                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl bg-[var(--accent-solid)] px-3 py-1.5 text-xs font-semibold text-[var(--accent-solid-text)] transition-opacity hover:opacity-90"
                              >
                                <ShoppingBag className="h-3.5 w-3.5" />
                                <span>Ja dokupię po drodze</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => onMarkRead(notif.id)}
                                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/70 px-3 py-1.5 text-xs font-medium text-[var(--text-primary)] hover:border-[var(--border-strong)]"
                              >
                                <Check className="h-3.5 w-3.5 text-[var(--accent)]" />
                                <span>Zostaw na liście</span>
                              </button>
                            </div>
                          )}

                          {/* Quick Ping 1-tap replies */}
                          {kind === 'quick_ping' && !sentByMe && onQuickReplyPing && (
                            <div className="mt-3 flex flex-wrap items-center gap-1.5">
                              {repliedText ? (
                                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-300">
                                  <Check className="h-3.5 w-3.5" />
                                  Odpowiedziano: „{repliedText}”
                                </span>
                              ) : (
                                QUICK_PING_REPLIES.map((reply) => (
                                  <button
                                    key={reply}
                                    type="button"
                                    onClick={() => void handleReplyTap(notif, reply)}
                                    className="min-h-[32px] rounded-xl border border-[var(--border-strong)] bg-[var(--bg-card)] px-3 text-xs font-semibold text-[var(--text-primary)] transition-colors hover:border-[var(--accent)] hover:text-[var(--accent)]"
                                  >
                                    {reply}
                                  </button>
                                ))
                              )}
                            </div>
                          )}

                          {/* Expense added -> Quick link to Finanse */}
                          {kind === 'expense_added' && onNavigateFinance && (
                            <div className="mt-3 flex flex-wrap items-center gap-2">
                              <button
                                type="button"
                                onClick={() => {
                                  if (unreadForMe) onMarkRead(notif.id);
                                  onClose();
                                  onNavigateFinance();
                                }}
                                className="inline-flex min-h-[34px] items-center gap-1.5 rounded-xl border border-indigo-400/35 bg-indigo-500/15 px-3 text-xs font-semibold text-indigo-200 hover:bg-indigo-500/25"
                              >
                                <span>Przejdź do Finansów</span>
                                <ArrowRight className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          )}

                          {/* Default Mark as Read button when no specialized action handled it */}
                          {!hasMissingAction && unreadForMe && (
                            <div className="mt-2.5">
                              <button
                                type="button"
                                onClick={() => onMarkRead(notif.id)}
                                className="inline-flex min-h-[32px] items-center gap-1.5 rounded-lg px-2 py-1 text-xs font-medium text-[var(--accent)] hover:bg-[var(--accent-soft)]"
                              >
                                <Check className="h-3.5 w-3.5" />
                                <span>Oznacz jako przeczytane</span>
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    </article>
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

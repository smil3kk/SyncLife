import type { AppNotification } from '../types/synclife';

export type CanonicalNotificationKind =
  | 'shopping_summary'
  | 'pet_care'
  | 'away_mode'
  | 'expense_added'
  | 'quick_ping';

export const QUICK_PING_REPLIES = ['OK!', 'Już lecę!', 'Dzięki!'] as const;

export function normalizeNotificationKind(
  type: AppNotification['type'] | string
): CanonicalNotificationKind {
  switch (type) {
    case 'shopping_summary':
    case 'shopping_report':
      return 'shopping_summary';
    case 'pet_care':
    case 'pet':
      return 'pet_care';
    case 'away_mode':
      return 'away_mode';
    case 'expense_added':
    case 'finance':
      return 'expense_added';
    case 'quick_ping':
    case 'signal':
    default:
      return 'quick_ping';
  }
}

export function isNotificationUnreadForUser(
  notif: AppNotification,
  currentUserId: string
): boolean {
  if (notif.read) return false;
  if (notif.recipientUid) return notif.recipientUid === currentUserId;
  return notif.senderUid !== currentUserId;
}

/**
 * Extracts a PLN amount from an expense notification title or body (e.g. "65,50 zł" or "120 zł").
 */
export function extractPlnAmountFromNotification(
  notif: AppNotification
): string | null {
  const combined = `${notif.title} ${notif.body}`;
  const match = combined.match(/(\d+(?:[.,]\d{1,2})?)\s*zł/i);
  if (!match) return null;
  return `${match[1].replace('.', ',')} zł`;
}

/**
 * Finds the newest brand-new unread notification that wasn't present in `seenIds`.
 */
export function findNewlyArrivedUnreadNotification(
  notifications: AppNotification[],
  seenIds: Set<string>,
  currentUserId: string
): AppNotification | null {
  for (const notif of notifications) {
    if (seenIds.has(notif.id)) continue;
    if (isNotificationUnreadForUser(notif, currentUserId)) {
      return notif;
    }
  }
  return null;
}

import { formatDate } from '../common/dates.js';
import type { ItemCategory } from '../generated/prisma/enums.js';
import type { PushMessage } from '../push/push.service.js';
import { CATEGORY_WORD, reminderTitle } from './reminder-email.js';

/** Short, as phones cut long notifications off. */
export function buildReminderPush(
  id: string,
  item: { id: string; name: string; category: ItemCategory },
  warrantyEnd: string,
  daysLeft: number,
): PushMessage {
  return {
    id,
    title: reminderTitle(CATEGORY_WORD[item.category] ?? item.name, daysLeft),
    body: `${item.name} ${daysLeft === 0 ? 'ends today' : `ends ${formatDate(warrantyEnd)}`}. Tap to see the bill.`,
    path: `/dashboard/items/${item.id}`,
  };
}

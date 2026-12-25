import type { Category } from '@/components/ui';

export interface SentReminder {
  id: string;
  itemId: string;
  itemName: string;
  category: Category;
  daysBefore: number;
  sentOn: string;
  isRead: boolean;
}

export interface UpcomingReminder {
  itemId: string;
  itemName: string;
  category: Category;
  daysBefore: number;
  comesOn: string;
}

export interface Reminders {
  unread: number;
  /** The newest first. */
  sent: SentReminder[];
  /** The next one first. */
  upcoming: UpcomingReminder[];
}

export interface ReminderSettings {
  remindByEmail: boolean;
  reminderDays: number[];
}

export const REMINDER_DAYS = [30, 7, 1];

export const dayLabel = (days: number) => `${days} ${days === 1 ? 'day' : 'days'}`;

/** [30, 7, 1] to "30, 7 and 1 day before". */
export function describeDays(days: number[]): string {
  if (days.length === 0) return 'No reminders';
  const list = new Intl.ListFormat('en-GB').format(days.map(String));
  return `${list} ${days.at(-1) === 1 ? 'day' : 'days'} before`;
}

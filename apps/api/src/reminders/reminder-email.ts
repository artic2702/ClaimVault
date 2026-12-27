import { formatDate } from '../common/dates.js';
import { buildEmail } from '../email/email-layout.js';
import type { Email } from '../email/email.service.js';
import { ItemCategory } from '../generated/prisma/enums.js';

export interface ReminderEmailInput {
  to: string;
  userName: string;
  reminderDays: number[];
  daysLeft: number;
  item: {
    name: string;
    brand: string | null;
    category: ItemCategory;
    purchaseDate: string;
    shopName: string | null;
    warrantyEnd: string;
    claimPhone?: string | null;
  };
  itemUrl: string;
  settingsUrl: string;
}

/** Kitchen and other items have no word that fits, so their name is used. */
export const CATEGORY_WORD: Partial<Record<ItemCategory, string>> = {
  PHONE: 'phone',
  LAPTOP: 'laptop',
  AC: 'AC',
  FRIDGE: 'fridge',
  TV: 'TV',
  WASHER: 'washing machine',
};

export function reminderTitle(product: string, daysLeft: number): string {
  return daysLeft === 0
    ? `Your ${product} warranty ends today`
    : `${daysLeft} ${daysLeft === 1 ? 'day' : 'days'} left on your ${product} warranty`;
}

function listDays(days: number[]): string {
  const list = new Intl.ListFormat('en-GB').format(days.map(String));
  return `${list} ${days.at(-1) === 1 ? 'day' : 'days'}`;
}

export function buildReminderEmail({
  item,
  daysLeft,
  ...input
}: ReminderEmailInput): Email {
  const word = CATEGORY_WORD[item.category];
  const product = (
    word ? [item.brand, word].filter(Boolean).join(' ') : item.name
  ).replace(/\s+/g, ' ');
  const end = formatDate(item.warrantyEnd);
  const title = reminderTitle(product, daysLeft);
  const message =
    `Hello ${input.userName.split(' ')[0]}, the warranty on your ${item.name} ` +
    (daysLeft === 0
      ? `ends today, ${end}. If something isn’t working well, get it checked today.`
      : `ends on ${end}. If something isn’t working well, get it checked before then.`);
  const rows = [
    ['Bought on', formatDate(item.purchaseDate)],
    ['Shop', item.shopName],
    ['Claim number', item.claimPhone],
  ].filter((row): row is [string, string] => Boolean(row[1]));

  return buildEmail({
    to: input.to,
    title,
    message,
    rows,
    button: { label: 'See bill and warranty', url: input.itemUrl },
    footer: {
      text: `You asked for reminders ${listDays(input.reminderDays)} before a warranty ends.`,
      link: { label: 'Change reminders', url: input.settingsUrl },
    },
  });
}

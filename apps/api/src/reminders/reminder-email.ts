import { formatDate } from '../common/dates.js';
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

const ESCAPES: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

/** Names are typed by people, also by others in a family vault. */
function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (char) => ESCAPES[char]);
}

function listDays(days: number[]): string {
  const list = new Intl.ListFormat('en-GB').format(days.map(String));
  return `${list} ${days.at(-1) === 1 ? 'day' : 'days'}`;
}

const INK = '#1c1917';
const MUTED = '#57534d';
const LINE = '1px solid #e7e5e4';

/** One column of tables with inline styles, which Gmail and Outlook need. */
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
  const why = `You asked for reminders ${listDays(input.reminderDays)} before a warranty ends.`;

  const html = `<!doctype html>
<html lang="en">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${escapeHtml(title)}</title></head>
<body style="margin:0;background:#f5f5f4">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f5f5f4;font-family:Geist,Arial,Helvetica,sans-serif"><tr><td align="center" style="padding:32px 16px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#ffffff;border-radius:16px;text-align:left">
<tr><td style="padding:28px 28px 0;font-size:20px;line-height:28px;font-weight:500;color:${INK}">ClaimVault</td></tr>
<tr><td style="padding:24px 28px 0;font-size:28px;line-height:34px;font-weight:500;letter-spacing:-0.03em;color:${INK}">${escapeHtml(title)}</td></tr>
<tr><td style="padding:12px 28px 0;font-size:16px;line-height:24px;color:${INK}">${escapeHtml(message)}</td></tr>
<tr><td style="padding:20px 28px 0"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="font-size:16px;line-height:24px;color:${INK};border-top:${LINE}">
${rows
  .map(
    ([label, value]) =>
      `<tr><td style="padding:10px 0;color:${MUTED};border-bottom:${LINE}">${label}</td><td align="right" style="padding:10px 0;border-bottom:${LINE}">${escapeHtml(value)}</td></tr>`,
  )
  .join('\n')}
</table></td></tr>
<tr><td style="padding:24px 28px 28px"><a href="${escapeHtml(input.itemUrl)}" style="display:block;padding:14px 20px;border-radius:999px;background:#155dfc;color:#ffffff;font-size:16px;line-height:20px;font-weight:500;text-align:center;text-decoration:none">See bill and warranty</a></td></tr>
</table>
<p style="margin:20px 0 0;max-width:460px;font-size:14px;line-height:20px;color:${MUTED}">${why} <a href="${escapeHtml(input.settingsUrl)}" style="color:${MUTED}">Change reminders</a></p>
</td></tr></table>
</body>
</html>`;

  const text = [
    title,
    message,
    rows.map(([label, value]) => `${label}: ${value}`).join('\n'),
    `See bill and warranty: ${input.itemUrl}`,
    `${why} Change reminders: ${input.settingsUrl}`,
  ].join('\n\n');

  return { to: input.to, subject: title, html, text };
}

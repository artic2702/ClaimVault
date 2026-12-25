import { ItemCategory } from '../generated/prisma/enums.js';
import { nextScanDay } from './reminder-days.js';
import {
  buildReminderEmail,
  type ReminderEmailInput,
} from './reminder-email.js';

const input = (
  item: Partial<ReminderEmailInput['item']> = {},
  rest: Partial<ReminderEmailInput> = {},
): ReminderEmailInput => ({
  to: 'priya@example.com',
  userName: 'Priya Nair',
  reminderDays: [30, 7, 1],
  daysLeft: 7,
  itemUrl: 'http://localhost:3000/dashboard/items/1',
  settingsUrl: 'http://localhost:3000/dashboard/alerts/settings',
  ...rest,
  item: {
    name: 'Voltas 1.5 ton split AC',
    brand: 'Voltas',
    category: ItemCategory.AC,
    purchaseDate: '2026-01-06',
    shopName: 'Vijay Sales, Andheri',
    warrantyEnd: '2027-01-05',
    claimPhone: '1800 555 0100',
    ...item,
  },
});

describe('buildReminderEmail', () => {
  it('matches the design', () => {
    const { subject, text, html } = buildReminderEmail(input());
    expect(subject).toBe('7 days left on your Voltas AC warranty');
    expect(text).toContain(
      'Hello Priya, the warranty on your Voltas 1.5 ton split AC ends on 05 Jan 2027.',
    );
    expect(text).toContain('Bought on: 06 Jan 2026');
    expect(text).toContain('reminders 30, 7 and 1 day before');
    expect(html).toContain('1800 555 0100');
  });

  it.each([
    [1, '1 day left on your Voltas AC warranty'],
    [0, 'Your Voltas AC warranty ends today'],
  ])('says it well with %i days left', (daysLeft, subject) => {
    expect(buildReminderEmail(input({}, { daysLeft })).subject).toBe(subject);
  });

  it('uses the name when the category has no word, and copes without a brand', () => {
    const subject = (item: Partial<ReminderEmailInput['item']>) =>
      buildReminderEmail(input(item)).subject;
    expect(
      subject({ category: ItemCategory.OTHER, name: 'Office\nchair' }),
    ).toBe('7 days left on your Office chair warranty');
    expect(subject({ brand: null })).toBe('7 days left on your AC warranty');
  });

  it('leaves out rows it has no value for', () => {
    const { text } = buildReminderEmail(
      input({ shopName: null, claimPhone: undefined }),
    );
    expect(text).not.toContain('Shop:');
    expect(text).not.toContain('Claim number:');
  });

  it('never puts typed text into the page as HTML', () => {
    const { html } = buildReminderEmail(
      input({
        name: '<img src=x onerror=alert(1)>',
        shopName: '"A" & <b>B</b>',
      }),
    );
    expect(html).not.toContain('<img');
    expect(html).not.toContain('<b>B');
    expect(html).toContain('&quot;A&quot; &amp; &lt;b&gt;B&lt;/b&gt;');
  });

  it.each([
    [[30], '30 days before'],
    [[7, 1], '7 and 1 day before'],
  ])('lists the chosen days %j', (reminderDays, words) => {
    expect(buildReminderEmail(input({}, { reminderDays })).text).toContain(
      words,
    );
  });
});

describe('nextScanDay', () => {
  it('is today before 9:00 in India and tomorrow from then on', () => {
    expect(nextScanDay(new Date('2026-12-25T03:29:59Z'))).toBe('2026-12-25');
    expect(nextScanDay(new Date('2026-12-25T03:30:00Z'))).toBe('2026-12-26');
  });
});

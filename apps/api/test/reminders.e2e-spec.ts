import { getQueueToken } from '@nestjs/bullmq';
import type { Queue } from 'bullmq';
import request from 'supertest';
import {
  addDays,
  toDbDate,
  todayInIndia,
  toIsoDate,
} from '../src/common/dates.js';
import { EmailRefusedError } from '../src/email/email.service.js';
import { VaultRole } from '../src/generated/prisma/enums.js';
import {
  REMINDER_QUEUE,
  ReminderSenderService,
} from '../src/reminders/reminder-sender.service.js';
import { nextScanDay } from '../src/reminders/reminder-days.js';
import type { Reminders } from '../src/reminders/reminders.service.js';
import { createTestApp, type TestContext, type TestUser } from './test-app.js';

type Method = 'get' | 'post' | 'put' | 'patch' | 'delete';

const UNKNOWN_ID = '11111111-1111-4111-8111-111111111111';
const shift = (date: string, days: number) =>
  toIsoDate(addDays(toDbDate(date), days));
const day = (offset: number) => shift(todayInIndia(), offset);

describe('Reminders (e2e)', () => {
  let ctx: TestContext;
  let queue: Queue;
  let sender: ReminderSenderService;
  let priya: TestUser;
  let rahul: TestUser;

  /** Waits until the worker has nothing left to do right now. */
  const settle = () =>
    vi.waitFor(
      async () => {
        const { waiting, active } = await queue.getJobCounts(
          'waiting',
          'active',
        );
        expect(waiting + active).toBe(0);
      },
      { timeout: 5000, interval: 20 },
    );
  const scan = async (today?: string) => {
    await sender.scan(today);
    await settle();
  };

  beforeAll(async () => {
    ctx = await createTestApp();
    queue = ctx.app.get<Queue>(getQueueToken(REMINDER_QUEUE));
    sender = ctx.app.get(ReminderSenderService);
    // The app plans its daily scan in the background when it starts.
    await vi.waitFor(async () =>
      expect(await queue.getJobSchedulersCount()).toBe(1),
    );
    await settle();
  });
  beforeEach(async () => {
    for (const job of await queue.getDelayed()) {
      if (job.name === 'email') await job.remove();
    }
    await ctx.reset();
    priya = await ctx.createUser('Priya');
    rahul = await ctx.createUser('Rahul');
  });
  afterAll(async () => {
    await queue?.obliterate({ force: true });
    await ctx?.app.close();
  });

  const call = (user: TestUser, method: Method, path: string, body?: object) =>
    request(ctx.app.getHttpServer())
      [method](`/api${path}`)
      .set('Cookie', user.cookie)
      .send(body);
  /** An item of Priya whose warranty ends this many days from today. */
  const addEnding = async (
    offset: number,
    { name = 'Bedroom AC', vaultId = priya.vaultId } = {},
  ) => {
    const item = await call(priya, 'post', '/items', {
      vaultId,
      name,
      brand: 'Voltas',
      category: 'AC',
      purchaseDate: '2026-01-06',
    }).expect(201);
    const path = `/items/${item.body.id}/warranties`;
    const saved = await call(priya, 'post', path, {
      type: 'STANDARD',
      provider: 'Voltas',
      startDate: '2020-01-01',
      endDate: day(offset),
      claimPhone: '1800 555 0100',
    }).expect(201);
    return {
      id: item.body.id as string,
      warranty: `${path}/${saved.body.warranties[0].id}`,
    };
  };
  const addFamily = async () => {
    const res = await call(priya, 'post', '/vaults', { name: 'Home' }).expect(
      201,
    );
    const vaultId = res.body.id as string;
    await ctx.prisma.vaultMember.create({
      data: { vaultId, userId: rahul.id, role: VaultRole.MEMBER },
    });
    return vaultId;
  };
  const reminders = async (user = priya) =>
    (await call(user, 'get', '/reminders').expect(200)).body as Reminders;
  const settings = (body: object, user = priya) =>
    call(user, 'patch', '/reminders/settings', body);
  const subjects = () => ctx.email.sent.map(({ subject }) => subject);
  const states = async () =>
    (await ctx.prisma.reminderLog.findMany()).map(({ email }) => email);

  describe('scan', () => {
    it.each([30, 7, 1])('reminds %i days before', async (days) => {
      await addEnding(days);
      await scan();
      expect(subjects()).toEqual([
        `${days} ${days === 1 ? 'day' : 'days'} left on your Voltas AC warranty`,
      ]);
      expect(ctx.email.sent[0].to).toBe('priya@example.com');
      expect(await states()).toEqual(['SENT']);
    });

    it.each([31, 27, 8, 4, 2, -1])('stays quiet at %i days', async (days) => {
      await addEnding(days);
      await scan();
      expect(await states()).toEqual([]);
    });

    it('never emails an address that is not confirmed', async () => {
      await ctx.prisma.user.update({
        where: { id: priya.id },
        data: { emailConfirmedAt: null },
      });
      await addEnding(7);
      await scan();
      expect(subjects()).toEqual([]);
      expect(await states()).toEqual(['SKIPPED']);
      expect((await reminders()).unread).toBe(1);
    });

    it('catches up after two missed days, with the real days left', async () => {
      await addEnding(5);
      await scan();
      expect(subjects()).toEqual(['5 days left on your Voltas AC warranty']);
      expect((await reminders()).sent[0].daysBefore).toBe(7);
    });

    it('sends once, however often and however parallel it scans', async () => {
      await addEnding(7);
      await Promise.all([sender.scan(), sender.scan(), sender.scan()]);
      await settle();
      await scan();
      await scan(day(1));
      expect(subjects()).toHaveLength(1);
      expect(await states()).toEqual(['SENT']);
    });

    it('sends each of the three reminders as the end comes closer', async () => {
      await addEnding(30);
      for (const offset of [0, 1, 23, 24, 29, 30, 31]) await scan(day(offset));
      expect((await reminders()).sent.map((r) => r.daysBefore)).toEqual([
        1, 7, 30,
      ]);
    });

    it('reminds again after the warranty is renewed', async () => {
      const { warranty } = await addEnding(7);
      await scan();
      await call(priya, 'put', warranty, {
        type: 'STANDARD',
        provider: 'Voltas',
        startDate: '2020-01-01',
        endDate: day(30),
      }).expect(200);
      await scan();
      expect(subjects()).toHaveLength(2);
    });

    it('reminds every member of a family vault, each by their own settings', async () => {
      const vaultId = await addFamily();
      await addEnding(7, { vaultId });
      await settings({ remindByEmail: false }, rahul).expect(200);
      await scan();
      expect(ctx.email.sent.map(({ to }) => to)).toEqual(['priya@example.com']);
      expect((await reminders(rahul)).unread).toBe(1);
      expect((await reminders()).unread).toBe(1);
    });

    it('does not remind others about a personal vault', async () => {
      await addEnding(7);
      await scan();
      expect((await reminders(rahul)).sent).toEqual([]);
    });

    it('reminds only on the chosen days', async () => {
      await settings({ reminderDays: [30] }).expect(200);
      await addEnding(7);
      await scan();
      expect(await states()).toEqual([]);
    });
  });

  describe('sending', () => {
    /** Creates the reminder, but nothing takes the job until resume(). */
    const scanPaused = async () => {
      await queue.pause();
      await sender.scan();
    };
    const resume = async () => {
      await queue.resume();
      await settle();
    };

    it('tries again when the email service is down', async () => {
      await addEnding(7);
      ctx.email.error = new Error('Resend is down');
      await scan();
      expect(await states()).toEqual(['PENDING']);
      const [job] = (await queue.getDelayed()).filter(
        (j) => j.name === 'email',
      );
      expect(job.attemptsMade).toBe(1);

      ctx.email.error = null;
      await job.promote();
      await vi.waitFor(async () => expect(await states()).toEqual(['SENT']));
      expect(subjects()).toHaveLength(1);
    });

    it('queues waiting emails again after Redis lost them', async () => {
      await addEnding(7);
      ctx.email.error = new Error('Resend is down');
      await scan();
      for (const job of await queue.getDelayed()) {
        if (job.name === 'email') await job.remove();
      }
      ctx.email.error = null;
      await scan(day(1));
      expect(await states()).toEqual(['SENT']);
    });

    it('gives up on an address that is refused', async () => {
      await addEnding(7);
      ctx.email.error = new EmailRefusedError('No such address');
      await scan();
      expect(await states()).toEqual(['FAILED']);
      expect((await reminders()).sent).toHaveLength(1);
    });

    it('sends nothing without an API key, but still shows the reminder', async () => {
      ctx.email.isEnabled = false;
      await addEnding(7);
      await scan();
      expect(await states()).toEqual(['SKIPPED']);
      expect((await reminders()).unread).toBe(1);
    });

    it('skips a warranty that was renewed in the meantime', async () => {
      const { warranty } = await addEnding(7);
      await scanPaused();
      await call(priya, 'delete', warranty).expect(200);
      await resume();
      expect(subjects()).toEqual([]);
      expect(await states()).toEqual(['SKIPPED']);
    });

    it('skips someone who turned email off in the meantime', async () => {
      await addEnding(7);
      await scanPaused();
      await settings({ remindByEmail: false }).expect(200);
      await resume();
      expect(await states()).toEqual(['SKIPPED']);
    });

    it('skips someone who left the vault, and hides its items', async () => {
      const vaultId = await addFamily();
      await addEnding(7, { vaultId });
      await scanPaused();
      await ctx.prisma.vaultMember.deleteMany({
        where: { userId: rahul.id, vaultId },
      });
      await resume();
      expect(ctx.email.sent.map(({ to }) => to)).toEqual(['priya@example.com']);
      expect(await reminders(rahul)).toEqual({
        unread: 0,
        sent: [],
        upcoming: [],
      });
    });

    it('copes with an item that was deleted in the meantime', async () => {
      const { id } = await addEnding(7);
      await scanPaused();
      await call(priya, 'delete', `/items/${id}`).expect(204);
      await resume();
      expect(subjects()).toEqual([]);
    });
  });

  describe('list', () => {
    it('needs a signed-in user', async () => {
      await request(ctx.app.getHttpServer()).get('/api/reminders').expect(401);
    });

    it('shows what was sent and what comes next', async () => {
      const { id } = await addEnding(7);
      await scan();
      const { sent, upcoming, unread } = await reminders();
      expect(unread).toBe(1);
      expect(sent).toEqual([
        {
          id: expect.any(String),
          itemId: id,
          itemName: 'Bedroom AC',
          category: 'AC',
          daysBefore: 7,
          sentOn: day(0),
          isRead: false,
        },
      ]);
      expect(upcoming).toEqual([
        {
          itemId: id,
          itemName: 'Bedroom AC',
          category: 'AC',
          daysBefore: 1,
          comesOn: day(6),
        },
      ]);
    });

    it('promises only what the scan on that day will send', async () => {
      await addEnding(7);
      await addEnding(5, { name: 'Late' });
      await addEnding(45, { name: 'Far' });
      const { upcoming } = await reminders();
      const next = nextScanDay();
      expect(upcoming[0].comesOn >= next).toBe(true);
      for (const { comesOn } of upcoming) await scan(comesOn);
      const { sent } = await reminders();
      const key = (r: { itemName: string; daysBefore: number }) =>
        `${r.itemName} ${r.daysBefore}`;
      expect(sent.map(key).sort()).toEqual(upcoming.map(key).sort());
    });

    it('marks one as read, then all', async () => {
      await addEnding(7);
      await addEnding(30, { name: 'Fridge' });
      await scan();
      const [first] = (await reminders()).sent;
      await call(priya, 'post', `/reminders/${first.id}/read`).expect(204);
      expect((await reminders()).unread).toBe(1);
      await call(priya, 'post', '/reminders/read-all').expect(204);
      expect((await reminders()).unread).toBe(0);
    });

    it('does not let others mark it as read', async () => {
      await addEnding(7);
      await scan();
      const [{ id }] = (await reminders()).sent;
      await call(rahul, 'post', `/reminders/${id}/read`).expect(404);
      await call(rahul, 'post', '/reminders/read-all').expect(204);
      await call(priya, 'post', `/reminders/${UNKNOWN_ID}/read`).expect(404);
      expect((await reminders()).unread).toBe(1);
    });
  });

  describe('settings', () => {
    it('starts with email on and all three days', async () => {
      const res = await call(priya, 'get', '/reminders/settings').expect(200);
      expect(res.body).toEqual({
        remindByEmail: true,
        reminderDays: [30, 7, 1],
      });
    });

    it('changes one setting and keeps the other', async () => {
      await settings({ remindByEmail: false }).expect(200);
      const res = await settings({ reminderDays: [1, 30] }).expect(200);
      expect(res.body).toEqual({ remindByEmail: false, reminderDays: [30, 1] });
    });

    it('accepts no days at all, and then plans nothing', async () => {
      await addEnding(30);
      expect((await reminders()).upcoming).not.toEqual([]);
      await settings({ reminderDays: [] }).expect(200);
      expect((await reminders()).upcoming).toEqual([]);
    });

    it.each([
      { reminderDays: [14] },
      { reminderDays: [7, 7] },
      { reminderDays: ['7'] },
      { reminderDays: null },
      { remindByEmail: null },
      { remindByEmail: 'yes' },
      { email: 'someone@else.com' },
    ])('refuses %j', async (body) => {
      await settings(body).expect(400);
    });
  });
});

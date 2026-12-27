import { getQueueToken } from '@nestjs/bullmq';
import type { Queue } from 'bullmq';
import request from 'supertest';
import {
  addDays,
  formatDate,
  toDbDate,
  todayInIndia,
  toIsoDate,
} from '../src/common/dates.js';
import { PushGoneError, PushRefusedError } from '../src/push/push.service.js';
import {
  REMINDER_QUEUE,
  ReminderSenderService,
} from '../src/reminders/reminder-sender.service.js';
import { createTestApp, type TestContext, type TestUser } from './test-app.js';

const day = (offset: number) =>
  toIsoDate(addDays(toDbDate(todayInIndia()), offset));
const device = (name: string) => ({
  endpoint: `https://fcm.googleapis.com/fcm/send/${name}`,
  keys: { p256dh: 'B'.repeat(87), auth: 'a'.repeat(22) },
});
const PHONE = device('phone');
const LAPTOP = device('laptop');

describe('Push notifications (e2e)', () => {
  let ctx: TestContext;
  let queue: Queue;
  let sender: ReminderSenderService;
  let priya: TestUser;
  let rahul: TestUser;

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
  const scan = async () => {
    await sender.scan();
    await settle();
  };

  beforeAll(async () => {
    ctx = await createTestApp();
    queue = ctx.app.get<Queue>(getQueueToken(REMINDER_QUEUE));
    sender = ctx.app.get(ReminderSenderService);
    await vi.waitFor(async () =>
      expect(await queue.getJobSchedulersCount()).toBe(1),
    );
    await settle();
  });
  beforeEach(async () => {
    await queue.drain(true);
    await ctx.reset();
    priya = await ctx.createUser('Priya');
    rahul = await ctx.createUser('Rahul');
  });
  afterAll(async () => {
    await queue.obliterate({ force: true });
    await ctx.app.close();
  });

  const call = (
    user: TestUser,
    method: 'get' | 'post' | 'put' | 'patch',
    path: string,
    body?: object,
  ) =>
    request(ctx.app.getHttpServer())
      [method](`/api${path}`)
      .set('Cookie', user.cookie)
      .send(body);
  const turnOn = (user: TestUser, on = PHONE) =>
    call(user, 'put', '/push/subscription', on);
  const endpoints = async (user: TestUser) =>
    (
      (await call(user, 'get', '/push').expect(200)).body as {
        endpoints: string[];
      }
    ).endpoints;
  const addEnding = async (offset: number) => {
    const item = await call(priya, 'post', '/items', {
      vaultId: priya.vaultId,
      name: 'Voltas 1.5 ton split AC',
      category: 'AC',
      purchaseDate: '2020-01-01',
    }).expect(201);
    const { id } = item.body as { id: string };
    await call(priya, 'post', `/items/${id}/warranties`, {
      type: 'STANDARD',
      provider: 'Voltas',
      startDate: '2020-01-01',
      endDate: day(offset),
    }).expect(201);
    return id;
  };
  const states = async () =>
    (await ctx.prisma.reminderLog.findMany()).map(({ push }) => push);

  describe('devices', () => {
    it('needs a signed-in user', async () => {
      const server = ctx.app.getHttpServer();
      await request(server).get('/api/push').expect(401);
      await request(server).put('/api/push/subscription').expect(401);
      await request(server).post('/api/push/subscription/remove').expect(401);
      await request(server).post('/api/push/test').expect(401);
    });

    it('turns on, twice without harm, and off', async () => {
      await turnOn(priya).expect(204);
      await turnOn(priya).expect(204);
      await turnOn(priya, LAPTOP).expect(204);
      expect((await endpoints(priya)).sort()).toEqual(
        [LAPTOP.endpoint, PHONE.endpoint].sort(),
      );
      await call(priya, 'post', '/push/subscription/remove', {
        endpoint: PHONE.endpoint,
      }).expect(204);
      expect(await endpoints(priya)).toEqual([LAPTOP.endpoint]);
    });

    it('moves a shared device to whoever turned it on last', async () => {
      await turnOn(priya).expect(204);
      await turnOn(rahul).expect(204);
      expect(await endpoints(priya)).toEqual([]);
      expect(await endpoints(rahul)).toEqual([PHONE.endpoint]);
    });

    it('does not let others turn it off', async () => {
      await turnOn(priya).expect(204);
      await call(rahul, 'post', '/push/subscription/remove', {
        endpoint: PHONE.endpoint,
      }).expect(204);
      expect(await endpoints(priya)).toEqual([PHONE.endpoint]);
    });

    it('keeps the ten newest', async () => {
      for (let i = 0; i < 12; i++) await turnOn(priya, device(`d${i}`));
      const kept = await endpoints(priya);
      expect(kept).toHaveLength(10);
      expect(kept).not.toContain(device('d0').endpoint);
      expect(kept).toContain(device('d11').endpoint);
    });

    it.each([
      ['a private address', { ...PHONE, endpoint: 'https://10.0.0.1/x' }],
      ['no keys', { endpoint: PHONE.endpoint }],
      ['a broken key', { ...PHONE, keys: { ...PHONE.keys, p256dh: 'x' } }],
    ])('refuses %s', async (_, body) => {
      await turnOn(priya, body as typeof PHONE).expect(400);
    });
  });

  describe('a test notification', () => {
    const sendTest = (user: TestUser) =>
      call(user, 'post', '/push/test', { endpoint: PHONE.endpoint });

    it('reaches only the device that asked', async () => {
      await turnOn(priya);
      await turnOn(priya, LAPTOP);
      await sendTest(priya).expect(204);
      expect(ctx.push.sent).toMatchObject([
        { endpoint: PHONE.endpoint, title: 'Notifications work' },
      ]);
    });

    it('never reaches the device of someone else', async () => {
      await turnOn(priya);
      await sendTest(rahul).expect(404);
      expect(ctx.push.sent).toHaveLength(0);
    });

    it('forgets a device that is gone, and keeps one after a hiccup', async () => {
      await turnOn(priya);
      ctx.push.errors.set(PHONE.endpoint, new Error('busy'));
      await sendTest(priya).expect(503);
      expect(await endpoints(priya)).toEqual([PHONE.endpoint]);
      ctx.push.errors.set(PHONE.endpoint, new PushGoneError('gone'));
      await sendTest(priya).expect(404);
      expect(await endpoints(priya)).toEqual([]);
    });
  });

  describe('sending', () => {
    it('reaches every device, and opens the item', async () => {
      await turnOn(priya);
      await turnOn(priya, LAPTOP);
      const id = await addEnding(7);
      await scan();
      expect(ctx.push.sent).toHaveLength(2);
      expect(ctx.push.sent[0]).toMatchObject({
        title: '7 days left on your AC warranty',
        body: `Voltas 1.5 ton split AC ends ${formatDate(day(7))}. Tap to see the bill.`,
        path: `/dashboard/items/${id}`,
      });
      expect(await states()).toEqual(['SENT']);
      await scan();
      expect(ctx.push.sent).toHaveLength(2);
      expect(ctx.email.sent).toHaveLength(1);
    });

    it('sends nothing to someone without a device', async () => {
      await addEnding(7);
      await scan();
      expect(await states()).toEqual(['SKIPPED']);
      expect(ctx.email.sent).toHaveLength(1);
    });

    it('works with email turned off', async () => {
      await turnOn(priya);
      await call(priya, 'patch', '/reminders/settings', {
        remindByEmail: false,
      }).expect(200);
      await addEnding(1);
      await scan();
      expect(ctx.email.sent).toHaveLength(0);
      expect(ctx.push.sent.map(({ title }) => title)).toEqual([
        '1 day left on your AC warranty',
      ]);
    });

    it('forgets a device that is gone, and still reaches the other', async () => {
      await turnOn(priya);
      await turnOn(priya, LAPTOP);
      ctx.push.errors.set(PHONE.endpoint, new PushGoneError('410'));
      await addEnding(7);
      await scan();
      expect(await endpoints(priya)).toEqual([LAPTOP.endpoint]);
      expect(await states()).toEqual(['SENT']);
    });

    it('tries again when the push service is down, without a second email', async () => {
      await turnOn(priya);
      ctx.push.errors.set(PHONE.endpoint, new Error('503'));
      await addEnding(7);
      await scan();
      expect(await states()).toEqual(['PENDING']);
      ctx.push.errors.clear();
      // The daily scan waits in the same list.
      const jobs = await queue.getDelayed();
      await jobs.find(({ name }) => name === 'push')!.promote();
      await settle();
      expect(await states()).toEqual(['SENT']);
      expect(ctx.push.sent).toHaveLength(1);
      expect(ctx.email.sent).toHaveLength(1);
    });

    it('gives up when it is refused', async () => {
      await turnOn(priya);
      ctx.push.errors.set(PHONE.endpoint, new PushRefusedError('400'));
      await addEnding(7);
      await scan();
      expect(await states()).toEqual(['FAILED']);
    });

    it('sends nothing once it is no longer true', async () => {
      await turnOn(priya);
      const id = await addEnding(7);
      ctx.push.errors.set(PHONE.endpoint, new Error('503'));
      await scan();
      ctx.push.errors.clear();
      const { id: reminder } = await ctx.prisma.reminderLog.findFirstOrThrow();
      await ctx.prisma.item.update({
        where: { id },
        data: { warrantyEnd: toDbDate(day(300)) },
      });
      await sender.sendPush(reminder);
      expect(ctx.push.sent).toHaveLength(0);
      expect(await states()).toEqual(['SKIPPED']);
    });

    it('sends nothing without our keys', async () => {
      await turnOn(priya);
      ctx.push.publicKey = null;
      await addEnding(7);
      await scan();
      expect(ctx.push.sent).toHaveLength(0);
      expect(await states()).toEqual(['SKIPPED']);
    });
  });
});

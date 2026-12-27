import request from 'supertest';
import { EmailRefusedError } from '../src/email/email.service.js';
import { createTestApp, type TestContext } from './test-app.js';

const EMAIL = 'priya@example.com';
const PASSWORD = 'monsoon2026';
const NEW_PASSWORD = 'winter-2027';

describe('Email links (e2e)', () => {
  let ctx: TestContext;

  beforeAll(async () => {
    ctx = await createTestApp();
  });
  beforeEach(() => ctx.reset());
  afterAll(() => ctx?.app.close());

  const post = (path: string, body: object = {}, cookies: string[] = []) =>
    request(ctx.app.getHttpServer())
      .post(`/api/auth/${path}`)
      .set('Cookie', cookies)
      .send(body);
  const cookiesOf = (res: request.Response) =>
    (res.get('Set-Cookie') ?? []).map((cookie) => cookie.split(';')[0]);

  /** Some emails are sent after the answer. */
  const emails = async (count: number) => {
    await vi.waitFor(() => expect(ctx.email.sent).toHaveLength(count));
    return ctx.email.sent;
  };
  const tokenIn = (text: string) => /token=([\w-]+)/.exec(text)![1];
  const lastToken = async (count: number) =>
    tokenIn((await emails(count)).at(-1)!.text);

  /** Registers Priya, whose confirmation is then the first email. */
  const register = async () => {
    await post('register', {
      name: 'Priya Nair',
      email: EMAIL,
      password: PASSWORD,
    }).expect(201);
    return lastToken(1);
  };
  const signIn = (password = PASSWORD) =>
    post('login', { email: EMAIL, password });
  const isConfirmed = async () =>
    (await ctx.prisma.user.findUniqueOrThrow({ where: { email: EMAIL } }))
      .emailConfirmedAt !== null;
  const askForReset = async () => {
    await post('forgot-password', { email: EMAIL }).expect(204);
    return lastToken(2);
  };
  /** Pretends that the last links were sent this long ago. */
  const age = (ms: number) =>
    ctx.prisma.emailLink.updateMany({
      data: { createdAt: new Date(Date.now() - ms) },
    });

  describe('confirming an email', () => {
    it('sends a link after registering, which also works twice', async () => {
      const token = await register();
      const [email] = ctx.email.sent;
      expect(email.to).toBe(EMAIL);
      expect(email.text).toContain('/confirm-email?token=');
      const login = await signIn().expect(200);
      expect(login.body.user.isEmailConfirmed).toBe(false);

      await post('confirm-email', { token }).expect(204);
      await post('confirm-email', { token }).expect(204);
      const me = await request(ctx.app.getHttpServer())
        .get('/api/auth/me')
        .set('Cookie', cookiesOf(login))
        .expect(200);
      expect(me.body.isEmailConfirmed).toBe(true);
    });

    it('stores only a hash of the secret', async () => {
      const token = await register();
      const [link] = await ctx.prisma.emailLink.findMany();
      expect(JSON.stringify(link)).not.toContain(token);
    });

    it('refuses unknown, old and reset links', async () => {
      const token = await register();
      await post('confirm-email', { token: 'a-guess' }).expect(400);
      await post('confirm-email', { token: await askForReset() }).expect(400);
      await ctx.prisma.emailLink.updateMany({
        data: { expiresAt: new Date() },
      });
      await post('confirm-email', { token }).expect(400);
      expect(await isConfirmed()).toBe(false);
    });

    it('sends another one after a minute, and the older stops working', async () => {
      const first = await register();
      const cookies = cookiesOf(await signIn().expect(200));
      await post('confirm-email/send', {}, cookies).expect(204);
      expect(ctx.email.sent).toHaveLength(1);

      await age(61_000);
      await post('confirm-email/send', {}, cookies).expect(204);
      const second = await lastToken(2);
      await post('confirm-email', { token: first }).expect(400);
      await post('confirm-email', { token: second }).expect(204);

      await age(61_000);
      await post('confirm-email/send', {}, cookies).expect(204);
      expect(ctx.email.sent).toHaveLength(2);
    });

    it('says when it could not be sent, and can be tried again at once', async () => {
      await register();
      const cookies = cookiesOf(await signIn().expect(200));
      await age(61_000);
      ctx.email.error = new EmailRefusedError('no domain');
      await post('confirm-email/send', {}, cookies).expect(503);
      ctx.email.error = null;
      await post('confirm-email/send', {}, cookies).expect(204);
      expect(ctx.email.sent).toHaveLength(2);
    });

    it('needs a signed-in user to send one', () =>
      post('confirm-email/send').expect(401));

    it('still registers when no email can be sent', async () => {
      ctx.email.isEnabled = false;
      await post('register', {
        name: 'Priya',
        email: EMAIL,
        password: PASSWORD,
      }).expect(201);
      expect(await ctx.prisma.emailLink.count()).toBe(0);
    });
  });

  describe('a forgotten password', () => {
    it('is replaced through the link, which works once', async () => {
      await register();
      const token = await askForReset();
      expect(ctx.email.sent[1].text).toContain('/reset-password?token=');

      const res = await post('reset-password', {
        token,
        password: NEW_PASSWORD,
      }).expect(204);
      expect(cookiesOf(res)).toContain('auth_session=');
      await signIn().expect(401);
      await signIn(NEW_PASSWORD).expect(200);
      // Reading the email proved that the address is theirs.
      expect(await isConfirmed()).toBe(true);
      await post('reset-password', { token, password: PASSWORD }).expect(400);
      await signIn(NEW_PASSWORD).expect(200);
    });

    it('signs out old devices, and they cannot sign out the new one', async () => {
      await register();
      const old = cookiesOf(await signIn().expect(200));
      const { id } = await ctx.prisma.user.findUniqueOrThrow({
        where: { email: EMAIL },
      });
      await ctx.prisma.pushSubscription.create({
        data: {
          userId: id,
          endpoint: 'https://push.example.com/1',
          p256dh: 'key',
          auth: 'auth',
        },
      });
      await post('reset-password', {
        token: await askForReset(),
        password: NEW_PASSWORD,
      }).expect(204);
      expect(await ctx.prisma.pushSubscription.count()).toBe(0);

      const current = cookiesOf(await signIn(NEW_PASSWORD).expect(200));
      await post('refresh', {}, old).expect(401);
      await post('refresh', {}, current).expect(200);
    });

    it('gives the same answer for an unknown email', async () => {
      await register();
      const known = await post('forgot-password', { email: EMAIL });
      const unknown = await post('forgot-password', {
        email: 'nobody@example.com',
      });
      expect([unknown.status, unknown.body]).toEqual([
        known.status,
        known.body,
      ]);
      expect((await emails(2)).map(({ to }) => to)).toEqual([EMAIL, EMAIL]);
    });

    it('sends one email a minute, however often it is asked', async () => {
      await register();
      await Promise.all(
        [1, 2, 3].map(() => post('forgot-password', { email: EMAIL })),
      );
      await emails(2);
      await new Promise((resolve) => setTimeout(resolve, 200));
      expect(ctx.email.sent).toHaveLength(2);
    });

    it('lets only one of two requests use the link', async () => {
      await register();
      const token = await askForReset();
      const results = await Promise.all(
        [NEW_PASSWORD, 'another-password'].map((password) =>
          post('reset-password', { token, password }),
        ),
      );
      expect(results.map(({ status }) => status)).toContain(204);
      expect(results.map(({ status }) => status)).toContain(400);
    });

    it('refuses old and confirmation links', async () => {
      const confirm = await register();
      const token = await askForReset();
      const password = NEW_PASSWORD;
      await post('reset-password', { token: confirm, password }).expect(400);
      await ctx.prisma.emailLink.updateMany({
        data: { expiresAt: new Date() },
      });
      await post('reset-password', { token, password }).expect(400);
      await signIn().expect(200);
    });

    it('keeps the link after a password that is too short', async () => {
      await register();
      const token = await askForReset();
      await post('reset-password', { token, password: 'short' }).expect(400);
      await post('reset-password', { token, password: NEW_PASSWORD }).expect(
        204,
      );
    });

    it('says so when no email can be sent to anyone', async () => {
      ctx.email.isEnabled = false;
      await post('forgot-password', { email: 'nobody@example.com' }).expect(
        503,
      );
    });
  });
});

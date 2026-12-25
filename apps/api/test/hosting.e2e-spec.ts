import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/configure-app.js';

const SECRET = 'a-secret-that-only-the-web-app-knows';

describe('Behind the web app (e2e)', () => {
  let app: INestApplication<App>;

  beforeEach(async () => {
    process.env.PROXY_SECRET = SECRET;
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleRef.createNestApplication();
    configureApp(app);
    await app.init();
  });

  afterEach(async () => {
    delete process.env.PROXY_SECRET;
    await app.close();
  });

  async function signIn(headers: Record<string, string>): Promise<number> {
    const { status } = await request(app.getHttpServer())
      .post('/api/auth/login')
      .set(headers)
      .send({ email: 'nobody@example.com', password: 'wrong-password' });
    return status;
  }

  async function signInSixTimes(
    headers: (i: number) => Record<string, string>,
  ) {
    const statuses: number[] = [];
    for (let i = 0; i < 6; i++) statuses.push(await signIn(headers(i)));
    return statuses;
  }

  it('limits each visitor on their own', async () => {
    const from = (ip: string) => ({
      'x-visitor-ip': ip,
      'x-proxy-secret': SECRET,
    });
    expect(await signInSixTimes(() => from('203.0.113.1'))).toEqual([
      401, 401, 401, 401, 401, 429,
    ]);
    expect(await signIn(from('203.0.113.2'))).toBe(401);
  });

  it.each([
    ['without the secret', {}],
    ['with a wrong secret', { 'x-proxy-secret': 'a guess' }],
  ])('does not believe an address %s', async (_name, extra) => {
    const statuses = await signInSixTimes((i) => ({
      'x-visitor-ip': `203.0.113.${i}`,
      'x-forwarded-for': `203.0.113.${i}`,
      ...extra,
    }));
    expect(statuses.at(-1)).toBe(429);
  });

  it('forbids keeping answers', async () => {
    const { headers } = await request(app.getHttpServer()).get('/api');
    expect(headers['cache-control']).toBe('private, no-store');
  });
});

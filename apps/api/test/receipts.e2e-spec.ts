import {
  createServer,
  type IncomingMessage,
  type Server,
  type ServerResponse,
} from 'node:http';
import { buffer } from 'node:stream/consumers';
import request from 'supertest';
import { createTestApp, type TestContext, type TestUser } from './test-app.js';

const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]);
const FIELDS = {
  name: { value: 'Voltas 1.5T split AC', sure: true },
  purchaseDate: { value: '2026-01-06', sure: false },
};

describe('Receipts (e2e)', () => {
  let ctx: TestContext;
  let priya: TestUser;
  /** Stands in for the OCR service. */
  let ocr: Server;
  let received: { path?: string; type?: string; body: Buffer }[];
  let answer: (res: ServerResponse) => void;

  const json = (status: number, body: unknown) => (res: ServerResponse) => {
    res.writeHead(status, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(body));
  };

  beforeAll(async () => {
    ocr = createServer((req: IncomingMessage, res) => {
      void buffer(req).then((body) => {
        received.push({
          path: req.url,
          type: req.headers['content-type'],
          body,
        });
        answer(res);
      });
    });
    const { hostname, port } = new URL(process.env.OCR_URL!);
    await new Promise<void>((done) => ocr.listen(Number(port), hostname, done));
    ctx = await createTestApp();
  });
  beforeEach(async () => {
    await ctx.reset();
    priya = await ctx.createUser('Priya');
    received = [];
    answer = json(200, { fields: FIELDS });
  });
  afterAll(async () => {
    await ctx.app.close();
    ocr.close();
  });

  const scan = (photo = JPEG) =>
    request(ctx.app.getHttpServer())
      .post('/api/receipts/scan')
      .set('Cookie', priya.cookie)
      .attach('photo', photo, 'bill.jpg');

  it('needs a signed-in user', async () => {
    await request(ctx.app.getHttpServer())
      .post('/api/receipts/scan')
      .expect(401);
    expect(received).toEqual([]);
  });

  it('sends the photo on and returns the details', async () => {
    const { body } = await scan().expect(200);
    expect(body).toEqual({ fields: FIELDS });
    expect(received).toEqual([
      { path: '/read', type: 'image/jpeg', body: JPEG },
    ]);
  });

  it('saves nothing', async () => {
    await scan().expect(200);
    expect(await ctx.prisma.item.count()).toBe(0);
    expect(await ctx.prisma.itemPhoto.count()).toBe(0);
  });

  it('returns no fields when nothing could be read', async () => {
    answer = json(200, { fields: {} });
    const { body } = await scan().expect(200);
    expect(body).toEqual({ fields: {} });
  });

  it('refuses a request without a photo', async () => {
    await request(ctx.app.getHttpServer())
      .post('/api/receipts/scan')
      .set('Cookie', priya.cookie)
      .expect(400);
    expect(received).toEqual([]);
  });

  it('refuses a file over 8 MB', async () => {
    await scan(Buffer.alloc(8 * 1024 * 1024 + 1)).expect(413);
    expect(received).toEqual([]);
  });

  it('says so when the file is not a photo', async () => {
    answer = json(422, { detail: 'no' });
    const { body } = await scan().expect(422);
    expect(body.message).toBe('This photo can’t be opened');
  });

  it.each([
    ['is busy', json(503, {})],
    ['fails', json(500, {})],
    ['answers something else', json(200, { hello: 1 })],
    ['hangs up', (res: ServerResponse) => res.destroy()],
  ])('answers 503 when the OCR service %s', async (_, broken) => {
    answer = broken;
    const { body } = await scan().expect(503);
    expect(body.message).toBe('Bills can’t be read right now');
  });
});

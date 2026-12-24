import request from 'supertest';
import { createTestApp, type TestContext, type TestUser } from './test-app.js';

const phone = {
  name: 'Galaxy A56 5G',
  brand: 'Samsung',
  category: 'PHONE',
  price: '32999.00',
  purchaseDate: '2026-12-20',
  attributes: { imei: '490154203237518' },
};

describe('Items (e2e)', () => {
  let ctx: TestContext;
  let priya: TestUser;

  beforeAll(async () => {
    ctx = await createTestApp();
  });
  beforeEach(async () => {
    await ctx.reset();
    priya = await ctx.createUser('Priya');
  });
  afterAll(async () => {
    await ctx?.app.close();
  });

  const post = (body: object, user = priya) =>
    request(ctx.app.getHttpServer())
      .post('/api/items')
      .set('Cookie', user.cookie)
      .send(body);

  describe('POST /api/items', () => {
    it('creates an item', async () => {
      const res = await post(phone).expect(201);
      expect(res.body).toMatchObject({ ...phone, currency: 'INR' });
    });

    it('needs a signed-in user', async () => {
      await request(ctx.app.getHttpServer())
        .post('/api/items')
        .send(phone)
        .expect(401);
    });

    it.each([
      ['a blank name', { name: '   ' }],
      ['a negative price', { price: '-5' }],
      ['an unknown category', { category: 'BOAT' }],
      ['a date that does not exist', { purchaseDate: '2026-02-30' }],
      ['a short IMEI', { attributes: { imei: '123' } }],
      ['an attribute of another category', { attributes: { tonnage: 1.5 } }],
      ['an unknown field', { userId: 'someone-else' }],
    ])('rejects %s', async (_label, change) => {
      await post({ ...phone, ...change }).expect(400);
    });
  });
});

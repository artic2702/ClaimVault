import request from 'supertest';
import { todayInIndia } from '../src/common/today.js';
import { createTestApp, type TestContext, type TestUser } from './test-app.js';

const phone = {
  name: 'Galaxy A56 5G',
  brand: 'Samsung',
  category: 'PHONE',
  price: '32999.00',
  purchaseDate: '2026-12-20',
  attributes: { imei: '490154203237518' },
};
const UNKNOWN_ID = '00000000-0000-4000-8000-000000000000';

describe('Items (e2e)', () => {
  let ctx: TestContext;
  let priya: TestUser;
  let rahul: TestUser;

  beforeAll(async () => {
    ctx = await createTestApp();
  });
  beforeEach(async () => {
    await ctx.reset();
    priya = await ctx.createUser('Priya');
    rahul = await ctx.createUser('Rahul');
  });
  afterAll(async () => {
    await ctx?.app.close();
  });

  const as = (user: TestUser) => {
    const http = request(ctx.app.getHttpServer());
    return {
      list: (query: object = {}) =>
        http
          .get('/api/items')
          .query({ vaultId: user.vaultId, ...query })
          .set('Cookie', user.cookie),
      get: (path: string) => http.get(path).set('Cookie', user.cookie),
      add: (body: object = {}) =>
        http
          .post('/api/items')
          .set('Cookie', user.cookie)
          .send({ vaultId: user.vaultId, ...phone, ...body }),
      edit: (id: string, body: object) =>
        http.patch(`/api/items/${id}`).set('Cookie', user.cookie).send(body),
      remove: (id: string) =>
        http.delete(`/api/items/${id}`).set('Cookie', user.cookie),
    };
  };
  const addItem = async (user: TestUser, body: object = {}) =>
    (await as(user).add(body).expect(201)).body as { id: string };
  const names = (res: { body: { items: { name: string }[] } }) =>
    res.body.items.map((item) => item.name);

  /** A family vault owned by Priya, with Rahul as a member. */
  const createFamily = async (canDelete: boolean) => {
    const vault = await ctx.prisma.vault.create({
      data: {
        name: 'Sharma family',
        members: {
          create: [
            { userId: priya.id, role: 'OWNER' },
            { userId: rahul.id, role: 'MEMBER', canDelete },
          ],
        },
      },
    });
    return vault.id;
  };

  describe('sign-in', () => {
    it.each([
      ['get', '/api/items'],
      ['post', '/api/items'],
      ['get', '/api/items/brands'],
      ['get', `/api/items/${UNKNOWN_ID}`],
      ['patch', `/api/items/${UNKNOWN_ID}`],
      ['delete', `/api/items/${UNKNOWN_ID}`],
      ['get', '/api/vaults'],
    ] as const)('is required for %s %s', async (method, path) => {
      await request(ctx.app.getHttpServer())[method](path).expect(401);
    });
  });

  describe('GET /api/vaults', () => {
    it('gives a new user one personal vault', async () => {
      const res = await as(priya).get('/api/vaults').expect(200);
      expect(res.body).toEqual([
        {
          id: priya.vaultId,
          name: 'Personal',
          kind: 'PERSONAL',
          role: 'OWNER',
          canDelete: true,
        },
      ]);
    });

    it('lists family vaults with the permissions of that member', async () => {
      const familyId = await createFamily(false);
      const res = await as(rahul).get('/api/vaults').expect(200);
      expect(res.body).toHaveLength(2);
      expect(res.body[1]).toEqual({
        id: familyId,
        name: 'Sharma family',
        kind: 'FAMILY',
        role: 'MEMBER',
        canDelete: false,
      });
    });
  });

  describe('POST /api/items', () => {
    it('creates an item in the chosen vault', async () => {
      const res = await as(priya).add().expect(201);
      expect(res.body).toMatchObject({
        ...phone,
        currency: 'INR',
        vaultId: priya.vaultId,
        createdById: priya.id,
      });
    });

    it('needs only a name, category and purchase date', async () => {
      const res = await as(priya)
        .add({ brand: ' ', price: '', attributes: undefined })
        .expect(201);
      expect(res.body).toMatchObject({
        brand: null,
        price: null,
        attributes: null,
      });
    });

    it('accepts a purchase made today in India', async () => {
      await as(priya).add({ purchaseDate: todayInIndia() }).expect(201);
    });

    it.each([
      ['a blank name', { name: '   ' }],
      ['a negative price', { price: '-5' }],
      ['an unknown category', { category: 'BOAT' }],
      ['a null currency', { currency: null }],
      ['a date that does not exist', { purchaseDate: '2026-02-30' }],
      ['a future date', { purchaseDate: '2999-01-01' }],
      ['a short IMEI', { attributes: { imei: '123' } }],
      ['an attribute of another category', { attributes: { tonnage: 1.5 } }],
      ['an unknown field', { createdById: 'someone-else' }],
      ['a missing vault', { vaultId: undefined }],
    ])('rejects %s', async (_label, change) => {
      await as(priya).add(change).expect(400);
    });
  });

  describe('other people', () => {
    it('cannot see, change, delete or add to a vault they are not in', async () => {
      const { id } = await addItem(priya);
      const vaultId = priya.vaultId;

      await as(rahul).get(`/api/items/${id}`).expect(404);
      await as(rahul).edit(id, { name: 'Mine now' }).expect(404);
      await as(rahul).remove(id).expect(404);
      await as(rahul).list({ vaultId }).expect(404);
      await as(rahul).add({ vaultId }).expect(404);
      await as(rahul).get(`/api/items/brands?vaultId=${vaultId}`).expect(404);

      const res = await as(priya).get(`/api/items/${id}`).expect(200);
      expect(res.body.name).toBe(phone.name);
    });
  });

  describe('family vaults', () => {
    it('let a member add and edit, but not delete by default', async () => {
      const vaultId = await createFamily(false);
      const { id } = await addItem(rahul, { vaultId });

      await as(rahul).edit(id, { name: 'Family phone' }).expect(200);
      await as(rahul).remove(id).expect(403);
      await as(priya).get(`/api/items/${id}`).expect(200);
    });

    it('let a member delete once the owner allows it', async () => {
      const vaultId = await createFamily(true);
      const { id } = await addItem(priya, { vaultId });
      await as(rahul).remove(id).expect(204);
    });

    it('always let the owner delete', async () => {
      const vaultId = await createFamily(false);
      const { id } = await addItem(rahul, { vaultId });
      await as(priya).remove(id).expect(204);
    });

    it('stay separate from the personal vault', async () => {
      const vaultId = await createFamily(false);
      await addItem(priya, {
        name: 'Shared fridge',
        category: 'OTHER',
        attributes: undefined,
        vaultId,
      });
      await addItem(priya, { name: 'My phone' });

      expect(names(await as(priya).list())).toEqual(['My phone']);
      expect(names(await as(priya).list({ vaultId }))).toEqual([
        'Shared fridge',
      ]);
    });

    it('keep an item when the person who added it is deleted', async () => {
      const vaultId = await createFamily(false);
      const { id } = await addItem(rahul, { vaultId });
      await ctx.prisma.user.delete({ where: { id: rahul.id } });

      const res = await as(priya).get(`/api/items/${id}`).expect(200);
      expect(res.body.createdById).toBeNull();
    });
  });

  describe('GET /api/items', () => {
    it('pages through every item once, even when they sort equally', async () => {
      for (let i = 1; i <= 5; i++) await addItem(priya, { name: `Item ${i}` });

      const seen: string[] = [];
      for (const page of [1, 2, 3]) {
        const res = await as(priya)
          .list({ page, limit: 2, sortBy: 'purchaseDate' })
          .expect(200);
        expect(res.body).toMatchObject({ total: 5, page, limit: 2 });
        seen.push(...names(res));
      }
      expect(seen.sort()).toEqual([
        'Item 1',
        'Item 2',
        'Item 3',
        'Item 4',
        'Item 5',
      ]);
    });

    it('searches name, brand, model, serial number and shop', async () => {
      await addItem(priya, {
        name: 'Bedroom AC',
        brand: 'Voltas',
        model: '185V-DZU',
        serialNumber: 'SN4503',
        shopName: 'Croma',
        category: 'AC',
        attributes: { tonnage: 1.5 },
      });
      await addItem(priya, { name: 'Other' });

      for (const search of ['bedroom', 'VOLT', '185v', 'n450', 'croma']) {
        expect(names(await as(priya).list({ search }))).toEqual(['Bedroom AC']);
      }
    });

    it.each(['%', '_', '\\'])('searches for %s literally', async (symbol) => {
      await addItem(priya, { name: `Has ${symbol} in it` });
      await addItem(priya, { name: 'Plain' });
      expect(names(await as(priya).list({ search: symbol }))).toEqual([
        `Has ${symbol} in it`,
      ]);
    });

    it('combines filters', async () => {
      const tv = { category: 'TV', attributes: undefined };
      await addItem(priya, {
        ...tv,
        name: 'Old LG',
        brand: 'LG',
        purchaseDate: '2024-01-01',
      });
      await addItem(priya, {
        ...tv,
        name: 'New LG',
        brand: 'lg',
        purchaseDate: '2026-01-01',
      });
      await addItem(priya, {
        ...tv,
        name: 'Sony',
        brand: 'Sony',
        purchaseDate: '2026-01-01',
      });
      await addItem(priya, {
        name: 'LG phone',
        brand: 'LG',
        purchaseDate: '2026-01-01',
      });

      const res = await as(priya).list({
        category: 'TV',
        brand: 'LG',
        purchasedFrom: '2026-01-01',
        purchasedTo: '2026-01-01',
      });
      expect(names(res)).toEqual(['New LG']);
    });

    it('puts items without a price last in both directions', async () => {
      await addItem(priya, { name: 'None', price: null });
      await addItem(priya, { name: 'Cheap', price: '100' });
      await addItem(priya, { name: 'Dear', price: '900' });

      const sorted = async (sortOrder: string) =>
        names(await as(priya).list({ sortBy: 'price', sortOrder }));
      expect(await sorted('desc')).toEqual(['Dear', 'Cheap', 'None']);
      expect(await sorted('asc')).toEqual(['Cheap', 'Dear', 'None']);
    });

    it.each([
      { page: 0 },
      { limit: 101 },
      { sortBy: 'passwordHash' },
      { category: 'BOAT' },
      { vaultId: 'not-a-uuid' },
    ])('rejects %o', async (query) => {
      await as(priya).list(query).expect(400);
    });
  });

  it('GET /api/items/brands lists each brand once', async () => {
    for (const brand of ['LG', 'lg', 'Samsung', null]) {
      await addItem(priya, { brand });
    }
    const res = await as(priya)
      .get(`/api/items/brands?vaultId=${priya.vaultId}`)
      .expect(200);
    expect(res.body.map((b: string) => b.toLowerCase())).toEqual([
      'lg',
      'samsung',
    ]);
  });

  describe('PATCH /api/items/:id', () => {
    it('changes only the fields sent, and clears optional ones', async () => {
      const { id } = await addItem(priya);
      const res = await as(priya)
        .edit(id, { name: 'New name', brand: null })
        .expect(200);
      expect(res.body).toMatchObject({
        ...phone,
        name: 'New name',
        brand: null,
      });
    });

    it.each([
      { name: null },
      { category: null },
      { purchaseDate: null },
      { currency: null },
      { vaultId: UNKNOWN_ID },
    ])('rejects %o', async (body) => {
      const { id } = await addItem(priya);
      await as(priya).edit(id, body).expect(400);
    });

    it('does not leave attributes that do not fit a new category', async () => {
      const { id } = await addItem(priya);
      await as(priya).edit(id, { category: 'AC' }).expect(400);
      const res = await as(priya)
        .edit(id, { category: 'AC', attributes: { tonnage: 1.5 } })
        .expect(200);
      expect(res.body.attributes).toEqual({ tonnage: 1.5 });
    });
  });

  describe('single item', () => {
    it('is gone after a delete', async () => {
      const { id } = await addItem(priya);
      await as(priya).remove(id).expect(204);
      await as(priya).get(`/api/items/${id}`).expect(404);
      await as(priya).remove(id).expect(404);
    });

    it('gives 400 for an id that is not a UUID', async () => {
      await as(priya).get('/api/items/abc').expect(400);
    });
  });
});

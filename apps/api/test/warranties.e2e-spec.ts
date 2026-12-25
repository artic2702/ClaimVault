import request from 'supertest';
import {
  addDays,
  toDbDate,
  todayInIndia,
  toIsoDate,
} from '../src/common/dates.js';
import { VaultRole } from '../src/generated/prisma/enums.js';
import { createTestApp, type TestContext, type TestUser } from './test-app.js';

type Method = 'get' | 'post' | 'put' | 'delete';

const UNKNOWN_ID = '11111111-1111-4111-8111-111111111111';
/** A date this many days from today. */
const day = (offset: number) =>
  toIsoDate(addDays(toDbDate(todayInIndia()), offset));

describe('Warranties (e2e)', () => {
  let ctx: TestContext;
  let priya: TestUser;
  let rahul: TestUser;
  let itemId: string;

  beforeAll(async () => {
    ctx = await createTestApp();
  });
  beforeEach(async () => {
    await ctx.reset();
    priya = await ctx.createUser('Priya');
    rahul = await ctx.createUser('Rahul');
    itemId = await addItem('Bedroom AC');
  });
  afterAll(async () => {
    await ctx?.app.close();
  });

  const call = (user: TestUser, method: Method, path: string, body?: object) =>
    request(ctx.app.getHttpServer())
      [method](`/api${path}`)
      .set('Cookie', user.cookie)
      .send(body);
  const addItem = async (name: string) => {
    const res = await call(priya, 'post', '/items', {
      vaultId: priya.vaultId,
      name,
      category: 'AC',
      purchaseDate: '2026-01-06',
    }).expect(201);
    return res.body.id as string;
  };
  const standard = {
    type: 'STANDARD',
    provider: 'Voltas',
    startDate: '2026-01-06',
    endDate: '2027-01-05',
    coverage: 'Parts and labour.',
    claimPhone: '1800 555 0100',
  };
  const extended = {
    type: 'EXTENDED',
    provider: 'Croma ZipCare',
    startDate: '2027-01-06',
    endDate: '2029-01-05',
  };
  const path = (id = itemId) => `/items/${id}/warranties`;
  const addWarranty = async (body: object, id = itemId) =>
    (await call(priya, 'post', path(id), body).expect(201)).body;
  /** An item whose warranty ends this many days from today. */
  const addEnding = async (name: string, offset: number) => {
    const id = await addItem(name);
    await addWarranty(
      { ...standard, startDate: '2020-01-01', endDate: day(offset) },
      id,
    );
  };
  const list = async (query: string) =>
    (
      await call(
        priya,
        'get',
        `/items?vaultId=${priya.vaultId}&${query}`,
      ).expect(200)
    ).body as { items: { name: string }[]; total: number };
  const names = async (query: string) =>
    (await list(query)).items.map(({ name }) => name);

  it('needs a signed-in user', async () => {
    await request(ctx.app.getHttpServer()).post(`/api${path()}`).expect(401);
  });

  it('adds a warranty and returns the item with it', async () => {
    const item = await addWarranty(standard);
    expect(item.warrantyEnd).toBe('2027-01-05');
    expect(item.warranties).toEqual([{ id: expect.any(String), ...standard }]);
    const { body } = await call(priya, 'get', `/items/${itemId}`).expect(200);
    expect(body.warranties).toEqual(item.warranties);
  });

  it('counts to the later end date of the two types', async () => {
    await addWarranty(extended);
    const item = await addWarranty(standard);
    expect(item.warrantyEnd).toBe('2029-01-05');
    expect(item.warranties.map((w: { type: string }) => w.type)).toEqual([
      'STANDARD',
      'EXTENDED',
    ]);
  });

  it('allows one warranty of each type', async () => {
    await addWarranty(standard);
    await call(priya, 'post', path(), standard).expect(409);

    const item = await addWarranty(extended);
    const id = item.warranties[1].id as string;
    await call(priya, 'put', `${path()}/${id}`, standard).expect(409);
  });

  it('replaces a warranty and clears what was left out', async () => {
    const [{ id }] = (await addWarranty(standard)).warranties;
    const { body } = await call(
      priya,
      'put',
      `${path()}/${id}`,
      extended,
    ).expect(200);
    expect(body.warrantyEnd).toBe('2029-01-05');
    expect(body.warranties).toEqual([
      { id, ...extended, coverage: null, claimPhone: null },
    ]);
  });

  it('goes back to the other end date, then to none, on delete', async () => {
    await addWarranty(standard);
    const item = await addWarranty(extended);
    const [first, second] = item.warranties as { id: string }[];

    const res = await call(priya, 'delete', `${path()}/${second.id}`);
    expect(res.status).toBe(200);
    expect(res.body.warrantyEnd).toBe('2027-01-05');
    const last = await call(priya, 'delete', `${path()}/${first.id}`);
    expect(last.body).toMatchObject({ warrantyEnd: null, warranties: [] });
  });

  it('keeps the later end date when two are added at once', async () => {
    for (let round = 0; round < 5; round++) {
      const id = await addItem(`Item ${round}`);
      await Promise.all([addWarranty(standard, id), addWarranty(extended, id)]);
      const { body } = await call(priya, 'get', `/items/${id}`);
      expect(body.warrantyEnd).toBe('2029-01-05');
    }
  });

  it('accepts a warranty of one day', async () => {
    await addWarranty({ ...standard, endDate: standard.startDate });
  });

  it.each([
    ['no provider', { provider: ' ' }],
    ['null provider', { provider: null }],
    ['unknown type', { type: 'LIFETIME' }],
    ['end before start', { endDate: '2026-01-05' }],
    ['a date that does not exist', { endDate: '2027-02-30' }],
    ['a mistyped year', { startDate: '0202-01-06' }],
    ['a date with a time', { endDate: '2027-01-05T00:00:00Z' }],
    ['letters as a phone number', { claimPhone: 'call me' }],
    ['an unknown field', { itemId: UNKNOWN_ID }],
  ])('rejects %s', async (_, change) => {
    await call(priya, 'post', path(), { ...standard, ...change }).expect(400);
  });

  it('hides warranties from people outside the vault', async () => {
    const [{ id }] = (await addWarranty(standard)).warranties;
    await call(rahul, 'post', path(), extended).expect(404);
    await call(rahul, 'put', `${path()}/${id}`, extended).expect(404);
    await call(rahul, 'delete', `${path()}/${id}`).expect(404);
    await call(rahul, 'get', `/items/summary?vaultId=${priya.vaultId}`).expect(
      404,
    );
  });

  it('does not reach a warranty through another item', async () => {
    const [{ id }] = (await addWarranty(standard)).warranties;
    const other = path(await addItem('Fridge'));
    await call(priya, 'put', `${other}/${id}`, extended).expect(404);
    await call(priya, 'delete', `${other}/${id}`).expect(404);
    await call(priya, 'delete', `${path()}/${UNKNOWN_ID}`).expect(404);
  });

  it('lets members add and edit, and delete only when allowed', async () => {
    const [{ id }] = (await addWarranty(standard)).warranties;
    const member = { vaultId: priya.vaultId, userId: rahul.id };
    await ctx.prisma.vaultMember.create({
      data: { ...member, role: VaultRole.MEMBER },
    });
    await call(rahul, 'put', `${path()}/${id}`, standard).expect(200);
    await call(rahul, 'post', path(), extended).expect(201);
    await call(rahul, 'delete', `${path()}/${id}`).expect(403);

    await ctx.prisma.vaultMember.update({
      where: { vaultId_userId: member },
      data: { canDelete: true },
    });
    await call(rahul, 'delete', `${path()}/${id}`).expect(200);
  });

  it('puts each end date in the right status', async () => {
    await addEnding('In 31 days', 31);
    await addEnding('In 30 days', 30);
    await addEnding('Today', 0);
    await addEnding('Yesterday', -1);

    const sorted = 'sortBy=warrantyEnd';
    expect(await names(`warranty=active&${sorted}`)).toEqual(['In 31 days']);
    expect(await names(`warranty=expiring&${sorted}`)).toEqual([
      'Today',
      'In 30 days',
    ]);
    expect(await names(`warranty=expired&${sorted}`)).toEqual(['Yesterday']);
    expect(await names(`warranty=none&${sorted}`)).toEqual(['Bedroom AC']);

    const { body } = await call(
      priya,
      'get',
      `/items/summary?vaultId=${priya.vaultId}`,
    ).expect(200);
    expect(body).toEqual({ active: 1, expiring: 2, expired: 1, none: 1 });
  });

  it('sorts by what ends first, across pages', async () => {
    await addEnding('Expired long ago', -400);
    await addEnding('Later', 200);
    await addEnding('Expired yesterday', -1);
    await addEnding('Soon', 3);
    await addEnding('Next year', 300);
    const expected = [
      'Soon',
      'Later',
      'Next year',
      'Expired yesterday',
      'Expired long ago',
      'Bedroom AC',
    ];

    // Every page size cuts the two halves of the list in another place.
    for (const limit of [1, 2, 4, 5, 6, 10]) {
      const seen: string[] = [];
      for (let page = 1; seen.length < expected.length; page++) {
        const result = await list(
          `sortBy=warrantyEnd&limit=${limit}&page=${page}`,
        );
        expect(result.total).toBe(expected.length);
        expect(result.items.length).toBeGreaterThan(0);
        seen.push(...result.items.map(({ name }) => name));
      }
      expect(seen).toEqual(expected);
    }
    expect(await list('sortBy=warrantyEnd&limit=4&page=9')).toMatchObject({
      items: [],
      total: 6,
    });
  });

  it('combines the status with search', async () => {
    await addEnding('Hall TV', 5);
    await addEnding('Kitchen mixer', 5);
    expect(
      await names('warranty=expiring&search=tv&sortBy=warrantyEnd'),
    ).toEqual(['Hall TV']);
    await call(
      priya,
      'get',
      `/items?vaultId=${priya.vaultId}&warranty=soon`,
    ).expect(400);
  });

  it('is deleted with its item', async () => {
    await addWarranty(standard);
    await call(priya, 'delete', `/items/${itemId}`).expect(204);
    expect(await ctx.prisma.warranty.count()).toBe(0);
  });
});

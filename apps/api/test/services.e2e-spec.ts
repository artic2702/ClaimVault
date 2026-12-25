import request from 'supertest';
import {
  addDays,
  toDbDate,
  todayInIndia,
  toIsoDate,
} from '../src/common/dates.js';
import { VaultRole } from '../src/generated/prisma/enums.js';
import { FileCleanupService } from '../src/storage/file-cleanup.service.js';
import { createTestApp, type TestContext, type TestUser } from './test-app.js';

type Method = 'get' | 'post' | 'put' | 'delete';

interface ServiceBody {
  id: string;
  description: string;
  bill: { id: string; url: string } | null;
}

const JPEG = Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4]);
const UNKNOWN_ID = '11111111-1111-4111-8111-111111111111';
const HOUR = 60 * 60 * 1000;

describe('Service history (e2e)', () => {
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
  const service = {
    type: 'SERVICE',
    date: '2026-05-02',
    description: 'Filter cleaning and gas check.',
    cost: 599,
    centre: 'Voltas Care, Andheri',
  };
  const path = (id = itemId) => `/items/${id}/services`;
  const add = async (body: object = {}, user = priya) =>
    (await call(user, 'post', path(), { ...service, ...body }).expect(201))
      .body as ServiceBody;
  const list = async (user = priya) =>
    (await call(user, 'get', path()).expect(200)).body as ServiceBody[];
  const keyOf = async (id: string) =>
    (await ctx.prisma.itemPhoto.findUniqueOrThrow({ where: { id } }))
      .storageKey;
  /** Uploads a photo, as the form does before the record is saved. */
  const upload = async ({
    type = 'SERVICE_BILL',
    id: item = itemId,
    complete = true,
  } = {}) => {
    const { body } = await call(priya, 'post', `/items/${item}/photos`, {
      type,
      size: JPEG.length,
    }).expect(201);
    const id = body.id as string;
    ctx.storage.files.set(await keyOf(id), JPEG);
    if (complete) {
      await call(priya, 'post', `/items/${item}/photos/${id}/complete`).expect(
        200,
      );
    }
    return id;
  };
  const joinVault = (canDelete: boolean) =>
    ctx.prisma.vaultMember.create({
      data: {
        vaultId: priya.vaultId,
        userId: rahul.id,
        role: VaultRole.MEMBER,
        canDelete,
      },
    });
  const cleanUp = () => ctx.app.get(FileCleanupService).run();

  describe('records', () => {
    it('needs a signed-in user', async () => {
      await request(ctx.app.getHttpServer()).get(`/api${path()}`).expect(401);
    });

    it('saves every field', async () => {
      expect(await add()).toEqual({
        ...service,
        id: expect.any(String),
        cost: '599.00',
        bill: null,
      });
    });

    it('lists the newest date first', async () => {
      await add({ description: 'B' });
      await add({ description: 'C', date: '2026-09-18' });
      await add({ description: 'A', date: '2026-02-01' });
      expect((await list()).map((r) => r.description)).toEqual(['C', 'B', 'A']);
    });

    it.each([{ cost: null }, { cost: '' }, { cost: undefined }])(
      'saves no cost as null: %j',
      async (body) => {
        expect(await add(body)).toMatchObject({ cost: null });
      },
    );

    it('clears what is left out when replacing', async () => {
      const { id } = await add();
      const { cost: _cost, centre: _centre, ...rest } = service;
      const res = await call(priya, 'put', `${path()}/${id}`, {
        ...rest,
        type: 'CLAIM',
      }).expect(200);
      expect(res.body).toMatchObject({
        type: 'CLAIM',
        cost: null,
        centre: null,
      });
    });

    it('accepts today and refuses tomorrow', async () => {
      const today = todayInIndia();
      await add({ date: today });
      const tomorrow = toIsoDate(addDays(toDbDate(today), 1));
      await call(priya, 'post', path(), { ...service, date: tomorrow }).expect(
        400,
      );
    });

    it.each([
      { type: 'CLEANING' },
      { date: '2026-02-30' },
      { date: '0226-05-02' },
      { date: undefined },
      { description: '   ' },
      { description: 'x'.repeat(1001) },
      { cost: -1 },
      { cost: '10.999' },
      { cost: 'free' },
      { centre: 'x'.repeat(151) },
      { billPhotoId: 'abc' },
      { itemId: UNKNOWN_ID },
    ])('refuses %j', async (body) => {
      await call(priya, 'post', path(), { ...service, ...body }).expect(400);
      expect(await list()).toEqual([]);
    });

    it('goes with its item', async () => {
      await add();
      await call(priya, 'delete', `/items/${itemId}`).expect(204);
      expect(await ctx.prisma.serviceRecord.count()).toBe(0);
    });
  });

  describe('who may do what', () => {
    it('hides everything from strangers', async () => {
      const { id } = await add();
      await call(rahul, 'get', path()).expect(404);
      await call(rahul, 'post', path(), service).expect(404);
      await call(rahul, 'put', `${path()}/${id}`, service).expect(404);
      await call(rahul, 'delete', `${path()}/${id}`).expect(404);
      expect(await list()).toHaveLength(1);
    });

    it('lets members add and edit, but not delete', async () => {
      await joinVault(false);
      const { id } = await add({}, rahul);
      await call(rahul, 'put', `${path()}/${id}`, service).expect(200);
      await call(rahul, 'delete', `${path()}/${id}`).expect(403);
      await call(priya, 'delete', `${path()}/${id}`).expect(204);
      await call(priya, 'delete', `${path()}/${id}`).expect(404);
    });

    it('lets members with delete permission delete', async () => {
      await joinVault(true);
      const { id } = await add();
      await call(rahul, 'delete', `${path()}/${id}`).expect(204);
    });

    it('checks that the record belongs to the item in the address', async () => {
      const { id } = await add();
      const other = await addItem('Fridge');
      await call(priya, 'put', `${path(other)}/${id}`, service).expect(404);
      await call(priya, 'delete', `${path(other)}/${id}`).expect(404);
    });
  });

  describe('bill photo', () => {
    it('shows with its record, and not with the photos of the item', async () => {
      const billPhotoId = await upload();
      const record = await add({ billPhotoId });
      expect(record.bill).toMatchObject({
        id: billPhotoId,
        url: expect.stringContaining('https://'),
      });
      expect((await list())[0].bill?.id).toBe(billPhotoId);
      const photos = await call(priya, 'get', `/items/${itemId}/photos`);
      expect(photos.body).toEqual([]);
    });

    it('stays when other fields change', async () => {
      const billPhotoId = await upload();
      const { id } = await add({ billPhotoId });
      const res = await call(priya, 'put', `${path()}/${id}`, {
        ...service,
        cost: 700,
        billPhotoId,
      }).expect(200);
      expect(res.body.bill.id).toBe(billPhotoId);
    });

    it('is deleted with its file when replaced or removed', async () => {
      const first = await upload();
      const second = await upload();
      const [firstKey, secondKey] = [await keyOf(first), await keyOf(second)];
      const { id } = await add({ billPhotoId: first });

      await call(priya, 'put', `${path()}/${id}`, {
        ...service,
        billPhotoId: second,
      }).expect(200);
      await vi.waitFor(() =>
        expect([...ctx.storage.files.keys()]).toEqual([secondKey]),
      );
      expect(firstKey).not.toBe(secondKey);

      await call(priya, 'put', `${path()}/${id}`, service).expect(200);
      await vi.waitFor(() => expect(ctx.storage.files.size).toBe(0));
      expect((await list())[0].bill).toBeNull();
    });

    it('goes with its record, also from S3', async () => {
      const { id } = await add({ billPhotoId: await upload() });
      await call(priya, 'delete', `${path()}/${id}`).expect(204);
      await vi.waitFor(() => expect(ctx.storage.files.size).toBe(0));
      expect(await ctx.prisma.itemPhoto.count()).toBe(0);
    });

    it('can be added by a member, but not taken away', async () => {
      await joinVault(false);
      const { id } = await add();
      const billPhotoId = await upload();
      const url = `${path()}/${id}`;
      await call(rahul, 'put', url, { ...service, billPhotoId }).expect(200);
      await call(rahul, 'put', url, { ...service, cost: 1 }).expect(403);
      // The whole change is refused, not only the photo.
      expect((await list())[0]).toMatchObject({
        cost: '599.00',
        bill: { id: billPhotoId },
      });
    });

    it('refuses a photo that is not a free bill of this item', async () => {
      const other = await addItem('Fridge');
      const taken = await upload();
      await add({ billPhotoId: taken });
      for (const billPhotoId of [
        UNKNOWN_ID,
        taken,
        await upload({ type: 'RECEIPT' }),
        await upload({ id: other }),
        await upload({ complete: false }),
      ]) {
        await call(priya, 'post', path(), { ...service, billPhotoId }).expect(
          400,
        );
      }
      expect(await list()).toHaveLength(1);
    });

    it('goes to one record when two are saved at once', async () => {
      const billPhotoId = await upload();
      const body = { ...service, billPhotoId };
      const results = await Promise.all([
        call(priya, 'post', path(), body),
        call(priya, 'post', path(), body),
      ]);
      expect(results.map((r) => r.status).sort((a, b) => a - b)).toEqual([
        201, 400,
      ]);
      expect(await list()).toHaveLength(1);
    });

    it('is cleaned up a day after it was added to a form never saved', async () => {
      const unsaved = await upload();
      const saved = await upload();
      await add({ billPhotoId: saved });
      const age = (hours: number) =>
        ctx.prisma.itemPhoto.updateMany({
          data: { createdAt: new Date(Date.now() - hours * HOUR) },
        });
      await age(23);
      await cleanUp();
      expect(await ctx.prisma.itemPhoto.count()).toBe(2);
      await age(25);
      await cleanUp();
      const left = await ctx.prisma.itemPhoto.findMany();
      expect(left.map(({ id }) => id)).toEqual([saved]);
      await call(priya, 'post', path(), {
        ...service,
        billPhotoId: unsaved,
      }).expect(400);
    });

    it('does not use up the places for other photos', async () => {
      await ctx.prisma.itemPhoto.createMany({
        data: Array.from({ length: 20 }, (_, i) => ({
          itemId,
          type: 'RECEIPT' as const,
          size: 8,
          storageKey: `items/${itemId}/${i}.jpg`,
        })),
      });
      await add({ billPhotoId: await upload() });
      await call(priya, 'post', `/items/${itemId}/photos`, {
        type: 'RECEIPT',
        size: 8,
      }).expect(409);
    });
  });
});

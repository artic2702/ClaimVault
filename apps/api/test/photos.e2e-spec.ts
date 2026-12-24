import request from 'supertest';
import { VaultRole } from '../src/generated/prisma/enums.js';
import { FileCleanupService } from '../src/storage/file-cleanup.service.js';
import { createTestApp, type TestContext, type TestUser } from './test-app.js';

type Method = 'get' | 'post' | 'patch' | 'delete';

const JPEG = Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4]);
const HTML = new TextEncoder().encode('<script>');
const UNKNOWN_ID = '11111111-1111-4111-8111-111111111111';

describe('Photos (e2e)', () => {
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
    itemId = await addItem();
  });
  afterAll(async () => {
    await ctx.app.close();
  });

  const call = (user: TestUser, method: Method, path: string, body?: object) =>
    request(ctx.app.getHttpServer())
      [method](`/api${path}`)
      .set('Cookie', user.cookie)
      .send(body);
  const addItem = async () => {
    const res = await call(priya, 'post', '/items', {
      vaultId: priya.vaultId,
      name: 'Bedroom AC',
      category: 'AC',
      purchaseDate: '2026-01-06',
    }).expect(201);
    return res.body.id as string;
  };
  const photosPath = () => `/items/${itemId}/photos`;
  const cleanUp = () => ctx.app.get(FileCleanupService).run();
  const keyOf = async (id: string) =>
    (await ctx.prisma.itemPhoto.findUniqueOrThrow({ where: { id } }))
      .storageKey;

  /** Step 1, then the browser's own upload to S3. */
  const upload = async (type = 'RECEIPT', file = JPEG) => {
    const { body } = await call(priya, 'post', photosPath(), {
      type,
      size: JPEG.length,
    }).expect(201);
    const id = body.id as string;
    const key = await keyOf(id);
    ctx.storage.files.set(key, file);
    return { id, key };
  };
  const addPhoto = async (type?: string) => {
    const photo = await upload(type);
    await call(priya, 'post', `${photosPath()}/${photo.id}/complete`).expect(
      200,
    );
    return photo;
  };
  const list = async (user = priya) =>
    (await call(user, 'get', photosPath()).expect(200)).body as {
      id: string;
      type: string;
      url: string;
    }[];
  const joinVault = (canDelete: boolean) =>
    ctx.prisma.vaultMember.create({
      data: {
        vaultId: priya.vaultId,
        userId: rahul.id,
        role: VaultRole.MEMBER,
        canDelete,
      },
    });

  it('needs a signed-in user', async () => {
    const server = ctx.app.getHttpServer();
    await request(server).get(`/api${photosPath()}`).expect(401);
    await request(server).post(`/api${photosPath()}`).expect(401);
  });

  it('shows a photo only after its file has arrived', async () => {
    const { id, key } = await upload();
    expect(await list()).toEqual([]);

    await call(priya, 'post', `${photosPath()}/${id}/complete`).expect(200);
    expect(await list()).toEqual([
      expect.objectContaining({
        id,
        type: 'RECEIPT',
        url: `https://fake/${key}`,
      }),
    ]);
    // Repeating it is harmless.
    await call(priya, 'post', `${photosPath()}/${id}/complete`).expect(200);
    expect(await list()).toHaveLength(1);
  });

  it('keeps the photo waiting when the file is not there yet', async () => {
    const { id, key } = await upload();
    ctx.storage.files.delete(key);
    await call(priya, 'post', `${photosPath()}/${id}/complete`).expect(409);
    ctx.storage.files.set(key, JPEG);
    await call(priya, 'post', `${photosPath()}/${id}/complete`).expect(200);
  });

  it.each([
    ['not a JPEG', HTML],
    ['the wrong size', JPEG.slice(0, 5)],
  ])('refuses and removes a file that is %s', async (_, file) => {
    const { id, key } = await upload('RECEIPT', file);
    await call(priya, 'post', `${photosPath()}/${id}/complete`).expect(400);
    await cleanUp();
    expect(ctx.storage.files.has(key)).toBe(false);
    expect(await list()).toEqual([]);
  });

  it.each([
    {},
    { type: 'SELFIE', size: 10 },
    { type: 'RECEIPT', size: 0 },
    { type: 'RECEIPT', size: 1.5 },
    { type: 'RECEIPT', size: 5 * 1024 * 1024 + 1 },
    { type: 'RECEIPT', size: 10, storageKey: 'items/x.jpg' },
  ])('rejects %j', async (body) => {
    await call(priya, 'post', photosPath(), body).expect(400);
  });

  it('stops at 20 photos', async () => {
    await ctx.prisma.itemPhoto.createMany({
      data: Array.from({ length: 20 }, (_, i) => ({
        itemId,
        type: 'OTHER' as const,
        size: 1,
        storageKey: `items/${itemId}/${i}.jpg`,
      })),
    });
    await call(priya, 'post', photosPath(), {
      type: 'RECEIPT',
      size: 10,
    }).expect(409);
  });

  it('hides photos from people outside the vault', async () => {
    const { id } = await addPhoto();
    const waiting = await upload();
    const path = photosPath();
    await call(rahul, 'get', path).expect(404);
    await call(rahul, 'post', path, { type: 'RECEIPT', size: 10 }).expect(404);
    await call(rahul, 'post', `${path}/${waiting.id}/complete`).expect(404);
    await call(rahul, 'delete', `${path}/${id}`).expect(404);
    expect(await list()).toHaveLength(1);
  });

  it('does not reach a photo through another item', async () => {
    const { id } = await addPhoto();
    const otherItem = await addItem();
    const path = `/items/${otherItem}/photos/${id}`;
    await call(priya, 'post', `${path}/complete`).expect(404);
    await call(priya, 'delete', path).expect(404);
    await call(priya, 'delete', `${photosPath()}/${UNKNOWN_ID}`).expect(404);
  });

  it('lets members add and view, and delete only when allowed', async () => {
    const { id } = await addPhoto();
    await joinVault(false);
    expect(await list(rahul)).toHaveLength(1);
    await call(rahul, 'post', photosPath(), {
      type: 'PRODUCT',
      size: 10,
    }).expect(201);
    await call(rahul, 'delete', `${photosPath()}/${id}`).expect(403);

    await ctx.prisma.vaultMember.updateMany({
      where: { userId: rahul.id, role: VaultRole.MEMBER },
      data: { canDelete: true },
    });
    await call(rahul, 'delete', `${photosPath()}/${id}`).expect(204);
    expect(await list()).toEqual([]);
  });

  it('gives items their newest product photo', async () => {
    const get = async () => (await call(priya, 'get', `/items/${itemId}`)).body;
    expect((await get()).photoUrl).toBeNull();
    await addPhoto('RECEIPT');
    await upload('PRODUCT');
    expect((await get()).photoUrl).toBeNull();

    await addPhoto('PRODUCT');
    const { key } = await addPhoto('PRODUCT');
    expect((await get()).photoUrl).toBe(`https://fake/${key}`);
    const { body } = await call(
      priya,
      'get',
      `/items?vaultId=${priya.vaultId}`,
    );
    expect(body.items[0].photoUrl).toBe(`https://fake/${key}`);
  });

  it.each([
    ['photo', (id: string) => `${photosPath()}/${id}`],
    ['item', () => `/items/${itemId}`],
  ])('removes the file when the %s is deleted', async (_, path) => {
    const { id, key } = await addPhoto();
    await call(priya, 'delete', path(id)).expect(204);
    await cleanUp();
    expect(ctx.storage.files.has(key)).toBe(false);
  });

  it('removes the files when a vault or an account is deleted', async () => {
    await addPhoto();
    await upload();
    await ctx.prisma.user.delete({ where: { id: priya.id } });
    await cleanUp();
    expect(ctx.storage.files.size).toBe(0);
  });

  it('deletes the item even while storage is down, and the file later', async () => {
    const { key } = await addPhoto();
    ctx.storage.isDown = true;
    await call(priya, 'delete', `/items/${itemId}`).expect(204);
    await cleanUp();
    expect(ctx.storage.files.has(key)).toBe(true);

    ctx.storage.isDown = false;
    await cleanUp();
    expect(ctx.storage.files.has(key)).toBe(false);
  });

  it('also removes a file that arrives after its photo was deleted', async () => {
    const { id, key } = await upload();
    await call(priya, 'delete', `${photosPath()}/${id}`).expect(204);
    await cleanUp();
    ctx.storage.files.set(key, JPEG);
    await cleanUp();
    expect(ctx.storage.files.has(key)).toBe(false);

    // Once upload links have run out, there is nothing left to remember.
    await ctx.prisma.deletedFile.updateMany({
      data: { deletedAt: new Date(Date.now() - 11 * 60_000) },
    });
    await cleanUp();
    expect(await ctx.prisma.deletedFile.count()).toBe(0);
  });

  it('clears uploads that were never finished, but not running ones', async () => {
    const old = await upload();
    const running = await upload();
    await ctx.prisma.itemPhoto.update({
      where: { id: old.id },
      data: { createdAt: new Date(Date.now() - 2 * 60 * 60_000) },
    });
    await cleanUp();
    expect([...ctx.storage.files.keys()]).toEqual([running.key]);
  });
});

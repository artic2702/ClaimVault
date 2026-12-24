import request from 'supertest';
import { createTestApp, type TestContext, type TestUser } from './test-app.js';

type Method = 'get' | 'post' | 'patch' | 'delete';

const WRONG_CODE = 'ZZZZ9999';

describe('Family vaults (e2e)', () => {
  let ctx: TestContext;
  let priya: TestUser;
  let rahul: TestUser;
  let meera: TestUser;

  beforeAll(async () => {
    ctx = await createTestApp();
  });
  beforeEach(async () => {
    await ctx.reset();
    priya = await ctx.createUser('Priya');
    rahul = await ctx.createUser('Rahul');
    meera = await ctx.createUser('Meera');
  });
  afterAll(async () => {
    await ctx.app.close();
  });

  const call = (user: TestUser, method: Method, path: string, body?: object) =>
    request(ctx.app.getHttpServer())
      [method](`/api${path}`)
      .set('Cookie', user.cookie)
      .send(body);

  /** Priya's vault with an active invite code. */
  const createFamily = async () => {
    const vault = await call(priya, 'post', '/vaults', {
      name: 'Sharma family',
    }).expect(201);
    const id = vault.body.id as string;
    const invite = await call(priya, 'post', `/vaults/${id}/invite`).expect(
      201,
    );
    return { id, code: invite.body.code as string };
  };
  const join = (user: TestUser, code: string) =>
    call(user, 'post', '/vaults/join', { code });
  const addItem = async (user: TestUser, vaultId: string) => {
    const res = await call(user, 'post', '/items', {
      vaultId,
      name: 'Living room TV',
      category: 'TV',
      purchaseDate: '2026-01-06',
    }).expect(201);
    return res.body.id as string;
  };

  it('needs a signed-in user', async () => {
    await request(ctx.app.getHttpServer()).post('/api/vaults').expect(401);
    await request(ctx.app.getHttpServer()).post('/api/vaults/join').expect(401);
  });

  it('creates a family vault next to the personal one', async () => {
    const { id } = await createFamily();
    const { body } = await call(priya, 'get', '/vaults').expect(200);
    expect(body).toEqual([
      expect.objectContaining({ id: priya.vaultId, kind: 'PERSONAL' }),
      {
        id,
        name: 'Sharma family',
        kind: 'FAMILY',
        role: 'OWNER',
        canDelete: true,
      },
    ]);
  });

  it.each([{}, { name: '  ' }, { name: 'x'.repeat(61) }, { name: null }])(
    'rejects the vault name in %j',
    async (body) => {
      await call(priya, 'post', '/vaults', body).expect(400);
    },
  );

  it('previews and joins with a code typed loosely', async () => {
    const { id, code } = await createFamily();
    const typed = `${code.slice(0, 4)}-${code.slice(4)}`.toLowerCase();

    const preview = await call(rahul, 'get', `/vaults/invites/${typed}`);
    expect(preview.body).toEqual({
      vaultId: id,
      vaultName: 'Sharma family',
      ownerName: 'Priya',
      alreadyMember: false,
    });

    const joined = await join(rahul, typed).expect(200);
    expect(joined.body).toMatchObject({ id, role: 'MEMBER', canDelete: false });
  });

  it('keeps the role when someone joins again, even at the same time', async () => {
    const { id, code } = await createFamily();
    await join(priya, code).expect(200);
    const both = await Promise.all([join(rahul, code), join(rahul, code)]);
    expect(both.map((res) => res.status)).toEqual([200, 200]);

    const { body } = await call(priya, 'get', `/vaults/${id}`).expect(200);
    expect(body.members).toEqual([
      expect.objectContaining({ name: 'Priya', role: 'OWNER' }),
      expect.objectContaining({ name: 'Rahul', role: 'MEMBER' }),
    ]);
  });

  it('refuses wrong, expired, replaced and cancelled codes', async () => {
    const { id, code } = await createFamily();
    await join(rahul, 'short').expect(400);
    await join(rahul, WRONG_CODE).expect(404);

    await ctx.prisma.vault.update({
      where: { id },
      data: { inviteExpiresAt: new Date(Date.now() - 1000) },
    });
    await join(rahul, code).expect(404);
    await call(rahul, 'get', `/vaults/invites/${code}`).expect(404);

    const next = await call(priya, 'post', `/vaults/${id}/invite`).expect(201);
    await join(rahul, code).expect(404);

    await call(priya, 'delete', `/vaults/${id}/invite`).expect(204);
    await join(rahul, next.body.code).expect(404);
  });

  it('shows the code and emails only to the owner', async () => {
    const { id, code } = await createFamily();
    await join(rahul, code).expect(200);

    const owner = await call(priya, 'get', `/vaults/${id}`).expect(200);
    expect(owner.body.invite.code).toBe(code);
    expect(owner.body.members[1].email).toBe('rahul@example.com');

    const member = await call(rahul, 'get', `/vaults/${id}`).expect(200);
    expect(member.body.invite).toBeNull();
    expect(JSON.stringify(member.body)).not.toContain('@example.com');
  });

  it('lets members add and edit, and delete only while allowed', async () => {
    const { id, code } = await createFamily();
    await join(rahul, code).expect(200);
    const itemId = await addItem(rahul, id);
    await call(rahul, 'patch', `/items/${itemId}`, { name: 'TV' }).expect(200);
    await call(rahul, 'delete', `/items/${itemId}`).expect(403);

    const allow = (canDelete: unknown) =>
      call(priya, 'patch', `/vaults/${id}/members/${rahul.id}`, { canDelete });
    await allow('yes').expect(400);
    await allow(true).expect(204);
    await allow(false).expect(204);
    await call(rahul, 'delete', `/items/${itemId}`).expect(403);
    await allow(true).expect(204);
    await call(rahul, 'delete', `/items/${itemId}`).expect(204);
  });

  /** Everything only an owner may do, on the given vault. */
  const ownerActions = (id: string): [Method, string, object?][] => [
    ['patch', `/vaults/${id}`, { name: 'Mine' }],
    ['delete', `/vaults/${id}`],
    ['post', `/vaults/${id}/invite`],
    ['delete', `/vaults/${id}/invite`],
    ['patch', `/vaults/${id}/members/${rahul.id}`, { canDelete: true }],
    ['delete', `/vaults/${id}/members/${priya.id}`],
  ];

  it('gives members 403 and strangers 404 for owner actions', async () => {
    const { id, code } = await createFamily();
    await join(rahul, code).expect(200);
    for (const [method, path, body] of ownerActions(id)) {
      await call(rahul, method, path, body).expect(403);
      await call(meera, method, path, body).expect(404);
    }
    await call(meera, 'get', `/vaults/${id}`).expect(404);
    const { body } = await call(priya, 'get', `/vaults/${id}`).expect(200);
    expect(body).toMatchObject({ name: 'Sharma family', invite: { code } });
    expect(body.members).toHaveLength(2);
  });

  it('never lets a personal vault be shared, renamed or deleted', async () => {
    const id = rahul.vaultId;
    for (const [method, path, body] of ownerActions(id)) {
      await call(rahul, method, path, body).expect(400);
    }
    await call(rahul, 'delete', `/vaults/${id}/members/${rahul.id}`).expect(
      409,
    );
  });

  it('cuts off a removed member and cancels the code they know', async () => {
    const { id, code } = await createFamily();
    await join(rahul, code).expect(200);
    const itemId = await addItem(rahul, id);

    const path = `/vaults/${id}/members/${rahul.id}`;
    await call(priya, 'delete', path).expect(204);
    await call(rahul, 'get', `/items/${itemId}`).expect(404);
    await call(rahul, 'get', `/items?vaultId=${id}`).expect(404);
    await join(rahul, code).expect(404);
    // What they added stays with the family.
    await call(priya, 'get', `/items/${itemId}`).expect(200);
  });

  it('keeps the code when the person to remove is not a member', async () => {
    const { id, code } = await createFamily();
    const path = `/vaults/${id}/members/${meera.id}`;
    await call(priya, 'delete', path).expect(404);
    await join(rahul, code).expect(200);
  });

  it('lets members leave, but not the owner', async () => {
    const { id, code } = await createFamily();
    await join(rahul, code).expect(200);
    await call(rahul, 'delete', `/vaults/${id}/members/${rahul.id}`).expect(
      204,
    );
    await call(rahul, 'get', `/vaults/${id}`).expect(404);
    await call(priya, 'delete', `/vaults/${id}/members/${priya.id}`).expect(
      409,
    );
  });

  it('renames and deletes a vault without touching other vaults', async () => {
    const { id } = await createFamily();
    await addItem(priya, id);
    const personalItem = await addItem(priya, priya.vaultId);

    const renamed = await call(priya, 'patch', `/vaults/${id}`, {
      name: ' Home ',
    }).expect(200);
    expect(renamed.body.name).toBe('Home');

    await call(priya, 'delete', `/vaults/${id}`).expect(204);
    await call(priya, 'get', `/vaults/${id}`).expect(404);
    await call(priya, 'get', `/items/${personalItem}`).expect(200);
    expect(await ctx.prisma.item.count()).toBe(1);
  });

  it('lets one person be in several family vaults', async () => {
    const first = await createFamily();
    const second = await createFamily();
    await join(rahul, first.code).expect(200);
    await join(rahul, second.code).expect(200);
    await addItem(rahul, first.id);

    const { body } = await call(rahul, 'get', '/vaults').expect(200);
    expect(body).toHaveLength(3);
    const list = await call(rahul, 'get', `/items?vaultId=${second.id}`);
    expect(list.body.total).toBe(0);
  });
});

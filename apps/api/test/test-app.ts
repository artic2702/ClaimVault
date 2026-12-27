import type { INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import { ThrottlerStorage } from '@nestjs/throttler';
import type { App } from 'supertest/types.js';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/configure-app.js';
import { EmailService } from '../src/email/email.service.js';
import { PushService } from '../src/push/push.service.js';
import { PrismaService } from '../src/prisma/prisma.service.js';
import { StorageService } from '../src/storage/storage.service.js';
import { UsersService } from '../src/users/users.service.js';
import { FakeEmail } from './fake-email.js';
import { FakePush } from './fake-push.js';
import { FakeStorage } from './fake-storage.js';

export interface TestUser {
  id: string;
  /** Id of the user's personal vault. */
  vaultId: string;
  /** Value for the Cookie header. */
  cookie: string;
}

export interface TestContext {
  app: INestApplication<App>;
  prisma: PrismaService;
  storage: FakeStorage;
  email: FakeEmail;
  push: FakePush;
  /** With a confirmed email, so reminders can reach them. */
  createUser(name: string): Promise<TestUser>;
  reset(): Promise<void>;
}

export async function createTestApp(): Promise<TestContext> {
  const storage = new FakeStorage();
  const email = new FakeEmail();
  const push = new FakePush();
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(StorageService)
    .useValue(storage)
    .overrideProvider(EmailService)
    .useValue(email)
    .overrideProvider(PushService)
    .useValue(push)
    // Rate limits would otherwise fail tests that send many quick requests.
    .overrideProvider(ThrottlerStorage)
    .useValue({
      increment: () =>
        Promise.resolve({
          totalHits: 1,
          timeToExpire: 60,
          isBlocked: false,
          timeToBlockExpire: 0,
        }),
    })
    .compile();

  const app = moduleRef.createNestApplication<INestApplication<App>>();
  configureApp(app);
  await app.init();

  const prisma = app.get(PrismaService);
  const [{ name }] = await prisma.$queryRaw<{ name: string }[]>`
    SELECT current_database()::text AS name`;
  if (!name.endsWith('_test')) {
    throw new Error(`Refusing to run tests against database "${name}"`);
  }

  return {
    app,
    prisma,
    storage,
    email,
    push,
    async createUser(userName) {
      const user = await app.get(UsersService).create({
        email: `${userName.toLowerCase()}@example.com`,
        passwordHash: 'not-a-real-hash',
        name: userName,
      });
      await prisma.user.update({
        where: { id: user.id },
        data: { emailConfirmedAt: new Date() },
      });
      const token = await app.get(JwtService).signAsync(
        { sub: user.id, email: user.email },
        {
          secret: app.get(ConfigService).get<string>('JWT_ACCESS_SECRET'),
          expiresIn: 900,
        },
      );
      const vault = await prisma.vault.findUniqueOrThrow({
        where: { personalForUserId: user.id },
      });
      return {
        id: user.id,
        vaultId: vault.id,
        cookie: `access_token=${token}`,
      };
    },
    async reset() {
      await prisma.vault.deleteMany();
      await prisma.user.deleteMany();
      await prisma.deletedFile.deleteMany();
      storage.reset();
      email.reset();
      push.reset();
    },
  };
}

import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { BadRequestException, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Env } from '../config/env.schema.js';
import { buildEmail } from '../email/email-layout.js';
import { EmailService } from '../email/email.service.js';
import type { EmailLink, User } from '../generated/prisma/client.js';
import type { EmailLinkPurpose } from '../generated/prisma/enums.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { LINK_EMAILS } from './link-emails.js';

/** Nobody's inbox can be filled by asking again and again. */
const WAIT = 60_000;

const hash = (token: string) =>
  createHash('sha256').update(token).digest('hex');

/** Links that prove someone can read the email of an account. */
@Injectable()
export class EmailLinksService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly email: EmailService,
    private readonly config: ConfigService<Env, true>,
  ) {}

  get isEnabled(): boolean {
    return this.email.isEnabled;
  }

  /**
   * Replaces the older link. Does nothing within a minute of the last one, and
   * throws if the email could not be sent.
   */
  async send(
    user: Pick<User, 'id' | 'email'>,
    purpose: EmailLinkPurpose,
  ): Promise<void> {
    const { page, lifetime, content } = LINK_EMAILS[purpose];
    // Only the hash is stored, so a copy of the database opens no account.
    const token = randomBytes(32).toString('base64url');
    const id = randomUUID();
    const now = Date.now();
    const [, { count }] = await this.prisma.$transaction([
      this.prisma.emailLink.deleteMany({
        where: {
          userId: user.id,
          purpose,
          createdAt: { lt: new Date(now - WAIT) },
        },
      }),
      // A recent link is still there, so the unique index skips this one.
      this.prisma.emailLink.createMany({
        data: {
          id,
          userId: user.id,
          purpose,
          tokenHash: hash(token),
          createdAt: new Date(now),
          expiresAt: new Date(now + lifetime),
        },
        skipDuplicates: true,
      }),
    ]);
    if (count === 0) return;

    const url = new URL(page, this.config.get('WEB_URL', { infer: true }));
    url.searchParams.set('token', token);
    const { buttonLabel, ...rest } = content;
    try {
      await this.email.send(
        buildEmail({
          ...rest,
          to: user.email,
          button: { label: buttonLabel, url: url.href },
        }),
        id,
      );
    } catch (error) {
      // So the user can try again at once.
      await this.prisma.emailLink.deleteMany({ where: { id } });
      throw error;
    }
  }

  /** Throws if the link is unknown, used, replaced or too old. */
  async find(
    token: string,
    purpose: EmailLinkPurpose,
  ): Promise<EmailLink & { user: User }> {
    const link = await this.prisma.emailLink.findFirst({
      where: {
        tokenHash: hash(token),
        purpose,
        expiresAt: { gt: new Date() },
      },
      include: { user: true },
    });
    if (!link) throw this.deadLink();
    return link;
  }

  deadLink(): BadRequestException {
    return new BadRequestException(
      'This link is too old or was already used. Ask for a new one.',
    );
  }
}

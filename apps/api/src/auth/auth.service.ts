import {
  ConflictException,
  Injectable,
  Logger,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import bcrypt from 'bcrypt';
import { createHash, randomUUID } from 'node:crypto';
import type { Env } from '../config/env.schema.js';
import type { User } from '../generated/prisma/client.js';
import { EmailLinkPurpose } from '../generated/prisma/enums.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { UsersService } from '../users/users.service.js';
import type { LoginDto } from './dto/login.dto.js';
import type { RegisterDto } from './dto/register.dto.js';
import { EmailLinksService } from './email-links.service.js';

const BCRYPT_ROUNDS = 12;
export const ACCESS_TOKEN_TTL_SECONDS = 15 * 60; // 15 minutes
export const REFRESH_TOKEN_TTL_SECONDS = 7 * 24 * 60 * 60; // 7 days

export interface PublicUser {
  id: string;
  email: string;
  name: string;
  isEmailConfirmed: boolean;
  createdAt: Date;
}

export interface JwtPayload {
  sub: string;
  email: string;
}

export interface AuthTokensResult {
  user: PublicUser;
  accessToken: string;
  refreshToken: string;
}

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    private readonly usersService: UsersService,
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService<Env, true>,
    private readonly emailLinks: EmailLinksService,
  ) {}

  async register(dto: RegisterDto): Promise<PublicUser> {
    const existing = await this.usersService.findByEmail(dto.email);
    if (existing) {
      throw new ConflictException('Email already registered');
    }

    const passwordHash = await bcrypt.hash(dto.password, BCRYPT_ROUNDS);
    const user = await this.usersService.create({
      name: dto.name,
      email: dto.email,
      passwordHash,
    });
    if (this.emailLinks.isEnabled) {
      this.sendLater(user, EmailLinkPurpose.CONFIRM_EMAIL);
    }

    return this.toPublicUser(user);
  }

  async login(dto: LoginDto, userAgent?: string): Promise<AuthTokensResult> {
    const user = await this.usersService.findByEmail(dto.email);
    if (!user) {
      throw new UnauthorizedException('Invalid email or password');
    }

    const passwordMatches = await bcrypt.compare(
      dto.password,
      user.passwordHash,
    );
    if (!passwordMatches) {
      throw new UnauthorizedException('Invalid email or password');
    }

    return this.issueTokens(user, userAgent);
  }

  async getMe(userId: string): Promise<PublicUser> {
    const user = await this.usersService.findById(userId);
    if (!user) {
      throw new UnauthorizedException('User no longer exists');
    }
    return this.toPublicUser(user);
  }

  async refresh(
    refreshToken: string | undefined,
    userAgent?: string,
  ): Promise<AuthTokensResult> {
    if (!refreshToken) {
      throw new UnauthorizedException('Missing refresh token');
    }

    try {
      await this.jwtService.verifyAsync<JwtPayload>(refreshToken, {
        secret: this.configService.get('JWT_REFRESH_SECRET', { infer: true }),
      });
    } catch {
      throw new UnauthorizedException('Invalid or expired refresh token');
    }

    const tokenHash = this.hashToken(refreshToken);
    const storedToken = await this.prisma.refreshToken.findUnique({
      where: { tokenHash },
      include: { user: true },
    });

    if (!storedToken) {
      throw new UnauthorizedException('Invalid refresh token');
    }

    if (storedToken.revokedAt !== null) {
      this.logger.warn(
        `Refresh token reuse detected for user ${storedToken.userId}; revoking all sessions`,
      );
      await this.revokeAllUserTokens(storedToken.userId);
      throw new UnauthorizedException('Refresh token reuse detected');
    }

    if (storedToken.expiresAt <= new Date()) {
      throw new UnauthorizedException('Refresh token expired');
    }

    const revoked = await this.prisma.refreshToken.updateMany({
      where: { id: storedToken.id, revokedAt: null },
      data: { revokedAt: new Date() },
    });

    if (revoked.count === 0) {
      this.logger.warn(
        `Concurrent refresh token reuse detected for user ${storedToken.userId}; revoking all sessions`,
      );
      await this.revokeAllUserTokens(storedToken.userId);
      throw new UnauthorizedException('Refresh token reuse detected');
    }

    return this.issueTokens(storedToken.user, userAgent);
  }

  async logout(refreshToken: string | undefined): Promise<void> {
    if (!refreshToken) return;

    const tokenHash = this.hashToken(refreshToken);
    await this.prisma.refreshToken.updateMany({
      where: { tokenHash, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  /** Asked for by a signed-in user, so this one says if it failed. */
  async sendConfirmation(userId: string): Promise<void> {
    const user = await this.usersService.findById(userId);
    if (!user) throw new UnauthorizedException('User no longer exists');
    if (user.emailConfirmedAt) return;
    this.requireEmail();
    try {
      await this.emailLinks.send(user, EmailLinkPurpose.CONFIRM_EMAIL);
    } catch (error) {
      this.logger.error(`No confirmation email for user ${userId}`, error);
      throw this.emailFailed();
    }
  }

  /** The link keeps working until it is too old, so a second tap is no error. */
  async confirmEmail(token: string): Promise<void> {
    const { userId } = await this.emailLinks.find(
      token,
      EmailLinkPurpose.CONFIRM_EMAIL,
    );
    await this.prisma.user.updateMany({
      where: { id: userId, emailConfirmedAt: null },
      data: { emailConfirmedAt: new Date() },
    });
  }

  /** Answers the same, and as fast, whether or not the account exists. */
  async forgotPassword(email: string): Promise<void> {
    this.requireEmail();
    const user = await this.usersService.findByEmail(email);
    if (user) this.sendLater(user, EmailLinkPurpose.RESET_PASSWORD);
  }

  async resetPassword(token: string, password: string): Promise<void> {
    const { id, user } = await this.emailLinks.find(
      token,
      EmailLinkPurpose.RESET_PASSWORD,
    );
    const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);
    await this.prisma.$transaction(async (tx) => {
      // Two requests at once could both have found the link. One deletes it.
      const { count } = await tx.emailLink.deleteMany({ where: { id } });
      if (count === 0) throw this.emailLinks.deadLink();
      await tx.user.update({
        where: { id: user.id },
        data: {
          passwordHash,
          // The link came by email, so the address is theirs.
          emailConfirmedAt: user.emailConfirmedAt ?? new Date(),
        },
      });
      // Someone else may be signed in. Deleted, not revoked: a revoked token
      // that comes back signs out every device, also the new one.
      await tx.refreshToken.deleteMany({ where: { userId: user.id } });
      await tx.pushSubscription.deleteMany({ where: { userId: user.id } });
    });
  }

  /** Not awaited, so a slow or failed email never holds back the answer. */
  private sendLater(user: User, purpose: EmailLinkPurpose): void {
    this.emailLinks
      .send(user, purpose)
      .catch((error: unknown) =>
        this.logger.error(`No ${purpose} email for user ${user.id}`, error),
      );
  }

  private requireEmail(): void {
    if (!this.emailLinks.isEnabled) throw this.emailFailed();
  }

  private emailFailed(): ServiceUnavailableException {
    return new ServiceUnavailableException(
      'We couldn’t send the email. Try again later.',
    );
  }

  private async revokeAllUserTokens(userId: string): Promise<void> {
    await this.prisma.refreshToken.updateMany({
      where: { userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  private async issueTokens(
    user: User,
    userAgent?: string,
  ): Promise<AuthTokensResult> {
    const payload: JwtPayload = { sub: user.id, email: user.email };

    const [accessToken, refreshToken] = await Promise.all([
      this.jwtService.signAsync(payload, {
        secret: this.configService.get('JWT_ACCESS_SECRET', { infer: true }),
        expiresIn: ACCESS_TOKEN_TTL_SECONDS,
      }),
      this.jwtService.signAsync(
        { ...payload, jti: randomUUID() },
        {
          secret: this.configService.get('JWT_REFRESH_SECRET', { infer: true }),
          expiresIn: REFRESH_TOKEN_TTL_SECONDS,
        },
      ),
    ]);

    const expiresAt = new Date(Date.now() + REFRESH_TOKEN_TTL_SECONDS * 1000);
    await this.prisma.refreshToken.create({
      data: {
        userId: user.id,
        tokenHash: this.hashToken(refreshToken),
        expiresAt,
        userAgent,
      },
    });

    return {
      user: this.toPublicUser(user),
      accessToken,
      refreshToken,
    };
  }

  private hashToken(token: string): string {
    return createHash('sha256').update(token).digest('hex');
  }

  private toPublicUser(user: User): PublicUser {
    return {
      id: user.id,
      email: user.email,
      name: user.name,
      isEmailConfirmed: user.emailConfirmedAt !== null,
      createdAt: user.createdAt,
    };
  }
}

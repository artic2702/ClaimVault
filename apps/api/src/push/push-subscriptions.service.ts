import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import type { PushSubscriptionDto } from './dto/push-subscription.dto.js';
import { PushService } from './push.service.js';

/** Enough for every phone and computer of one person. */
const MAX_DEVICES = 10;

export interface PushState {
  publicKey: string | null;
  /** The devices of this user that get notifications. */
  endpoints: string[];
}

@Injectable()
export class PushSubscriptionsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly push: PushService,
  ) {}

  async getState(userId: string): Promise<PushState> {
    const devices = await this.prisma.pushSubscription.findMany({
      where: { userId },
      select: { endpoint: true },
    });
    return {
      publicKey: this.push.publicKey,
      endpoints: devices.map(({ endpoint }) => endpoint),
    };
  }

  /** A device belongs to whoever turned it on last. */
  async save(userId: string, dto: PushSubscriptionDto): Promise<void> {
    const { p256dh, auth } = dto.keys;
    const data = { userId, p256dh, auth, createdAt: new Date() };
    await this.prisma.pushSubscription.upsert({
      where: { endpoint: dto.endpoint },
      create: { endpoint: dto.endpoint, ...data },
      update: data,
    });
    const oldest = await this.prisma.pushSubscription.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      skip: MAX_DEVICES,
      select: { id: true },
    });
    await this.prisma.pushSubscription.deleteMany({
      where: { id: { in: oldest.map(({ id }) => id) } },
    });
  }

  async remove(userId: string, endpoint: string): Promise<void> {
    await this.prisma.pushSubscription.deleteMany({
      where: { userId, endpoint },
    });
  }
}

import { Injectable, NotFoundException } from '@nestjs/common';
import { todayInIndia } from '../common/dates.js';
import type { Prisma } from '../generated/prisma/client.js';
import type { ItemCategory } from '../generated/prisma/enums.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { ReminderSettingsDto } from './dto/reminder-settings.dto.js';
import { LATE_DAYS, nextScanDay } from './reminder-days.js';

const SENT_LIMIT = 50;
const UPCOMING_LIMIT = 10;

export interface SentReminder {
  id: string;
  itemId: string;
  itemName: string;
  category: ItemCategory;
  daysBefore: number;
  sentOn: string;
  isRead: boolean;
}

export interface UpcomingReminder {
  itemId: string;
  itemName: string;
  category: ItemCategory;
  daysBefore: number;
  comesOn: string;
}

export interface Reminders {
  unread: number;
  sent: SentReminder[];
  upcoming: UpcomingReminder[];
}

export interface ReminderSettings {
  remindByEmail: boolean;
  /** Any of 30, 7 and 1, longest first. */
  reminderDays: number[];
}

const settingsSelect = { remindByEmail: true, reminderDays: true };

/** What a user sees and chooses. ReminderSenderService does the sending. */
@Injectable()
export class RemindersService {
  constructor(private readonly prisma: PrismaService) {}

  async findAll(userId: string): Promise<Reminders> {
    // Someone who left a vault must not keep seeing its items here.
    const where: Prisma.ReminderLogWhereInput = {
      userId,
      item: { vault: { members: { some: { userId } } } },
    };
    const [unread, logs, upcoming] = await Promise.all([
      this.prisma.reminderLog.count({ where: { ...where, readAt: null } }),
      this.prisma.reminderLog.findMany({
        where,
        include: { item: { select: { name: true, category: true } } },
        orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
        take: SENT_LIMIT,
      }),
      this.findUpcoming(userId),
    ]);
    return {
      unread,
      sent: logs.map((log) => ({
        id: log.id,
        itemId: log.itemId,
        itemName: log.item.name,
        category: log.item.category,
        daysBefore: log.daysBefore,
        sentOn: todayInIndia(log.createdAt),
        isRead: log.readAt !== null,
      })),
      upcoming,
    };
  }

  async markRead(userId: string, id: string): Promise<void> {
    const { count } = await this.prisma.reminderLog.updateMany({
      where: { id, userId },
      data: { readAt: new Date() },
    });
    if (count === 0) throw new NotFoundException('Reminder not found');
  }

  async markAllRead(userId: string): Promise<void> {
    await this.prisma.reminderLog.updateMany({
      where: { userId, readAt: null },
      data: { readAt: new Date() },
    });
  }

  getSettings(userId: string): Promise<ReminderSettings> {
    return this.prisma.user.findUniqueOrThrow({
      where: { id: userId },
      select: settingsSelect,
    });
  }

  updateSettings(
    userId: string,
    { remindByEmail, reminderDays }: ReminderSettingsDto,
  ): Promise<ReminderSettings> {
    return this.prisma.user.update({
      where: { id: userId },
      data: {
        remindByEmail,
        reminderDays: reminderDays?.toSorted((a, b) => b - a),
      },
      select: settingsSelect,
    });
  }

  /** The same rules as the scan, applied to the scans still to come. */
  private findUpcoming(userId: string): Promise<UpcomingReminder[]> {
    const next = nextScanDay();
    return this.prisma.$queryRaw<UpcomingReminder[]>`
      SELECT i.id AS "itemId",
             i.name AS "itemName",
             i.category::text AS "category",
             days AS "daysBefore",
             GREATEST(i.warranty_end - days, ${next}::date)::text AS "comesOn"
      FROM users u
      JOIN vault_members m ON m.user_id = u.id
      JOIN items i ON i.vault_id = m.vault_id
      CROSS JOIN LATERAL unnest(u.reminder_days) AS days
      WHERE u.id = ${userId}
        AND i.warranty_end >= ${next}::date
        AND i.warranty_end - days >= ${next}::date - ${LATE_DAYS}::int
        AND NOT EXISTS (
          SELECT 1 FROM reminder_logs l
          WHERE l.user_id = u.id
            AND l.item_id = i.id
            AND l.warranty_end = i.warranty_end
            AND l.days_before = days
        )
      ORDER BY "comesOn", i.name, i.id
      LIMIT ${UPCOMING_LIMIT}`;
  }
}

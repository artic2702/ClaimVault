import { InjectQueue } from '@nestjs/bullmq';
import {
  Injectable,
  Logger,
  type OnApplicationBootstrap,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Queue } from 'bullmq';
import { toDbDate, todayInIndia, toIsoDate } from '../common/dates.js';
import type { Env } from '../config/env.schema.js';
import { EmailRefusedError, EmailService } from '../email/email.service.js';
import { ReminderEmail } from '../generated/prisma/enums.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { LATE_DAYS, nextScanDay, SCAN_HOUR } from './reminder-days.js';
import { buildReminderEmail } from './reminder-email.js';

export const REMINDER_QUEUE = 'reminders';
export const SCAN_JOB = 'scan';
export const EMAIL_JOB = 'email';

export interface EmailJobData {
  reminderId: string;
}

const DAY = 24 * 60 * 60 * 1000;

/**
 * Finds the reminders that are due and emails them. PostgreSQL knows what was
 * sent, and Redis only holds the work still to do. So losing Redis loses
 * nothing: starting the API plans the daily scan again, and the scan queues
 * every email that is still waiting.
 */
@Injectable()
export class ReminderSenderService implements OnApplicationBootstrap {
  private readonly logger = new Logger(ReminderSenderService.name);

  constructor(
    @InjectQueue(REMINDER_QUEUE) private readonly queue: Queue,
    private readonly prisma: PrismaService,
    private readonly email: EmailService,
    private readonly config: ConfigService<Env, true>,
  ) {
    // Without a listener, BullMQ prints every failed connection in full. The
    // worker already logs the same problem in one line.
    this.queue.on('error', () => {});
  }

  /** Not awaited, so the API also starts while Redis is down. */
  onApplicationBootstrap(): void {
    this.schedule().catch((error: unknown) =>
      this.logger.error('Could not schedule the daily scan', error),
    );
  }

  private async schedule(): Promise<void> {
    await this.queue.upsertJobScheduler(
      'daily-scan',
      { pattern: `0 ${SCAN_HOUR} * * *`, tz: 'Asia/Kolkata' },
      { name: SCAN_JOB },
    );
    // Today's scan may have been missed while the server was off.
    if (nextScanDay() !== todayInIndia()) await this.queue.add(SCAN_JOB, {});
  }

  /** Safe to call at any time, also twice at once. */
  async scan(today = todayInIndia()): Promise<void> {
    // One statement, so two scans at once can't both write the same reminder.
    const created = await this.prisma.$executeRaw`
      INSERT INTO reminder_logs
        (id, user_id, item_id, warranty_end, days_before, email, created_at)
      SELECT gen_random_uuid()::text, u.id, i.id, i.warranty_end, days,
             (CASE WHEN u.remind_by_email THEN 'PENDING' ELSE 'SKIPPED' END)::reminder_email,
             now() AT TIME ZONE 'UTC'
      FROM items i
      JOIN vault_members m ON m.vault_id = i.vault_id
      JOIN users u ON u.id = m.user_id
      CROSS JOIN LATERAL unnest(u.reminder_days) AS days
      WHERE i.warranty_end BETWEEN ${today}::date AND ${today}::date + 30
        AND i.warranty_end - days BETWEEN ${today}::date - ${LATE_DAYS}::int AND ${today}::date
      ON CONFLICT (user_id, item_id, warranty_end, days_before) DO NOTHING`;

    // Also the ones an earlier scan could not queue or send.
    const waiting = await this.prisma.reminderLog.findMany({
      where: { email: ReminderEmail.PENDING },
      select: { id: true },
    });
    // A job with an id that is already in the queue is ignored.
    await this.queue.addBulk(
      waiting.map(({ id }) => ({
        name: EMAIL_JOB,
        data: { reminderId: id } satisfies EmailJobData,
        opts: { jobId: id },
      })),
    );
    this.logger.log(
      `${created} new reminders, ${waiting.length} emails queued`,
    );
  }

  /** Throws when it should be tried again. */
  async sendEmail(id: string, today = todayInIndia()): Promise<void> {
    const reminder = await this.prisma.reminderLog.findFirst({
      where: { id, email: ReminderEmail.PENDING },
      include: {
        user: { include: { memberships: { select: { vaultId: true } } } },
        item: { include: { warranties: { orderBy: { startDate: 'asc' } } } },
      },
    });
    if (!reminder) return;

    // Hours may have passed since the scan, so check that it is still true.
    const { user, item } = reminder;
    const end = item.warrantyEnd;
    if (
      !this.email.isEnabled ||
      !user.remindByEmail ||
      !user.reminderDays.includes(reminder.daysBefore) ||
      !user.memberships.some(({ vaultId }) => vaultId === item.vaultId) ||
      end?.getTime() !== reminder.warrantyEnd.getTime() ||
      end < toDbDate(today)
    ) {
      await this.finish(id, ReminderEmail.SKIPPED);
      return;
    }

    const webUrl = this.config.get('WEB_URL', { infer: true });
    const todayDate = toDbDate(today);
    const email = buildReminderEmail({
      to: user.email,
      userName: user.name,
      reminderDays: user.reminderDays,
      daysLeft: (end.getTime() - todayDate.getTime()) / DAY,
      item: {
        name: item.name,
        brand: item.brand,
        category: item.category,
        purchaseDate: toIsoDate(item.purchaseDate),
        shopName: item.shopName,
        warrantyEnd: toIsoDate(end),
        // The number of a warranty that covers it today, as in the web app.
        claimPhone: item.warranties.find(
          ({ startDate, endDate, claimPhone }) =>
            claimPhone && startDate <= todayDate && todayDate <= endDate,
        )?.claimPhone,
      },
      itemUrl: new URL(`/dashboard/items/${item.id}`, webUrl).href,
      settingsUrl: new URL('/dashboard/alerts/settings', webUrl).href,
    });
    try {
      await this.email.send(email, id);
    } catch (error) {
      if (!(error instanceof EmailRefusedError)) throw error;
      this.logger.error(`Reminder ${id} was refused. ${error.message}`);
      await this.finish(id, ReminderEmail.FAILED);
      return;
    }
    await this.finish(id, ReminderEmail.SENT);
  }

  /** updateMany, because the item or user may be deleted by now. */
  private async finish(id: string, email: ReminderEmail): Promise<void> {
    await this.prisma.reminderLog.updateMany({
      where: { id },
      data: {
        email,
        emailedAt: email === ReminderEmail.SENT ? new Date() : null,
      },
    });
  }
}

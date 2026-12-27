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
import { ReminderDelivery } from '../generated/prisma/enums.js';
import { PrismaService } from '../prisma/prisma.service.js';
import {
  PushGoneError,
  PushRefusedError,
  PushService,
} from '../push/push.service.js';
import { LATE_DAYS, nextScanDay, SCAN_HOUR } from './reminder-days.js';
import { buildReminderEmail } from './reminder-email.js';
import { buildReminderPush } from './reminder-push.js';

export const REMINDER_QUEUE = 'reminders';
export const SCAN_JOB = 'scan';
export const EMAIL_JOB = 'email';
export const PUSH_JOB = 'push';

export interface ReminderJobData {
  reminderId: string;
}

const DAY = 24 * 60 * 60 * 1000;

/**
 * Finds the reminders that are due and emails them. PostgreSQL knows what was
 * sent, and Redis only holds the work still to do. So losing Redis loses
 * nothing: starting the API plans the daily scan again, and the scan queues
 * every email that is still waiting.
 */
/** Hours may have passed since the scan, so this is checked before sending. */
function isStillTrue(
  reminder: {
    daysBefore: number;
    warrantyEnd: Date;
    user: { reminderDays: number[]; memberships: { vaultId: string }[] };
    item: { vaultId: string; warrantyEnd: Date | null };
  },
  today: string,
): boolean {
  const { user, item, warrantyEnd } = reminder;
  return (
    user.reminderDays.includes(reminder.daysBefore) &&
    user.memberships.some(({ vaultId }) => vaultId === item.vaultId) &&
    item.warrantyEnd?.getTime() === warrantyEnd.getTime() &&
    warrantyEnd >= toDbDate(today)
  );
}

@Injectable()
export class ReminderSenderService implements OnApplicationBootstrap {
  private readonly logger = new Logger(ReminderSenderService.name);

  constructor(
    @InjectQueue(REMINDER_QUEUE) private readonly queue: Queue,
    private readonly prisma: PrismaService,
    private readonly email: EmailService,
    private readonly push: PushService,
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
        (id, user_id, item_id, warranty_end, days_before, email, push, created_at)
      SELECT gen_random_uuid()::text, u.id, i.id, i.warranty_end, days,
             (CASE WHEN u.remind_by_email AND u.email_confirmed_at IS NOT NULL
              THEN 'PENDING' ELSE 'SKIPPED' END)::reminder_delivery,
             (CASE WHEN EXISTS (SELECT 1 FROM push_subscriptions p WHERE p.user_id = u.id)
              THEN 'PENDING' ELSE 'SKIPPED' END)::reminder_delivery,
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
      where: {
        OR: [
          { email: ReminderDelivery.PENDING },
          { push: ReminderDelivery.PENDING },
        ],
      },
      select: { id: true, email: true, push: true },
    });
    // Two jobs, so trouble with one never holds back or repeats the other. A
    // job with an id that is already in the queue is ignored.
    const jobs = waiting.flatMap(({ id, email, push }) => {
      const data: ReminderJobData = { reminderId: id };
      return [
        ...(email === ReminderDelivery.PENDING
          ? [{ name: EMAIL_JOB, data, opts: { jobId: id } }]
          : []),
        ...(push === ReminderDelivery.PENDING
          ? [{ name: PUSH_JOB, data, opts: { jobId: `push-${id}` } }]
          : []),
      ];
    });
    await this.queue.addBulk(jobs);
    this.logger.log(`${created} new reminders, ${jobs.length} messages queued`);
  }

  /** Throws when it should be tried again. */
  async sendEmail(id: string, today = todayInIndia()): Promise<void> {
    const reminder = await this.prisma.reminderLog.findFirst({
      where: { id, email: ReminderDelivery.PENDING },
      include: {
        user: { include: { memberships: { select: { vaultId: true } } } },
        item: { include: { warranties: { orderBy: { startDate: 'asc' } } } },
      },
    });
    if (!reminder) return;

    const { user, item } = reminder;
    if (
      !this.email.isEnabled ||
      !user.remindByEmail ||
      // Or anyone could make us email a stranger.
      !user.emailConfirmedAt ||
      !isStillTrue(reminder, today)
    ) {
      await this.finishEmail(id, ReminderDelivery.SKIPPED);
      return;
    }

    const end = reminder.warrantyEnd;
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
      await this.finishEmail(id, ReminderDelivery.FAILED);
      return;
    }
    await this.finishEmail(id, ReminderDelivery.SENT);
  }

  /**
   * Sends to every device of the user. Throws when it should be tried again:
   * a device that already shows the message then just gets it once more, in
   * place of the first.
   */
  async sendPush(id: string, today = todayInIndia()): Promise<void> {
    const reminder = await this.prisma.reminderLog.findFirst({
      where: { id, push: ReminderDelivery.PENDING },
      include: {
        user: {
          include: {
            memberships: { select: { vaultId: true } },
            pushDevices: true,
          },
        },
        item: true,
      },
    });
    if (!reminder) return;

    if (!this.push.publicKey || !isStillTrue(reminder, today)) {
      await this.finishPush(id, ReminderDelivery.SKIPPED);
      return;
    }

    const message = buildReminderPush(
      id,
      reminder.item,
      toIsoDate(reminder.warrantyEnd),
      (reminder.warrantyEnd.getTime() - toDbDate(today).getTime()) / DAY,
    );
    let result: ReminderDelivery = ReminderDelivery.SKIPPED;
    let temporary: unknown;
    for (const device of reminder.user.pushDevices) {
      try {
        await this.push.send(device, message);
        result = ReminderDelivery.SENT;
      } catch (error) {
        if (error instanceof PushGoneError) {
          await this.prisma.pushSubscription.deleteMany({
            where: { id: device.id },
          });
        } else if (error instanceof PushRefusedError) {
          this.logger.error(`Notification ${id} was refused. ${error.message}`);
          if (result !== ReminderDelivery.SENT)
            result = ReminderDelivery.FAILED;
        } else {
          temporary = error;
        }
      }
    }
    if (temporary) throw temporary;
    await this.finishPush(id, result);
  }

  /** updateMany, because the item or user may be deleted by now. */
  private async finishEmail(
    id: string,
    email: ReminderDelivery,
  ): Promise<void> {
    await this.prisma.reminderLog.updateMany({
      where: { id },
      data: {
        email,
        emailedAt: email === ReminderDelivery.SENT ? new Date() : null,
      },
    });
  }

  private async finishPush(id: string, push: ReminderDelivery): Promise<void> {
    await this.prisma.reminderLog.updateMany({
      where: { id },
      data: { push },
    });
  }
}

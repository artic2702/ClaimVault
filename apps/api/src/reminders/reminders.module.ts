import { BullModule } from '@nestjs/bullmq';
import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AuthModule } from '../auth/auth.module.js';
import type { Env } from '../config/env.schema.js';
import { EmailModule } from '../email/email.module.js';
import { PushModule } from '../push/push.module.js';
import {
  REMINDER_QUEUE,
  ReminderSenderService,
} from './reminder-sender.service.js';
import { RemindersController } from './reminders.controller.js';
import { RemindersProcessor } from './reminders.processor.js';
import { RemindersService } from './reminders.service.js';

@Module({
  imports: [
    AuthModule,
    EmailModule,
    PushModule,
    BullModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>) => ({
        connection: { url: config.get('REDIS_URL', { infer: true }) },
      }),
    }),
    BullModule.registerQueue({
      name: REMINDER_QUEUE,
      defaultJobOptions: {
        // Waits 1, 2, 4 ... 64 minutes: about two hours in total.
        attempts: 8,
        backoff: { type: 'exponential', delay: 60_000 },
        // PostgreSQL has the record. A finished job that stayed here would
        // also stop the next scan from queueing the same reminder again.
        removeOnComplete: true,
        removeOnFail: true,
      },
    }),
  ],
  controllers: [RemindersController],
  providers: [RemindersService, ReminderSenderService, RemindersProcessor],
})
export class RemindersModule {}

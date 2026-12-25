import { OnWorkerEvent, Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import type { Job } from 'bullmq';
import {
  EMAIL_JOB,
  PUSH_JOB,
  REMINDER_QUEUE,
  type ReminderJobData,
  ReminderSenderService,
  SCAN_JOB,
} from './reminder-sender.service.js';

/** Takes jobs from the queue. A job that throws is tried again later. */
@Processor(REMINDER_QUEUE)
export class RemindersProcessor extends WorkerHost {
  private readonly logger = new Logger(RemindersProcessor.name);

  constructor(private readonly sender: ReminderSenderService) {
    super();
  }

  async process(job: Job<ReminderJobData>): Promise<void> {
    switch (job.name) {
      case SCAN_JOB:
        return this.sender.scan();
      case EMAIL_JOB:
        return this.sender.sendEmail(job.data.reminderId);
      case PUSH_JOB:
        return this.sender.sendPush(job.data.reminderId);
      default:
        throw new Error(`Unknown job "${job.name}"`);
    }
  }

  @OnWorkerEvent('failed')
  onFailed(job: Job | undefined, error: Error): void {
    this.logger.warn(
      `Job ${job?.name} ${job?.id} failed, attempt ${job?.attemptsMade} of ${job?.opts.attempts}: ${error.message}`,
    );
  }

  @OnWorkerEvent('error')
  onError(error: Error): void {
    this.logger.warn(`Queue error: ${error.message}`);
  }
}

import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Env } from '../config/env.schema.js';

export interface Email {
  to: string;
  subject: string;
  html: string;
  text: string;
}

/** Trying again can't help, such as for an address that doesn't exist. */
export class EmailRefusedError extends Error {}

const REFUSED = [400, 403, 422];
const TIMEOUT = 10_000;

/** Sends email through Resend. The only file that knows about Resend. */
@Injectable()
export class EmailService {
  private readonly logger = new Logger(EmailService.name);
  private readonly apiKey?: string;
  private readonly from: string;

  constructor(config: ConfigService<Env, true>) {
    this.apiKey = config.get('RESEND_API_KEY', { infer: true });
    this.from = config.get('EMAIL_FROM', { infer: true });
    if (!this.apiKey) {
      this.logger.warn('RESEND_API_KEY is not set, so no email will be sent');
    }
  }

  get isEnabled(): boolean {
    return Boolean(this.apiKey);
  }

  /**
   * Sends one email. For 24 hours, Resend sends only the first email with the
   * same key, so calling this again after a lost answer is safe.
   */
  async send(email: Email, key: string): Promise<void> {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${this.apiKey}`,
        'Content-Type': 'application/json',
        'Idempotency-Key': key,
        // Resend refuses requests without one.
        'User-Agent': 'node',
      },
      body: JSON.stringify({ from: this.from, ...email }),
      signal: AbortSignal.timeout(TIMEOUT),
    });
    if (res.ok) return;

    const answer = await res.text();
    // The key was used with other text, such as "7 days left" the day before.
    // So the email did go out.
    if (answer.includes('invalid_idempotent_request')) return;

    const message = `Resend answered ${res.status}: ${answer.slice(0, 300)}`;
    throw REFUSED.includes(res.status)
      ? new EmailRefusedError(message)
      : new Error(message);
  }
}

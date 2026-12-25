import type { Email, EmailService } from '../src/email/email.service.js';

/** Stands in for Resend, so tests never send a real email. */
export class FakeEmail implements Pick<EmailService, keyof EmailService> {
  readonly sent: (Email & { key: string })[] = [];
  isEnabled = true;
  /** Set to make every send fail with this error. */
  error: Error | null = null;

  reset(): void {
    this.sent.length = 0;
    this.isEnabled = true;
    this.error = null;
  }

  send(email: Email, key: string): Promise<void> {
    if (this.error) return Promise.reject(this.error);
    this.sent.push({ ...email, key });
    return Promise.resolve();
  }
}

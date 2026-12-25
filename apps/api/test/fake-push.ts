import type {
  PushMessage,
  PushService,
  PushTarget,
} from '../src/push/push.service.js';

/** Stands in for the push services of Google, Apple and the others. */
export class FakePush implements Pick<PushService, 'publicKey' | 'send'> {
  readonly sent: (PushMessage & { endpoint: string })[] = [];
  publicKey: string | null = 'test-public-key';
  /** Makes sending to these endpoints fail. */
  readonly errors = new Map<string, Error>();

  reset(): void {
    this.sent.length = 0;
    this.publicKey = 'test-public-key';
    this.errors.clear();
  }

  send({ endpoint }: PushTarget, message: PushMessage): Promise<void> {
    const error = this.errors.get(endpoint);
    if (error) return Promise.reject(error);
    this.sent.push({ ...message, endpoint });
    return Promise.resolve();
  }
}

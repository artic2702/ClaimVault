import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { sendNotification, WebPushError } from 'web-push';
import type { Env } from '../config/env.schema.js';

export interface PushTarget {
  endpoint: string;
  p256dh: string;
  auth: string;
}

export interface PushMessage {
  /** A newer message with the same id takes the place of the older one. */
  id: string;
  title: string;
  body: string;
  /** A page of the web app, such as "/dashboard". */
  path: string;
}

/** The device turned notifications off, or the app is gone from it. */
export class PushGoneError extends Error {}
/** Trying again can't help. */
export class PushRefusedError extends Error {}

const DAY_SECONDS = 24 * 60 * 60;

/** Sends notifications. The only file that knows about web-push. */
@Injectable()
export class PushService {
  /** The web app needs it to subscribe. Null when push is not set up. */
  readonly publicKey: string | null;
  private readonly vapidDetails: {
    subject: string;
    publicKey: string;
    privateKey: string;
  };

  constructor(config: ConfigService<Env, true>) {
    const publicKey = config.get('VAPID_PUBLIC_KEY', { infer: true });
    const privateKey = config.get('VAPID_PRIVATE_KEY', { infer: true });
    this.publicKey = privateKey && publicKey ? publicKey : null;
    this.vapidDetails = {
      subject: config.get('VAPID_SUBJECT', { infer: true }),
      publicKey: publicKey ?? '',
      privateKey: privateKey ?? '',
    };
  }

  async send(target: PushTarget, message: PushMessage): Promise<void> {
    try {
      await sendNotification(
        {
          endpoint: target.endpoint,
          keys: { p256dh: target.p256dh, auth: target.auth },
        },
        JSON.stringify(message),
        {
          vapidDetails: this.vapidDetails,
          // For a phone that is off. Tomorrow the number of days is wrong.
          TTL: DAY_SECONDS,
          topic: message.id.replaceAll('-', ''),
          timeout: 10_000,
        },
      );
    } catch (error) {
      if (!(error instanceof WebPushError)) throw error;
      const { statusCode } = error;
      // Only the status: the full error holds the secret address.
      const reason = `The push service answered ${statusCode}`;
      // 403: the subscription was made with another key of ours.
      if ([403, 404, 410].includes(statusCode)) throw new PushGoneError(reason);
      if (statusCode === 429 || statusCode >= 500) throw new Error(reason);
      throw new PushRefusedError(reason);
    }
  }
}

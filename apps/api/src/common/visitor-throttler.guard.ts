import { createHash, timingSafeEqual } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ThrottlerGuard } from '@nestjs/throttler';
import type { Request } from 'express';
import type { Env } from '../config/env.schema.js';

const hash = (text: string) => createHash('sha256').update(text).digest();

/**
 * Counts requests per visitor. Online they all arrive through the web app, so
 * it names the visitor. Anyone can send that header, so it only counts
 * together with the secret that the web app and the API share.
 */
@Injectable()
export class VisitorThrottlerGuard extends ThrottlerGuard {
  @Inject(ConfigService)
  private readonly config!: ConfigService<Env, true>;

  protected override getTracker(req: Request): Promise<string> {
    const secret = this.config.get('PROXY_SECRET', { infer: true });
    const visitor = req.get('x-visitor-ip');
    const isFromWebApp =
      !!secret &&
      timingSafeEqual(hash(req.get('x-proxy-secret') ?? ''), hash(secret));
    return Promise.resolve(
      isFromWebApp && visitor ? visitor : (req.ip ?? 'unknown'),
    );
  }
}

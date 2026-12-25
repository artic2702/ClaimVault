import {
  Injectable,
  Logger,
  ServiceUnavailableException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { z } from 'zod';
import type { Env } from '../config/env.schema.js';

/** Longer than the OCR service itself waits for its turn plus one reading. */
const TIMEOUT = 30_000;

const field = z
  .object({
    value: z.string(),
    /** False when the user should check the value. */
    sure: z.boolean(),
  })
  .optional();

const answerSchema = z.object({
  fields: z.object({
    name: field,
    category: field,
    /** What the category asks for: IMEI, tonnage, litres or inches. */
    extra: field,
    brand: field,
    price: field,
    purchaseDate: field,
    serialNumber: field,
    shopName: field,
  }),
});

export type ScannedReceipt = z.infer<typeof answerSchema>;

/** Reads bills. The only file that knows about the OCR service. */
@Injectable()
export class ReceiptReaderService {
  private readonly logger = new Logger(ReceiptReaderService.name);
  private readonly url: string;

  constructor(config: ConfigService<Env, true>) {
    this.url = config.get('OCR_URL', { infer: true });
  }

  /** The photo is not kept. No fields means that nothing could be read. */
  async read(photo: Buffer): Promise<ScannedReceipt> {
    let status: number;
    try {
      const res = await fetch(new URL('/read', this.url), {
        method: 'POST',
        headers: { 'Content-Type': 'image/jpeg' },
        body: new Uint8Array(photo),
        signal: AbortSignal.timeout(TIMEOUT),
      });
      if (res.ok) return answerSchema.parse(await res.json());
      status = res.status;
    } catch (error) {
      // Not the photo or the answer: a bill is private.
      this.fail(error instanceof Error ? error.name : 'Unknown error');
    }
    if (status === 422) {
      throw new UnprocessableEntityException('This photo can’t be opened');
    }
    this.fail(`it answered ${status}`);
  }

  private fail(reason: string): never {
    this.logger.error(`The OCR service could not read a bill: ${reason}`);
    throw new ServiceUnavailableException('Bills can’t be read right now');
  }
}

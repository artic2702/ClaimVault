import { z } from 'zod';

export const envSchema = z.object({
  PORT: z.coerce.number().int().positive().default(4000),
  DATABASE_URL: z.url(),
  REDIS_URL: z.url(),
  JWT_ACCESS_SECRET: z.string().min(32),
  JWT_REFRESH_SECRET: z.string().min(32),
  S3_REGION: z.string().min(1),
  S3_BUCKET: z.string().min(1),
  S3_ACCESS_KEY_ID: z.string().min(1),
  S3_SECRET_ACCESS_KEY: z.string().min(1),
  /** Only for S3-compatible services other than AWS. */
  S3_ENDPOINT: z.url().optional(),
  /** The service that reads bills, in services/ocr. Not public. */
  OCR_URL: z.url().default('http://localhost:8000'),
  /** Where the web app runs: allowed to call the API, and linked in emails. */
  WEB_URL: z.url().default('http://localhost:3000'),
  /**
   * Shared with the web app, which passes the visitors' requests on. Only
   * needed online: see VisitorThrottlerGuard.
   */
  PROXY_SECRET: z.string().min(32).optional(),
  /** Without it, reminders show in the app but no email is sent. */
  RESEND_API_KEY: z.string().optional(),
  /** Resend's own test sender. It only delivers to the account's owner. */
  EMAIL_FROM: z.string().default('ClaimVault <onboarding@resend.dev>'),
  /** The key pair for notifications. Without it, none are offered. */
  VAPID_PUBLIC_KEY: z.string().optional(),
  VAPID_PRIVATE_KEY: z.string().optional(),
  /** Where Google or Apple can reach us if we send too much. */
  VAPID_SUBJECT: z.string().default('mailto:admin@example.com'),
});

export type Env = z.infer<typeof envSchema>;

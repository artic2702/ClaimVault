import { z } from 'zod';
import { ApiError } from '@/lib/api';

export const registerSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'Enter your name')
    .max(100, 'Name must be 100 characters or less'),
  email: z.email('Enter your email, such as name@example.com'),
  password: z
    .string()
    .min(8, {
      error: ({ input }) =>
        `Use at least 8 characters. This has ${String(input).length}.`,
    })
    .max(72, 'Use 72 characters or fewer'),
});

export const loginSchema = z.object({
  email: z.email('Enter your email, such as name@example.com'),
  password: z.string().min(1, 'Enter your password'),
});

export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;

export interface PublicUser {
  id: string;
  email: string;
  name: string;
  createdAt: string;
}

export interface AuthResponse {
  user: PublicUser;
}

/** Text for a failed sign-in or sign-up, other than a wrong password. */
export function authErrorText(error: Error): string {
  if (!(error instanceof ApiError)) {
    return 'Check your internet connection, then try again.';
  }
  return error.status === 429
    ? 'Too many tries. Wait a minute, then try again.'
    : error.message;
}

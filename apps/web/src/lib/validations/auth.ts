import { z } from 'zod';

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

export const forgotPasswordSchema = registerSchema.pick({ email: true });
export const resetPasswordSchema = registerSchema.pick({ password: true });

export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
export type ForgotPasswordInput = z.infer<typeof forgotPasswordSchema>;
export type ResetPasswordInput = z.infer<typeof resetPasswordSchema>;

export interface PublicUser {
  id: string;
  email: string;
  name: string;
  isEmailConfirmed: boolean;
  createdAt: string;
}

export interface AuthResponse {
  user: PublicUser;
}

/**
 * Where to go after signing in. Only our own pages are allowed, so a link
 * can't use the sign-in page to send someone to another site.
 */
export function pageAfterLogin(from: string | null): string | undefined {
  return from?.startsWith('/dashboard') ? from : undefined;
}

/** True when signing in leads to an invite, so the page can say so. */
export function isInvite(from: string | undefined): boolean {
  return from?.startsWith('/dashboard/join') ?? false;
}

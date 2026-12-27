'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@tanstack/react-query';
import Link from 'next/link';
import { useForm } from 'react-hook-form';
import { ResetOnLeave } from '@/components/ResetOnLeave';
import { Banner, Button, TextField } from '@/components/ui';
import { apiFetch, errorText } from '@/lib/api';
import {
  forgotPasswordSchema,
  type ForgotPasswordInput,
} from '@/lib/validations/auth';

function ForgotPasswordForm() {
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<ForgotPasswordInput>({
    resolver: zodResolver(forgotPasswordSchema),
    defaultValues: { email: '' },
  });
  const send = useMutation({
    mutationFn: (data: ForgotPasswordInput) =>
      apiFetch<null>('/auth/forgot-password', {
        method: 'POST',
        body: JSON.stringify(data),
      }),
  });

  return (
    <main className="cv-app min-h-dvh">
      <form
        className="cv-auth"
        noValidate
        onSubmit={handleSubmit((data) => send.mutate(data))}
      >
        <Link href="/" className="cv-wordmark">
          ClaimVault
        </Link>
        <h1>Forgot your password?</h1>
        {send.isSuccess ? (
          <Banner kind="success" title="Check your email">
            If {send.variables.email} has an account, we’ve sent it a link. It
            works for 1 hour.
          </Banner>
        ) : (
          <>
            <p>Enter your email, and we’ll send you a link to choose a new one.</p>
            {send.isError && (
              <Banner kind="error" title="The link wasn’t sent">
                {errorText(send.error)}
              </Banner>
            )}
            <TextField
              label="Email"
              type="email"
              autoComplete="email"
              error={errors.email?.message}
              {...register('email')}
            />
            <Button
              type="submit"
              block
              busyText={send.isPending ? 'Sending…' : undefined}
            >
              Send link
            </Button>
          </>
        )}
        <p className="cv-auth__swap">
          <Link href="/login" className="cv-link">
            Back to sign in
          </Link>
        </p>
      </form>
    </main>
  );
}

export default function ForgotPasswordPage() {
  return (
    <ResetOnLeave>
      <ForgotPasswordForm />
    </ResetOnLeave>
  );
}

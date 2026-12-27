'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense } from 'react';
import { useForm } from 'react-hook-form';
import { ResetOnLeave } from '@/components/ResetOnLeave';
import { Banner, Button, TextField } from '@/components/ui';
import { forgetUser } from '@/hooks/useCurrentUser';
import { apiFetch, errorText } from '@/lib/api';
import {
  resetPasswordSchema,
  type ResetPasswordInput,
} from '@/lib/validations/auth';

function ResetPasswordForm() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const token = useSearchParams().get('token') ?? '';
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<ResetPasswordInput>({
    resolver: zodResolver(resetPasswordSchema),
    defaultValues: { password: '' },
  });
  const save = useMutation({
    mutationFn: (data: ResetPasswordInput) =>
      apiFetch<null>('/auth/reset-password', {
        method: 'POST',
        body: JSON.stringify({ ...data, token }),
      }),
    onSuccess: () => {
      forgetUser(queryClient);
      router.replace('/login?reset=true');
    },
  });

  return (
    <main className="cv-app min-h-dvh">
      <form
        className="cv-auth"
        noValidate
        onSubmit={handleSubmit((data) => save.mutate(data))}
      >
        <Link href="/" className="cv-wordmark">
          ClaimVault
        </Link>
        <h1>Choose a new password</h1>
        <p>You’ll be signed out on all your devices.</p>
        {save.isError && (
          <Banner kind="error" title="Your password wasn’t changed">
            {errorText(save.error)}
          </Banner>
        )}
        <TextField
          label="New password"
          type="password"
          autoComplete="new-password"
          hint="At least 8 characters"
          error={errors.password?.message}
          {...register('password')}
        />
        <Button
          type="submit"
          block
          busyText={
            save.isPending || save.isSuccess ? 'Saving password…' : undefined
          }
        >
          Save password
        </Button>
        <p className="cv-auth__swap">
          <Link href="/forgot-password" className="cv-link">
            Ask for a new link
          </Link>
        </p>
      </form>
    </main>
  );
}

export default function ResetPasswordPage() {
  return (
    <Suspense fallback={null}>
      <ResetOnLeave>
        <ResetPasswordForm />
      </ResetOnLeave>
    </Suspense>
  );
}

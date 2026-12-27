'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense } from 'react';
import { useForm } from 'react-hook-form';
import { ResetOnLeave } from '@/components/ResetOnLeave';
import { Banner, Button, TextField } from '@/components/ui';
import { ApiError, apiFetch, errorText } from '@/lib/api';
import {
  isInvite,
  loginSchema,
  pageAfterLogin,
  type AuthResponse,
  type LoginInput,
} from '@/lib/validations/auth';

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const queryClient = useQueryClient();

  const justRegistered = searchParams.get('registered') === 'true';
  const justReset = searchParams.get('reset') === 'true';
  const from = pageAfterLogin(searchParams.get('from'));
  const redirectTo =
    from ?? (justRegistered ? '/dashboard/welcome' : '/dashboard');

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<LoginInput>({
    resolver: zodResolver(loginSchema),
    defaultValues: {
      email: '',
      password: '',
    },
  });

  const loginMutation = useMutation({
    mutationFn: (data: LoginInput) =>
      apiFetch<AuthResponse>('/auth/login', {
        method: 'POST',
        body: JSON.stringify(data),
      }),
    onSuccess: (data) => {
      queryClient.setQueryData(['auth', 'me'], data.user);
      router.push(redirectTo);
    },
  });

  const onSubmit = (data: LoginInput) => {
    loginMutation.mutate(data);
  };

  const { error } = loginMutation;
  const wrongPassword = error instanceof ApiError && error.status === 401;

  return (
    <main className="cv-app min-h-dvh">
      <form className="cv-auth" noValidate onSubmit={handleSubmit(onSubmit)}>
        <Link href="/" className="cv-wordmark">
          ClaimVault
        </Link>
        <h1>Sign in</h1>
        {isInvite(from) && !justRegistered && (
          <p>You’re invited to a family vault. Sign in to see it.</p>
        )}
        {justRegistered && !error && (
          <Banner kind="success" title="Account created">
            Sign in to continue.
          </Banner>
        )}
        {justReset && !error && (
          <Banner kind="success" title="Password changed">
            Sign in with your new password.
          </Banner>
        )}
        {error && (
          <Banner
            kind="error"
            title={wrongPassword ? 'That didn’t match' : 'You’re not signed in'}
          >
            {wrongPassword
              ? 'Check your email and password, then try again.'
              : errorText(error)}
          </Banner>
        )}
        <TextField
          label="Email"
          type="email"
          autoComplete="email"
          error={errors.email?.message}
          {...register('email')}
        />
        <TextField
          label="Password"
          type="password"
          autoComplete="current-password"
          error={errors.password?.message}
          {...register('password')}
        />
        <Button
          type="submit"
          block
          busyText={loginMutation.isPending ? 'Signing in…' : undefined}
        >
          Sign in
        </Button>
        <p className="cv-auth__swap">
          <Link href="/forgot-password" className="cv-link">
            Forgot your password?
          </Link>
        </p>
        <p className="cv-auth__swap">
          New to ClaimVault?{' '}
          <Link
            href={from ? `/register?from=${encodeURIComponent(from)}` : '/register'}
            className="cv-link"
          >
            Create account
          </Link>
        </p>
      </form>
    </main>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={null}>
      <ResetOnLeave>
        <LoginForm />
      </ResetOnLeave>
    </Suspense>
  );
}

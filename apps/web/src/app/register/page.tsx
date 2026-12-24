'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@tanstack/react-query';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense } from 'react';
import { useForm } from 'react-hook-form';
import { ResetOnLeave } from '@/components/ResetOnLeave';
import { Banner, Button, TextField } from '@/components/ui';
import { apiFetch, errorText } from '@/lib/api';
import {
  isInvite,
  pageAfterLogin,
  registerSchema,
  type PublicUser,
  type RegisterInput,
} from '@/lib/validations/auth';

function RegisterForm() {
  const router = useRouter();
  const from = pageAfterLogin(useSearchParams().get('from'));
  const fromParam = from ? `from=${encodeURIComponent(from)}` : '';

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<RegisterInput>({
    resolver: zodResolver(registerSchema),
    defaultValues: {
      name: '',
      email: '',
      password: '',
    },
  });

  const registerMutation = useMutation({
    mutationFn: (data: RegisterInput) =>
      apiFetch<PublicUser>('/auth/register', {
        method: 'POST',
        body: JSON.stringify(data),
      }),
    onSuccess: () => {
      router.push(`/login?registered=true&${fromParam}`);
    },
  });

  const onSubmit = (data: RegisterInput) => {
    registerMutation.mutate(data);
  };

  return (
    <main className="cv-app min-h-dvh">
      <form className="cv-auth" noValidate onSubmit={handleSubmit(onSubmit)}>
        <Link href="/" className="cv-wordmark">
          ClaimVault
        </Link>
        <h1>Create your account</h1>
        {isInvite(from) && (
          <p>You’re invited to a family vault. Create an account to see it.</p>
        )}
        {registerMutation.isError && (
          <Banner kind="error" title="Your account wasn’t created">
            {errorText(registerMutation.error)}
          </Banner>
        )}
        <TextField
          label="Your name"
          autoComplete="name"
          error={errors.name?.message}
          {...register('name')}
        />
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
          autoComplete="new-password"
          hint="At least 8 characters"
          error={errors.password?.message}
          {...register('password')}
        />
        <Button
          type="submit"
          block
          busyText={
            registerMutation.isPending ? 'Creating account…' : undefined
          }
        >
          Create account
        </Button>
        <p className="cv-auth__swap">
          Already have an account?{' '}
          <Link href={`/login?${fromParam}`} className="cv-link">
            Sign in
          </Link>
        </p>
      </form>
    </main>
  );
}

export default function RegisterPage() {
  return (
    <Suspense fallback={null}>
      <ResetOnLeave>
        <RegisterForm />
      </ResetOnLeave>
    </Suspense>
  );
}

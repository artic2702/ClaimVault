'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Suspense } from 'react';
import { Banner, Button, ButtonLink } from '@/components/ui';
import { CURRENT_USER_QUERY_KEY } from '@/hooks/useCurrentUser';
import { apiFetch, errorText } from '@/lib/api';

/**
 * Asks for a tap, because some email programs open every link to check it.
 * That must not confirm an address nobody asked about.
 */
function ConfirmEmail() {
  const token = useSearchParams().get('token') ?? '';
  const queryClient = useQueryClient();
  const confirm = useMutation({
    mutationFn: () =>
      apiFetch<null>('/auth/confirm-email', {
        method: 'POST',
        body: JSON.stringify({ token }),
      }),
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: CURRENT_USER_QUERY_KEY }),
  });

  return (
    <main className="cv-app min-h-dvh">
      <div className="cv-auth">
        <Link href="/" className="cv-wordmark">
          ClaimVault
        </Link>
        <h1>Confirm your email</h1>
        {confirm.isSuccess ? (
          <>
            <Banner kind="success" title="Email confirmed">
              We’ll email you before a warranty ends.
            </Banner>
            <ButtonLink block href="/dashboard">
              Open ClaimVault
            </ButtonLink>
          </>
        ) : (
          <>
            <p>Then we can email you before a warranty ends.</p>
            {confirm.isError && (
              <Banner kind="error" title="Your email isn’t confirmed">
                {errorText(confirm.error)}
              </Banner>
            )}
            <Button
              block
              busyText={confirm.isPending ? 'Confirming…' : undefined}
              onClick={() => confirm.mutate()}
            >
              Confirm email
            </Button>
            {confirm.isError && (
              <p className="cv-auth__swap">
                <Link href="/dashboard/alerts/settings" className="cv-link">
                  Ask for a new link
                </Link>
              </p>
            )}
          </>
        )}
      </div>
    </main>
  );
}

export default function ConfirmEmailPage() {
  return (
    <Suspense fallback={null}>
      <ConfirmEmail />
    </Suspense>
  );
}

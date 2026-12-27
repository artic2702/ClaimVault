'use client';

import { useMutation } from '@tanstack/react-query';
import { useToast } from '@/components/ToastProvider';
import { Banner } from '@/components/ui';
import { useCurrentUser } from '@/hooks/useCurrentUser';
import { apiFetch, errorText } from '@/lib/api';

/** Shown until the user opens a link we emailed, first when they registered. */
export function ConfirmEmailBanner() {
  const toast = useToast();
  const { user } = useCurrentUser();
  const send = useMutation({
    mutationFn: () =>
      apiFetch<null>('/auth/confirm-email/send', { method: 'POST' }),
    onSuccess: () => toast('Link sent. Check your email.'),
    onError: (error) => toast(errorText(error)),
  });
  // Compared with false, because a saved copy from before has no answer.
  if (user?.isEmailConfirmed !== false) return null;
  return (
    <Banner
      kind="warning"
      title="Confirm your email"
      actionLabel={send.isPending ? 'Sending…' : 'Email me a link'}
      onAction={() => !send.isPending && send.mutate()}
    >
      We can’t send reminders to {user.email} until you confirm that it’s yours.
    </Banner>
  );
}

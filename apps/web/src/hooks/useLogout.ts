import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { forgetUser } from '@/hooks/useCurrentUser';
import { turnOffPush } from '@/hooks/usePush';
import { apiFetch } from '@/lib/api';

export function useLogout() {
  const router = useRouter();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      // Whoever uses this device next must not see these reminders.
      await turnOffPush().catch(() => {});
      return apiFetch<{ message: string }>('/auth/logout', { method: 'POST' });
    },
    onSettled: () => {
      forgetUser(queryClient);
      router.replace('/login');
    },
  });
}

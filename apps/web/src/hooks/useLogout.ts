import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { CURRENT_USER_QUERY_KEY } from '@/hooks/useCurrentUser';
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
      queryClient.setQueryData(CURRENT_USER_QUERY_KEY, null);
      queryClient.removeQueries({
        predicate: (query) => query.queryKey[0] !== 'auth',
      });
      router.replace('/login');
    },
  });
}

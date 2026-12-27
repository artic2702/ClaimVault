'use client';

import { useQuery, type QueryClient } from '@tanstack/react-query';
import { useSyncExternalStore } from 'react';
import { ApiError, apiFetch } from '@/lib/api';
import type { PublicUser } from '@/lib/validations/auth';

export const CURRENT_USER_QUERY_KEY = ['auth', 'me'] as const;

async function fetchCurrentUser(): Promise<PublicUser | null> {
  try {
    return await apiFetch<PublicUser>('/auth/me');
  } catch (err) {
    if (err instanceof ApiError && err.status === 401) {
      return null;
    }
    throw err;
  }
}

/** After signing out, so the next person sees nothing of this one. */
export function forgetUser(queryClient: QueryClient) {
  queryClient.setQueryData(CURRENT_USER_QUERY_KEY, null);
  queryClient.removeQueries({
    predicate: (query) => query.queryKey[0] !== 'auth',
  });
}

const neverChanges = () => () => undefined;

export function useCurrentUser() {
  // The server never knows the user. React starts each part of a page with the
  // server's version, so this waits even if the user has already loaded.
  const isHydrated = useSyncExternalStore(
    neverChanges,
    () => true,
    () => false,
  );
  const query = useQuery({
    queryKey: CURRENT_USER_QUERY_KEY,
    queryFn: fetchCurrentUser,
  });

  return {
    user: (isHydrated && query.data) || null,
    isLoading: !isHydrated || query.isPending,
    isError: query.isError,
    error: query.error,
    refetch: query.refetch,
  };
}

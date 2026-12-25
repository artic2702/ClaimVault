import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch } from '@/lib/api';
import type { ServicePayload, ServiceRecord } from '@/lib/validations/service';

const servicesKey = (itemId: string) => ['items', 'services', itemId];

/** An item's repairs, services and claims, the newest first. */
export function useServices(itemId: string) {
  return useQuery({
    queryKey: servicesKey(itemId),
    queryFn: () => apiFetch<ServiceRecord[]>(`/items/${itemId}/services`),
    // Links to bills work for at least 5 minutes, so get new ones before that.
    staleTime: 4 * 60 * 1000,
  });
}

/** Adds a record to the item, or replaces the given one. */
export function useSaveService(itemId: string, recordId?: string) {
  const queryClient = useQueryClient();
  const path = `/items/${itemId}/services`;
  return useMutation({
    mutationFn: (payload: ServicePayload) =>
      apiFetch<ServiceRecord>(recordId ? `${path}/${recordId}` : path, {
        method: recordId ? 'PUT' : 'POST',
        body: JSON.stringify(payload),
      }),
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: servicesKey(itemId) }),
  });
}

export function useDeleteService(itemId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (recordId: string) =>
      apiFetch<null>(`/items/${itemId}/services/${recordId}`, {
        method: 'DELETE',
      }),
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: servicesKey(itemId) }),
  });
}

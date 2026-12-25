import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { REMINDERS_KEY } from '@/hooks/useReminders';
import { apiFetch } from '@/lib/api';
import type { WarrantyStatus } from '@/components/ui';
import type {
  Item,
  ItemPayload,
  ItemsPage,
} from '@/lib/validations/item';
import type { WarrantyPayload } from '@/lib/validations/warranty';

export interface ItemFilters {
  search: string;
  category: string;
  brand: string;
  /** A WarrantyStatus, or "" for all. */
  warranty: string;
  /** warrantyEnd means ending first, whatever the order says. */
  sortBy: 'createdAt' | 'purchaseDate' | 'price' | 'name' | 'warrantyEnd';
  sortOrder: 'asc' | 'desc';
}

const PAGE_SIZE = 20;

function listPath(vaultId: string, params: Record<string, string | number>) {
  const query = new URLSearchParams({ vaultId });
  for (const [key, value] of Object.entries(params)) {
    if (value !== '') query.set(key, String(value));
  }
  return `/items?${query}`;
}

export function useItems(vaultId: string | undefined, filters: ItemFilters) {
  return useInfiniteQuery({
    queryKey: ['items', 'list', vaultId, filters],
    queryFn: ({ pageParam, signal }) =>
      apiFetch<ItemsPage>(
        listPath(vaultId!, { ...filters, page: pageParam, limit: PAGE_SIZE }),
        { signal },
      ),
    initialPageParam: 1,
    getNextPageParam: ({ page, limit, total }) =>
      page * limit < total ? page + 1 : undefined,
    enabled: vaultId !== undefined,
    // Keeps the list on screen while filters change, but never shows one
    // vault's items under another vault's name.
    placeholderData: (previous, query) =>
      query?.queryKey[2] === vaultId ? previous : undefined,
  });
}

export function useRecentItems(vaultId: string | undefined) {
  return useQuery({
    queryKey: ['items', 'list', vaultId, 'recent'],
    queryFn: () => apiFetch<ItemsPage>(listPath(vaultId!, { limit: 5 })),
    enabled: vaultId !== undefined,
  });
}

/** The few items whose warranty ends soonest. */
export function useEndingFirst(vaultId: string | undefined) {
  return useQuery({
    queryKey: ['items', 'list', vaultId, 'ending'],
    queryFn: () =>
      apiFetch<ItemsPage>(
        listPath(vaultId!, { sortBy: 'warrantyEnd', limit: 5 }),
      ),
    enabled: vaultId !== undefined,
  });
}

/** How many items have each warranty status. */
export function useWarrantySummary(vaultId: string | undefined) {
  return useQuery({
    queryKey: ['items', 'list', vaultId, 'summary'],
    queryFn: () =>
      apiFetch<Record<WarrantyStatus, number>>(
        `/items/summary?vaultId=${vaultId}`,
      ),
    enabled: vaultId !== undefined,
  });
}

export function useBrands(vaultId: string | undefined) {
  return useQuery({
    queryKey: ['items', 'brands', vaultId],
    queryFn: () => apiFetch<string[]>(`/items/brands?vaultId=${vaultId}`),
    enabled: vaultId !== undefined,
  });
}

const itemKey = (id: string) => ['items', 'detail', id];

export function useItem(id: string) {
  return useQuery({
    queryKey: itemKey(id),
    queryFn: () => apiFetch<Item>(`/items/${encodeURIComponent(id)}`),
  });
}

function useRefreshLists() {
  const queryClient = useQueryClient();
  return () => {
    void queryClient.invalidateQueries({ queryKey: ['items', 'list'] });
    void queryClient.invalidateQueries({ queryKey: ['items', 'brands'] });
    // They name items and follow warranty dates.
    void queryClient.invalidateQueries({ queryKey: REMINDERS_KEY });
  };
}

/** Creates an item in the vault, or updates the given one. */
export function useSaveItem(vaultId: string | undefined, item?: Item) {
  const queryClient = useQueryClient();
  const refreshLists = useRefreshLists();
  return useMutation({
    mutationFn: (payload: ItemPayload) =>
      item
        ? apiFetch<Item>(`/items/${item.id}`, {
            method: 'PATCH',
            body: JSON.stringify(payload),
          })
        : apiFetch<Item>('/items', {
            method: 'POST',
            body: JSON.stringify({ ...payload, vaultId }),
          }),
    onSuccess: (saved) => {
      queryClient.setQueryData(itemKey(saved.id), saved);
      refreshLists();
    },
  });
}

export function useDeleteItem(id: string) {
  const refreshLists = useRefreshLists();
  return useMutation({
    mutationFn: () => apiFetch<null>(`/items/${id}`, { method: 'DELETE' }),
    onSuccess: refreshLists,
  });
}

function useWarrantyChange<T>(change: (input: T) => Promise<Item>) {
  const queryClient = useQueryClient();
  const refreshLists = useRefreshLists();
  return useMutation({
    mutationFn: change,
    onSuccess: (item) => {
      queryClient.setQueryData(itemKey(item.id), item);
      refreshLists();
    },
  });
}

/** Adds a warranty to the item, or replaces the given one. */
export function useSaveWarranty(itemId: string, warrantyId?: string) {
  const path = `/items/${itemId}/warranties`;
  return useWarrantyChange((payload: WarrantyPayload) =>
    apiFetch<Item>(warrantyId ? `${path}/${warrantyId}` : path, {
      method: warrantyId ? 'PUT' : 'POST',
      body: JSON.stringify(payload),
    }),
  );
}

export function useDeleteWarranty(itemId: string) {
  return useWarrantyChange((warrantyId: string) =>
    apiFetch<Item>(`/items/${itemId}/warranties/${warrantyId}`, {
      method: 'DELETE',
    }),
  );
}

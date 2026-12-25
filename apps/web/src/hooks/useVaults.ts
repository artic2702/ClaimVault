import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useSyncExternalStore } from 'react';
import { REMINDERS_KEY } from '@/hooks/useReminders';
import { apiFetch } from '@/lib/api';
import type {
  InvitePreview,
  Vault,
  VaultDetail,
} from '@/lib/validations/vault';

const LIST_KEY = ['vaults', 'list'];

/** All the user's vaults. The API lists the personal one first. */
export function useVaults() {
  return useQuery({
    queryKey: LIST_KEY,
    queryFn: () => apiFetch<Vault[]>('/vaults'),
  });
}

const STORAGE_KEY = 'vault';
const CHANGED = 'vaultchange';
// Covers browsers that block storage, for as long as the tab is open.
let chosenId: string | null = null;

function readChosenId(): string | null {
  try {
    return localStorage.getItem(STORAGE_KEY) ?? chosenId;
  } catch {
    return chosenId;
  }
}

function onChosenIdChange(onChange: () => void) {
  window.addEventListener('storage', onChange);
  window.addEventListener(CHANGED, onChange);
  return () => {
    window.removeEventListener('storage', onChange);
    window.removeEventListener(CHANGED, onChange);
  };
}

export function setCurrentVault(id: string): void {
  chosenId = id;
  try {
    localStorage.setItem(STORAGE_KEY, id);
  } catch {
    // chosenId still holds it.
  }
  window.dispatchEvent(new Event(CHANGED));
}

/**
 * The vault Home and Items show. This falls back to the personal vault when
 * the chosen one is gone, or belongs to someone else who used this device.
 */
export function useCurrentVault() {
  const id = useSyncExternalStore(onChosenIdChange, readChosenId, () => null);
  return useQuery({
    queryKey: LIST_KEY,
    queryFn: () => apiFetch<Vault[]>('/vaults'),
    select: (vaults) => vaults.find((vault) => vault.id === id) ?? vaults[0],
  });
}

export function useVault(id: string) {
  return useQuery({
    queryKey: ['vaults', 'detail', id],
    queryFn: () => apiFetch<VaultDetail>(`/vaults/${encodeURIComponent(id)}`),
  });
}

export function useInvitePreview(code: string) {
  return useQuery({
    queryKey: ['invite', code],
    queryFn: () =>
      apiFetch<InvitePreview>(`/vaults/invites/${encodeURIComponent(code)}`),
    enabled: code !== '',
    staleTime: 0,
  });
}

/** Runs one change to a vault, then reloads what is on the page. */
export function useVaultAction<Result>() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (change: () => Promise<Result>) => change(),
    onSuccess: () => {
      // Joining a vault brings its reminders along.
      void queryClient.invalidateQueries({ queryKey: REMINDERS_KEY });
      return queryClient.invalidateQueries({ queryKey: ['vaults'] });
    },
  });
}

/** Leaves or deletes a vault, and forgets everything that was in it. */
export function useExitVault(vaultId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (path: string) => apiFetch<void>(path, { method: 'DELETE' }),
    onSuccess: () => {
      queryClient.setQueryData<Vault[]>(LIST_KEY, (vaults) =>
        vaults?.filter((vault) => vault.id !== vaultId),
      );
      queryClient.removeQueries({ queryKey: ['items'] });
      void queryClient.invalidateQueries({ queryKey: REMINDERS_KEY });
    },
  });
}

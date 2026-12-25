import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useCurrentUser } from '@/hooks/useCurrentUser';
import { apiFetch } from '@/lib/api';
import type { Reminders, ReminderSettings } from '@/lib/validations/reminder';

export const REMINDERS_KEY = ['reminders', 'list'];
const SETTINGS_KEY = ['reminders', 'settings'];

/** Also gives the navigation its number, so it waits for the account. */
export function useReminders() {
  const { user } = useCurrentUser();
  return useQuery({
    queryKey: REMINDERS_KEY,
    queryFn: () => apiFetch<Reminders>('/reminders'),
    enabled: Boolean(user),
  });
}

/** Marks one reminder as read, or all of them without an id. */
export function useMarkRead() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string | undefined) =>
      apiFetch<null>(id ? `/reminders/${id}/read` : '/reminders/read-all', {
        method: 'POST',
      }),
    onMutate: async (id) => {
      await queryClient.cancelQueries({ queryKey: REMINDERS_KEY });
      queryClient.setQueryData<Reminders>(REMINDERS_KEY, (old) => {
        if (!old) return old;
        const isHit = (reminder: { id: string; isRead: boolean }) =>
          !reminder.isRead && (!id || reminder.id === id);
        return {
          ...old,
          unread: id ? old.unread - old.sent.filter(isHit).length : 0,
          sent: old.sent.map((r) => (isHit(r) ? { ...r, isRead: true } : r)),
        };
      });
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: REMINDERS_KEY }),
  });
}

export function useReminderSettings() {
  return useQuery({
    queryKey: SETTINGS_KEY,
    queryFn: () => apiFetch<ReminderSettings>('/reminders/settings'),
  });
}

/** Shows the change at once, and puts the saved settings back if it fails. */
export function useSaveReminderSettings() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationKey: SETTINGS_KEY,
    // Quick taps are sent one after another, so the last one wins.
    scope: { id: 'reminder-settings' },
    mutationFn: (change: Partial<ReminderSettings>) =>
      apiFetch<ReminderSettings>('/reminders/settings', {
        method: 'PATCH',
        body: JSON.stringify(change),
      }),
    onMutate: async (change) => {
      await queryClient.cancelQueries({ queryKey: SETTINGS_KEY });
      queryClient.setQueryData<ReminderSettings>(
        SETTINGS_KEY,
        (old) => old && { ...old, ...change },
      );
    },
    onSettled: () => {
      // Reading them between two taps would undo the second one on screen.
      if (queryClient.isMutating({ mutationKey: SETTINGS_KEY }) > 1) return;
      return queryClient.invalidateQueries({ queryKey: ['reminders'] });
    },
  });
}

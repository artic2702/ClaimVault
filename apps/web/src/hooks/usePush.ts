import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch } from '@/lib/api';
import { isApplePhone, isInstalled } from '@/lib/install';
import { registerServiceWorker } from '@/lib/service-worker';

const PUSH_KEY = ['push'];

/**
 * hidden: the server has no keys. install: iPhones only allow notifications
 * for apps on the home screen. again: it was on, but this device has to allow it
 * once more. Android does that after installing: the app starts without the
 * permission of the website, and Chrome drops its notifications without a word.
 */
export type PushStatus =
  'on' | 'off' | 'again' | 'blocked' | 'unsupported' | 'install' | 'hidden';

interface PushState {
  publicKey: string | null;
  endpoints: string[];
}

async function currentSubscription() {
  if (!('serviceWorker' in navigator) || !('PushManager' in window))
    return null;
  const registration = await navigator.serviceWorker.getRegistration();
  return (await registration?.pushManager.getSubscription()) ?? null;
}

async function readStatus(state: PushState): Promise<PushStatus> {
  if (!state.publicKey) return 'hidden';
  if (
    !('serviceWorker' in navigator) ||
    !('PushManager' in window) ||
    !('Notification' in window)
  ) {
    return isApplePhone() && !isInstalled() ? 'install' : 'unsupported';
  }
  if (Notification.permission === 'denied') return 'blocked';
  // Both must agree: another person may have signed in on this device.
  const subscription = await currentSubscription();
  if (!subscription || !state.endpoints.includes(subscription.endpoint))
    return 'off';
  return Notification.permission === 'granted' ? 'on' : 'again';
}

/** Whether this device shows notifications for this account. */
export function usePush() {
  return useQuery({
    queryKey: PUSH_KEY,
    queryFn: async () => {
      const state = await apiFetch<PushState>('/push');
      return {
        publicKey: state.publicKey,
        status: await readStatus(state),
      };
    },
    // The permission can change in the settings of the phone at any time.
    staleTime: 0,
  });
}

/** The browser could not reach its push service, or never answered. */
export class PushServiceError extends Error {}

/** Nobody answered the permission question. Some phones never show it. */
export class PermissionUnansweredError extends Error {}

const ANSWER_TIME = 20_000;

/** Some browsers never answer, which would leave the switch waiting forever. */
function inTime<T>(answer: Promise<T>, late: Error): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(late), ANSWER_TIME);
    answer.then(resolve, reject).finally(() => clearTimeout(timer));
  });
}

async function subscribe(publicKey: string): Promise<PushSubscription> {
  await registerServiceWorker();
  const { pushManager } = await navigator.serviceWorker.ready;
  // One made with an older key of the server would be refused.
  await (await pushManager.getSubscription())?.unsubscribe();
  return pushManager
    .subscribe({ userVisibleOnly: true, applicationServerKey: publicKey })
    .catch((error: unknown) => {
      throw error instanceof DOMException && error.name === 'AbortError'
        ? new PushServiceError(error.message)
        : error;
    });
}

/** False if the user, or the phone, did not allow it. */
async function turnOn(publicKey: string): Promise<boolean> {
  // Must come first: browsers only show the question right after a tap.
  const permission = await inTime(
    Notification.requestPermission(),
    new PermissionUnansweredError(),
  );
  if (permission !== 'granted') return false;
  const subscription = await inTime(
    subscribe(publicKey),
    new PushServiceError('No answer'),
  );
  const { endpoint, keys } = subscription.toJSON();
  try {
    await apiFetch('/push/subscription', {
      method: 'PUT',
      body: JSON.stringify({ endpoint, keys }),
    });
  } catch (error) {
    await subscription.unsubscribe();
    throw error;
  }
  return true;
}

export async function turnOffPush() {
  const subscription = await currentSubscription();
  if (!subscription) return;
  // First here, so this device is silent even if the server can't be reached.
  const { endpoint } = subscription;
  await subscription.unsubscribe();
  await apiFetch('/push/subscription/remove', {
    method: 'POST',
    body: JSON.stringify({ endpoint }),
  });
}

/** Shows a notification on this device within seconds. */
export function useTestPush() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      const subscription = await currentSubscription();
      await apiFetch('/push/test', {
        method: 'POST',
        body: JSON.stringify({ endpoint: subscription?.endpoint ?? '' }),
      });
    },
    // The server may have found out that this device is gone.
    onError: () => queryClient.invalidateQueries({ queryKey: PUSH_KEY }),
  });
}

export function useSwitchPush() {
  const queryClient = useQueryClient();
  return useMutation({
    /** The key turns it on, null turns it off. */
    mutationFn: async (publicKey: string | null) => {
      if (publicKey) return turnOn(publicKey);
      await turnOffPush();
      return true;
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: PUSH_KEY }),
  });
}

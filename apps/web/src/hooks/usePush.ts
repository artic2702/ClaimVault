import { useEffect } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useCurrentUser } from '@/hooks/useCurrentUser';
import { apiFetch } from '@/lib/api';
import { isApplePhone, isInstalled } from '@/lib/install';
import { registerServiceWorker } from '@/lib/service-worker';

const PUSH_KEY = ['push'];

/**
 * Who turned it on, on this device. Chrome deletes the subscription when its
 * permission goes away, even for a moment, and installing the app or changing
 * the settings of the phone does that. This is how we know to connect again.
 */
const WANTED_KEY = 'claimvault-push';

function isWantedBy(userId: string): boolean {
  try {
    return localStorage.getItem(WANTED_KEY) === userId;
  } catch {
    return false;
  }
}

function setWantedBy(userId: string | null) {
  try {
    if (userId) localStorage.setItem(WANTED_KEY, userId);
    else localStorage.removeItem(WANTED_KEY);
  } catch {
    // Without storage it still works, but does not connect again by itself.
  }
}

/**
 * hidden: the server has no keys. install: iPhones only allow notifications
 * for apps on the home screen. again: it was on, but this device has to allow it
 * once more. Android does that after installing: the app starts without the
 * permission of the website.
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

async function readStatus(
  state: PushState,
  userId: string,
): Promise<PushStatus> {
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
  const isConnected =
    !!subscription && state.endpoints.includes(subscription.endpoint);
  if (Notification.permission === 'granted') return isConnected ? 'on' : 'off';
  return isConnected || isWantedBy(userId) ? 'again' : 'off';
}

/** Whether this device shows notifications for this account. */
export function usePush() {
  const queryClient = useQueryClient();
  const userId = useCurrentUser().user?.id;

  // Chrome finds out that the phone blocks the app when it has something to
  // show. Without this, the switch would still say that it is on.
  useEffect(() => {
    let permission: PermissionStatus | undefined;
    let isGone = false;
    const refresh = () =>
      queryClient.invalidateQueries(
        { queryKey: PUSH_KEY },
        { cancelRefetch: false },
      );
    navigator.permissions
      ?.query({ name: 'notifications' })
      .then((result) => {
        if (isGone) return;
        permission = result;
        permission.addEventListener('change', refresh);
      })
      .catch(() => {});
    return () => {
      isGone = true;
      permission?.removeEventListener('change', refresh);
    };
  }, [queryClient]);

  return useQuery({
    queryKey: PUSH_KEY,
    enabled: !!userId,
    queryFn: async () => {
      if (!userId) throw new Error('Signed out');
      const state = await apiFetch<PushState>('/push');
      const { publicKey } = state;
      let status = await readStatus(state, userId);
      // Not while the switch is changing, as it connects by itself.
      const isIdle = queryClient.isMutating({ mutationKey: PUSH_KEY }) === 0;
      if (status === 'off' && publicKey && isWantedBy(userId) && isIdle)
        status = await connect(publicKey).then(
          () => 'on' as const,
          () => 'off' as const,
        );
      if (status === 'on') setWantedBy(userId);
      return { publicKey, status, isWanted: isWantedBy(userId) };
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

/** Needs the permission. The server knows this device afterwards. */
async function connect(publicKey: string): Promise<void> {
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
}

/** False if the user, or the phone, did not allow it. */
async function turnOn(publicKey: string): Promise<boolean> {
  // Must come first: browsers only show the question right after a tap.
  const permission = await inTime(
    Notification.requestPermission(),
    new PermissionUnansweredError(),
  );
  if (permission !== 'granted') return false;
  await connect(publicKey);
  return true;
}

export async function turnOffPush() {
  setWantedBy(null);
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

const SHOW_TIME = 10_000;
/** Chrome lists a notification for a moment before the phone refuses it. */
const REFUSE_TIME = 2_000;

const wait = (time: number) =>
  new Promise((resolve) => setTimeout(resolve, time));

async function shownTags(): Promise<string[]> {
  const { ready } = navigator.serviceWorker;
  return (await (await ready).getNotifications()).map(({ tag }) => tag);
}

/**
 * Shows a notification on this device within seconds. False if none appeared:
 * the server only hears that it was sent, not that the phone dropped it.
 */
export function useTestPush() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      const subscription = await currentSubscription();
      const before = await shownTags();
      await apiFetch('/push/test', {
        method: 'POST',
        body: JSON.stringify({ endpoint: subscription?.endpoint ?? '' }),
      });
      const end = Date.now() + SHOW_TIME;
      while (Date.now() < end) {
        if ((await shownTags()).some((tag) => !before.includes(tag))) {
          await wait(REFUSE_TIME);
          return Notification.permission === 'granted';
        }
        if (Notification.permission !== 'granted') return false;
        await wait(300);
      }
      return false;
    },
    // The server or the phone may have found out that this device is gone.
    onSettled: () => queryClient.invalidateQueries({ queryKey: PUSH_KEY }),
  });
}

export function useSwitchPush() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationKey: PUSH_KEY,
    /** The key turns it on, null turns it off. */
    mutationFn: async (publicKey: string | null) => {
      if (publicKey) return turnOn(publicKey);
      await turnOffPush();
      return true;
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: PUSH_KEY }),
  });
}

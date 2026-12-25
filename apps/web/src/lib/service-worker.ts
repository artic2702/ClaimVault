import { API_BASE_URL } from '@/lib/api';

export function registerServiceWorker(): Promise<ServiceWorkerRegistration> {
  const settings = new URLSearchParams({ v: process.env.APP_VERSION ?? '' });
  if (process.env.NODE_ENV === 'production') settings.set('api', API_BASE_URL);
  return navigator.serviceWorker.register(`/sw.js?${settings}`);
}

const ALWAYS = [
  '/dashboard',
  '/dashboard/items',
  '/dashboard/alerts',
  '/dashboard/profile',
];
const requested = new Set<string>();

/** Saves the page for reading without a connection. */
export async function savePageForOffline(pathname: string) {
  if (process.env.NODE_ENV !== 'production') return;
  if (!('serviceWorker' in navigator)) return;
  const isReading =
    ALWAYS.includes(pathname) ||
    /^\/dashboard\/items\/[0-9a-f-]{36}$/.test(pathname);
  const paths = (isReading ? [...ALWAYS, pathname] : ALWAYS).filter(
    (path) => !requested.has(path),
  );
  if (paths.length === 0 || !navigator.onLine) return;
  paths.forEach((path) => requested.add(path));
  const { active } = await navigator.serviceWorker.ready;
  active?.postMessage({ type: 'save-pages', paths: [...new Set(paths)] });
}

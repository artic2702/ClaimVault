// The service worker: runs beside the pages, also when none is open. It shows
// notifications, and answers with saved copies when there is no connection.
//
// Its address carries two settings. "v" is the version of the web app, and
// "api" the address of the API. Without "api", as in development, nothing is
// saved: old copies of changing code would only confuse.

const settings = new URL(self.location.href).searchParams;
const API = settings.get('api');
const PAGES = `pages-${settings.get('v')}`;
const DATA = 'data';
const PHOTOS = 'photos';
const OFFLINE_PAGE = '/offline.html';
const MAX_PHOTOS = 40;

self.addEventListener('install', (event) => {
  self.skipWaiting();
  if (API) {
    event.waitUntil(caches.open(PAGES).then((c) => c.add(OFFLINE_PAGE)));
  }
});

self.addEventListener('activate', (event) => {
  const keep = API ? [PAGES, DATA, PHOTOS] : [];
  event.waitUntil(
    (async () => {
      const names = await caches.keys();
      await Promise.all(
        names.filter((n) => !keep.includes(n)).map((n) => caches.delete(n)),
      );
      await self.clients.claim();
    })(),
  );
});

// --- Notifications ---------------------------------------------------------

self.addEventListener('push', (event) => {
  let message;
  try {
    message = event.data.json();
  } catch {
    // Browsers demand a notification for every push, whatever it holds.
    message = {
      title: 'ClaimVault',
      body: 'You have a new reminder.',
      path: '/dashboard/alerts',
    };
  }
  event.waitUntil(
    self.registration.showNotification(message.title, {
      body: message.body,
      // A repeated message takes the place of the first, without a sound.
      tag: message.id,
      icon: '/icon-192.png',
      badge: '/badge-96.png',
      data: { path: message.path },
    }),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = new URL(event.notification.data.path, self.location.origin).href;
  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: 'window' });
      const open = windows.find((w) => w.url === url);
      if (open) return open.focus();
      // A new window, as an open one may hold a form that isn't saved yet.
      return self.clients.openWindow(url);
    })(),
  );
});

// --- Reading without a connection ------------------------------------------

/** The page asks to save itself, as moving between pages loads no HTML. */
self.addEventListener('message', (event) => {
  if (API && event.data?.type === 'save-pages') {
    event.waitUntil(Promise.allSettled(event.data.paths.map(savePage)));
  }
});

/**
 * A page with an id in its address comes in two parts. Its HTML asks for the
 * second part, "_full", with these headers.
 */
const REST_HEADERS = {
  rsc: '1',
  'next-router-prefetch': '1',
  'next-router-segment-prefetch': '/_full',
};
const isRestOfPage = (request) =>
  request.headers.get('next-router-segment-prefetch') === '/_full';

async function savePage(path) {
  const response = await fetch(path);
  // Redirected means signed out: then this is the sign-in page.
  if (!response.ok || response.redirected) return;
  const cache = await caches.open(PAGES);
  const html = await response.clone().text();
  const rest = html.match(/__NEXT_CLIENT_RESUME=fetch\([^)]*?(\?_rsc=[\w-]+)/);
  if (rest) {
    const answer = await fetch(path + rest[1], { headers: REST_HEADERS });
    // Half a page would stay empty, and the offline page explains more.
    if (!answer.ok) return;
    await cache.put(path + rest[1], answer);
  }
  await cache.put(path, response);
  const files = new Set(html.match(/\/_next\/static\/[^"'\\\s)<>]+/g));
  await Promise.allSettled(
    [...files].map(async (file) => {
      if (!(await cache.match(file))) await cache.add(file);
    }),
  );
}

async function fromNetworkOrSaved(request, cacheName, key) {
  const cache = await caches.open(cacheName);
  let response;
  try {
    response = await fetch(request);
  } catch (error) {
    const saved = await cache.match(key);
    if (!saved) throw error;
    // An opaque photo can't be rebuilt, and needs no mark.
    if (saved.type === 'opaque') return saved;
    // Marked, so the page can say that it shows a saved copy.
    const headers = new Headers(saved.headers);
    headers.set('X-Saved', '1');
    return new Response(saved.body, { status: saved.status, headers });
  }
  // Opaque: a photo from another site, whose status can't be seen.
  if (response.ok || response.type === 'opaque') {
    await cache.put(key, response.clone()).catch(() => {});
  } else if (response.status < 500 && response.status !== 401) {
    // Deleted, or not ours any more.
    await cache.delete(key);
  }
  return response;
}

async function photo(request) {
  // The signature in the link changes, but the photo behind it never does.
  const { origin, pathname } = new URL(request.url);
  const response = await fromNetworkOrSaved(request, PHOTOS, origin + pathname);
  const cache = await caches.open(PHOTOS);
  const keys = await cache.keys();
  await Promise.all(keys.slice(0, -MAX_PHOTOS).map((key) => cache.delete(key)));
  return response;
}

async function page(request) {
  try {
    return await fetch(request);
  } catch {
    const cache = await caches.open(PAGES);
    return (
      (await cache.match(new URL(request.url).pathname, {
        ignoreVary: true,
      })) ?? cache.match(OFFLINE_PAGE)
    );
  }
}

async function restOfPage(request) {
  try {
    return await fetch(request);
  } catch (error) {
    const cache = await caches.open(PAGES);
    const saved = await cache.match(request.url, { ignoreVary: true });
    if (!saved) throw error;
    return saved;
  }
}

async function builtFile(request) {
  const cache = await caches.open(PAGES);
  const saved = await cache.match(request.url);
  if (saved) return saved;
  const response = await fetch(request);
  if (response.ok) await cache.put(request.url, response.clone());
  return response;
}

/** What one person saved must not be there for the next one. */
function clearPrivate() {
  return Promise.all([caches.delete(DATA), caches.delete(PHOTOS)]);
}

if (API) {
  self.addEventListener('fetch', (event) => {
    const { request } = event;
    const url = new URL(request.url);

    if (request.url.startsWith(API)) {
      const path = request.url.slice(API.length);
      if (request.method === 'GET') {
        if (!path.startsWith('/push')) {
          event.respondWith(fromNetworkOrSaved(request, DATA, request.url));
        }
      } else if (/^\/auth\/(login|logout|register|reset-password)$/.test(path)) {
        event.waitUntil(clearPrivate());
      } else if (path === '/auth/refresh') {
        event.respondWith(
          fetch(request).then(async (response) => {
            if (response.status === 401) await clearPrivate();
            return response;
          }),
        );
      }
      return;
    }
    if (request.method !== 'GET') return;
    if (url.origin !== self.location.origin) {
      if (request.destination === 'image') event.respondWith(photo(request));
    } else if (request.mode === 'navigate') {
      if (url.pathname.startsWith('/dashboard'))
        event.respondWith(page(request));
    } else if (isRestOfPage(request)) {
      event.respondWith(restOfPage(request));
    } else if (url.pathname.startsWith('/_next/static/')) {
      event.respondWith(builtFile(request));
    }
  });
}

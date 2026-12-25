import { reportAnswer } from '@/lib/connection';

export const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000/api';

const NO_REFRESH_PATHS = new Set([
  '/auth/login',
  '/auth/register',
  '/auth/refresh',
  '/auth/logout',
]);

let refreshPromise: Promise<boolean> | null = null;

async function refreshAccessToken(): Promise<boolean> {
  if (refreshPromise) {
    return refreshPromise;
  }

  refreshPromise = (async () => {
    try {
      const res = await fetch(`${API_BASE_URL}/auth/refresh`, {
        method: 'POST',
        credentials: 'include',
      });
      return res.ok;
    } catch {
      return false;
    } finally {
      refreshPromise = null;
    }
  })();

  return refreshPromise;
}

export class ApiError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

function extractErrorMessage(payload: unknown, fallback: string): string {
  if (payload && typeof payload === 'object' && 'message' in payload) {
    const { message } = payload as { message: unknown };
    if (Array.isArray(message)) {
      return message.join(', ');
    }
    if (typeof message === 'string') {
      return message;
    }
  }
  return fallback;
}

export async function apiFetch<T>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  const headers = new Headers(options.headers);
  // For a form with a file, the browser sets its own type.
  const isForm = options.body instanceof FormData;
  if (options.body && !isForm && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const normalizedPath = path.startsWith('/') ? path : `/${path}`;

  const performFetch = () =>
    fetch(`${API_BASE_URL}${normalizedPath}`, {
      ...options,
      headers,
      credentials: 'include',
    });

  let res = await performFetch();

  if (res.status === 401 && !NO_REFRESH_PATHS.has(normalizedPath)) {
    const refreshed = await refreshAccessToken();
    if (refreshed) {
      res = await performFetch();
    }
  }

  reportAnswer(res.headers.has('X-Saved'));

  const isJson = res.headers.get('content-type')?.includes('application/json');
  const payload: unknown = isJson ? await res.json() : null;

  if (!res.ok) {
    const message = extractErrorMessage(
      payload,
      res.statusText || `Request failed with status ${res.status}`,
    );
    throw new ApiError(res.status, message);
  }

  return payload as T;
}

/** What to tell the user when a request fails. */
export function errorText(error: Error): string {
  if (!(error instanceof ApiError)) {
    return 'Check your internet connection, then try again.';
  }
  return error.status === 429
    ? 'Too many tries. Wait a minute, then try again.'
    : error.message;
}

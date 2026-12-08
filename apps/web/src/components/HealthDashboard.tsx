'use client';

import { useCallback, useEffect, useState } from 'react';

type ServiceState = 'ok' | 'error' | 'unknown';

interface HealthResponse {
  status: 'ok' | 'error';
  db: 'ok' | 'error';
  redis: 'ok' | 'error';
}

interface SystemStatus {
  api: ServiceState;
  db: ServiceState;
  redis: ServiceState;
}

interface ServiceRowProps {
  name: string;
  description: string;
  state: ServiceState;
}

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000/api';

function ServiceRow({ name, description, state }: ServiceRowProps) {
  const styles: Record<
    ServiceState,
    { dot: string; badge: string; text: string }
  > = {
    ok: {
      dot: 'bg-emerald-500',
      badge: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20',
      text: 'ok',
    },
    error: {
      dot: 'bg-red-500',
      badge: 'bg-red-50 text-red-700 ring-red-600/20',
      text: 'error',
    },
    unknown: {
      dot: 'bg-amber-400',
      badge: 'bg-amber-50 text-amber-700 ring-amber-600/20',
      text: 'unknown',
    },
  };

  const style = styles[state];

  return (
    <li className="flex items-center justify-between rounded-xl border border-slate-200 bg-white px-4 py-3.5 shadow-xs">
      <div className="flex items-center gap-3">
        <span
          className={`h-3 w-3 rounded-full ${style.dot}`}
          aria-hidden="true"
        />
        <div>
          <p className="font-medium text-slate-900">{name}</p>
          <p className="text-xs text-slate-500">{description}</p>
        </div>
      </div>

      <span
        className={`rounded-full px-2.5 py-0.5 text-xs font-semibold uppercase tracking-wide ring-1 ring-inset ${style.badge}`}
      >
        {style.text}
      </span>
    </li>
  );
}

async function fetchSystemStatus(): Promise<{
  status: SystemStatus;
  error: string | null;
}> {
  try {
    const res = await fetch(`${API_URL}/health`, { cache: 'no-store' });
    const data = (await res.json()) as HealthResponse;

    const failed: string[] = [];
    if (data.db !== 'ok') failed.push('PostgreSQL');
    if (data.redis !== 'ok') failed.push('Redis');

    return {
      status: { api: 'ok', db: data.db, redis: data.redis },
      error:
        failed.length > 0
          ? `${failed.join(' and ')} unreachable (HTTP ${res.status}). Check that the Docker container is running.`
          : null,
    };
  } catch {
    return {
      status: { api: 'error', db: 'unknown', redis: 'unknown' },
      error: `Cannot reach NestJS API at ${API_URL}/health. Make sure apps/api is running on port 4000.`,
    };
  }
}

export function HealthDashboard() {
  const [status, setStatus] = useState<SystemStatus | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [lastChecked, setLastChecked] = useState<string | null>(null);

  const runCheck = useCallback(async () => {
    setLoading(true);
    const result = await fetchSystemStatus();
    setStatus(result.status);
    setError(result.error);
    setLastChecked(new Date().toLocaleTimeString());
    setLoading(false);
  }, []);

  useEffect(() => {
    let active = true;

    fetchSystemStatus().then((result) => {
      if (!active) return;
      setStatus(result.status);
      setError(result.error);
      setLastChecked(new Date().toLocaleTimeString());
      setLoading(false);
    });

    return () => {
      active = false;
    };
  }, []);

  const allHealthy =
    status !== null &&
    status.api === 'ok' &&
    status.db === 'ok' &&
    status.redis === 'ok';

  return (
    <section className="w-full max-w-lg rounded-2xl border border-slate-200 bg-slate-50/80 p-6 shadow-sm">
      <div className="mb-5 flex items-center justify-between gap-4">
        <div>
          <span
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ${
              loading && !status
                ? 'bg-slate-200 text-slate-700'
                : allHealthy
                  ? 'bg-emerald-100 text-emerald-800'
                  : 'bg-red-100 text-red-800'
            }`}
          >
            <span
              className={`h-2 w-2 rounded-full ${
                loading && !status
                  ? 'animate-pulse bg-slate-500'
                  : allHealthy
                    ? 'bg-emerald-500'
                    : 'bg-red-500'
              }`}
            />
            {loading && !status
              ? 'Checking services...'
              : allHealthy
                ? 'All Systems Operational'
                : 'Service Issue Detected'}
          </span>
          {lastChecked && (
            <p className="mt-1 text-xs text-slate-500">
              Last checked at {lastChecked}
            </p>
          )}
        </div>

        <button
          type="button"
          onClick={runCheck}
          disabled={loading}
          className="cursor-pointer rounded-lg bg-slate-900 px-3.5 py-2 text-sm font-medium text-white transition hover:bg-slate-700 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {loading ? 'Checking...' : 'Refresh'}
        </button>
      </div>

      {loading && !status ? (
        <div className="space-y-3">
          <div className="h-16 animate-pulse rounded-xl bg-slate-200" />
          <div className="h-16 animate-pulse rounded-xl bg-slate-200" />
          <div className="h-16 animate-pulse rounded-xl bg-slate-200" />
        </div>
      ) : (
        <ul className="space-y-3">
          <ServiceRow
            name="NestJS API"
            description="Backend server (localhost:4000)"
            state={status?.api ?? 'error'}
          />
          <ServiceRow
            name="PostgreSQL 16"
            description={
              status?.api === 'error'
                ? 'Cannot check while API is offline'
                : 'Primary relational database'
            }
            state={status?.db ?? 'unknown'}
          />
          <ServiceRow
            name="Redis 7"
            description={
              status?.api === 'error'
                ? 'Cannot check while API is offline'
                : 'Cache & BullMQ job queue'
            }
            state={status?.redis ?? 'unknown'}
          />
        </ul>
      )}

      {error && (
        <div
          role="alert"
          className="mt-4 rounded-xl border border-red-200 bg-red-50 p-3.5 text-sm text-red-800"
        >
          <p className="font-semibold">Connection Error</p>
          <p className="mt-0.5 text-xs text-red-700">{error}</p>
        </div>
      )}
    </section>
  );
}

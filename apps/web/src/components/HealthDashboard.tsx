'use client';

import { useCallback, useEffect, useState } from 'react';
import { Banner, Button, Card, ListRow, Skeleton } from '@/components/ui';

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

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000/api';

const STATE_LABEL: Record<ServiceState, string> = {
  ok: 'Working',
  error: 'Not working',
  unknown: 'Not checked',
};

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

  return (
    <>
      {error && (
        <Banner kind="error" title="Something isn’t working">
          {error}
        </Banner>
      )}
      <Card title="Services" flush>
        {status ? (
          <>
            <ListRow
              title="API"
              detail="NestJS"
              value={STATE_LABEL[status.api]}
            />
            <ListRow
              title="Database"
              detail="PostgreSQL 16"
              value={STATE_LABEL[status.db]}
            />
            <ListRow
              title="Queue"
              detail="Redis 7"
              value={STATE_LABEL[status.redis]}
            />
          </>
        ) : (
          <Skeleton rows={3} height={72} />
        )}
      </Card>
      {lastChecked && <p className="cv-muted">Last checked at {lastChecked}</p>}
      <Button
        variant="secondary"
        onClick={runCheck}
        busyText={loading ? 'Checking…' : undefined}
      >
        Check again
      </Button>
    </>
  );
}

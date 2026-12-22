'use client';

import { useCurrentUser } from '@/hooks/useCurrentUser';

export default function DashboardPage() {
  const { user } = useCurrentUser();
  const firstName = user?.name.split(' ')[0] ?? 'there';

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          Welcome back, {firstName}
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Here is an overview of your household purchases and warranty status.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <p className="text-xs font-medium uppercase tracking-wide text-slate-500">
            Active Warranties
          </p>
          <p className="mt-2 text-3xl font-bold text-slate-900">0</p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <p className="text-xs font-medium uppercase tracking-wide text-slate-500">
            Expiring in 30 Days
          </p>
          <p className="mt-2 text-3xl font-bold text-amber-600">0</p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <p className="text-xs font-medium uppercase tracking-wide text-slate-500">
            Saved Receipts
          </p>
          <p className="mt-2 text-3xl font-bold text-slate-900">0</p>
        </div>
      </div>

      <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center">
        <h2 className="text-base font-semibold text-slate-900">
          No purchases added yet
        </h2>
        <p className="mx-auto mt-1 max-w-md text-sm text-slate-500">
          Your account and session are active. In the next phase, you&apos;ll
          add phones, appliances, and bills here to get 30-day and 7-day expiry
          reminders.
        </p>
      </div>
    </div>
  );
}


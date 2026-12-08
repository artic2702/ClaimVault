import { HealthDashboard } from '@/components/HealthDashboard';

export default function HomePage() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-slate-100 px-4 py-12">
      <div className="mb-6 text-center">
        <h1 className="text-3xl font-bold tracking-tight text-slate-900">
          ClaimVault
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Phase 1 System Health Monitor
        </p>
      </div>

      <HealthDashboard />
    </main>
  );
}

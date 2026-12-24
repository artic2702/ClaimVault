import type { Metadata } from 'next';
import { HealthDashboard } from '@/components/HealthDashboard';

export const metadata: Metadata = { title: 'Status, ClaimVault' };

export default function StatusPage() {
  return (
    <main className="cv-app min-h-dvh">
      <div className="cv-auth">
        <p className="cv-wordmark">ClaimVault</p>
        <h1>Status</h1>
        <HealthDashboard />
      </div>
    </main>
  );
}

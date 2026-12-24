'use client';

import { useRouter } from 'next/navigation';
import { Card, ListRow } from '@/components/ui';

export default function WelcomePage() {
  const router = useRouter();
  return (
    <div className="cv-form">
      <div className="cv-hi">
        <h1>Who is ClaimVault for?</h1>
        <p>
          You get a personal vault either way. You can add a family vault later
          from Profile.
        </p>
      </div>
      <Card flush>
        <ListRow
          icon="lock"
          title="Just me"
          detail="Only you can see your items"
          onClick={() => router.push('/dashboard')}
        />
        <ListRow
          icon="house"
          title="My family"
          detail="Create a vault you share, or join one"
          onClick={() => router.push('/dashboard/vaults/new')}
        />
      </Card>
    </div>
  );
}

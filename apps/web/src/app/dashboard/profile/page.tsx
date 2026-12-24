'use client';

import { useRouter } from 'next/navigation';
import { AppearanceRow } from '@/components/AppearanceRow';
import { Button, Card, ListRow } from '@/components/ui';
import { useCurrentUser } from '@/hooks/useCurrentUser';
import { useLogout } from '@/hooks/useLogout';
import { useVaults } from '@/hooks/useVaults';

export default function ProfilePage() {
  const { user } = useCurrentUser();
  const router = useRouter();
  const { data: vaults } = useVaults();
  const logout = useLogout();

  return (
    <div className="cv-page">
      <div className="cv-hi">
        <h1>{user?.name ?? 'Your profile'}</h1>
        <p>{user?.email}</p>
      </div>
      {vaults && (
        <Card title="Your vaults" flush>
          {vaults.map(({ id, name, kind, role }) =>
            kind === 'PERSONAL' ? (
              <ListRow
                key={id}
                icon="lock"
                title={name}
                detail="Only you can see it"
              />
            ) : (
              <ListRow
                key={id}
                icon="house"
                title={name}
                detail={role === 'OWNER' ? 'You’re the owner' : 'Shared with you'}
                onClick={() => router.push(`/dashboard/vaults/${id}`)}
              />
            ),
          )}
          <ListRow
            icon="plus"
            title="Add a family vault"
            detail="Create one, or join with a code"
            onClick={() => router.push('/dashboard/vaults/new')}
          />
        </Card>
      )}
      <Card title="App" flush>
        <AppearanceRow />
      </Card>
      <Button
        variant="secondary"
        icon="log-out"
        block
        busyText={logout.isPending ? 'Signing out…' : undefined}
        onClick={() => logout.mutate()}
      >
        Sign out
      </Button>
    </div>
  );
}

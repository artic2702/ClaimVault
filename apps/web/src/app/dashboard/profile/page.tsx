'use client';

import { AppearanceRow } from '@/components/AppearanceRow';
import { Button, Card, ListRow } from '@/components/ui';
import { useCurrentUser } from '@/hooks/useCurrentUser';
import { useCurrentVault } from '@/hooks/useItems';
import { useLogout } from '@/hooks/useLogout';

export default function ProfilePage() {
  const { user } = useCurrentUser();
  const vault = useCurrentVault();
  const logout = useLogout();

  return (
    <div className="cv-page">
      <div className="cv-hi">
        <h1>{user?.name ?? 'Your profile'}</h1>
        <p>{user?.email}</p>
      </div>
      {vault.data && (
        <Card title="Your vault" flush>
          <ListRow
            icon="lock"
            title={vault.data.name}
            detail="Only you can see it"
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

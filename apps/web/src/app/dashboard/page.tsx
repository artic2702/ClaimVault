'use client';

import { LoadError } from '@/components/LoadError';
import {
  ButtonLink,
  Card,
  EmptyState,
  ItemRow,
  Skeleton,
} from '@/components/ui';
import { useCurrentUser } from '@/hooks/useCurrentUser';
import { useCurrentVault, useRecentItems } from '@/hooks/useItems';

export default function DashboardPage() {
  const { user } = useCurrentUser();
  const vault = useCurrentVault();
  const recent = useRecentItems(vault.data?.id);
  const today = new Date().toLocaleDateString('en-IN', {
    weekday: 'long',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });

  return (
    <div className="cv-page">
      <div className="cv-hi">
        <h1>Hello{user && `, ${user.name.split(' ')[0]}`}</h1>
        <p>{today}</p>
      </div>

      {vault.isError || recent.isError ? (
        <LoadError
          title="Your items didn’t load"
          onRetry={() => (vault.isError ? vault.refetch() : recent.refetch())}
        />
      ) : !recent.data ? (
        <div className="cv-late">
          <Skeleton rows={4} height={72} />
        </div>
      ) : recent.data.total === 0 ? (
        <EmptyState
          icon="receipt-indian-rupee"
          title="Add the first thing you want to protect"
          action={
            <ButtonLink icon="plus" href="/dashboard/items/new">
              Add your first item
            </ButtonLink>
          }
        >
          Start with something big, like your phone or AC. Its price, shop and
          serial number will be here when you need them.
        </EmptyState>
      ) : (
        <>
          <ButtonLink
            icon="plus"
            block
            href="/dashboard/items/new"
            className="cv-phone-only"
          >
            Add item
          </ButtonLink>
          <Card
            icon="package"
            title="Recently added"
            flush
            action={
              <ButtonLink variant="quiet" href="/dashboard/items">
                See all
              </ButtonLink>
            }
          >
            {recent.data.items.map((item) => (
              <ItemRow
                key={item.id}
                item={item}
                href={`/dashboard/items/${item.id}`}
              />
            ))}
          </Card>
        </>
      )}
    </div>
  );
}

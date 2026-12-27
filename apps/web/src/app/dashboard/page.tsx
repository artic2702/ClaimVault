'use client';

import { EndsNextCard } from '@/components/EndsNextCard';
import { LoadError } from '@/components/LoadError';
import { PushStoppedBanner } from '@/components/PushSwitch';
import { VaultSwitcher } from '@/components/VaultSwitcher';
import {
  ButtonLink,
  Card,
  EmptyState,
  getWarranty,
  ItemRow,
  Skeleton,
  SummaryCard,
} from '@/components/ui';
import { useCurrentUser } from '@/hooks/useCurrentUser';
import {
  useEndingFirst,
  useRecentItems,
  useWarrantySummary,
} from '@/hooks/useItems';
import { useCurrentVault } from '@/hooks/useVaults';

export default function DashboardPage() {
  const { user } = useCurrentUser();
  const vault = useCurrentVault();
  const recent = useRecentItems(vault.data?.id);
  const ending = useEndingFirst(vault.data?.id);
  const summary = useWarrantySummary(vault.data?.id);
  const queries = [vault, recent, ending, summary];

  // Covered items come first in this list, the soonest end date on top.
  const [first] = ending.data?.items ?? [];
  const next =
    first && ['active', 'expiring'].includes(getWarranty(first.warrantyEnd).status)
      ? first
      : undefined;
  const expiring = (ending.data?.items ?? []).filter(
    (item) => getWarranty(item.warrantyEnd).status === 'expiring',
  );
  const today = new Date().toLocaleDateString('en-IN', {
    timeZone: 'Asia/Kolkata',
    weekday: 'long',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });

  return (
    <div className="cv-page">
      <div className="cv-pagehead">
        <div className="cv-hi">
          <h1>Hello{user && `, ${user.name.split(' ')[0]}`}</h1>
          <p>{today}</p>
        </div>
        <VaultSwitcher />
      </div>
      <PushStoppedBanner />

      {queries.some((query) => query.isError) ? (
        <LoadError
          title="Your items didn’t load"
          onRetry={() => Promise.all(queries.map((query) => query.refetch()))}
        />
      ) : !recent.data || !ending.data || !summary.data ? (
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
          Start with something big, like your phone or AC. You’ll always know how
          long its warranty has left.
        </EmptyState>
      ) : (
        <div className="cv-home">
          {next && <EndsNextCard key={next.id} item={next} />}
          <div className="cv-three">
            {(['active', 'expiring', 'expired'] as const).map((status) => (
              <SummaryCard
                key={status}
                status={status}
                count={summary.data[status]}
                href={`/dashboard/items?warranty=${status}`}
              />
            ))}
          </div>
          <ButtonLink
            icon="plus"
            block
            href="/dashboard/items/new"
            className="cv-phone-only"
          >
            Add item
          </ButtonLink>
          <Card
            icon={expiring.length > 0 ? 'clock-alert' : 'package'}
            title={expiring.length > 0 ? 'Expiring soon' : 'Recently added'}
            flush
            action={
              <ButtonLink
                variant="quiet"
                href={
                  expiring.length > 0
                    ? '/dashboard/items?warranty=expiring'
                    : '/dashboard/items?sort=new'
                }
              >
                See all
              </ButtonLink>
            }
          >
            {(expiring.length > 0 ? expiring : recent.data.items).map(
              (item) => (
                <ItemRow
                  key={item.id}
                  item={item}
                  href={`/dashboard/items/${item.id}`}
                />
              ),
            )}
          </Card>
        </div>
      )}
    </div>
  );
}

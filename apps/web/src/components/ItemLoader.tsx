'use client';

import { useParams } from 'next/navigation';
import type { ReactNode } from 'react';
import { LoadError } from '@/components/LoadError';
import { ResetOnLeave } from '@/components/ResetOnLeave';
import { ButtonLink, EmptyState, Skeleton } from '@/components/ui';
import { useItem } from '@/hooks/useItems';
import { ApiError } from '@/lib/api';
import type { Item } from '@/lib/validations/item';

/** Loads the item named in the URL, and covers loading, missing and errors. */
export function ItemLoader({
  children,
}: {
  children: (item: Item) => ReactNode;
}) {
  const { id } = useParams<{ id: string }>();
  const { data: item, error, refetch } = useItem(id);

  if (item) return <ResetOnLeave>{children(item)}</ResetOnLeave>;
  // 400 means the id in the address is not a real id.
  const isMissing =
    error instanceof ApiError && (error.status === 404 || error.status === 400);
  return (
    <div className="cv-page">
      {isMissing ? (
        <EmptyState
          icon="package"
          title="Item not found"
          action={<ButtonLink href="/dashboard/items">See your items</ButtonLink>}
        >
          It may have been deleted, or it is in a vault you can’t open.
        </EmptyState>
      ) : error ? (
        <LoadError title="This item didn’t load" onRetry={() => refetch()} />
      ) : (
        <div className="cv-late">
          <Skeleton rows={3} height={120} />
        </div>
      )}
    </div>
  );
}

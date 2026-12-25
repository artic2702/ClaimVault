'use client';

import { useParams } from 'next/navigation';
import { useState } from 'react';
import { ItemLoader } from '@/components/ItemLoader';
import { LoadError } from '@/components/LoadError';
import { ServiceForm } from '@/components/ServiceForm';
import { ButtonLink, EmptyState, Skeleton } from '@/components/ui';
import { useServices } from '@/hooks/useServices';
import type { Item } from '@/lib/validations/item';
import type { ServiceRecord } from '@/lib/validations/service';

function EditService({
  item,
  records,
}: {
  item: Item;
  records: ServiceRecord[];
}) {
  const { serviceId } = useParams<{ serviceId: string }>();
  // Kept from arrival, so the form stays until it has left after deleting.
  const [record] = useState(() => records.find(({ id }) => id === serviceId));
  if (record) return <ServiceForm item={item} record={record} />;
  return (
    <div className="cv-page">
      <EmptyState
        icon="wrench"
        title="Record not found"
        action={
          <ButtonLink href={`/dashboard/items/${item.id}`}>Go to item</ButtonLink>
        }
      >
        It may have been deleted by someone in your vault.
      </EmptyState>
    </div>
  );
}

function ServiceLoader({ item }: { item: Item }) {
  const { data: records, isError, refetch } = useServices(item.id);
  if (records) return <EditService item={item} records={records} />;
  return (
    <div className="cv-page">
      {isError ? (
        <LoadError title="This record didn’t load" onRetry={() => refetch()} />
      ) : (
        <div className="cv-late">
          <Skeleton rows={3} height={120} />
        </div>
      )}
    </div>
  );
}

export default function EditServicePage() {
  return <ItemLoader>{(item) => <ServiceLoader item={item} />}</ItemLoader>;
}

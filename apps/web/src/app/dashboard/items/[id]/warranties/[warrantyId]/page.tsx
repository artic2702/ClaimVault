'use client';

import { useParams } from 'next/navigation';
import { useState } from 'react';
import { ItemLoader } from '@/components/ItemLoader';
import { ButtonLink, EmptyState } from '@/components/ui';
import { WarrantyForm } from '@/components/WarrantyForm';
import type { Item } from '@/lib/validations/item';

function EditWarranty({ item }: { item: Item }) {
  const { warrantyId } = useParams<{ warrantyId: string }>();
  // Kept from arrival, so the form stays until it has left after deleting.
  const [warranty] = useState(() =>
    item.warranties.find(({ id }) => id === warrantyId),
  );
  if (warranty) return <WarrantyForm item={item} warranty={warranty} />;
  return (
    <div className="cv-page">
      <EmptyState
        icon="shield-check"
        title="Warranty not found"
        action={
          <ButtonLink href={`/dashboard/items/${item.id}`}>Go to item</ButtonLink>
        }
      >
        It may have been deleted by someone in your vault.
      </EmptyState>
    </div>
  );
}

export default function EditWarrantyPage() {
  return <ItemLoader>{(item) => <EditWarranty item={item} />}</ItemLoader>;
}

'use client';

import { useState } from 'react';
import { ItemLoader } from '@/components/ItemLoader';
import { ButtonLink, EmptyState } from '@/components/ui';
import { WarrantyForm } from '@/components/WarrantyForm';
import type { Item } from '@/lib/validations/item';

function AddWarranty({ item }: { item: Item }) {
  // Only the state on arrival counts: saving the second warranty updates the
  // item before the form has left the page.
  const [hasBoth] = useState(item.warranties.length > 1);
  if (!hasBoth) return <WarrantyForm item={item} />;
  return (
    <div className="cv-page">
      <EmptyState
        icon="shield-check"
        title="Both warranties are saved"
        action={
          <ButtonLink href={`/dashboard/items/${item.id}`}>Go to item</ButtonLink>
        }
      >
        An item can have one standard and one extended warranty. You can edit
        them on the item’s page.
      </EmptyState>
    </div>
  );
}

export default function AddWarrantyPage() {
  return <ItemLoader>{(item) => <AddWarranty item={item} />}</ItemLoader>;
}

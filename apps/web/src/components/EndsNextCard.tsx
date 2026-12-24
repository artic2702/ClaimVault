'use client';

import { useState } from 'react';
import { PhotoViewer } from '@/components/PhotoViewer';
import {
  Button,
  ButtonLink,
  Card,
  daysText,
  getWarranty,
  Icon,
  WarrantyProgress,
} from '@/components/ui';
import { usePhotos } from '@/hooks/usePhotos';
import type { Item } from '@/lib/validations/item';
import { getClaimPhone, phoneHref } from '@/lib/validations/warranty';

/** The covered item whose warranty ends soonest, for wide screens. */
export function EndsNextCard({ item }: { item: Item }) {
  const [isReceiptOpen, setReceiptOpen] = useState(false);
  const { data: photos, refetch } = usePhotos(item.id);
  const receipt = photos?.find(({ type }) => type === 'RECEIPT');
  const claimPhone = getClaimPhone(item);

  return (
    <div className="cv-hero cv-desk-only">
      <Card icon="bell" title="Ends next">
        <div className="cv-hero__in">
          <div>
            <p className="cv-hero__fig">
              {daysText(getWarranty(item.warrantyEnd).daysLeft!)}
            </p>
            <p>{[item.name, item.brand].filter(Boolean).join(', ')}</p>
          </div>
          <WarrantyProgress
            startDate={item.warranties[0].startDate}
            endDate={item.warrantyEnd!}
          />
        </div>
        <div className="cv-hero__acts">
          <ButtonLink href={`/dashboard/items/${item.id}`}>View item</ButtonLink>
          {receipt && (
            <Button
              variant="secondary"
              icon="receipt-indian-rupee"
              onClick={() => setReceiptOpen(true)}
            >
              See receipt
            </Button>
          )}
          {claimPhone && (
            <a
              className="cv-btn cv-btn--secondary"
              href={phoneHref(claimPhone)}
            >
              <Icon name="phone" />
              Call to claim
            </a>
          )}
        </div>
      </Card>
      {isReceiptOpen && receipt && (
        <PhotoViewer
          photo={receipt}
          onClose={() => setReceiptOpen(false)}
          onExpired={() => refetch()}
        />
      )}
    </div>
  );
}

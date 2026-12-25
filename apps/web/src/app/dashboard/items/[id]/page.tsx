'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { ItemLoader } from '@/components/ItemLoader';
import { ItemPhotos } from '@/components/ItemPhotos';
import { ServiceHistoryCard } from '@/components/ServiceHistoryCard';
import { WarrantyCard } from '@/components/WarrantyCard';
import { useToast } from '@/components/ToastProvider';
import {
  AppBar,
  Banner,
  Button,
  ButtonLink,
  Card,
  CATEGORY,
  Dialog,
  formatDate,
  formatMoney,
  ItemThumb,
} from '@/components/ui';
import { useDeleteItem } from '@/hooks/useItems';
import { usePhotos } from '@/hooks/usePhotos';
import { useServices } from '@/hooks/useServices';
import { useVaults } from '@/hooks/useVaults';
import { errorText } from '@/lib/api';
import { EXTRA_FIELDS, type Item } from '@/lib/validations/item';

function ItemDetail({ item }: { item: Item }) {
  const router = useRouter();
  const toast = useToast();
  const { data: vaults } = useVaults();
  const vault = vaults?.find(({ id }) => id === item.vaultId);
  const deleteItem = useDeleteItem(item.id);
  const photoCount = usePhotos(item.id).data?.length ?? 0;
  const serviceCount = useServices(item.id).data?.length ?? 0;
  const [isConfirming, setConfirming] = useState(false);
  const willBeDeleted = new Intl.ListFormat('en-IN').format([
    item.name,
    'its details',
    ...(item.warranties.length > 0
      ? [item.warranties.length === 1 ? 'its warranty' : 'both warranties']
      : []),
    ...(photoCount > 0
      ? [photoCount === 1 ? '1 photo' : `${photoCount} photos`]
      : []),
    ...(serviceCount > 0
      ? [
          serviceCount === 1
            ? '1 service record'
            : `${serviceCount} service records`,
        ]
      : []),
  ]);

  const category = CATEGORY[item.category].label;
  const extra = EXTRA_FIELDS[item.category];
  const extraValue = extra && item.attributes?.[extra.key];
  const details: [string, string | null][] = [
    ['Price', item.price && formatMoney(item.price, item.currency)],
    ['Bought on', formatDate(item.purchaseDate)],
    ['Shop', item.shopName],
    extra && extraValue != null
      ? [
          extra.label.replace(/ in .*/, ''),
          [extraValue, extra.unit].filter(Boolean).join(' '),
        ]
      : ['', null],
    ['Model', item.model],
    ['Serial number', item.serialNumber],
    ['Notes', item.notes],
  ];

  const editHref = `/dashboard/items/${item.id}/edit`;
  const onDelete = () => {
    setConfirming(false);
    deleteItem.mutate(undefined, {
      onSuccess: () => {
        toast('Item deleted');
        router.replace('/dashboard/items');
      },
    });
  };
  const deleteButton = (block: boolean) =>
    vault?.canDelete && (
      <Button
        variant="secondary"
        icon="trash-2"
        data-needs-connection=""
        block={block}
        className={block ? 'cv-phone-only' : undefined}
        busyText={deleteItem.isPending ? 'Deleting…' : undefined}
        onClick={() => setConfirming(true)}
      >
        Delete item
      </Button>
    );

  return (
    <>
      <AppBar
        title="Item"
        onBack={() => router.push('/dashboard/items')}
        actions={
          <ButtonLink variant="quiet" icon="pencil" href={editHref}>
            Edit
          </ButtonLink>
        }
      />
      <div className="cv-page">
        <div className="cv-top">
          <ButtonLink
            variant="quiet"
            icon="chevron-left"
            href="/dashboard/items"
          >
            Items
          </ButtonLink>
          <ButtonLink variant="secondary" icon="pencil" href={editHref}>
            Edit item
          </ButtonLink>
          {deleteButton(false)}
        </div>

        {deleteItem.isError && (
          <Banner kind="error" title="Your item wasn’t deleted">
            {errorText(deleteItem.error)}
          </Banner>
        )}

        <div className="cv-title">
          <ItemThumb category={item.category} photo={item.photoUrl} />
          <div>
            <h1>{item.name}</h1>
            <p className="cv-muted">
              {item.brand
                ? `${item.brand}, ${category === 'TV' ? category : category.toLowerCase()}`
                : category}
            </p>
          </div>
        </div>

        <div className="cv-cols">
          <div>
            <WarrantyCard item={item} />
            <ServiceHistoryCard item={item} />
          </div>
          <div>
            <ItemPhotos
              itemId={item.id}
              canDelete={vault?.canDelete ?? false}
            />
            <Card icon="receipt-indian-rupee" title="Details">
              <dl className="cv-dl">
                {details.map(
                  ([label, value]) =>
                    value && (
                      <div key={label}>
                        <dt>{label}</dt>
                        <dd>{value}</dd>
                      </div>
                    ),
                )}
              </dl>
            </Card>
          </div>
        </div>
        {deleteButton(true)}
      </div>

      <Dialog
        open={isConfirming}
        danger
        title="Delete this item?"
        confirmLabel="Delete"
        cancelLabel="Keep item"
        onClose={() => setConfirming(false)}
        onConfirm={onDelete}
      >
        <p>{willBeDeleted} will be deleted. You can’t undo this.</p>
      </Dialog>
    </>
  );
}

export default function ItemPage() {
  return <ItemLoader>{(item) => <ItemDetail item={item} />}</ItemLoader>;
}

'use client';

import { useState } from 'react';
import { PhotoViewer } from '@/components/PhotoViewer';
import {
  Button,
  ButtonLink,
  Card,
  formatDate,
  Skeleton,
  Timeline,
} from '@/components/ui';
import { useServices } from '@/hooks/useServices';
import type { Item } from '@/lib/validations/item';
import { SERVICE_TYPES } from '@/lib/validations/service';

/** An item's repairs, services and claims, with their bills. */
export function ServiceHistoryCard({ item }: { item: Item }) {
  const { data: records, isError, refetch } = useServices(item.id);
  const [openId, setOpenId] = useState<string>();
  const openBill = records?.find(({ id }) => id === openId)?.bill;
  const path = `/dashboard/items/${item.id}/services`;

  return (
    <div className="cv-history">
      <Card
        icon="wrench"
        title="Service history"
        action={
          records &&
          records.length > 0 && (
            <ButtonLink
              variant="quiet"
              icon="plus"
              href={`${path}/new`}
              aria-label="Add service record"
            >
              Add
            </ButtonLink>
          )
        }
      >
        {!records ? (
          isError ? (
            <div className="cv-stack">
              <p>The service history didn’t load.</p>
              <Button variant="secondary" block onClick={() => refetch()}>
                Try again
              </Button>
            </div>
          ) : (
            <div className="cv-late">
              <Skeleton rows={1} height={72} />
            </div>
          )
        ) : records.length === 0 ? (
          <div className="cv-stack">
            <p>Keep repairs, services and claims here, with their bills.</p>
            <ButtonLink
              variant="secondary"
              icon="plus"
              block
              href={`${path}/new`}
            >
              Add service record
            </ButtonLink>
          </div>
        ) : (
          <Timeline
            events={records.map((record) => {
              const type = SERVICE_TYPES[record.type];
              const name = `${type.toLowerCase()} of ${formatDate(record.date)}`;
              return {
                id: record.id,
                date: record.date,
                type,
                description: record.description,
                centre: record.centre,
                cost: Number(record.cost),
                currency: item.currency,
                actions: (
                  <>
                    {record.bill && (
                      <Button
                        variant="quiet"
                        icon="receipt-indian-rupee"
                        aria-label={`See bill for ${name}`}
                        onClick={() => setOpenId(record.id)}
                      >
                        See bill
                      </Button>
                    )}
                    <ButtonLink
                      variant="quiet"
                      icon="pencil"
                      href={`${path}/${record.id}`}
                      aria-label={`Edit ${name}`}
                    >
                      Edit
                    </ButtonLink>
                  </>
                ),
              };
            })}
          />
        )}
      </Card>
      {openBill && (
        <PhotoViewer
          photo={openBill}
          onClose={() => setOpenId(undefined)}
          onExpired={() => refetch()}
        />
      )}
    </div>
  );
}

'use client';

import { useRouter } from 'next/navigation';
import { ConfirmEmailBanner } from '@/components/ConfirmEmailBanner';
import { LoadError } from '@/components/LoadError';
import {
  Button,
  ButtonLink,
  Card,
  EmptyState,
  formatDate,
  ItemThumb,
  ListRow,
  Skeleton,
} from '@/components/ui';
import { useMarkRead, useReminders } from '@/hooks/useReminders';

const SETTINGS = '/dashboard/alerts/settings';

export default function AlertsPage() {
  const router = useRouter();
  const { data, isError, refetch } = useReminders();
  const markRead = useMarkRead();
  const openItem = (id: string) => router.push(`/dashboard/items/${id}`);

  return (
    <div className="cv-page">
      <div className="cv-pagehead">
        <h1>Alerts</h1>
        {data && data.unread > 0 && (
          <Button variant="quiet" onClick={() => markRead.mutate(undefined)}>
            Mark all read
          </Button>
        )}
      </div>
      <ConfirmEmailBanner />
      {!data ? (
        isError ? (
          <LoadError title="Your alerts didn’t load" onRetry={() => refetch()} />
        ) : (
          <div className="cv-late">
            <Skeleton rows={4} height={72} />
          </div>
        )
      ) : data.sent.length + data.upcoming.length === 0 ? (
        <EmptyState
          icon="bell"
          title="No alerts"
          action={
            <ButtonLink variant="secondary" href={SETTINGS}>
              Change reminders
            </ButtonLink>
          }
        >
          Add a warranty to an item, and we’ll remind you before it ends.
        </EmptyState>
      ) : (
        <>
          {data.sent.length > 0 && (
            <Card title="Earlier" flush>
              {data.sent.map((reminder) => (
                <ListRow
                  key={reminder.id}
                  leading={<ItemThumb category={reminder.category} size={48} />}
                  title={reminder.itemName}
                  detail={`${reminder.daysBefore}-day reminder\nSent ${formatDate(reminder.sentOn)}`}
                  unread={!reminder.isRead}
                  onClick={() => {
                    if (!reminder.isRead) markRead.mutate(reminder.id);
                    openItem(reminder.itemId);
                  }}
                />
              ))}
            </Card>
          )}
          <Card
            title="Coming up"
            flush
            action={
              <ButtonLink variant="quiet" href={SETTINGS}>
                Change
              </ButtonLink>
            }
          >
            {data.upcoming.length === 0 && (
              <ListRow
                icon="bell"
                title="Nothing coming up"
                detail="We’ll remind you before the next warranty ends"
              />
            )}
            {data.upcoming.map((reminder) => (
              <ListRow
                key={`${reminder.itemId} ${reminder.daysBefore}`}
                leading={<ItemThumb category={reminder.category} size={48} />}
                title={reminder.itemName}
                detail={`${reminder.daysBefore}-day reminder\nComes ${formatDate(reminder.comesOn)}`}
                onClick={() => openItem(reminder.itemId)}
              />
            ))}
          </Card>
        </>
      )}
    </div>
  );
}

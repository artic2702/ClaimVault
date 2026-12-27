'use client';

import { useRouter } from 'next/navigation';
import { ConfirmEmailBanner } from '@/components/ConfirmEmailBanner';
import { LoadError } from '@/components/LoadError';
import {
  PushBlockedBanner,
  PushSwitch,
  PushTestRow,
} from '@/components/PushSwitch';
import { useToast } from '@/components/ToastProvider';
import {
  AppBar,
  Card,
  ChoiceGroup,
  Skeleton,
  Switch,
} from '@/components/ui';
import { useCurrentUser } from '@/hooks/useCurrentUser';
import {
  useReminderSettings,
  useSaveReminderSettings,
} from '@/hooks/useReminders';
import {
  dayLabel,
  REMINDER_DAYS,
  type ReminderSettings,
} from '@/lib/validations/reminder';

export default function NotificationSettingsPage() {
  const router = useRouter();
  const toast = useToast();
  const { user } = useCurrentUser();
  const { data: settings, isError, refetch } = useReminderSettings();
  const save = useSaveReminderSettings();
  const change = (value: Partial<ReminderSettings>) =>
    save.mutate(value, {
      onError: () => toast('That wasn’t saved. Try again.'),
    });
  // Opened from Alerts or Profile, or straight from an email.
  const goBack = () =>
    window.history.length > 1
      ? router.back()
      : router.push('/dashboard/alerts');

  return (
    <>
      <AppBar title="Notifications" onBack={goBack} />
      <div className="cv-form cv-form--end">
        <h1 className="cv-desk-only">Notifications</h1>
        {settings ? (
          <>
            <ConfirmEmailBanner />
            <PushBlockedBanner />
            <Card title="How we remind you" flush>
              <Switch
                label="Email"
                hint={user?.email}
                checked={settings.remindByEmail}
                onCheckedChange={(remindByEmail) => change({ remindByEmail })}
              />
              <PushSwitch />
              <PushTestRow />
            </Card>
            <Card title="When we remind you">
              <ChoiceGroup
                multiple
                label="Before a warranty ends"
                options={REMINDER_DAYS.map(dayLabel)}
                value={settings.reminderDays.map(dayLabel)}
                onValueChange={(labels) =>
                  change({
                    reminderDays: REMINDER_DAYS.filter((days) =>
                      labels.includes(dayLabel(days)),
                    ),
                  })
                }
                error={
                  settings.reminderDays.length === 0
                    ? 'Choose at least one, or you won’t get any reminders'
                    : undefined
                }
              />
            </Card>
            <p className="cv-muted">Changes save as you make them.</p>
          </>
        ) : isError ? (
          <LoadError
            title="Your settings didn’t load"
            onRetry={() => refetch()}
          />
        ) : (
          <div className="cv-late">
            <Skeleton rows={2} height={140} />
          </div>
        )}
      </div>
    </>
  );
}

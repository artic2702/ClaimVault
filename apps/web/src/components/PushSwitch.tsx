'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useToast } from '@/components/ToastProvider';
import { Banner, BottomSheet, ListRow, Switch } from '@/components/ui';
import {
  PermissionUnansweredError,
  PushServiceError,
  usePush,
  useSwitchPush,
  useTestPush,
  type PushStatus,
} from '@/hooks/usePush';
import { errorText } from '@/lib/api';
import { isApplePhone, isInstalled } from '@/lib/install';

const HINTS: Record<Exclude<PushStatus, 'hidden'>, string> = {
  on: 'On this device',
  off: 'On this device',
  again: 'Turn this on again, so your phone can ask you',
  blocked: 'Blocked in the settings of this device',
  unsupported: 'This browser can’t show them',
  install: 'First add ClaimVault to your home screen, from Profile',
};

export function PushSwitch() {
  const toast = useToast();
  const { data: push } = usePush();
  const change = useSwitchPush();
  const [isHelpOpen, setHelpOpen] = useState(false);
  const [isAllowOpen, setAllowOpen] = useState(false);
  if (!push || push.status === 'hidden') return null;
  const { status, publicKey } = push;
  const isOn = change.isPending ? change.variables !== null : status === 'on';

  return (
    <>
      <Switch
        label="Phone notification"
        hint={
          change.isPending && isOn
            ? 'Waiting for your device. If it asks, tap Allow.'
            : HINTS[status]
        }
        checked={isOn}
        disabled={change.isPending || !['on', 'off', 'again'].includes(status)}
        onCheckedChange={(on) =>
          change.mutate(on ? publicKey : null, {
            // After a clear "no", PushBlockedBanner explains it instead.
            onSuccess: (allowed) => {
              if (!allowed && Notification.permission !== 'denied')
                toast('Your phone didn’t allow it. Try again and tap Allow.');
            },
            onError: (error) => {
              if (error instanceof PushServiceError) setHelpOpen(true);
              else if (error instanceof PermissionUnansweredError)
                setAllowOpen(true);
              else toast('That wasn’t saved. Try again.');
            },
          })
        }
      />
      <AllowSheet
        open={isAllowOpen}
        lastStep="Come back here and turn on Phone notification."
        onClose={() => setAllowOpen(false)}
      />
      <BottomSheet
        open={isHelpOpen}
        title="Your browser didn’t connect"
        onClose={() => setHelpOpen(false)}
      >
        <ol className="cv-steps">
          <li>
            In Brave, open Settings, then Privacy and security, and turn on “Use
            Google services for push messaging”.
          </li>
          <li>Close Brave fully, and open it again.</li>
          <li>Come back here and turn on Phone notification.</li>
        </ol>
        <p>In another browser, check your connection, or try Chrome or Edge.</p>
      </BottomSheet>
    </>
  );
}

function allowSteps(): string[] {
  if (isApplePhone())
    return ['Open Settings, then Notifications.', 'Tap ClaimVault, and allow them.'];
  if (isInstalled())
    return [
      'Press and hold the ClaimVault icon on your home screen, then tap App info.',
      'Tap Notifications, and turn on every switch there.',
      'Do the same for Chrome, or the browser you installed it with. It shows the notifications.',
      'Close ClaimVault fully: swipe it away from your recent apps. Then open it again.',
    ];
  return [
    'Tap the icon beside the web address, then Permissions, and allow notifications.',
    'Open your phone’s settings, find your browser under Apps, and allow its notifications too.',
  ];
}

/** The phone has its own setting, apart from the answer given in the app. */
function AllowSheet({
  lastStep,
  ...sheet
}: {
  open: boolean;
  lastStep: string;
  onClose: () => void;
}) {
  return (
    <BottomSheet title="Allow notifications" {...sheet}>
      {sheet.open && (
        <ol className="cv-steps">
          {[...allowSteps(), lastStep].map((step) => (
            <li key={step}>{step}</li>
          ))}
        </ol>
      )}
    </BottomSheet>
  );
}

/**
 * Only while this device gets notifications. The browser can say yes while the
 * phone still blocks the app, and no website can see that. Only the user can.
 */
export function PushTestRow() {
  const toast = useToast();
  const { data: push } = usePush();
  const test = useTestPush();
  const [isOpen, setOpen] = useState(false);
  const isOn = push?.status === 'on';
  return (
    <>
      {isOn && (
        <>
          <ListRow
            title="Send a test notification"
            detail={test.isPending ? 'Sending…' : 'It arrives in a few seconds'}
            onClick={() =>
              !test.isPending &&
              test.mutate(undefined, {
                onSuccess: (isShown) => {
                  if (isShown) toast('Test notification sent');
                  // The switch asks the phone, so no settings are needed.
                  else if (Notification.permission === 'default')
                    toast('It didn’t arrive. Turn on Phone notification again.');
                  else setOpen(true);
                },
                onError: (error) => toast(errorText(error)),
              })
            }
          />
          <ListRow
            title="Nothing arrived?"
            detail="Your phone may be blocking ClaimVault"
            onClick={() => setOpen(true)}
          />
        </>
      )}
      {/* Stays open when a failed test turns the switch off. */}
      <AllowSheet
        open={isOpen}
        lastStep="Come back here. If Phone notification is off, turn it on, then send a test."
        onClose={() => setOpen(false)}
      />
    </>
  );
}

/** On the first page, as nobody opens the settings to see if this still works. */
export function PushStoppedBanner() {
  const router = useRouter();
  const { data: push } = usePush();
  if (!push?.isWanted || !['again', 'blocked', 'off'].includes(push.status))
    return null;
  return (
    <Banner
      kind="warning"
      title="Phone notifications stopped"
      actionLabel="Turn on again"
      onAction={() => router.push('/dashboard/alerts/settings')}
    >
      Your phone has to allow them again. This happens after you install the app.
    </Banner>
  );
}

/** Says how to undo a "no" to the permission question. */
export function PushBlockedBanner() {
  const { data: push } = usePush();
  const [isOpen, setOpen] = useState(false);
  if (push?.status !== 'blocked') return null;
  return (
    <>
      <Banner
        kind="warning"
        title="Your device is blocking notifications"
        actionLabel="Show me how"
        onAction={() => setOpen(true)}
      >
        Turn them on for ClaimVault in the settings of your phone or browser.
      </Banner>
      <AllowSheet
        open={isOpen}
        lastStep="Come back here and turn on Phone notification."
        onClose={() => setOpen(false)}
      />
    </>
  );
}

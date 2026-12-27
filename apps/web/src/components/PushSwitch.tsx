'use client';

import { useState } from 'react';
import { useToast } from '@/components/ToastProvider';
import { Banner, BottomSheet, ListRow, Switch } from '@/components/ui';
import {
  usePush,
  useSwitchPush,
  useTestPush,
  type PushStatus,
} from '@/hooks/usePush';
import { errorText } from '@/lib/api';

const HINTS: Record<Exclude<PushStatus, 'hidden'>, string> = {
  on: 'On this device',
  off: 'On this device',
  blocked: 'Blocked in the settings of this device',
  unsupported: 'This browser can’t show them',
  install: 'First add ClaimVault to your home screen, from Profile',
};

export function PushSwitch() {
  const toast = useToast();
  const { data: push } = usePush();
  const change = useSwitchPush();
  if (!push || push.status === 'hidden') return null;
  const { status, publicKey } = push;
  const isOn = change.isPending ? change.variables !== null : status === 'on';

  return (
    <Switch
      label="Phone notification"
      hint={HINTS[status]}
      checked={isOn}
      disabled={change.isPending || (status !== 'on' && status !== 'off')}
      onCheckedChange={(on) =>
        change.mutate(on ? publicKey : null, {
          onError: () => toast('That wasn’t saved. Try again.'),
        })
      }
    />
  );
}

/** Only while this device gets notifications. */
export function PushTestRow() {
  const toast = useToast();
  const { data: push } = usePush();
  const test = useTestPush();
  if (push?.status !== 'on') return null;
  return (
    <ListRow
      title="Send a test notification"
      detail={test.isPending ? 'Sending…' : 'It arrives in a few seconds'}
      onClick={() =>
        !test.isPending &&
        test.mutate(undefined, {
          onSuccess: () => toast('Test notification sent'),
          onError: (error) => toast(errorText(error)),
        })
      }
    />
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
      <BottomSheet
        open={isOpen}
        title="Allow notifications"
        onClose={() => setOpen(false)}
      >
        <ol className="cv-steps">
          <li>
            In a browser, tap the icon beside the web address. In the app, open
            your phone’s settings and find ClaimVault.
          </li>
          <li>Open Notifications or Permissions, and choose Allow.</li>
          <li>Come back here and turn on Phone notification.</li>
        </ol>
      </BottomSheet>
    </>
  );
}

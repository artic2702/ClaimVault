'use client';

import { useState } from 'react';
import { BottomSheet, ListRow } from '@/components/ui';
import { askToInstall, useInstallWay } from '@/lib/install';

/** Hidden once installed, and where the browser can't install apps. */
export function InstallRow() {
  const way = useInstallWay();
  const [isOpen, setOpen] = useState(false);
  if (!way) return null;
  return (
    <>
      <ListRow
        icon="download"
        title="Add to home screen"
        detail="Open ClaimVault like any other app"
        onClick={() => (way === 'prompt' ? void askToInstall() : setOpen(true))}
      />
      <BottomSheet
        open={isOpen}
        title="Add to home screen"
        onClose={() => setOpen(false)}
      >
        <ol className="cv-steps">
          <li>Open ClaimVault in Safari.</li>
          <li>Tap the Share button.</li>
          <li>Choose “Add to Home Screen”, then tap Add.</li>
        </ol>
      </BottomSheet>
    </>
  );
}

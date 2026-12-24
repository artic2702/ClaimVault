'use client';

import { useState, useSyncExternalStore } from 'react';
import { BottomSheet, ChoiceGroup, ListRow } from '@/components/ui';
import {
  onThemeChange,
  readTheme,
  setTheme,
  type Theme,
} from '@/lib/theme';

const LABELS: Record<Theme, string> = {
  system: 'Same as device',
  light: 'Light',
  dark: 'Dark',
};
const THEMES = Object.keys(LABELS) as Theme[];

/** Settings row that opens the light and dark choice. */
export function AppearanceRow() {
  const theme = useSyncExternalStore(
    onThemeChange,
    readTheme,
    () => 'system' as const,
  );
  const [isOpen, setOpen] = useState(false);

  return (
    <>
      <ListRow
        icon="sun-moon"
        title="Appearance"
        value={LABELS[theme]}
        onClick={() => setOpen(true)}
      />
      <BottomSheet
        open={isOpen}
        title="Appearance"
        onClose={() => setOpen(false)}
      >
        <ChoiceGroup
          label="Theme"
          options={THEMES.map((option) => LABELS[option])}
          value={[LABELS[theme]]}
          onValueChange={([label]) =>
            setTheme(THEMES.find((option) => LABELS[option] === label)!)
          }
        />
      </BottomSheet>
    </>
  );
}

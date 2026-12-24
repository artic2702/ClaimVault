'use client';

import { FilterSelect } from '@/components/ui';
import { setCurrentVault, useCurrentVault, useVaults } from '@/hooks/useVaults';

/** Chooses which vault the page shows. Hidden while there is only one. */
export function VaultSwitcher({ onSwitch }: { onSwitch?: () => void }) {
  const { data: vaults } = useVaults();
  const { data: current } = useCurrentVault();
  if (!current || !vaults || vaults.length < 2) return null;

  return (
    <FilterSelect
      required
      icon={current.kind === 'PERSONAL' ? 'lock' : 'house'}
      label="Vault"
      value={current.id}
      onValueChange={(id) => {
        setCurrentVault(id);
        onSwitch?.();
      }}
      options={vaults.map(({ id, name }) => ({ value: id, label: name }))}
    />
  );
}

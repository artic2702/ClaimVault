'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { ResetOnLeave } from '@/components/ResetOnLeave';
import { useToast } from '@/components/ToastProvider';
import { AppBar, Banner, Button, Tabs, TextField } from '@/components/ui';
import { setCurrentVault, useVaultAction } from '@/hooks/useVaults';
import { apiFetch, errorText } from '@/lib/api';
import {
  inviteCodeSchema,
  vaultNameSchema,
  type Vault,
} from '@/lib/validations/vault';

function CreateVault() {
  const router = useRouter();
  const toast = useToast();
  const create = useVaultAction<Vault>();
  const { register, handleSubmit, formState } = useForm({
    resolver: zodResolver(vaultNameSchema),
    defaultValues: { name: '' },
  });

  const onSubmit = handleSubmit((values) =>
    create.mutate(
      () =>
        apiFetch('/vaults', { method: 'POST', body: JSON.stringify(values) }),
      {
        onSuccess: (vault) => {
          setCurrentVault(vault.id);
          toast('Vault created');
          router.replace(`/dashboard/vaults/${vault.id}`);
        },
      },
    ),
  );

  return (
    <form className="cv-stack" noValidate onSubmit={onSubmit}>
      <p className="cv-muted">
        You’ll be the owner. You invite people, and decide who can delete items.
      </p>
      {create.isError && (
        <Banner kind="error" title="Your vault wasn’t created">
          {errorText(create.error)}
        </Banner>
      )}
      <TextField
        label="Vault name"
        maxLength={60}
        error={formState.errors.name?.message}
        {...register('name')}
      />
      <Button
        type="submit"
        block
        busyText={create.isPending ? 'Creating…' : undefined}
      >
        Create vault
      </Button>
    </form>
  );
}

function JoinVault() {
  const router = useRouter();
  const { register, handleSubmit, formState } = useForm({
    resolver: zodResolver(inviteCodeSchema),
    defaultValues: { code: '' },
  });

  return (
    <form
      className="cv-stack"
      noValidate
      onSubmit={handleSubmit(({ code }) =>
        router.push(`/dashboard/join?code=${encodeURIComponent(code)}`),
      )}
    >
      <p className="cv-muted">
        Ask the vault’s owner for the code. You can check whose vault it is
        before you join.
      </p>
      <TextField
        label="Invite code"
        autoComplete="off"
        autoCapitalize="characters"
        spellCheck={false}
        error={formState.errors.code?.message}
        {...register('code')}
      />
      <Button type="submit" block>
        Continue
      </Button>
    </form>
  );
}

export default function NewVaultPage() {
  const router = useRouter();
  return (
    <ResetOnLeave>
      <AppBar
        title="Family vault"
        onBack={() => router.push('/dashboard/profile')}
      />
      <div className="cv-form">
        <h1 className="cv-desk-only">Family vault</h1>
        <Tabs
          label="Family vault"
          tabs={[
            { id: 'create', label: 'Create', content: <CreateVault /> },
            { id: 'join', label: 'Join', content: <JoinVault /> },
          ]}
        />
      </div>
    </ResetOnLeave>
  );
}

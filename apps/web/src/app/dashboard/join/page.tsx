'use client';

import { useRouter, useSearchParams } from 'next/navigation';
import { LoadError } from '@/components/LoadError';
import { useToast } from '@/components/ToastProvider';
import {
  Banner,
  Button,
  ButtonLink,
  EmptyState,
  Skeleton,
} from '@/components/ui';
import {
  setCurrentVault,
  useInvitePreview,
  useVaultAction,
} from '@/hooks/useVaults';
import { ApiError, apiFetch, errorText } from '@/lib/api';
import type { Vault } from '@/lib/validations/vault';

/** Where invite links lead. Nothing is joined until the person agrees. */
export default function JoinPage() {
  const router = useRouter();
  const toast = useToast();
  const code = useSearchParams().get('code') ?? '';
  const { data: invite, error, refetch } = useInvitePreview(code);
  const join = useVaultAction<Vault>();

  const open = (vaultId: string) => {
    setCurrentVault(vaultId);
    router.replace('/dashboard/items');
  };
  const onJoin = () =>
    join.mutate(
      () =>
        apiFetch('/vaults/join', {
          method: 'POST',
          body: JSON.stringify({ code }),
        }),
      {
        onSuccess: (vault) => {
          toast(`You joined ${vault.name}`);
          open(vault.id);
        },
      },
    );

  const isBadCode =
    !code ||
    (error instanceof ApiError && (error.status === 404 || error.status === 400));
  if (isBadCode) {
    return (
      <div className="cv-page">
        <EmptyState
          icon="lock"
          title="This code doesn’t work"
          action={
            <ButtonLink href="/dashboard/vaults/new">
              Enter another code
            </ButtonLink>
          }
        >
          It may be mistyped, expired or turned off. Ask the vault’s owner for a
          new one.
        </EmptyState>
      </div>
    );
  }
  if (error) {
    return (
      <div className="cv-page">
        <LoadError title="The invite didn’t load" onRetry={() => refetch()} />
      </div>
    );
  }
  if (!invite) {
    return (
      <div className="cv-page cv-late">
        <Skeleton rows={2} height={84} />
      </div>
    );
  }

  return (
    <div className="cv-form">
      <div className="cv-hi">
        <h1>
          {invite.alreadyMember
            ? `You’re already in ${invite.vaultName}`
            : `Join ${invite.vaultName}?`}
        </h1>
        <p>
          {invite.alreadyMember
            ? `${invite.ownerName} owns this vault.`
            : `${invite.ownerName} owns this vault. You’ll see everything in it, and everyone in it can see and edit what you add there. Your personal vault stays private.`}
        </p>
      </div>
      {join.isError && (
        <Banner kind="error" title="You haven’t joined yet">
          {errorText(join.error)}
        </Banner>
      )}
      {invite.alreadyMember ? (
        <Button block onClick={() => open(invite.vaultId)}>
          Open vault
        </Button>
      ) : (
        <>
          <Button
            block
            busyText={join.isPending ? 'Joining…' : undefined}
            onClick={onJoin}
          >
            Join vault
          </Button>
          <ButtonLink variant="secondary" block href="/dashboard">
            Not now
          </ButtonLink>
        </>
      )}
    </div>
  );
}

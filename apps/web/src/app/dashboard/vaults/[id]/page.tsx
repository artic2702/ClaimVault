'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useParams, useRouter } from 'next/navigation';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { LoadError } from '@/components/LoadError';
import { ResetOnLeave } from '@/components/ResetOnLeave';
import { useToast } from '@/components/ToastProvider';
import {
  AppBar,
  Banner,
  BottomSheet,
  Button,
  ButtonLink,
  Card,
  Dialog,
  EmptyState,
  formatDate,
  ListRow,
  Skeleton,
  Switch,
  TextField,
} from '@/components/ui';
import { useCurrentUser } from '@/hooks/useCurrentUser';
import { useExitVault, useVault, useVaultAction } from '@/hooks/useVaults';
import { ApiError, apiFetch, errorText } from '@/lib/api';
import {
  formatInviteCode,
  vaultNameSchema,
  type VaultDetail,
  type VaultMember,
} from '@/lib/validations/vault';

function memberDetail({ role, canDelete, email }: VaultMember): string {
  const access =
    role === 'OWNER'
      ? 'Owner'
      : canDelete
        ? 'Can add, edit and delete'
        : 'Can add and edit';
  return email ? `${access}\n${email}` : access;
}

function RenameForm({
  name,
  isBusy,
  onSave,
}: {
  name: string;
  isBusy: boolean;
  onSave: (name: string) => void;
}) {
  const { register, handleSubmit, formState } = useForm({
    resolver: zodResolver(vaultNameSchema),
    defaultValues: { name },
  });
  return (
    <form
      className="cv-stack"
      noValidate
      onSubmit={handleSubmit((values) => onSave(values.name))}
    >
      <TextField
        label="Vault name"
        maxLength={60}
        error={formState.errors.name?.message}
        {...register('name')}
      />
      <Button type="submit" block busyText={isBusy ? 'Saving…' : undefined}>
        Save name
      </Button>
    </form>
  );
}

type Open = 'rename' | 'exit' | 'remove' | 'member' | null;

function VaultSettings({ vault }: { vault: VaultDetail }) {
  const router = useRouter();
  const toast = useToast();
  const { user } = useCurrentUser();
  const action = useVaultAction();
  const exit = useExitVault(vault.id);
  const [open, setOpen] = useState<Open>(null);
  const [memberId, setMemberId] = useState<string>();

  const path = `/vaults/${vault.id}`;
  const isFamily = vault.kind === 'FAMILY';
  const isOwner = isFamily && vault.role === 'OWNER';
  const { invite } = vault;
  const member = vault.members.find(({ userId }) => userId === memberId);

  const run = (method: string, url: string, body?: object, done?: string) =>
    action.mutate(
      () => apiFetch(url, { method, body: body && JSON.stringify(body) }),
      { onSuccess: () => done && toast(done), onSettled: () => setOpen(null) },
    );

  const link = `${window.location.origin}/dashboard/join?code=${invite?.code}`;
  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(link);
      toast('Link copied');
    } catch {
      toast('Your browser blocked copying. Send the code instead.');
    }
  };
  const shareLink = () =>
    navigator
      .share({ title: `Join ${vault.name} on ClaimVault`, url: link })
      // Closing the share menu counts as an error. There is nothing to do.
      .catch(() => undefined);

  const onExit = () => {
    setOpen(null);
    exit.mutate(isOwner ? path : `${path}/members/${user?.id}`, {
      onSuccess: () => {
        toast(isOwner ? 'Vault deleted' : `You left ${vault.name}`);
        router.replace('/dashboard/profile');
      },
    });
  };

  const error = action.error ?? exit.error;
  const people = vault.members.length;

  return (
    <>
      <AppBar
        title={isFamily ? 'Family vault' : 'Personal vault'}
        onBack={() => router.push('/dashboard/profile')}
      />
      <div className="cv-form cv-form--end">
        <div className="cv-hi">
          <h1>{vault.name}</h1>
          <p>
            {isFamily && people > 1
              ? `Shared by ${people} people`
              : isFamily
                ? 'Only you so far'
                : 'Only you can see it'}
          </p>
        </div>

        {error && (
          <Banner kind="error" title="That didn’t work">
            {errorText(error)}
          </Banner>
        )}

        {isOwner && (
          <Card title="Invite people">
            {invite ? (
              <div className="cv-stack">
                <div>
                  <p className="cv-code">{formatInviteCode(invite.code)}</p>
                  <p className="cv-muted">
                    Anyone with this code can join until{' '}
                    {/* en-CA gives YYYY-MM-DD, in the reader's own timezone. */}
                    {formatDate(
                      new Date(invite.expiresAt).toLocaleDateString('en-CA'),
                    )}
                    .
                  </p>
                </div>
                <div className="cv-actions">
                  {'share' in navigator && (
                    <Button onClick={shareLink}>Share link</Button>
                  )}
                  <Button variant="secondary" onClick={copyLink}>
                    Copy link
                  </Button>
                  <Button
                    variant="secondary"
                    disabled={action.isPending}
                    onClick={() =>
                      run('POST', `${path}/invite`, undefined, 'New code ready')
                    }
                  >
                    New code
                  </Button>
                  <Button
                    variant="secondary"
                    disabled={action.isPending}
                    onClick={() =>
                      run(
                        'DELETE',
                        `${path}/invite`,
                        undefined,
                        'Code turned off',
                      )
                    }
                  >
                    Turn off
                  </Button>
                </div>
              </div>
            ) : (
              <div className="cv-stack">
                <p className="cv-muted">
                  Create a code and send it to your family. It works for 7 days.
                </p>
                <Button
                  block
                  busyText={action.isPending ? 'Creating…' : undefined}
                  onClick={() => run('POST', `${path}/invite`)}
                >
                  Create invite code
                </Button>
              </div>
            )}
          </Card>
        )}

        {isFamily && (
          <Card title="People" flush>
            {vault.members.map((person) => (
              <ListRow
                key={person.userId}
                icon="user"
                title={
                  person.userId === user?.id
                    ? `${person.name} (you)`
                    : person.name
                }
                detail={memberDetail(person)}
                onClick={
                  isOwner && person.role === 'MEMBER'
                    ? () => {
                        setMemberId(person.userId);
                        setOpen('member');
                      }
                    : undefined
                }
              />
            ))}
          </Card>
        )}

        {isOwner && (
          <Button
            variant="secondary"
            icon="pencil"
            block
            onClick={() => setOpen('rename')}
          >
            Rename vault
          </Button>
        )}
        {isFamily && (
          <Button
            variant="secondary"
            icon={isOwner ? 'trash-2' : 'log-out'}
            block
            disabled={!user}
            busyText={exit.isPending ? 'One moment…' : undefined}
            onClick={() => setOpen('exit')}
          >
            {isOwner ? 'Delete vault' : 'Leave vault'}
          </Button>
        )}
      </div>

      <BottomSheet
        open={open === 'rename'}
        title="Rename vault"
        onClose={() => setOpen(null)}
      >
        <RenameForm
          name={vault.name}
          isBusy={action.isPending}
          onSave={(name) => run('PATCH', path, { name }, 'Name saved')}
        />
      </BottomSheet>

      <BottomSheet
        open={open === 'member' && member !== undefined}
        title={member?.name ?? ''}
        onClose={() => setOpen(null)}
      >
        <div className="cv-stack">
          <Switch
            label="Can delete items"
            hint="They can always add and edit"
            checked={member?.canDelete ?? false}
            disabled={action.isPending}
            onCheckedChange={(canDelete) =>
              run('PATCH', `${path}/members/${memberId}`, { canDelete }, 'Saved')
            }
          />
          <Button variant="secondary" block onClick={() => setOpen('remove')}>
            Remove from vault
          </Button>
        </div>
      </BottomSheet>

      <Dialog
        open={open === 'remove' && member !== undefined}
        danger
        title={`Remove ${member?.name}?`}
        confirmLabel="Remove"
        cancelLabel="Keep"
        onClose={() => setOpen(null)}
        onConfirm={() =>
          run(
            'DELETE',
            `${path}/members/${memberId}`,
            undefined,
            `${member?.name} was removed`,
          )
        }
      >
        <p>
          They lose access at once. Items they added stay here. Your current
          invite code will stop working, so they can’t use it to come back.
        </p>
      </Dialog>

      <Dialog
        open={open === 'exit'}
        danger
        title={isOwner ? 'Delete this vault?' : 'Leave this vault?'}
        confirmLabel={isOwner ? 'Delete' : 'Leave'}
        cancelLabel={isOwner ? 'Keep vault' : 'Stay'}
        onClose={() => setOpen(null)}
        onConfirm={onExit}
      >
        <p>
          {isOwner
            ? `${vault.name} and every item and photo in it will be deleted for everyone. You can’t undo this.`
            : 'You’ll need a new invite to come back. Items you added stay in the vault.'}
        </p>
      </Dialog>
    </>
  );
}

export default function VaultPage() {
  const { id } = useParams<{ id: string }>();
  const { data: vault, error, refetch } = useVault(id);

  // Checked before the data, which may be a copy from before they were removed.
  if (
    error instanceof ApiError &&
    (error.status === 404 || error.status === 400)
  ) {
    return (
      <div className="cv-page">
        <EmptyState
          icon="lock"
          title="Vault not found"
          action={
            <ButtonLink href="/dashboard/profile">See your vaults</ButtonLink>
          }
        >
          It may have been deleted, or you may no longer be in it.
        </EmptyState>
      </div>
    );
  }
  if (vault) {
    return (
      <ResetOnLeave>
        <VaultSettings vault={vault} />
      </ResetOnLeave>
    );
  }
  return (
    <div className="cv-page">
      {error ? (
        <LoadError title="This vault didn’t load" onRetry={() => refetch()} />
      ) : (
        <div className="cv-late">
          <Skeleton rows={3} height={120} />
        </div>
      )}
    </div>
  );
}

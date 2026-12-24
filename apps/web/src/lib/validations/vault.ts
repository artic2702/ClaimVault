import { z } from 'zod';

export interface Vault {
  id: string;
  name: string;
  kind: 'PERSONAL' | 'FAMILY';
  role: 'OWNER' | 'MEMBER';
  canDelete: boolean;
}

export interface VaultMember {
  userId: string;
  name: string;
  /** Sent only to the vault's owner. */
  email?: string;
  role: Vault['role'];
  canDelete: boolean;
}

export interface VaultDetail extends Vault {
  members: VaultMember[];
  /** Sent only to the vault's owner. Null when no code is active. */
  invite: { code: string; expiresAt: string } | null;
}

export interface InvitePreview {
  vaultId: string;
  vaultName: string;
  ownerName: string;
  alreadyMember: boolean;
}

export const vaultNameSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'Enter a name, such as Sharma family')
    .max(60, 'Use 60 characters or fewer'),
});

export const inviteCodeSchema = z.object({
  code: z
    .string()
    .transform((code) => code.replace(/[\s-]/g, '').toUpperCase())
    .refine((code) => code.length === 8, {
      error: ({ input }) =>
        `Codes have 8 characters. This has ${String(input).length}.`,
    }),
});

/** ABCD2345 as ABCD-2345, which is easier to read out. */
export function formatInviteCode(code: string): string {
  return `${code.slice(0, 4)}-${code.slice(4)}`;
}

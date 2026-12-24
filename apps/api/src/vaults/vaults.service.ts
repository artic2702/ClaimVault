import { Injectable, NotFoundException } from '@nestjs/common';
import type { VaultMember } from '../generated/prisma/client.js';
import { VaultRole } from '../generated/prisma/enums.js';
import { PrismaService } from '../prisma/prisma.service.js';

export interface VaultSummary {
  id: string;
  name: string;
  kind: 'PERSONAL' | 'FAMILY';
  role: VaultRole;
  canDelete: boolean;
}

/** Owners can always delete; members only when the owner allowed it. */
export function canDeleteItems(
  member: Pick<VaultMember, 'role' | 'canDelete'>,
): boolean {
  return member.role === VaultRole.OWNER || member.canDelete;
}

@Injectable()
export class VaultsService {
  constructor(private readonly prisma: PrismaService) {}

  /** The user's vaults, personal first, then in the order they joined. */
  async findAllForUser(userId: string): Promise<VaultSummary[]> {
    const memberships = await this.prisma.vaultMember.findMany({
      where: { userId },
      include: { vault: true },
      orderBy: [{ joinedAt: 'asc' }, { vaultId: 'asc' }],
    });

    return memberships
      .map((member): VaultSummary => ({
        id: member.vaultId,
        name: member.vault.name,
        kind: member.vault.personalForUserId ? 'PERSONAL' : 'FAMILY',
        role: member.role,
        canDelete: canDeleteItems(member),
      }))
      .sort(
        (a, b) => Number(b.kind === 'PERSONAL') - Number(a.kind === 'PERSONAL'),
      );
  }

  /** 404, not 403, so nobody can find out which vault ids exist. */
  async assertMember(userId: string, vaultId: string): Promise<void> {
    const member = await this.prisma.vaultMember.findUnique({
      where: { vaultId_userId: { vaultId, userId } },
    });
    if (!member) throw new NotFoundException('Vault not found');
  }
}

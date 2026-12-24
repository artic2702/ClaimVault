import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { Prisma, Vault, VaultMember } from '../generated/prisma/client.js';
import { VaultRole } from '../generated/prisma/enums.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { FileCleanupService } from '../storage/file-cleanup.service.js';
import { createInviteCode } from './invite-code.js';

const INVITE_DAYS = 7;

export interface VaultSummary {
  id: string;
  name: string;
  kind: 'PERSONAL' | 'FAMILY';
  role: VaultRole;
  canDelete: boolean;
}

export interface VaultMemberSummary {
  userId: string;
  name: string;
  /** Only the owner gets this, to check who joined. */
  email?: string;
  role: VaultRole;
  canDelete: boolean;
}

export interface VaultInvite {
  code: string;
  expiresAt: string;
}

export interface VaultDetail extends VaultSummary {
  members: VaultMemberSummary[];
  /** Only the owner gets this. Null when no code is active. */
  invite: VaultInvite | null;
}

export interface InvitePreview {
  vaultId: string;
  vaultName: string;
  ownerName: string;
  alreadyMember: boolean;
}

/** Owners can always delete; members only when the owner allowed it. */
export function canDeleteItems(
  member: Pick<VaultMember, 'role' | 'canDelete'>,
): boolean {
  return member.role === VaultRole.OWNER || member.canDelete;
}

/** The same rule as a database filter, for use inside a delete. */
export function vaultWhereCanDelete(userId: string): Prisma.VaultWhereInput {
  return {
    members: {
      some: { userId, OR: [{ role: VaultRole.OWNER }, { canDelete: true }] },
    },
  };
}

function toSummary(member: VaultMember & { vault: Vault }): VaultSummary {
  return {
    id: member.vaultId,
    name: member.vault.name,
    kind: member.vault.personalForUserId ? 'PERSONAL' : 'FAMILY',
    role: member.role,
    canDelete: canDeleteItems(member),
  };
}

function activeInvite(
  vault: Pick<Vault, 'inviteCode' | 'inviteExpiresAt'>,
): VaultInvite | null {
  const { inviteCode, inviteExpiresAt } = vault;
  if (!inviteCode || !inviteExpiresAt || inviteExpiresAt <= new Date()) {
    return null;
  }
  return { code: inviteCode, expiresAt: inviteExpiresAt.toISOString() };
}

/** The same answer for wrong, expired and cancelled codes. */
function inviteNotFound(): NotFoundException {
  return new NotFoundException(
    'This code is wrong or has expired. Ask the vault owner for a new one.',
  );
}

@Injectable()
export class VaultsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly fileCleanup: FileCleanupService,
  ) {}

  /** The user's vaults, personal first, then in the order they joined. */
  async findAllForUser(userId: string): Promise<VaultSummary[]> {
    const memberships = await this.prisma.vaultMember.findMany({
      where: { userId },
      include: { vault: true },
      orderBy: { joinedAt: 'asc' },
    });
    return memberships
      .map(toSummary)
      .sort(
        (a, b) => Number(b.kind === 'PERSONAL') - Number(a.kind === 'PERSONAL'),
      );
  }

  async findOne(userId: string, vaultId: string): Promise<VaultDetail> {
    const membership = await this.getMembership(userId, vaultId);
    const isOwner = membership.role === VaultRole.OWNER;
    const members = await this.prisma.vaultMember.findMany({
      where: { vaultId },
      include: { user: { select: { name: true, email: true } } },
      orderBy: { joinedAt: 'asc' },
    });
    return {
      ...toSummary(membership),
      members: members.map((member) => ({
        userId: member.userId,
        name: member.user.name,
        ...(isOwner && { email: member.user.email }),
        role: member.role,
        canDelete: canDeleteItems(member),
      })),
      invite: isOwner ? activeInvite(membership.vault) : null,
    };
  }

  async createFamily(userId: string, name: string): Promise<VaultSummary> {
    const vault = await this.prisma.vault.create({
      data: { name, members: { create: { userId, role: VaultRole.OWNER } } },
    });
    return toSummary(await this.getMembership(userId, vault.id));
  }

  async rename(
    userId: string,
    vaultId: string,
    name: string,
  ): Promise<VaultSummary> {
    await this.assertFamilyOwner(userId, vaultId);
    await this.prisma.vault.update({ where: { id: vaultId }, data: { name } });
    return toSummary(await this.getMembership(userId, vaultId));
  }

  /** Also deletes every item in the vault, and their photos. */
  async remove(userId: string, vaultId: string): Promise<void> {
    await this.assertFamilyOwner(userId, vaultId);
    await this.prisma.vault.deleteMany({ where: { id: vaultId } });
    void this.fileCleanup.run();
  }

  /** Replaces any earlier code, which stops working at once. */
  async createInvite(userId: string, vaultId: string): Promise<VaultInvite> {
    await this.assertFamilyOwner(userId, vaultId);
    const code = createInviteCode();
    const expiresAt = new Date(Date.now() + INVITE_DAYS * 24 * 60 * 60 * 1000);
    await this.prisma.vault.update({
      where: { id: vaultId },
      data: { inviteCode: code, inviteExpiresAt: expiresAt },
    });
    return { code, expiresAt: expiresAt.toISOString() };
  }

  async cancelInvite(userId: string, vaultId: string): Promise<void> {
    await this.assertFamilyOwner(userId, vaultId);
    await this.prisma.vault.update({
      where: { id: vaultId },
      data: { inviteCode: null, inviteExpiresAt: null },
    });
  }

  /** Lets people see which vault a code opens before they join it. */
  async previewInvite(userId: string, code: string): Promise<InvitePreview> {
    const vault = await this.prisma.vault.findUnique({
      where: { inviteCode: code },
      include: { members: { include: { user: { select: { name: true } } } } },
    });
    if (!vault || !activeInvite(vault)) throw inviteNotFound();
    const owner = vault.members.find(({ role }) => role === VaultRole.OWNER);
    return {
      vaultId: vault.id,
      vaultName: vault.name,
      ownerName: owner?.user.name ?? '',
      alreadyMember: vault.members.some((member) => member.userId === userId),
    };
  }

  /** Joining twice is harmless and keeps the role the person already has. */
  async join(userId: string, code: string): Promise<VaultSummary> {
    const vaultId = await this.prisma.$transaction(async (tx) => {
      // Hold the vault, so its code can't be cancelled between check and join.
      await tx.$queryRaw`
        SELECT id FROM vaults WHERE invite_code = ${code} FOR SHARE`;
      const vault = await tx.vault.findUnique({ where: { inviteCode: code } });
      if (!vault || !activeInvite(vault)) throw inviteNotFound();
      await tx.vaultMember.createMany({
        data: { vaultId: vault.id, userId },
        skipDuplicates: true,
      });
      return vault.id;
    });
    return toSummary(await this.getMembership(userId, vaultId));
  }

  async setMemberCanDelete(
    userId: string,
    vaultId: string,
    memberId: string,
    canDelete: boolean,
  ): Promise<void> {
    await this.assertFamilyOwner(userId, vaultId);
    const { count } = await this.prisma.vaultMember.updateMany({
      where: { vaultId, userId: memberId, role: VaultRole.MEMBER },
      data: { canDelete },
    });
    if (count === 0) throw new NotFoundException('Member not found');
  }

  /** Members can remove themselves. Only the owner can remove others. */
  async removeMember(
    userId: string,
    vaultId: string,
    memberId: string,
  ): Promise<void> {
    if (memberId === userId) {
      const { role } = await this.getMembership(userId, vaultId);
      if (role === VaultRole.OWNER) {
        throw new ConflictException(
          'The owner can’t leave. Delete the vault instead.',
        );
      }
      await this.prisma.vaultMember.deleteMany({ where: { vaultId, userId } });
      return;
    }

    await this.assertFamilyOwner(userId, vaultId);
    await this.prisma.$transaction(async (tx) => {
      // The removed person may still have the code, so it must stop working.
      await tx.vault.update({
        where: { id: vaultId },
        data: { inviteCode: null, inviteExpiresAt: null },
      });
      const { count } = await tx.vaultMember.deleteMany({
        where: { vaultId, userId: memberId },
      });
      if (count === 0) throw new NotFoundException('Member not found');
    });
  }

  async assertMember(userId: string, vaultId: string): Promise<void> {
    await this.getMembership(userId, vaultId);
  }

  private async assertFamilyOwner(
    userId: string,
    vaultId: string,
  ): Promise<void> {
    const { role, vault } = await this.getMembership(userId, vaultId);
    if (vault.personalForUserId) {
      throw new BadRequestException('A personal vault can’t be changed');
    }
    if (role !== VaultRole.OWNER) {
      throw new ForbiddenException('Only the vault owner can do this');
    }
  }

  /** 404, not 403, so nobody can find out which vault ids exist. */
  private async getMembership(
    userId: string,
    vaultId: string,
  ): Promise<VaultMember & { vault: Vault }> {
    const member = await this.prisma.vaultMember.findUnique({
      where: { vaultId_userId: { vaultId, userId } },
      include: { vault: true },
    });
    if (!member) throw new NotFoundException('Vault not found');
    return member;
  }
}

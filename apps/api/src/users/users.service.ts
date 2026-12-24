import { Injectable } from '@nestjs/common';
import type { User } from '../generated/prisma/client.js';
import { VaultRole } from '../generated/prisma/enums.js';
import { PrismaService } from '../prisma/prisma.service.js';

export interface CreateUserInput {
  email: string;
  passwordHash: string;
  name: string;
}

@Injectable()
export class UsersService {
  constructor(private readonly prisma: PrismaService) {}

  findByEmail(email: string): Promise<User | null> {
    return this.prisma.user.findUnique({
      where: { email: email.toLowerCase().trim() },
    });
  }

  findById(id: string): Promise<User | null> {
    return this.prisma.user.findUnique({
      where: { id },
    });
  }

  /** Also creates the user's personal vault, so no user exists without one. */
  create(data: CreateUserInput): Promise<User> {
    return this.prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          email: data.email.toLowerCase().trim(),
          passwordHash: data.passwordHash,
          name: data.name.trim(),
        },
      });
      await tx.vault.create({
        data: {
          name: 'Personal',
          personalForUserId: user.id,
          members: {
            create: { userId: user.id, role: VaultRole.OWNER, canDelete: true },
          },
        },
      });
      return user;
    });
  }
}

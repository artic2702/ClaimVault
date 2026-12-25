import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { toDbDate } from '../common/dates.js';
import { Prisma } from '../generated/prisma/client.js';
import { ItemsService, type SerializedItem } from '../items/items.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { vaultWhereCanDelete } from '../vaults/vaults.service.js';
import type { WarrantyDto } from './dto/warranty.dto.js';

function toData({ startDate, endDate, ...fields }: WarrantyDto) {
  return {
    ...fields,
    // A replaced warranty must not keep an old value that was left out.
    coverage: fields.coverage ?? null,
    claimPhone: fields.claimPhone ?? null,
    startDate: toDbDate(startDate),
    endDate: toDbDate(endDate),
  };
}

@Injectable()
export class WarrantiesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly itemsService: ItemsService,
  ) {}

  create(
    userId: string,
    itemId: string,
    dto: WarrantyDto,
  ): Promise<SerializedItem> {
    return this.change(userId, itemId, async (tx) => {
      await tx.warranty.create({ data: { itemId, ...toData(dto) } });
    });
  }

  replace(
    userId: string,
    itemId: string,
    id: string,
    dto: WarrantyDto,
  ): Promise<SerializedItem> {
    return this.change(userId, itemId, async (tx) => {
      const { count } = await tx.warranty.updateMany({
        where: { id, itemId },
        data: toData(dto),
      });
      if (count === 0) throw new NotFoundException('Warranty not found');
    });
  }

  remove(userId: string, itemId: string, id: string): Promise<SerializedItem> {
    return this.change(userId, itemId, async (tx) => {
      const { count } = await tx.warranty.deleteMany({
        where: { id, itemId, item: { vault: vaultWhereCanDelete(userId) } },
      });
      if (count > 0) return;

      const exists = await tx.warranty.count({ where: { id, itemId } });
      throw exists
        ? new ForbiddenException(
            'You need delete permission from the vault owner',
          )
        : new NotFoundException('Warranty not found');
    });
  }

  /** Changes an item's warranties and keeps items.warranty_end in step. */
  private async change(
    userId: string,
    itemId: string,
    work: (tx: Prisma.TransactionClient) => Promise<void>,
  ): Promise<SerializedItem> {
    await this.itemsService.getVisibleItem(userId, itemId);
    try {
      await this.prisma.$transaction(async (tx) => {
        // Two changes at once would each miss the other's end date, so the
        // second waits here for the first.
        const locked = await tx.$queryRaw<unknown[]>`
          SELECT id FROM items WHERE id = ${itemId} FOR UPDATE`;
        if (locked.length === 0) throw new NotFoundException('Item not found');

        await work(tx);
        const { _max } = await tx.warranty.aggregate({
          where: { itemId },
          _max: { endDate: true },
        });
        await tx.item.update({
          where: { id: itemId },
          data: { warrantyEnd: _max.endDate },
        });
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new ConflictException(
          'This item already has a warranty of this type',
        );
      }
      throw error;
    }
    return this.itemsService.findOne(userId, itemId);
  }
}

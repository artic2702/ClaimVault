import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { toDbDate, toIsoDate } from '../common/dates.js';
import type { Prisma } from '../generated/prisma/client.js';
import { PhotoType, type ServiceType } from '../generated/prisma/enums.js';
import { ItemsService } from '../items/items.service.js';
import {
  PhotosService,
  type SerializedPhoto,
} from '../photos/photos.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { FileCleanupService } from '../storage/file-cleanup.service.js';
import { vaultWhereCanDelete } from '../vaults/vaults.service.js';
import type { ServiceRecordDto } from './dto/service-record.dto.js';

export interface SerializedServiceRecord {
  id: string;
  type: ServiceType;
  date: string;
  description: string;
  /** In the item's currency. */
  cost: string | null;
  centre: string | null;
  bill: SerializedPhoto | null;
}

type FullRecord = Prisma.ServiceRecordGetPayload<{ include: { bill: true } }>;

const NEEDS_DELETE = 'You need delete permission from the vault owner';

function toData({ type, date, description, cost, centre }: ServiceRecordDto) {
  return {
    type,
    date: toDbDate(date),
    description,
    // A replaced record must not keep an old value that was left out.
    cost: cost ?? null,
    centre: centre ?? null,
  };
}

@Injectable()
export class ServicesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly itemsService: ItemsService,
    private readonly photosService: PhotosService,
    private readonly fileCleanup: FileCleanupService,
  ) {}

  /** The newest first. */
  async findAll(
    userId: string,
    itemId: string,
  ): Promise<SerializedServiceRecord[]> {
    await this.itemsService.getVisibleItem(userId, itemId);
    const records = await this.prisma.serviceRecord.findMany({
      where: { itemId },
      include: { bill: true },
      orderBy: [{ date: 'desc' }, { createdAt: 'desc' }, { id: 'asc' }],
    });
    return Promise.all(records.map((record) => this.serialize(record)));
  }

  async create(
    userId: string,
    itemId: string,
    dto: ServiceRecordDto,
  ): Promise<SerializedServiceRecord> {
    await this.itemsService.getVisibleItem(userId, itemId);
    const record = await this.prisma.$transaction(async (tx) => {
      const { id } = await tx.serviceRecord.create({
        data: { itemId, createdById: userId, ...toData(dto) },
      });
      return this.linkBill(tx, itemId, id, dto.billPhotoId);
    });
    return this.serialize(record);
  }

  async replace(
    userId: string,
    itemId: string,
    id: string,
    dto: ServiceRecordDto,
  ): Promise<SerializedServiceRecord> {
    await this.itemsService.getVisibleItem(userId, itemId);
    const record = await this.prisma.$transaction(async (tx) => {
      // Also locks the record, so two changes at once can't mix their bills.
      const { count } = await tx.serviceRecord.updateMany({
        where: { id, itemId },
        data: toData(dto),
      });
      if (count === 0) throw new NotFoundException('Service record not found');

      const oldBill = {
        serviceRecordId: id,
        ...(dto.billPhotoId && { id: { not: dto.billPhotoId } }),
      };
      await tx.itemPhoto.deleteMany({
        where: { ...oldBill, item: { vault: vaultWhereCanDelete(userId) } },
      });
      if ((await tx.itemPhoto.count({ where: oldBill })) > 0) {
        throw new ForbiddenException(NEEDS_DELETE);
      }
      return this.linkBill(tx, itemId, id, dto.billPhotoId);
    });
    void this.fileCleanup.run();
    return this.serialize(record);
  }

  /** The bill goes too, by cascade, and a trigger remembers its file. */
  async remove(userId: string, itemId: string, id: string): Promise<void> {
    const { count } = await this.prisma.serviceRecord.deleteMany({
      where: { id, itemId, item: { vault: vaultWhereCanDelete(userId) } },
    });
    if (count > 0) {
      void this.fileCleanup.run();
      return;
    }

    await this.itemsService.getVisibleItem(userId, itemId);
    const exists = await this.prisma.serviceRecord.count({
      where: { id, itemId },
    });
    throw exists
      ? new ForbiddenException(NEEDS_DELETE)
      : new NotFoundException('Service record not found');
  }

  private async linkBill(
    tx: Prisma.TransactionClient,
    itemId: string,
    id: string,
    billPhotoId?: string | null,
  ): Promise<FullRecord> {
    if (billPhotoId) {
      const { count } = await tx.itemPhoto.updateMany({
        where: {
          id: billPhotoId,
          itemId,
          type: PhotoType.SERVICE_BILL,
          uploadedAt: { not: null },
          // Never take the bill of another record.
          OR: [{ serviceRecordId: null }, { serviceRecordId: id }],
        },
        data: { serviceRecordId: id },
      });
      if (count === 0) {
        throw new BadRequestException(
          'The bill photo is not there any more. Add it again.',
        );
      }
    }
    return tx.serviceRecord.findUniqueOrThrow({
      where: { id },
      include: { bill: true },
    });
  }

  private async serialize(
    record: FullRecord,
  ): Promise<SerializedServiceRecord> {
    return {
      id: record.id,
      type: record.type,
      date: toIsoDate(record.date),
      description: record.description,
      cost: record.cost?.toFixed(2) ?? null,
      centre: record.centre,
      bill: record.bill && (await this.photosService.serialize(record.bill)),
    };
  }
}

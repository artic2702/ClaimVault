import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { toDbDate, toIsoDate } from '../common/dates.js';
import type { Prisma } from '../generated/prisma/client.js';
import {
  type ItemCategory,
  PhotoType,
  type WarrantyType,
} from '../generated/prisma/enums.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { FileCleanupService } from '../storage/file-cleanup.service.js';
import { StorageService } from '../storage/storage.service.js';
import {
  VaultsService,
  vaultWhereCanDelete,
} from '../vaults/vaults.service.js';
import type { CreateItemDto } from './dto/create-item.dto.js';
import type { ListItemsQueryDto } from './dto/list-items-query.dto.js';
import type { UpdateItemDto } from './dto/update-item.dto.js';
import { validateItemAttributes } from './schemas/item-attributes.schema.js';
import {
  itemWhereWarranty,
  splitByWarrantyEnd,
  type WarrantyStatus,
} from './warranty-status.js';

export interface SerializedWarranty {
  id: string;
  type: WarrantyType;
  provider: string;
  startDate: string;
  endDate: string;
  coverage: string | null;
  claimPhone: string | null;
}

export interface SerializedItem {
  id: string;
  vaultId: string;
  createdById: string | null;
  name: string;
  brand: string | null;
  model: string | null;
  category: ItemCategory;
  price: string | null;
  currency: string;
  purchaseDate: string;
  serialNumber: string | null;
  shopName: string | null;
  notes: string | null;
  attributes: Prisma.JsonValue;
  /** Temporary link to the newest product photo. */
  photoUrl: string | null;
  /** The latest end date of its warranties. */
  warrantyEnd: string | null;
  warranties: SerializedWarranty[];
  createdAt: Date;
  updatedAt: Date;
}

export interface ItemsPage {
  items: SerializedItem[];
  total: number;
  page: number;
  limit: number;
}

/** Makes %, _ and \ match themselves instead of acting as LIKE wildcards. */
function escapeLike(text: string): string {
  return text.replace(/[\\%_]/g, '\\$&');
}

const itemInclude = {
  photos: {
    where: { type: PhotoType.PRODUCT, uploadedAt: { not: null } },
    orderBy: { createdAt: 'desc' },
    take: 1,
  },
  warranties: { orderBy: { startDate: 'asc' } },
} satisfies Prisma.ItemInclude;

type FullItem = Prisma.ItemGetPayload<{ include: typeof itemInclude }>;

@Injectable()
export class ItemsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly vaultsService: VaultsService,
    private readonly storage: StorageService,
    private readonly fileCleanup: FileCleanupService,
  ) {}

  async create(userId: string, dto: CreateItemDto): Promise<SerializedItem> {
    await this.vaultsService.assertMember(userId, dto.vaultId);
    const { attributes, purchaseDate, ...fields } = dto;

    const item = await this.prisma.item.create({
      data: {
        ...fields,
        createdById: userId,
        purchaseDate: toDbDate(purchaseDate),
        attributes: validateItemAttributes(dto.category, attributes),
      },
      include: itemInclude,
    });
    return this.toSerializedItem(item);
  }

  async findAll(userId: string, query: ListItemsQueryDto): Promise<ItemsPage> {
    await this.vaultsService.assertMember(userId, query.vaultId);
    const { page, limit, sortBy, sortOrder } = query;

    const where: Prisma.ItemWhereInput = {
      vaultId: query.vaultId,
      category: query.category,
      brand: query.brand && {
        equals: escapeLike(query.brand),
        mode: 'insensitive',
      },
      purchaseDate: {
        gte: query.purchasedFrom && toDbDate(query.purchasedFrom),
        lte: query.purchasedTo && toDbDate(query.purchasedTo),
      },
    };
    if (query.search) {
      const match = {
        contains: escapeLike(query.search),
        mode: 'insensitive',
      } as const;
      where.OR = [
        { name: match },
        { brand: match },
        { model: match },
        { serialNumber: match },
        { shopName: match },
      ];
    }

    if (query.warranty) where.AND = itemWhereWarranty(query.warranty);

    const range = { skip: (page - 1) * limit, take: limit };
    const [items, total] =
      sortBy === 'warrantyEnd'
        ? await this.findEndingFirst(where, range)
        : await this.prisma.$transaction([
            this.prisma.item.findMany({
              where,
              // id breaks ties, so an item never appears on two pages.
              orderBy: [
                sortBy === 'price'
                  ? { price: { sort: sortOrder, nulls: 'last' } }
                  : { [sortBy]: sortOrder },
                { id: 'asc' },
              ],
              ...range,
              include: itemInclude,
            }),
            this.prisma.item.count({ where }),
          ]);

    return {
      items: await Promise.all(
        items.map((item) => this.toSerializedItem(item)),
      ),
      total,
      page,
      limit,
    };
  }

  /**
   * Covered items by end date, then the others from newest end date to none.
   * One ORDER BY can't do both directions, so this reads two lists as one.
   */
  private async findEndingFirst(
    where: Prisma.ItemWhereInput,
    { skip, take }: { skip: number; take: number },
  ): Promise<[FullItem[], number]> {
    const { covered, others } = splitByWarrantyEnd(where);
    const [coveredCount, total] = await this.prisma.$transaction([
      this.prisma.item.count({ where: covered }),
      this.prisma.item.count({ where }),
    ]);

    const items = await this.prisma.item.findMany({
      where: covered,
      orderBy: [{ warrantyEnd: 'asc' }, { id: 'asc' }],
      skip,
      take,
      include: itemInclude,
    });
    if (items.length < take) {
      const rest = await this.prisma.item.findMany({
        where: others,
        orderBy: [
          { warrantyEnd: { sort: 'desc', nulls: 'last' } },
          { id: 'asc' },
        ],
        skip: Math.max(0, skip - coveredCount),
        take: take - items.length,
        include: itemInclude,
      });
      items.push(...rest);
    }
    return [items, total];
  }

  async getSummary(
    userId: string,
    vaultId: string,
  ): Promise<Record<WarrantyStatus, number>> {
    await this.vaultsService.assertMember(userId, vaultId);
    const count = (status: WarrantyStatus) =>
      this.prisma.item.count({
        where: { vaultId, AND: itemWhereWarranty(status) },
      });
    const [active, expiring, expired, none] = await this.prisma.$transaction([
      count('active'),
      count('expiring'),
      count('expired'),
      count('none'),
    ]);
    return { active, expiring, expired, none };
  }

  /** Brands in one vault, for the filter. "LG" and "lg" count as one brand. */
  async findBrands(userId: string, vaultId: string): Promise<string[]> {
    await this.vaultsService.assertMember(userId, vaultId);
    const rows = await this.prisma.item.findMany({
      where: { vaultId, brand: { not: null } },
      distinct: ['brand'],
      select: { brand: true },
      orderBy: { brand: 'asc' },
    });

    const byLowerCase = new Map<string, string>();
    for (const { brand } of rows) {
      const key = brand!.toLowerCase();
      if (!byLowerCase.has(key)) byLowerCase.set(key, brand!);
    }
    return [...byLowerCase.values()].sort((a, b) => a.localeCompare(b));
  }

  async findOne(userId: string, id: string): Promise<SerializedItem> {
    return this.toSerializedItem(await this.getVisibleItem(userId, id));
  }

  async update(
    userId: string,
    id: string,
    dto: UpdateItemDto,
  ): Promise<SerializedItem> {
    const current = await this.getVisibleItem(userId, id);
    const { attributes, purchaseDate, ...fields } = dto;

    // Saved attributes must also fit when only the category changes.
    const attributesToCheck =
      attributes === undefined && dto.category
        ? (current.attributes as Record<string, unknown> | null)
        : attributes;

    const item = await this.prisma.item.update({
      where: { id: current.id },
      data: {
        ...fields,
        purchaseDate: purchaseDate && toDbDate(purchaseDate),
        attributes: validateItemAttributes(
          dto.category ?? current.category,
          attributesToCheck,
        ),
      },
      include: itemInclude,
    });
    return this.toSerializedItem(item);
  }

  async remove(userId: string, id: string): Promise<void> {
    // The permission is part of the delete itself, so it cannot be taken away
    // between a check and the delete.
    const { count } = await this.prisma.item.deleteMany({
      where: { id, vault: vaultWhereCanDelete(userId) },
    });
    if (count > 0) {
      void this.fileCleanup.run();
      return;
    }

    await this.getVisibleItem(userId, id);
    throw new ForbiddenException(
      'You need delete permission from the vault owner',
    );
  }

  /** An item is visible only to members of the vault it is in. */
  async getVisibleItem(userId: string, id: string): Promise<FullItem> {
    const item = await this.prisma.item.findFirst({
      where: { id, vault: { members: { some: { userId } } } },
      include: itemInclude,
    });
    if (!item) throw new NotFoundException('Item not found');
    return item;
  }

  private async toSerializedItem(item: FullItem): Promise<SerializedItem> {
    const [photo] = item.photos;
    return {
      id: item.id,
      vaultId: item.vaultId,
      createdById: item.createdById,
      name: item.name,
      brand: item.brand,
      model: item.model,
      category: item.category,
      price: item.price?.toFixed(2) ?? null,
      currency: item.currency,
      purchaseDate: toIsoDate(item.purchaseDate),
      serialNumber: item.serialNumber,
      shopName: item.shopName,
      notes: item.notes,
      attributes: item.attributes,
      photoUrl: photo ? await this.storage.viewUrl(photo.storageKey) : null,
      warrantyEnd: item.warrantyEnd && toIsoDate(item.warrantyEnd),
      warranties: item.warranties.map((warranty) => ({
        id: warranty.id,
        type: warranty.type,
        provider: warranty.provider,
        startDate: toIsoDate(warranty.startDate),
        endDate: toIsoDate(warranty.endDate),
        coverage: warranty.coverage,
        claimPhone: warranty.claimPhone,
      })),
      createdAt: item.createdAt,
      updatedAt: item.updatedAt,
    };
  }
}

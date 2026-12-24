import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { Item, Prisma } from '../generated/prisma/client.js';
import { type ItemCategory, VaultRole } from '../generated/prisma/enums.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { VaultsService } from '../vaults/vaults.service.js';
import type { CreateItemDto } from './dto/create-item.dto.js';
import type { ListItemsQueryDto } from './dto/list-items-query.dto.js';
import type { UpdateItemDto } from './dto/update-item.dto.js';
import { validateItemAttributes } from './schemas/item-attributes.schema.js';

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
  createdAt: Date;
  updatedAt: Date;
}

export interface ItemsPage {
  items: SerializedItem[];
  total: number;
  page: number;
  limit: number;
}

function toDbDate(isoDate: string): Date {
  return new Date(`${isoDate}T00:00:00.000Z`);
}

/** Makes %, _ and \ match themselves instead of acting as LIKE wildcards. */
function escapeLike(text: string): string {
  return text.replace(/[\\%_]/g, '\\$&');
}

@Injectable()
export class ItemsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly vaultsService: VaultsService,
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

    const [items, total] = await this.prisma.$transaction([
      this.prisma.item.findMany({
        where,
        // id breaks ties, so an item never appears on two pages.
        orderBy: [
          sortBy === 'price'
            ? { price: { sort: sortOrder, nulls: 'last' } }
            : { [sortBy]: sortOrder },
          { id: 'asc' },
        ],
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.item.count({ where }),
    ]);

    return {
      items: items.map((item) => this.toSerializedItem(item)),
      total,
      page,
      limit,
    };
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
    });
    return this.toSerializedItem(item);
  }

  async remove(userId: string, id: string): Promise<void> {
    // The permission is part of the delete itself, so it cannot be taken away
    // between a check and the delete.
    const { count } = await this.prisma.item.deleteMany({
      where: {
        id,
        vault: {
          members: {
            some: {
              userId,
              OR: [{ role: VaultRole.OWNER }, { canDelete: true }],
            },
          },
        },
      },
    });
    if (count > 0) return;

    await this.getVisibleItem(userId, id);
    throw new ForbiddenException(
      'You need delete permission from the vault owner',
    );
  }

  /** An item is visible only to members of the vault it is in. */
  private async getVisibleItem(userId: string, id: string): Promise<Item> {
    const item = await this.prisma.item.findFirst({
      where: { id, vault: { members: { some: { userId } } } },
    });
    if (!item) throw new NotFoundException('Item not found');
    return item;
  }

  private toSerializedItem(item: Item): SerializedItem {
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
      purchaseDate: item.purchaseDate.toISOString().slice(0, 10),
      serialNumber: item.serialNumber,
      shopName: item.shopName,
      notes: item.notes,
      attributes: item.attributes,
      createdAt: item.createdAt,
      updatedAt: item.updatedAt,
    };
  }
}

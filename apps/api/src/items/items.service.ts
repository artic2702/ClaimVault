import { Injectable } from '@nestjs/common';
import type { Item, Prisma } from '../generated/prisma/client.js';
import type { ItemCategory } from '../generated/prisma/enums.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { CreateItemDto } from './dto/create-item.dto.js';
import { validateItemAttributes } from './schemas/item-attributes.schema.js';

export interface SerializedItem {
  id: string;
  userId: string;
  name: string;
  brand: string;
  model: string | null;
  category: ItemCategory;
  price: string;
  currency: string;
  purchaseDate: string;
  serialNumber: string | null;
  shopName: string | null;
  notes: string | null;
  attributes: Prisma.JsonValue;
  createdAt: Date;
  updatedAt: Date;
}

@Injectable()
export class ItemsService {
  constructor(private readonly prisma: PrismaService) {}

  async create(userId: string, dto: CreateItemDto): Promise<SerializedItem> {
    const validatedAttributes = validateItemAttributes(
      dto.category,
      dto.attributes,
    );

    const item = await this.prisma.item.create({
      data: {
        userId,
        name: dto.name,
        brand: dto.brand,
        model: dto.model ?? null,
        category: dto.category,
        price: dto.price,
        currency: dto.currency ?? 'INR',
        purchaseDate: new Date(`${dto.purchaseDate}T00:00:00.000Z`),
        serialNumber: dto.serialNumber ?? null,
        shopName: dto.shopName ?? null,
        notes: dto.notes ?? null,
        ...(validatedAttributes !== undefined && {
          attributes: validatedAttributes,
        }),
      },
    });

    return this.toSerializedItem(item);
  }

  toSerializedItem(item: Item): SerializedItem {
    return {
      id: item.id,
      userId: item.userId,
      name: item.name,
      brand: item.brand,
      model: item.model,
      category: item.category,
      price: item.price.toFixed(2),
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

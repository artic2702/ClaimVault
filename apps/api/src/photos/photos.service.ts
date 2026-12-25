import { randomUUID } from 'node:crypto';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { ItemPhoto } from '../generated/prisma/client.js';
import { PhotoType } from '../generated/prisma/enums.js';
import { ItemsService } from '../items/items.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { FileCleanupService } from '../storage/file-cleanup.service.js';
import {
  type StoredFile,
  StorageService,
  type UploadTarget,
} from '../storage/storage.service.js';
import { vaultWhereCanDelete } from '../vaults/vaults.service.js';
import type { CreatePhotoDto } from './dto/create-photo.dto.js';

const MAX_PHOTOS_PER_ITEM = 20;
/** Every JPEG file starts with these bytes. */
const JPEG_START = [0xff, 0xd8, 0xff];

export interface SerializedPhoto {
  id: string;
  type: PhotoType;
  /** Works for a few minutes, for anyone who has it. */
  url: string;
  /** The same, but saves the file instead of showing it. */
  downloadUrl: string;
  createdAt: Date;
}

export interface NewPhoto {
  id: string;
  upload: UploadTarget;
}

function isExpectedJpeg(file: StoredFile, size: number): boolean {
  return (
    file.size === size &&
    JPEG_START.every((byte, index) => file.firstBytes[index] === byte)
  );
}

@Injectable()
export class PhotosService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly itemsService: ItemsService,
    private readonly storage: StorageService,
    private readonly fileCleanup: FileCleanupService,
  ) {}

  async findAll(userId: string, itemId: string): Promise<SerializedPhoto[]> {
    await this.itemsService.getVisibleItem(userId, itemId);
    const photos = await this.prisma.itemPhoto.findMany({
      where: {
        itemId,
        uploadedAt: { not: null },
        // Bills show in the service history.
        type: { not: PhotoType.SERVICE_BILL },
      },
      orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
    });
    return Promise.all(photos.map((photo) => this.serialize(photo)));
  }

  async create(
    userId: string,
    itemId: string,
    { type, size }: CreatePhotoDto,
  ): Promise<NewPhoto> {
    await this.itemsService.getVisibleItem(userId, itemId);
    const isBill = type === PhotoType.SERVICE_BILL;
    // A long service history must not use up the places for other photos.
    const count = await this.prisma.itemPhoto.count({
      where: {
        itemId,
        serviceRecordId: null,
        type: isBill ? type : { not: PhotoType.SERVICE_BILL },
      },
    });
    if (count >= MAX_PHOTOS_PER_ITEM) {
      throw new ConflictException(
        isBill
          ? 'Too many bill photos were added without saving. Try again tomorrow.'
          : `An item can have ${MAX_PHOTOS_PER_ITEM} photos. Delete one first.`,
      );
    }

    // The row comes first, so every file in S3 can be traced and cleaned up.
    const photo = await this.prisma.itemPhoto.create({
      data: {
        itemId,
        uploadedById: userId,
        type,
        size,
        storageKey: `items/${itemId}/${randomUUID()}.jpg`,
      },
    });
    return {
      id: photo.id,
      upload: await this.storage.uploadTarget(photo.storageKey, size),
    };
  }

  /** Safe to repeat, for when the answer got lost on a bad connection. */
  async complete(
    userId: string,
    itemId: string,
    id: string,
  ): Promise<SerializedPhoto> {
    const photo = await this.getVisiblePhoto(userId, itemId, id);
    if (photo.uploadedAt) return this.serialize(photo);

    const file = await this.storage.inspect(photo.storageKey);
    if (!file) {
      throw new ConflictException('The photo has not arrived yet. Try again.');
    }
    // The browser only said it was a JPEG, so look at the file itself.
    if (!isExpectedJpeg(file, photo.size)) {
      await this.prisma.itemPhoto.deleteMany({ where: { id } });
      void this.fileCleanup.run();
      throw new BadRequestException('This file is not a photo we can use');
    }

    const { count } = await this.prisma.itemPhoto.updateMany({
      where: { id },
      data: { uploadedAt: new Date() },
    });
    if (count === 0) throw new NotFoundException('Photo not found');
    return this.serialize(photo);
  }

  async remove(userId: string, itemId: string, id: string): Promise<void> {
    const { count } = await this.prisma.itemPhoto.deleteMany({
      where: { id, itemId, item: { vault: vaultWhereCanDelete(userId) } },
    });
    if (count > 0) {
      void this.fileCleanup.run();
      return;
    }

    await this.getVisiblePhoto(userId, itemId, id);
    throw new ForbiddenException(
      'You need delete permission from the vault owner',
    );
  }

  private async getVisiblePhoto(
    userId: string,
    itemId: string,
    id: string,
  ): Promise<ItemPhoto> {
    const photo = await this.prisma.itemPhoto.findFirst({
      where: {
        id,
        itemId,
        item: { vault: { members: { some: { userId } } } },
      },
    });
    if (!photo) throw new NotFoundException('Photo not found');
    return photo;
  }

  async serialize(photo: ItemPhoto): Promise<SerializedPhoto> {
    return {
      id: photo.id,
      type: photo.type,
      url: await this.storage.viewUrl(photo.storageKey),
      downloadUrl: await this.storage.viewUrl(
        photo.storageKey,
        `${photo.type.toLowerCase().replace('_', '-')}.jpg`,
      ),
      createdAt: photo.createdAt,
    };
  }
}

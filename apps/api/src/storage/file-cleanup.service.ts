import {
  Injectable,
  Logger,
  type OnApplicationBootstrap,
  type OnModuleDestroy,
} from '@nestjs/common';
import { PhotoType } from '../generated/prisma/enums.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { StorageService, UPLOAD_URL_SECONDS } from './storage.service.js';

const HOUR = 60 * 60 * 1000;
const ABANDONED_AFTER = HOUR;
/** A bill is uploaded while its form is still being filled in. */
const UNSAVED_BILL_AFTER = 24 * HOUR;
/** Longer than an upload link lives, so nothing can arrive after the end. */
const KEEP_FOR = 2 * UPLOAD_URL_SECONDS * 1000;
const BATCH = 1000;

/**
 * Removes files from S3 after their photo is deleted. The database and S3
 * can't change in one transaction, so deleted_files remembers what is left to
 * do, and a failed attempt is simply repeated later.
 */
@Injectable()
export class FileCleanupService
  implements OnApplicationBootstrap, OnModuleDestroy
{
  private readonly logger = new Logger(FileCleanupService.name);
  private timer?: NodeJS.Timeout;

  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
  ) {}

  onApplicationBootstrap(): void {
    void this.run();
    this.timer = setInterval(() => void this.run(), HOUR);
  }

  onModuleDestroy(): void {
    clearInterval(this.timer);
  }

  /** Safe to call at any time, also twice at once. Never throws. */
  async run(): Promise<void> {
    try {
      await this.prisma.itemPhoto.deleteMany({
        where: {
          OR: [
            {
              uploadedAt: null,
              createdAt: { lt: new Date(Date.now() - ABANDONED_AFTER) },
            },
            {
              type: PhotoType.SERVICE_BILL,
              serviceRecordId: null,
              createdAt: { lt: new Date(Date.now() - UNSAVED_BILL_AFTER) },
            },
          ],
        },
      });

      const files = await this.prisma.deletedFile.findMany({
        orderBy: { deletedAt: 'asc' },
        take: BATCH,
      });
      if (files.length === 0) return;

      const gone = await this.storage.deleteFiles(
        files.map(({ storageKey }) => storageKey),
      );
      if (gone.length < files.length) {
        this.logger.warn(`${files.length - gone.length} files left to delete`);
      }
      // Newer ones stay for one more round: an upload that was still running
      // when its photo was deleted could arrive after this delete.
      await this.prisma.deletedFile.deleteMany({
        where: {
          storageKey: { in: gone },
          deletedAt: { lt: new Date(Date.now() - KEEP_FOR) },
        },
      });
    } catch (error) {
      this.logger.error('Could not clean up files. Will try again.', error);
    }
  }
}

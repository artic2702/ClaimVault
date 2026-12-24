import { Module } from '@nestjs/common';
import { FileCleanupService } from './file-cleanup.service.js';
import { StorageService } from './storage.service.js';

@Module({
  providers: [StorageService, FileCleanupService],
  exports: [StorageService, FileCleanupService],
})
export class StorageModule {}

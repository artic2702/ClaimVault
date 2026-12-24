import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { VaultsModule } from '../vaults/vaults.module.js';
import { StorageModule } from '../storage/storage.module.js';
import { ItemsController } from './items.controller.js';
import { ItemsService } from './items.service.js';

@Module({
  imports: [AuthModule, StorageModule, VaultsModule],
  controllers: [ItemsController],
  providers: [ItemsService],
  exports: [ItemsService],
})
export class ItemsModule {}

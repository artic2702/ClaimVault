import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { StorageModule } from '../storage/storage.module.js';
import { VaultsController } from './vaults.controller.js';
import { VaultsService } from './vaults.service.js';

@Module({
  imports: [AuthModule, StorageModule],
  controllers: [VaultsController],
  providers: [VaultsService],
  exports: [VaultsService],
})
export class VaultsModule {}

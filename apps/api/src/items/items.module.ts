import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { VaultsModule } from '../vaults/vaults.module.js';
import { ItemsController } from './items.controller.js';
import { ItemsService } from './items.service.js';

@Module({
  imports: [AuthModule, VaultsModule],
  controllers: [ItemsController],
  providers: [ItemsService],
})
export class ItemsModule {}

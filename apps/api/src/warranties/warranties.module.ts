import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { ItemsModule } from '../items/items.module.js';
import { WarrantiesController } from './warranties.controller.js';
import { WarrantiesService } from './warranties.service.js';

@Module({
  imports: [AuthModule, ItemsModule],
  controllers: [WarrantiesController],
  providers: [WarrantiesService],
})
export class WarrantiesModule {}

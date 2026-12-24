import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { VaultsController } from './vaults.controller.js';
import { VaultsService } from './vaults.service.js';

@Module({
  imports: [AuthModule],
  controllers: [VaultsController],
  providers: [VaultsService],
  exports: [VaultsService],
})
export class VaultsModule {}

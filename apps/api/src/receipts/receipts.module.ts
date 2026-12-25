import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { ReceiptReaderService } from './receipt-reader.service.js';
import { ReceiptsController } from './receipts.controller.js';

@Module({
  imports: [AuthModule],
  controllers: [ReceiptsController],
  providers: [ReceiptReaderService],
})
export class ReceiptsModule {}

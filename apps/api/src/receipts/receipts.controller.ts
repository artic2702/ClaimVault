import {
  BadRequestException,
  Controller,
  HttpCode,
  HttpStatus,
  Post,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { Throttle } from '@nestjs/throttler';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import {
  ReceiptReaderService,
  type ScannedReceipt,
} from './receipt-reader.service.js';

/** The web app sends about 1 MB. */
const MAX_BYTES = 8 * 1024 * 1024;

@UseGuards(JwtAuthGuard)
@Controller('receipts')
export class ReceiptsController {
  constructor(private readonly reader: ReceiptReaderService) {}

  /** Reads a photo of a bill, and saves nothing. */
  // Reading takes seconds of processor time, so not too often.
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Post('scan')
  @HttpCode(HttpStatus.OK)
  // Runs after the sign-in check, so strangers can't fill the memory.
  @UseInterceptors(
    FileInterceptor('photo', {
      limits: { fileSize: MAX_BYTES, files: 1, fields: 0 },
    }),
  )
  scan(@UploadedFile() photo?: { buffer: Buffer }): Promise<ScannedReceipt> {
    if (!photo) throw new BadRequestException('Send the photo of the bill');
    return this.reader.read(photo.buffer);
  }
}

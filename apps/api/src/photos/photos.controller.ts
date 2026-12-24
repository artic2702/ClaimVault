import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  UseGuards,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { CurrentUser } from '../auth/decorators/current-user.decorator.js';
import { type AuthUser, JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { CreatePhotoDto } from './dto/create-photo.dto.js';
import {
  type NewPhoto,
  PhotosService,
  type SerializedPhoto,
} from './photos.service.js';

@UseGuards(JwtAuthGuard)
@Controller('items/:itemId/photos')
export class PhotosController {
  constructor(private readonly photosService: PhotosService) {}

  @Get()
  findAll(
    @CurrentUser() user: AuthUser,
    @Param('itemId', ParseUUIDPipe) itemId: string,
  ): Promise<SerializedPhoto[]> {
    return this.photosService.findAll(user.id, itemId);
  }

  /** Step 1 of 2: returns the link the browser uploads the file to. */
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  @Post()
  create(
    @CurrentUser() user: AuthUser,
    @Param('itemId', ParseUUIDPipe) itemId: string,
    @Body() dto: CreatePhotoDto,
  ): Promise<NewPhoto> {
    return this.photosService.create(user.id, itemId, dto);
  }

  /** Step 2 of 2: checks the uploaded file and makes the photo visible. */
  @Post(':id/complete')
  @HttpCode(HttpStatus.OK)
  complete(
    @CurrentUser() user: AuthUser,
    @Param('itemId', ParseUUIDPipe) itemId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<SerializedPhoto> {
    return this.photosService.complete(user.id, itemId, id);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(
    @CurrentUser() user: AuthUser,
    @Param('itemId', ParseUUIDPipe) itemId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<void> {
    return this.photosService.remove(user.id, itemId, id);
  }
}

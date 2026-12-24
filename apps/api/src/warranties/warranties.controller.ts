import {
  Body,
  Controller,
  Delete,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  UseGuards,
} from '@nestjs/common';
import { CurrentUser } from '../auth/decorators/current-user.decorator.js';
import { type AuthUser, JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import type { SerializedItem } from '../items/items.service.js';
import { WarrantyDto } from './dto/warranty.dto.js';
import { WarrantiesService } from './warranties.service.js';

/** Every change returns the whole item. GET /items/:id lists its warranties. */
@UseGuards(JwtAuthGuard)
@Controller('items/:itemId/warranties')
export class WarrantiesController {
  constructor(private readonly warrantiesService: WarrantiesService) {}

  @Post()
  create(
    @CurrentUser() user: AuthUser,
    @Param('itemId', ParseUUIDPipe) itemId: string,
    @Body() dto: WarrantyDto,
  ): Promise<SerializedItem> {
    return this.warrantiesService.create(user.id, itemId, dto);
  }

  @Put(':id')
  replace(
    @CurrentUser() user: AuthUser,
    @Param('itemId', ParseUUIDPipe) itemId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: WarrantyDto,
  ): Promise<SerializedItem> {
    return this.warrantiesService.replace(user.id, itemId, id, dto);
  }

  @Delete(':id')
  remove(
    @CurrentUser() user: AuthUser,
    @Param('itemId', ParseUUIDPipe) itemId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<SerializedItem> {
    return this.warrantiesService.remove(user.id, itemId, id);
  }
}

import { Body, Controller, Post, UseGuards } from '@nestjs/common';
import { CurrentUser } from '../auth/decorators/current-user.decorator.js';
import {
  type AuthUser,
  JwtAuthGuard,
} from '../auth/guards/jwt-auth.guard.js';
import { CreateItemDto } from './dto/create-item.dto.js';
import { ItemsService, type SerializedItem } from './items.service.js';

@UseGuards(JwtAuthGuard)
@Controller('items')
export class ItemsController {
  constructor(private readonly itemsService: ItemsService) {}

  @Post()
  create(
    @CurrentUser() user: AuthUser,
    @Body() dto: CreateItemDto,
  ): Promise<SerializedItem> {
    return this.itemsService.create(user.id, dto);
  }
}

import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { CurrentUser } from '../auth/decorators/current-user.decorator.js';
import { type AuthUser, JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { CreateItemDto } from './dto/create-item.dto.js';
import {
  ListBrandsQueryDto,
  ListItemsQueryDto,
} from './dto/list-items-query.dto.js';
import { UpdateItemDto } from './dto/update-item.dto.js';
import {
  type ItemsPage,
  ItemsService,
  type SerializedItem,
} from './items.service.js';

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

  @Get()
  findAll(
    @CurrentUser() user: AuthUser,
    @Query() query: ListItemsQueryDto,
  ): Promise<ItemsPage> {
    return this.itemsService.findAll(user.id, query);
  }

  // Must stay above :id, or "brands" would be read as an item id.
  @Get('brands')
  findBrands(
    @CurrentUser() user: AuthUser,
    @Query() query: ListBrandsQueryDto,
  ): Promise<string[]> {
    return this.itemsService.findBrands(user.id, query.vaultId);
  }

  @Get(':id')
  findOne(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<SerializedItem> {
    return this.itemsService.findOne(user.id, id);
  }

  @Patch(':id')
  update(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateItemDto,
  ): Promise<SerializedItem> {
    return this.itemsService.update(user.id, id, dto);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<void> {
    return this.itemsService.remove(user.id, id);
  }
}

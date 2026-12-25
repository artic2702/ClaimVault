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
  Put,
  UseGuards,
} from '@nestjs/common';
import { CurrentUser } from '../auth/decorators/current-user.decorator.js';
import { type AuthUser, JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { ServiceRecordDto } from './dto/service-record.dto.js';
import {
  type SerializedServiceRecord,
  ServicesService,
} from './services.service.js';

@UseGuards(JwtAuthGuard)
@Controller('items/:itemId/services')
export class ServicesController {
  constructor(private readonly servicesService: ServicesService) {}

  @Get()
  findAll(
    @CurrentUser() user: AuthUser,
    @Param('itemId', ParseUUIDPipe) itemId: string,
  ): Promise<SerializedServiceRecord[]> {
    return this.servicesService.findAll(user.id, itemId);
  }

  @Post()
  create(
    @CurrentUser() user: AuthUser,
    @Param('itemId', ParseUUIDPipe) itemId: string,
    @Body() dto: ServiceRecordDto,
  ): Promise<SerializedServiceRecord> {
    return this.servicesService.create(user.id, itemId, dto);
  }

  @Put(':id')
  replace(
    @CurrentUser() user: AuthUser,
    @Param('itemId', ParseUUIDPipe) itemId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ServiceRecordDto,
  ): Promise<SerializedServiceRecord> {
    return this.servicesService.replace(user.id, itemId, id, dto);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(
    @CurrentUser() user: AuthUser,
    @Param('itemId', ParseUUIDPipe) itemId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<void> {
    return this.servicesService.remove(user.id, itemId, id);
  }
}

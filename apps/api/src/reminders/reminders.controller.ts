import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { CurrentUser } from '../auth/decorators/current-user.decorator.js';
import { type AuthUser, JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { ReminderSettingsDto } from './dto/reminder-settings.dto.js';
import {
  type Reminders,
  type ReminderSettings,
  RemindersService,
} from './reminders.service.js';

@UseGuards(JwtAuthGuard)
@Controller('reminders')
export class RemindersController {
  constructor(private readonly remindersService: RemindersService) {}

  @Get()
  findAll(@CurrentUser() user: AuthUser): Promise<Reminders> {
    return this.remindersService.findAll(user.id);
  }

  @Post('read-all')
  @HttpCode(HttpStatus.NO_CONTENT)
  markAllRead(@CurrentUser() user: AuthUser): Promise<void> {
    return this.remindersService.markAllRead(user.id);
  }

  @Post(':id/read')
  @HttpCode(HttpStatus.NO_CONTENT)
  markRead(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<void> {
    return this.remindersService.markRead(user.id, id);
  }

  @Get('settings')
  getSettings(@CurrentUser() user: AuthUser): Promise<ReminderSettings> {
    return this.remindersService.getSettings(user.id);
  }

  @Patch('settings')
  updateSettings(
    @CurrentUser() user: AuthUser,
    @Body() dto: ReminderSettingsDto,
  ): Promise<ReminderSettings> {
    return this.remindersService.updateSettings(user.id, dto);
  }
}

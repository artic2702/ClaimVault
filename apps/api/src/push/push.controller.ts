import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Put,
  UseGuards,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { CurrentUser } from '../auth/decorators/current-user.decorator.js';
import { type AuthUser, JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import {
  PushDeviceDto,
  PushSubscriptionDto,
} from './dto/push-subscription.dto.js';
import {
  type PushState,
  PushSubscriptionsService,
} from './push-subscriptions.service.js';

@UseGuards(JwtAuthGuard)
@Controller('push')
export class PushController {
  constructor(private readonly subscriptions: PushSubscriptionsService) {}

  @Get()
  getState(@CurrentUser() user: AuthUser): Promise<PushState> {
    return this.subscriptions.getState(user.id);
  }

  @Put('subscription')
  @HttpCode(HttpStatus.NO_CONTENT)
  save(
    @CurrentUser() user: AuthUser,
    @Body() dto: PushSubscriptionDto,
  ): Promise<void> {
    return this.subscriptions.save(user.id, dto);
  }

  /** Not DELETE: the address is long and secret, so it goes in the body. */
  @Post('subscription/remove')
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(
    @CurrentUser() user: AuthUser,
    @Body() dto: PushDeviceDto,
  ): Promise<void> {
    return this.subscriptions.remove(user.id, dto.endpoint);
  }

  @Post('test')
  @HttpCode(HttpStatus.NO_CONTENT)
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  sendTest(
    @CurrentUser() user: AuthUser,
    @Body() dto: PushDeviceDto,
  ): Promise<void> {
    return this.subscriptions.sendTest(user.id, dto.endpoint);
  }
}

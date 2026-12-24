import { Controller, Get, UseGuards } from '@nestjs/common';
import { CurrentUser } from '../auth/decorators/current-user.decorator.js';
import { type AuthUser, JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { VaultsService, type VaultSummary } from './vaults.service.js';

@UseGuards(JwtAuthGuard)
@Controller('vaults')
export class VaultsController {
  constructor(private readonly vaultsService: VaultsService) {}

  @Get()
  findAll(@CurrentUser() user: AuthUser): Promise<VaultSummary[]> {
    return this.vaultsService.findAllForUser(user.id);
  }
}

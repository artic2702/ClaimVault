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
  UseGuards,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { CurrentUser } from '../auth/decorators/current-user.decorator.js';
import { type AuthUser, JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { InviteCodeDto } from './dto/invite-code.dto.js';
import { UpdateMemberDto } from './dto/update-member.dto.js';
import { VaultNameDto } from './dto/vault-name.dto.js';
import {
  type InvitePreview,
  type VaultDetail,
  type VaultInvite,
  VaultsService,
  type VaultSummary,
} from './vaults.service.js';

/** Stops anyone from guessing invite codes. */
const INVITE_LIMIT = { default: { limit: 10, ttl: 60_000 } };

@UseGuards(JwtAuthGuard)
@Controller('vaults')
export class VaultsController {
  constructor(private readonly vaultsService: VaultsService) {}

  @Get()
  findAll(@CurrentUser() user: AuthUser): Promise<VaultSummary[]> {
    return this.vaultsService.findAllForUser(user.id);
  }

  @Post()
  create(
    @CurrentUser() user: AuthUser,
    @Body() dto: VaultNameDto,
  ): Promise<VaultSummary> {
    return this.vaultsService.createFamily(user.id, dto.name);
  }

  @Throttle(INVITE_LIMIT)
  @Get('invites/:code')
  previewInvite(
    @CurrentUser() user: AuthUser,
    @Param() { code }: InviteCodeDto,
  ): Promise<InvitePreview> {
    return this.vaultsService.previewInvite(user.id, code);
  }

  @Throttle(INVITE_LIMIT)
  @Post('join')
  @HttpCode(HttpStatus.OK)
  join(
    @CurrentUser() user: AuthUser,
    @Body() { code }: InviteCodeDto,
  ): Promise<VaultSummary> {
    return this.vaultsService.join(user.id, code);
  }

  @Get(':id')
  findOne(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<VaultDetail> {
    return this.vaultsService.findOne(user.id, id);
  }

  @Patch(':id')
  rename(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: VaultNameDto,
  ): Promise<VaultSummary> {
    return this.vaultsService.rename(user.id, id, dto.name);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<void> {
    return this.vaultsService.remove(user.id, id);
  }

  @Post(':id/invite')
  createInvite(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<VaultInvite> {
    return this.vaultsService.createInvite(user.id, id);
  }

  @Delete(':id/invite')
  @HttpCode(HttpStatus.NO_CONTENT)
  cancelInvite(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<void> {
    return this.vaultsService.cancelInvite(user.id, id);
  }

  @Patch(':id/members/:memberId')
  @HttpCode(HttpStatus.NO_CONTENT)
  updateMember(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('memberId', ParseUUIDPipe) memberId: string,
    @Body() dto: UpdateMemberDto,
  ): Promise<void> {
    return this.vaultsService.setMemberCanDelete(
      user.id,
      id,
      memberId,
      dto.canDelete,
    );
  }

  @Delete(':id/members/:memberId')
  @HttpCode(HttpStatus.NO_CONTENT)
  removeMember(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('memberId', ParseUUIDPipe) memberId: string,
  ): Promise<void> {
    return this.vaultsService.removeMember(user.id, id, memberId);
  }
}

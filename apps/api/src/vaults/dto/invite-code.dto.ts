import { Transform } from 'class-transformer';
import { Matches } from 'class-validator';
import { INVITE_CODE_PATTERN, normalizeInviteCode } from '../invite-code.js';

export class InviteCodeDto {
  @Transform(({ value }: { value: unknown }) => normalizeInviteCode(value))
  @Matches(INVITE_CODE_PATTERN, { message: 'This is not a valid invite code' })
  code: string;
}

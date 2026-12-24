import { IsBoolean } from 'class-validator';

export class UpdateMemberDto {
  @IsBoolean()
  canDelete: boolean;
}

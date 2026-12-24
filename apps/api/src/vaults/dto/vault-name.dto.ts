import { Transform } from 'class-transformer';
import { IsNotEmpty, IsString, MaxLength } from 'class-validator';
import { trimString } from '../../common/transforms.js';

/** Used to create a family vault and to rename one. */
export class VaultNameDto {
  @Transform(trimString)
  @IsString()
  @IsNotEmpty()
  @MaxLength(60)
  name: string;
}

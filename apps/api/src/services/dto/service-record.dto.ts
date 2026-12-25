import { Transform } from 'class-transformer';
import {
  IsDateString,
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
} from 'class-validator';
import {
  moneyToString,
  trimOptionalToNull,
  trimString,
} from '../../common/transforms.js';
import { IsMoney, IsNotFutureDate } from '../../common/validators.js';
import { ServiceType } from '../../generated/prisma/enums.js';

/** Used to add a record and to replace one. Left out means empty. */
export class ServiceRecordDto {
  @IsEnum(ServiceType)
  type: ServiceType;

  /** The years catch slips such as 0226. */
  @Matches(/^(19|20)\d{2}-\d{2}-\d{2}$/, { message: 'date must be YYYY-MM-DD' })
  @IsDateString({ strict: true })
  @IsNotFutureDate()
  date: string;

  @Transform(trimString)
  @IsString()
  @IsNotEmpty()
  @MaxLength(1000)
  description: string;

  @IsOptional()
  @Transform(moneyToString)
  @IsMoney()
  cost?: string | null;

  @IsOptional()
  @Transform(trimOptionalToNull)
  @IsString()
  @MaxLength(150)
  centre?: string | null;

  /** A SERVICE_BILL photo, uploaded to this item before saving. */
  @IsOptional()
  @IsUUID()
  billPhotoId?: string | null;
}

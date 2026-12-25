import { Transform } from 'class-transformer';
import {
  IsDateString,
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  ValidateBy,
  type ValidationArguments,
} from 'class-validator';
import { trimOptionalToNull, trimString } from '../../common/transforms.js';
import { WarrantyType } from '../../generated/prisma/enums.js';

/** The years catch slips such as 0226 or 20226. */
const DATE_PATTERN = /^(19|20)\d{2}-\d{2}-\d{2}$/;

function IsNotBeforeStart(): PropertyDecorator {
  return ValidateBy({
    name: 'isNotBeforeStart',
    validator: {
      // ISO dates sort correctly as plain text.
      validate: (value: string, args?: ValidationArguments) =>
        value >= (args!.object as WarrantyDto).startDate,
      defaultMessage: () => 'The end date must be after the start date',
    },
  });
}

/** Used to add a warranty and to replace one. */
export class WarrantyDto {
  @IsEnum(WarrantyType)
  type: WarrantyType;

  @Transform(trimString)
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  provider: string;

  @Matches(DATE_PATTERN, { message: 'startDate must be YYYY-MM-DD' })
  @IsDateString({ strict: true })
  startDate: string;

  @Matches(DATE_PATTERN, { message: 'endDate must be YYYY-MM-DD' })
  @IsDateString({ strict: true })
  @IsNotBeforeStart()
  endDate: string;

  @IsOptional()
  @Transform(trimOptionalToNull)
  @IsString()
  @MaxLength(1000)
  coverage?: string | null;

  @IsOptional()
  @Transform(trimOptionalToNull)
  @IsString()
  @Matches(/^\+?[\d\s()-]{3,20}$/, {
    message: 'claimPhone must be a phone number, such as 1800 555 0100',
  })
  claimPhone?: string | null;
}

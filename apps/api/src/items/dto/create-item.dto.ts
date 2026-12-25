import { Transform } from 'class-transformer';
import {
  IsDateString,
  IsEnum,
  IsNotEmpty,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  ValidateIf,
} from 'class-validator';
import {
  moneyToString,
  trimOptionalToNull,
  trimString,
} from '../../common/transforms.js';
import { IsMoney, IsNotFutureDate } from '../../common/validators.js';
import { ItemCategory } from '../../generated/prisma/enums.js';

export class CreateItemDto {
  @IsUUID()
  vaultId: string;

  @Transform(trimString)
  @IsString()
  @IsNotEmpty()
  @MaxLength(150)
  name: string;

  @IsOptional()
  @Transform(trimOptionalToNull)
  @IsString()
  @MaxLength(100)
  brand?: string | null;

  @IsOptional()
  @Transform(trimOptionalToNull)
  @IsString()
  @MaxLength(100)
  model?: string | null;

  @IsEnum(ItemCategory)
  category: ItemCategory;

  @IsOptional()
  @Transform(moneyToString)
  @IsMoney()
  price?: string | null;

  // Not IsOptional: that would also let null through to a NOT NULL column.
  @ValidateIf((_dto, value) => value !== undefined)
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toUpperCase() : value,
  )
  @IsString()
  @Matches(/^[A-Z]{3}$/, {
    message: 'currency must be a 3-letter ISO code (e.g. "INR")',
  })
  currency?: string;

  @Matches(/^\d{4}-\d{2}-\d{2}$/, {
    message: 'purchaseDate must be in YYYY-MM-DD format',
  })
  @IsDateString(
    { strict: true },
    { message: 'purchaseDate must be a valid calendar date' },
  )
  @IsNotFutureDate()
  purchaseDate: string;

  @IsOptional()
  @Transform(trimOptionalToNull)
  @IsString()
  @MaxLength(100)
  serialNumber?: string | null;

  @IsOptional()
  @Transform(trimOptionalToNull)
  @IsString()
  @MaxLength(150)
  shopName?: string | null;

  @IsOptional()
  @Transform(trimOptionalToNull)
  @IsString()
  @MaxLength(1000)
  notes?: string | null;

  @IsOptional()
  @IsObject({ message: 'attributes must be a JSON object' })
  attributes?: Record<string, unknown> | null;
}

import { Transform } from 'class-transformer';
import {
  IsDateString,
  IsEnum,
  IsNotEmpty,
  IsObject,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
} from 'class-validator';
import { ItemCategory } from '../../generated/prisma/enums.js';

function trimString({ value }: { value: unknown }): unknown {
  return typeof value === 'string' ? value.trim() : value;
}

function trimOptionalToNull({ value }: { value: unknown }): unknown {
  if (typeof value !== 'string') return value;
  const trimmed = value.trim();
  return trimmed.length === 0 ? null : trimmed;
}

export class CreateItemDto {
  @Transform(trimString)
  @IsString()
  @IsNotEmpty()
  @MaxLength(150)
  name: string;

  @Transform(trimString)
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  brand: string;

  @IsOptional()
  @Transform(trimOptionalToNull)
  @IsString()
  @MaxLength(100)
  model?: string | null;

  @IsEnum(ItemCategory)
  category: ItemCategory;

  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'number' && Number.isFinite(value)
      ? String(value)
      : typeof value === 'string'
        ? value.trim()
        : value,
  )
  @IsString({ message: 'price must be a number or decimal string' })
  @Matches(/^\d{1,10}(\.\d{1,2})?$/, {
    message:
      'price must be a non-negative amount with up to 10 whole digits and 2 decimal places (e.g. "45999.50")',
  })
  price: string;

  @IsOptional()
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

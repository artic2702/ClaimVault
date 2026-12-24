import { Transform, Type } from 'class-transformer';
import {
  IsDateString,
  IsEnum,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { ItemCategory } from '../../generated/prisma/enums.js';

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

/** Filters sent as an empty string (?search=) count as not set. */
function emptyToUndefined({ value }: { value: unknown }): unknown {
  return typeof value === 'string' ? value.trim() || undefined : value;
}

export const ITEM_SORT_FIELDS = [
  'createdAt',
  'purchaseDate',
  'price',
  'name',
] as const;

export class ListItemsQueryDto {
  @IsUUID()
  vaultId: string;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(10_000)
  page: number = 1;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit: number = 20;

  @Transform(emptyToUndefined)
  @IsOptional()
  @IsString()
  @MaxLength(100)
  search?: string;

  @Transform(emptyToUndefined)
  @IsOptional()
  @IsEnum(ItemCategory)
  category?: ItemCategory;

  @Transform(emptyToUndefined)
  @IsOptional()
  @IsString()
  @MaxLength(100)
  brand?: string;

  @Transform(emptyToUndefined)
  @IsOptional()
  @Matches(DATE_PATTERN, { message: 'purchasedFrom must be YYYY-MM-DD' })
  @IsDateString({ strict: true })
  purchasedFrom?: string;

  @Transform(emptyToUndefined)
  @IsOptional()
  @Matches(DATE_PATTERN, { message: 'purchasedTo must be YYYY-MM-DD' })
  @IsDateString({ strict: true })
  purchasedTo?: string;

  @IsIn(ITEM_SORT_FIELDS)
  sortBy: (typeof ITEM_SORT_FIELDS)[number] = 'createdAt';

  @IsIn(['asc', 'desc'])
  sortOrder: 'asc' | 'desc' = 'desc';
}

export class ListBrandsQueryDto {
  @IsUUID()
  vaultId: string;
}

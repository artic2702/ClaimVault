import { OmitType, PartialType } from '@nestjs/mapped-types';
import { CreateItemDto } from './create-item.dto.js';

/**
 * Any field may be left out, and an item cannot be moved to another vault.
 * skipNullProperties: false keeps { "name": null } a 400. By default null would
 * skip validation and fail later as a database error (500).
 */
export class UpdateItemDto extends PartialType(
  OmitType(CreateItemDto, ['vaultId'] as const),
  { skipNullProperties: false },
) {}

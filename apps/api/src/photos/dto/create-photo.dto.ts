import { IsEnum, IsInt, Max, Min } from 'class-validator';
import { PhotoType } from '../../generated/prisma/enums.js';

/** The web app shrinks photos to well under this before sending them. */
export const MAX_PHOTO_BYTES = 5 * 1024 * 1024;

export class CreatePhotoDto {
  @IsEnum(PhotoType)
  type: PhotoType;

  /** Size of the JPEG in bytes. */
  @IsInt()
  @Min(1)
  @Max(MAX_PHOTO_BYTES, { message: 'A photo can be at most 5 MB' })
  size: number;
}

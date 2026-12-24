import { BadRequestException } from '@nestjs/common';
import { z } from 'zod';
import { Prisma } from '../../generated/prisma/client.js';
import { ItemCategory } from '../../generated/prisma/enums.js';

const phoneAttributesSchema = z
  .object({
    imei: z
      .string()
      .regex(/^\d{15}$/, 'IMEI must be exactly 15 digits')
      .optional(),
    storageGb: z.number().int().positive().max(4096).optional(),
    ramGb: z.number().int().positive().max(256).optional(),
    color: z.string().trim().min(1).max(50).optional(),
  })
  .strict();

const laptopAttributesSchema = z
  .object({
    processor: z.string().trim().min(1).max(100).optional(),
    ramGb: z.number().int().positive().max(512).optional(),
    storageGb: z.number().int().positive().max(16384).optional(),
    screenSizeInches: z.number().positive().max(30).optional(),
  })
  .strict();

const acAttributesSchema = z
  .object({
    tonnage: z
      .number()
      .min(0.5, 'Tonnage must be at least 0.5')
      .max(10, 'Tonnage must be 10 or less')
      .optional(),
    starRating: z.number().int().min(1).max(5).optional(),
    acType: z.enum(['SPLIT', 'WINDOW', 'PORTABLE']).optional(),
  })
  .strict();

const fridgeAttributesSchema = z
  .object({
    capacityLitres: z.number().int().positive().max(2000).optional(),
    starRating: z.number().int().min(1).max(5).optional(),
    doors: z.number().int().min(1).max(6).optional(),
  })
  .strict();

const tvAttributesSchema = z
  .object({
    screenSizeInches: z.number().positive().max(200).optional(),
    panelType: z.enum(['LED', 'QLED', 'OLED', 'MINI_LED']).optional(),
  })
  .strict();

const genericAttributesSchema = z
  .record(
    z.string().trim().min(1).max(50),
    z.union([z.string().max(200), z.number(), z.boolean()]),
  )
  .refine((obj) => Object.keys(obj).length <= 15, {
    message: 'attributes cannot contain more than 15 keys',
  });

const categorySchemas: Record<ItemCategory, z.ZodType> = {
  [ItemCategory.PHONE]: phoneAttributesSchema,
  [ItemCategory.LAPTOP]: laptopAttributesSchema,
  [ItemCategory.AC]: acAttributesSchema,
  [ItemCategory.FRIDGE]: fridgeAttributesSchema,
  [ItemCategory.TV]: tvAttributesSchema,
  [ItemCategory.WASHER]: genericAttributesSchema,
  [ItemCategory.KITCHEN]: genericAttributesSchema,
  [ItemCategory.OTHER]: genericAttributesSchema,
};

export function validateItemAttributes(
  category: ItemCategory,
  attributes: Record<string, unknown> | null | undefined,
): Prisma.InputJsonValue | typeof Prisma.DbNull | undefined {
  if (attributes === undefined) {
    return undefined;
  }

  if (attributes === null) {
    return Prisma.DbNull;
  }

  const schema = categorySchemas[category];
  const result = schema.safeParse(attributes);

  if (!result.success) {
    const details = result.error.issues
      .map((issue) => {
        const path = issue.path.length > 0 ? `${issue.path.join('.')}: ` : '';
        return `${path}${issue.message}`;
      })
      .join('; ');

    throw new BadRequestException(
      `Invalid attributes for category ${category}: ${details}`,
    );
  }

  return result.data as Prisma.InputJsonValue;
}

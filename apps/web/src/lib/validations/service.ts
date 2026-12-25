import { z } from 'zod';
import type { ServiceEvent } from '@/components/ui';
import { todayInIndia } from '@/lib/today';
import type { ItemPhoto } from '@/lib/validations/photo';

export type ServiceType = 'REPAIR' | 'SERVICE' | 'CLAIM';

export interface ServiceRecord {
  id: string;
  type: ServiceType;
  date: string;
  description: string;
  /** In the item's currency. Null when there was no charge. */
  cost: string | null;
  centre: string | null;
  bill: ItemPhoto | null;
}

export type ServicePayload = Omit<ServiceRecord, 'id' | 'bill'> & {
  billPhotoId: string | null;
};

export const SERVICE_TYPES: Record<ServiceType, ServiceEvent['type']> = {
  REPAIR: 'Repair',
  SERVICE: 'Service',
  CLAIM: 'Claim',
};

export const serviceFormSchema = z.object({
  type: z.enum(['REPAIR', 'SERVICE', 'CLAIM']),
  date: z
    .string()
    .min(1, 'Choose the day it was done')
    // While typing a year, a date field passes through years such as 0202.
    .regex(/^((19|20)\d{2}-.*)?$/, 'Check the year')
    .refine((value) => value <= todayInIndia(), {
      message: 'The date can’t be in the future',
    }),
  description: z
    .string()
    .trim()
    .min(1, 'Enter what was done, such as Filter cleaning')
    .max(1000, 'This can have up to 1,000 characters'),
  cost: z
    .string()
    .trim()
    .transform((value) => value.replace(/[,\s]/g, ''))
    .refine((value) => value === '' || /^\d{1,10}(\.\d{1,2})?$/.test(value), {
      message: 'Enter the cost in numbers, such as 1,250',
    }),
  centre: z.string().trim().max(150, 'This can have up to 150 characters'),
  /** Already uploaded, but only kept once the record is saved. */
  bill: z.custom<ItemPhoto | null>(),
});

export type ServiceFormValues = z.infer<typeof serviceFormSchema>;

export function toServiceValues(record?: ServiceRecord): ServiceFormValues {
  return {
    type: record?.type ?? 'SERVICE',
    date: record?.date ?? todayInIndia(),
    description: record?.description ?? '',
    cost: record?.cost?.replace(/\.00$/, '') ?? '',
    centre: record?.centre ?? '',
    bill: record?.bill ?? null,
  };
}

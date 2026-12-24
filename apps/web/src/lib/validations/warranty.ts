import { z } from 'zod';
import { todayInIndia } from '@/lib/today';
import type { Item } from '@/lib/validations/item';

export type WarrantyType = 'STANDARD' | 'EXTENDED';

export interface Warranty {
  id: string;
  type: WarrantyType;
  provider: string;
  startDate: string;
  /** The last day it is covered. */
  endDate: string;
  coverage: string | null;
  claimPhone: string | null;
}

export type WarrantyPayload = Omit<Warranty, 'id'>;

export const WARRANTY_TYPES: Record<WarrantyType, string> = {
  STANDARD: 'Standard',
  EXTENDED: 'Extended',
};

/** The last day of cover: 1 year from 06 Jan 2026 ends on 05 Jan 2027. */
export function endAfterYears(startDate: string, years: number): string {
  const [year, month, day] = startDate.split('-').map(Number);
  return new Date(Date.UTC(year + years, month - 1, day - 1))
    .toISOString()
    .slice(0, 10);
}

function dayAfter(date: string): string {
  const [year, month, day] = date.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, day + 1)).toISOString().slice(0, 10);
}

/** Who to call today: only a warranty that covers today can take a claim. */
export function getClaimPhone({ warranties }: Item): string | undefined {
  const today = todayInIndia();
  return warranties.find(
    ({ startDate, endDate, claimPhone }) =>
      claimPhone && startDate <= today && today <= endDate,
  )?.claimPhone as string | undefined;
}

export const phoneHref = (phone: string) => `tel:${phone.replace(/[^\d+]/g, '')}`;

export const END_BEFORE_START = 'The end date must be after the start date';
/** While typing a year, a date field passes through years such as 0202. */
const hasRealYear = (date: string) => /^(19|20)\d{2}-/.test(date);

export const warrantyFormSchema = z
  .object({
    type: z.enum(['STANDARD', 'EXTENDED']),
    provider: z
      .string()
      .trim()
      .min(1, 'Enter the brand or company, such as Voltas')
      .max(100, 'This can have up to 100 characters'),
    startDate: z
      .string()
      .min(1, 'Choose the day it starts')
      .refine(hasRealYear, 'Check the year'),
    endDate: z
      .string()
      .min(1, 'Choose a length, or the day it ends')
      .refine(hasRealYear, 'Check the year'),
    coverage: z
      .string()
      .trim()
      .max(1000, 'This can have up to 1,000 characters'),
    claimPhone: z
      .string()
      .trim()
      .regex(
        /^(\+?[\d\s()-]{3,20})?$/,
        'Enter a phone number, such as 1800 555 0100',
      ),
  })
  .refine(({ startDate, endDate }) => endDate >= startDate, {
    path: ['endDate'],
    message: END_BEFORE_START,
  });

export type WarrantyFormValues = z.infer<typeof warrantyFormSchema>;

/** A new warranty starts filled with what the item already tells us. */
export function newWarrantyValues(
  item: Item,
  type: WarrantyType,
): WarrantyFormValues {
  const standard = item.warranties.find((w) => w.type === 'STANDARD');
  const followsStandard = type === 'EXTENDED' && standard;
  return {
    type,
    provider: type === 'STANDARD' ? (item.brand ?? '') : '',
    startDate: followsStandard ? dayAfter(standard.endDate) : item.purchaseDate,
    endDate: '',
    coverage: '',
    claimPhone: '',
  };
}

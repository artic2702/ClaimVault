import { z } from 'zod';
import type { Category } from '@/components/ui';
import { todayInIndia } from '@/lib/today';
import type { Warranty } from '@/lib/validations/warranty';

export interface Item {
  id: string;
  vaultId: string;
  createdById: string | null;
  name: string;
  brand: string | null;
  model: string | null;
  category: Category;
  price: string | null;
  currency: string;
  purchaseDate: string;
  serialNumber: string | null;
  shopName: string | null;
  notes: string | null;
  attributes: Record<string, unknown> | null;
  /** Temporary link to the newest product photo. */
  photoUrl: string | null;
  /** The latest end date of its warranties. */
  warrantyEnd: string | null;
  /** At most one of each type, by start date. */
  warranties: Warranty[];
  createdAt: string;
  updatedAt: string;
}

export interface ItemsPage {
  items: Item[];
  total: number;
  page: number;
  limit: number;
}

/** The one extra field that some categories ask for. */
export interface ExtraField {
  /** Key inside the item's attributes. */
  key: string;
  label: string;
  hint?: string;
  unit?: string;
  options?: string[];
  numeric: boolean;
  /** Returns what is wrong and how to fix it. */
  check: (value: string) => string | undefined;
}

export const EXTRA_FIELDS: Partial<Record<Category, ExtraField>> = {
  PHONE: {
    key: 'imei',
    label: 'IMEI number',
    hint: 'Dial *#06# on the phone to see it',
    numeric: false,
    check: (value) =>
      /^\d{15}$/.test(value)
        ? undefined
        : `IMEI has 15 digits. You entered ${value.replace(/\D/g, '').length}.`,
  },
  AC: {
    key: 'tonnage',
    label: 'Tonnage',
    unit: 'ton',
    options: ['0.8', '1', '1.5', '2'],
    numeric: true,
    check: () => undefined,
  },
  FRIDGE: {
    key: 'capacityLitres',
    label: 'Capacity in litres',
    unit: 'litres',
    numeric: true,
    check: (value) =>
      /^\d+$/.test(value) && Number(value) >= 1 && Number(value) <= 2000
        ? undefined
        : 'Enter a whole number from 1 to 2000',
  },
  TV: {
    key: 'screenSizeInches',
    label: 'Screen size in inches',
    unit: 'inches',
    numeric: true,
    check: (value) =>
      Number(value) > 0 && Number(value) <= 200
        ? undefined
        : 'Enter a size up to 200, such as 43',
  },
};

const optionalText = (label: string, max: number) =>
  z.string().trim().max(max, `${label} can have up to ${max} characters`);

export const itemFormSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(1, 'Enter a name, such as Bedroom AC')
      .max(150, 'Name can have up to 150 characters'),
    category: z.string().min(1, 'Choose a category'),
    extra: z.string().trim(),
    brand: optionalText('Brand', 100),
    price: z
      .string()
      .trim()
      .transform((value) => value.replace(/[,\s]/g, ''))
      .refine((value) => value === '' || /^\d{1,10}(\.\d{1,2})?$/.test(value), {
        message: 'Enter the price in numbers, such as 45,990',
      }),
    purchaseDate: z
      .string()
      .min(1, 'Choose the date printed on your bill')
      .refine((value) => value <= todayInIndia(), {
        message: 'The purchase date can’t be in the future',
      }),
    serialNumber: optionalText('Serial number', 100),
    shopName: optionalText('Shop name', 150),
  })
  .superRefine((values, ctx) => {
    const problem =
      values.extra &&
      EXTRA_FIELDS[values.category as Category]?.check(values.extra);
    if (problem) {
      ctx.addIssue({ code: 'custom', path: ['extra'], message: problem });
    }
  });

export type ItemFormValues = z.infer<typeof itemFormSchema>;

export function toFormValues(item?: Item): ItemFormValues {
  const extraKey = item && EXTRA_FIELDS[item.category]?.key;
  const extra = extraKey ? item.attributes?.[extraKey] : undefined;
  return {
    name: item?.name ?? '',
    category: item?.category ?? '',
    extra: extra == null ? '' : String(extra),
    brand: item?.brand ?? '',
    price: item?.price?.replace(/\.00$/, '') ?? '',
    purchaseDate: item?.purchaseDate ?? '',
    serialNumber: item?.serialNumber ?? '',
    shopName: item?.shopName ?? '',
  };
}

export type ItemPayload = Pick<
  Item,
  | 'name'
  | 'category'
  | 'brand'
  | 'price'
  | 'purchaseDate'
  | 'serialNumber'
  | 'shopName'
  | 'attributes'
>;

/** Attributes the form does not show are kept unless the category changes. */
export function toPayload(values: ItemFormValues, item?: Item): ItemPayload {
  const { extra, ...fields } = values;
  const category = values.category as Category;
  const field = EXTRA_FIELDS[category];
  const attributes: Record<string, unknown> =
    item?.category === category ? { ...item.attributes } : {};
  if (field) {
    if (extra) attributes[field.key] = field.numeric ? Number(extra) : extra;
    else delete attributes[field.key];
  }
  return {
    ...fields,
    category,
    brand: values.brand || null,
    price: values.price || null,
    serialNumber: values.serialNumber || null,
    shopName: values.shopName || null,
    attributes: Object.keys(attributes).length > 0 ? attributes : null,
  };
}

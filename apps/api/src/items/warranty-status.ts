import { addDays, toDbDate, todayInIndia } from '../common/dates.js';
import type { Prisma } from '../generated/prisma/client.js';

/** The web app's getWarranty uses the same rules for one item. */
export const WARRANTY_STATUSES = [
  'active',
  'expiring',
  'expired',
  'none',
] as const;
export type WarrantyStatus = (typeof WARRANTY_STATUSES)[number];

const EXPIRING_DAYS = 30;

/** The status as a filter on dates. The end date itself is still covered. */
export function itemWhereWarranty(
  status: WarrantyStatus,
  today = toDbDate(todayInIndia()),
): Prisma.ItemWhereInput {
  const lastExpiringDay = addDays(today, EXPIRING_DAYS);
  switch (status) {
    case 'active':
      return { warrantyEnd: { gt: lastExpiringDay } };
    case 'expiring':
      return { warrantyEnd: { gte: today, lte: lastExpiringDay } };
    case 'expired':
      return { warrantyEnd: { lt: today } };
    case 'none':
      return { warrantyEnd: null };
  }
}

/** Splits a filter into items still covered today and all others. */
export function splitByWarrantyEnd(
  where: Prisma.ItemWhereInput,
  today = toDbDate(todayInIndia()),
): { covered: Prisma.ItemWhereInput; others: Prisma.ItemWhereInput } {
  return {
    covered: { AND: [where, { warrantyEnd: { gte: today } }] },
    others: {
      AND: [
        where,
        { OR: [{ warrantyEnd: { lt: today } }, { warrantyEnd: null }] },
      ],
    },
  };
}

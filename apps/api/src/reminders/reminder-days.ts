import { todayInIndia } from '../common/dates.js';

/** How many days before the end someone can be reminded. */
export const REMINDER_DAYS = [30, 7, 1];

/** A reminder may go out this many days late, if the server was down. */
export const LATE_DAYS = 2;

/** Reminders go out at this hour in India. */
export const SCAN_HOUR = 9;

const HOUR = 60 * 60 * 1000;

/** The day of the next scan: today until the scan hour, tomorrow after it. */
export function nextScanDay(now = new Date()): string {
  return todayInIndia(new Date(now.getTime() + (24 - SCAN_HOUR) * HOUR));
}

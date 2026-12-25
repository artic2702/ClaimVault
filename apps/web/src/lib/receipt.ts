import { apiFetch } from '@/lib/api';
import type { ItemFormValues } from '@/lib/validations/item';

export type ScanField = keyof ItemFormValues;

/** sure is false when the value was hard to read. */
export type ScannedFields = Partial<
  Record<ScanField, { value: string; sure: boolean }>
>;

export async function readReceipt(
  bill: Blob,
  signal: AbortSignal,
): Promise<ScannedFields> {
  const body = new FormData();
  body.append('photo', bill, 'bill.jpg');
  const { fields } = await apiFetch<{ fields: ScannedFields }>(
    '/receipts/scan',
    { method: 'POST', body, signal },
  );
  return fields;
}

/** The size of the small picture that looksLikeBill checks. */
export const CHECK_WIDTH = 48;
export const CHECK_HEIGHT = 64;

/**
 * Whether a whole bill is in the picture: one bright sheet on a darker
 * background, not touching the edges. On a white table nothing is found, and
 * the user taps the button instead.
 *
 * @param gray one brightness from 0 to 255 per pixel, row by row
 */
export function looksLikeBill(gray: Uint8Array): boolean {
  const sorted = Uint8Array.from(gray).sort();
  const dark = sorted[Math.floor(sorted.length * 0.05)];
  const bright = sorted[Math.floor(sorted.length * 0.9)];
  if (bright - dark < 60) return false;

  const isPaper = (x: number, y: number) =>
    gray[y * CHECK_WIDTH + x] > (dark + bright) / 2;
  const columns = Array<number>(CHECK_WIDTH).fill(0);
  const rows = Array<number>(CHECK_HEIGHT).fill(0);
  for (let y = 0; y < CHECK_HEIGHT; y++) {
    for (let x = 0; x < CHECK_WIDTH; x++) {
      if (!isPaper(x, y)) continue;
      columns[x]++;
      rows[y]++;
    }
  }
  // Ignores a few bright spots beside the bill.
  const isUsed = (count: number) => count > 5;
  const left = columns.findIndex(isUsed);
  const right = columns.findLastIndex(isUsed);
  const top = rows.findIndex(isUsed);
  const bottom = rows.findLastIndex(isUsed);
  const isInside =
    left > 0 && top > 0 && right < CHECK_WIDTH - 1 && bottom < CHECK_HEIGHT - 1;
  if (!isInside) return false;

  const boxSize = (right - left + 1) * (bottom - top + 1);
  const paper = rows.reduce((sum, count) => sum + count, 0);
  return boxSize > 0.3 * gray.length && paper > 0.7 * boxSize;
}

/** How different two of those pictures are: 0 is the same, 255 the opposite. */
export function difference(a: Uint8Array, b: Uint8Array): number {
  return (
    a.reduce((sum, value, i) => sum + Math.abs(value - b[i]), 0) / a.length
  );
}

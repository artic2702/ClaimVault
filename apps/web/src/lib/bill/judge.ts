import { SURE_SCORE } from '@/lib/bill/fields';
import type { FoundText } from '@/lib/bill/lines';
import type { ScanField, ScannedFields } from '@/lib/receipt';

export interface BillReading {
  fields: ScannedFields;
  /** Why a better photo would help. */
  problem?:
    | { kind: 'blurred' }
    /** Read well, but the details every bill has are not there. */
    | { kind: 'incomplete'; missing: ScanField[] };
}

/** Long lines count more than short ones. */
export function averageScore(found: FoundText[]): number {
  const length = found.reduce((sum, { text }) => sum + text.length, 0);
  const total = found.reduce((sum, f) => sum + f.score * f.text.length, 0);
  return length ? total / length : 0;
}

/** Whether to ask for another photo before the user trusts the details. */
export function judge(fields: ScannedFields, score: number): BillReading {
  const missing = (['name', 'price'] as const).filter((name) => !fields[name]);
  if (score >= SURE_SCORE && missing.length === 0) return { fields };
  return {
    // A blurred photo can give a wrong value that looks certain.
    fields: Object.fromEntries(
      Object.entries(fields).map(([name, { value }]) => [
        name,
        { value, sure: false },
      ]),
    ),
    problem:
      score < SURE_SCORE
        ? { kind: 'blurred' }
        : { kind: 'incomplete', missing },
  };
}

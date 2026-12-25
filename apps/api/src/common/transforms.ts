/** For class-transformer's @Transform. */
export function trimString({ value }: { value: unknown }): unknown {
  return typeof value === 'string' ? value.trim() : value;
}

/** An optional text that is left blank is saved as null. */
export function trimOptionalToNull({ value }: { value: unknown }): unknown {
  return typeof value === 'string' ? value.trim() || null : value;
}

/** Amounts are kept as text, so 0.1 stays exactly 0.1. */
export function moneyToString({ value }: { value: unknown }): unknown {
  return typeof value === 'number' && Number.isFinite(value)
    ? String(value)
    : trimOptionalToNull({ value });
}

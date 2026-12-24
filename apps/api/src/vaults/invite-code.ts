import { randomInt } from 'node:crypto';

/** No 0/O or 1/I/L, so a code can be read out over the phone. */
const ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
const LENGTH = 8;

export const INVITE_CODE_PATTERN = new RegExp(`^[${ALPHABET}]{${LENGTH}}$`);

/** 31^8 is about 850 billion codes, and guessing is rate limited. */
export function createInviteCode(): string {
  return Array.from(
    { length: LENGTH },
    () => ALPHABET[randomInt(ALPHABET.length)],
  ).join('');
}

/** Accepts codes the way people type them, such as "abcd-2345". */
export function normalizeInviteCode(value: unknown): unknown {
  return typeof value === 'string'
    ? value.replace(/[\s-]/g, '').toUpperCase()
    : value;
}

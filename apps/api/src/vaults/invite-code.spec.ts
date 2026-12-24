import {
  createInviteCode,
  INVITE_CODE_PATTERN,
  normalizeInviteCode,
} from './invite-code.js';

describe('invite codes', () => {
  it('creates valid codes that do not repeat', () => {
    const codes = Array.from({ length: 1000 }, createInviteCode);
    expect(codes.every((code) => INVITE_CODE_PATTERN.test(code))).toBe(true);
    expect(new Set(codes).size).toBe(1000);
  });

  it('accepts spaces, dashes and small letters', () => {
    expect(normalizeInviteCode(' abcd-2345 ')).toBe('ABCD2345');
    expect(normalizeInviteCode(12)).toBe(12);
  });
});

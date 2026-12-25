import { todayInIndia } from './dates.js';

describe('todayInIndia', () => {
  it('is already the next day in India at 18:30 UTC', () => {
    expect(todayInIndia(new Date('2026-12-24T18:29:59Z'))).toBe('2026-12-24');
    expect(todayInIndia(new Date('2026-12-24T18:30:00Z'))).toBe('2026-12-25');
  });
});

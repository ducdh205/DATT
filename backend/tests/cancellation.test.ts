import { FREE_CANCELLATION_DAYS, isFreeCancellation } from '../src/utils/cancellation';

describe('isFreeCancellation', () => {
  it('moderate: 5 days before check-in 00:00 Vietnam time', () => {
    expect(isFreeCancellation('moderate', '2026-12-20', new Date('2026-12-14T10:00:00+07:00'))).toBe(true);
    expect(isFreeCancellation('moderate', '2026-12-20', new Date('2026-12-16T00:00:00+07:00'))).toBe(false);
  });

  it('boundary: exactly at the deadline is still free, one minute after is not', () => {
    // deadline = 2026-12-15 00:00 +07
    expect(isFreeCancellation('moderate', '2026-12-20', new Date('2026-12-15T00:00:00+07:00'))).toBe(true);
    expect(isFreeCancellation('moderate', '2026-12-20', new Date('2026-12-15T00:01:00+07:00'))).toBe(false);
    // 2026-12-14T17:30Z is already 2026-12-15 00:30 in Vietnam
    expect(isFreeCancellation('moderate', '2026-12-20', new Date('2026-12-14T17:30:00Z'))).toBe(false);
  });

  it('strict needs 14 days: 13 days left → not free', () => {
    expect(isFreeCancellation('strict', '2026-12-20', new Date('2026-12-07T09:00:00+07:00'))).toBe(false);
    expect(isFreeCancellation('strict', '2026-12-20', new Date('2026-12-05T09:00:00+07:00'))).toBe(true);
  });

  it('flexible needs 1 day', () => {
    expect(isFreeCancellation('flexible', '2026-12-20', new Date('2026-12-18T23:00:00+07:00'))).toBe(true);
    expect(isFreeCancellation('flexible', '2026-12-20', new Date('2026-12-19T08:00:00+07:00'))).toBe(false);
  });

  it('exports the day table used by policy documents', () => {
    expect(FREE_CANCELLATION_DAYS).toEqual({ flexible: 1, moderate: 5, strict: 14 });
  });
});

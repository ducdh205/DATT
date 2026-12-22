import { calcTotalPrice, hasWeekendNight } from '../src/utils/pricing';
import { overlapWhere } from '../src/utils/overlap';
import { dateOnly, todayVN } from '../src/utils/dates';

describe('calcTotalPrice', () => {
  // 2026-12-04 is a Friday
  it('uses weekendPrice for Friday and Saturday nights', () => {
    expect(calcTotalPrice({ pricePerNight: 500_000, weekendPrice: 700_000 }, '2026-12-03', '2026-12-06')).toEqual({
      nights: 3,
      total: 500_000 + 700_000 + 700_000,
    });
  });

  it('falls back to pricePerNight when weekendPrice is null', () => {
    expect(calcTotalPrice({ pricePerNight: 500_000, weekendPrice: null }, '2026-12-04', '2026-12-06')).toEqual({
      nights: 2,
      total: 1_000_000,
    });
  });

  it('Sunday night is a weekday night; spans month and DST-free boundaries by calendar date', () => {
    // Sun 2026-12-06 → Mon 2026-12-07
    expect(calcTotalPrice({ pricePerNight: 400_000, weekendPrice: 900_000 }, '2026-12-06', '2026-12-07')).toEqual({
      nights: 1,
      total: 400_000,
    });
    // Thu 2026-12-31 → Sun 2027-01-03: Thu, Fri, Sat
    expect(calcTotalPrice({ pricePerNight: 100, weekendPrice: 200 }, '2026-12-31', '2027-01-03')).toEqual({
      nights: 3,
      total: 100 + 200 + 200,
    });
  });
});

describe('overlapWhere', () => {
  it('builds the half-open interval condition on blocking bookings', () => {
    expect(overlapWhere(dateOnly('2026-12-10'), dateOnly('2026-12-12'))).toEqual({
      status: { in: ['pending', 'confirmed', 'checked_in'] },
      checkIn: { lt: dateOnly('2026-12-12') },
      checkOut: { gt: dateOnly('2026-12-10') },
    });
  });
});

describe('todayVN', () => {
  it('uses the Vietnam calendar date (UTC+7)', () => {
    expect(todayVN(new Date('2026-12-01T16:59:00Z'))).toBe('2026-12-01');
    expect(todayVN(new Date('2026-12-01T17:00:00Z'))).toBe('2026-12-02');
  });
});

describe('hasWeekendNight', () => {
  // 2026-12-04 is a Friday
  it('is true when a Friday or Saturday night is in the stay', () => {
    expect(hasWeekendNight('2026-12-04', '2026-12-05')).toBe(true); // Fri night
    expect(hasWeekendNight('2026-12-05', '2026-12-06')).toBe(true); // Sat night
    expect(hasWeekendNight('2026-12-01', '2026-12-04')).toBe(false); // Tue–Thu nights
    expect(hasWeekendNight('2026-12-06', '2026-12-07')).toBe(false); // Sun night
  });
});

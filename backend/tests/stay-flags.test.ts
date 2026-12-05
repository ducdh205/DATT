import { stayFlags } from '../src/utils/stay-flags';

const h = { checkInTime: '14:00', checkOutTime: '12:00' };
const at = (s: string) => new Date(`${s}+07:00`);

describe('stayFlags', () => {
  it('confirmed arriving today is late only from check-in time + 4h', () => {
    const b = { status: 'confirmed' as const, checkIn: '2026-12-05', checkOut: '2026-12-07' };
    expect(stayFlags(b, h, at('2026-12-05T17:59:00')).lateArrival).toBe(false);
    expect(stayFlags(b, h, at('2026-12-05T18:00:00')).lateArrival).toBe(true);
  });

  it('confirmed that should have arrived yesterday is late all day', () => {
    const b = { status: 'confirmed' as const, checkIn: '2026-12-04', checkOut: '2026-12-07' };
    expect(stayFlags(b, h, at('2026-12-05T08:00:00')).lateArrival).toBe(true);
  });

  it('confirmed arriving tomorrow is not late', () => {
    const b = { status: 'confirmed' as const, checkIn: '2026-12-06', checkOut: '2026-12-07' };
    expect(stayFlags(b, h, at('2026-12-05T23:00:00')).lateArrival).toBe(false);
  });

  it('checked_in leaving today is overdue from check-out time', () => {
    const b = { status: 'checked_in' as const, checkIn: '2026-12-03', checkOut: '2026-12-05' };
    expect(stayFlags(b, h, at('2026-12-05T11:59:00')).overdueCheckout).toBe(false);
    expect(stayFlags(b, h, at('2026-12-05T12:00:00')).overdueCheckout).toBe(true);
  });

  it('checked_in that should have left yesterday is overdue', () => {
    const b = { status: 'checked_in' as const, checkIn: '2026-12-02', checkOut: '2026-12-04' };
    expect(stayFlags(b, h, at('2026-12-05T00:30:00')).overdueCheckout).toBe(true);
  });

  it('pending and completed bookings carry no flags', () => {
    for (const status of ['pending', 'completed'] as const) {
      const b = { status, checkIn: '2026-12-01', checkOut: '2026-12-02' };
      expect(stayFlags(b, h, at('2026-12-05T20:00:00'))).toEqual({ lateArrival: false, overdueCheckout: false });
    }
  });
});

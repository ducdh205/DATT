import { addDays, DAY_MS, dateOnly } from './dates';
import { HttpError } from './http-error';

export const MAX_NIGHTS = 30;
export const MAX_DAYS_AHEAD = 365;

/** Số đêm giữa hai ngày: '2026-12-22' → '2026-12-24' là 2 đêm. */
export function nightsBetween(checkIn: string, checkOut: string): number {
  return Math.round((dateOnly(checkOut).getTime() - dateOnly(checkIn).getTime()) / DAY_MS);
}

/** Danh sách các đêm khách ở, mỗi đêm là ngày bắt đầu đêm đó. */
function listNights(checkIn: string, checkOut: string): Date[] {
  const nights: Date[] = [];
  for (let i = 0; i < nightsBetween(checkIn, checkOut); i++) nights.push(addDays(dateOnly(checkIn), i));
  return nights;
}

/** Đêm cuối tuần là đêm thứ Sáu (5) và thứ Bảy (6). */
function isWeekendNight(night: Date): boolean {
  const weekday = night.getUTCDay();
  return weekday === 5 || weekday === 6;
}

export function hasWeekendNight(checkIn: string, checkOut: string): boolean {
  return listNights(checkIn, checkOut).some(isWeekendNight);
}

/** Đêm cuối tuần tính weekendPrice (nếu có), các đêm khác tính pricePerNight. */
export function calcTotalPrice(
  room: { pricePerNight: number; weekendPrice: number | null },
  checkIn: string,
  checkOut: string,
): { nights: number; total: number } {
  const weekendPrice = room.weekendPrice ?? room.pricePerNight;
  const nights = listNights(checkIn, checkOut);
  let total = 0;
  for (const night of nights) {
    total += isWeekendNight(night) ? weekendPrice : room.pricePerNight;
  }
  return { nights: nights.length, total };
}

/** Kiểm tra kỳ ở. So sánh chuỗi 'YYYY-MM-DD' cũng chính là so sánh ngày. */
export function assertValidStay(checkIn: string, checkOut: string, today: string): void {
  const invalid = (message: string) => new HttpError(400, 'INVALID_DATES', message);
  if (checkOut <= checkIn) throw invalid('Ngày trả phòng phải sau ngày nhận phòng');
  if (checkIn < today) throw invalid('Ngày nhận phòng không được ở quá khứ');
  if (nightsBetween(today, checkIn) > MAX_DAYS_AHEAD) throw invalid('Chỉ đặt trước tối đa 1 năm');
  if (nightsBetween(checkIn, checkOut) > MAX_NIGHTS) throw invalid(`Tối đa ${MAX_NIGHTS} đêm mỗi lần đặt`);
}

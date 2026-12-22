import { DAY_MS, dateOnly } from './dates';
import { HttpError } from './http-error';

export const MAX_NIGHTS = 30;

/** Whole nights between two calendar dates (UTC-midnight arithmetic, no timezone drift). */
export function nightsBetween(checkIn: string, checkOut: string): number {
  return Math.round((dateOnly(checkOut).getTime() - dateOnly(checkIn).getTime()) / DAY_MS);
}

const isWeekendNight = (start: Date, i: number) => {
  const day = new Date(start.getTime() + i * DAY_MS).getUTCDay(); // 5 = Fri, 6 = Sat
  return day === 5 || day === 6;
};

/** Whether the stay includes a Friday or Saturday night (charged at weekendPrice). */
export function hasWeekendNight(checkIn: string, checkOut: string): boolean {
  const start = dateOnly(checkIn);
  return Array.from({ length: nightsBetween(checkIn, checkOut) }, (_, i) => isWeekendNight(start, i)).some(Boolean);
}

/** Friday and Saturday nights use weekendPrice when set; every other night uses pricePerNight. */
export function calcTotalPrice(
  room: { pricePerNight: number; weekendPrice: number | null },
  checkIn: string,
  checkOut: string,
): { nights: number; total: number } {
  const nights = nightsBetween(checkIn, checkOut);
  const start = dateOnly(checkIn);
  let total = 0;
  for (let i = 0; i < nights; i++) {
    total += isWeekendNight(start, i) && room.weekendPrice != null ? room.weekendPrice : room.pricePerNight;
  }
  return { nights, total };
}

/** checkOut > checkIn, checkIn not before `today`, at most MAX_NIGHTS nights. */
export function assertValidStay(checkIn: string, checkOut: string, today: string): void {
  const invalid = (msg: string) => new HttpError(400, 'INVALID_DATES', msg);
  if (checkOut <= checkIn) throw invalid('Ngày trả phòng phải sau ngày nhận phòng');
  if (checkIn < today) throw invalid('Ngày nhận phòng không được ở quá khứ');
  if (nightsBetween(checkIn, checkOut) > MAX_NIGHTS) throw invalid(`Tối đa ${MAX_NIGHTS} đêm mỗi lần đặt`);
}

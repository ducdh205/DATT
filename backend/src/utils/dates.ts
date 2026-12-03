import { z } from 'zod';

const TZ = 'Asia/Ho_Chi_Minh';

export const DAY_MS = 86_400_000;

/** 'YYYY-MM-DD' → Date at UTC midnight, which is how Prisma stores/reads MySQL DATE columns. */
export function dateOnly(s: string): Date {
  return new Date(`${s}T00:00:00Z`);
}

/** Date (UTC midnight, as read from a DATE column) → 'YYYY-MM-DD'. */
export function toDateString(d: Date): string {
  return d.toISOString().slice(0, 10);
}

/** Today's calendar date in Vietnam as 'YYYY-MM-DD'. */
export function todayVN(now: Date = new Date()): string {
  // en-CA formats as YYYY-MM-DD
  return new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
}

export const dateString = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Ngày phải có dạng YYYY-MM-DD')
  .refine((s) => toDateString(dateOnly(s)) === s, 'Ngày không hợp lệ');

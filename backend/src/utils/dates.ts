import { z } from 'zod';

/**
 * Quy ước ngày trong backend:
 * - API dùng chuỗi 'YYYY-MM-DD';
 * - MySQL (cột DATE) đọc qua Prisma thành Date lúc 0 giờ UTC.
 */

const VIETNAM = 'Asia/Ho_Chi_Minh';

export const DAY_MS = 24 * 60 * 60 * 1000;

/** '2026-12-22' → Date lúc 0 giờ UTC, đúng dạng Prisma cần cho cột DATE. */
export function dateOnly(day: string): Date {
  return new Date(`${day}T00:00:00Z`);
}

/** Ngược lại với dateOnly: Date → '2026-12-22'. */
export function toDateString(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export function addDays(date: Date, days: number): Date {
  return new Date(date.getTime() + days * DAY_MS);
}

/** Ngày hôm nay ở Việt Nam, dạng 'YYYY-MM-DD' (định dạng en-CA viết đúng kiểu này). */
export function todayVN(now: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: VIETNAM, year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
}

/** Thời điểm một ngày ở Việt Nam bắt đầu, dùng để so với cột createdAt (lưu theo giờ UTC). */
export const startOfDayVN = (day: string) => new Date(`${day}T00:00:00+07:00`);

/** Schema zod cho một ngày. Bước refine loại ngày không có thật, ví dụ '2026-02-30'. */
export const dateString = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Ngày phải có dạng YYYY-MM-DD')
  .refine((day) => {
    const date = dateOnly(day);
    return !Number.isNaN(date.getTime()) && toDateString(date) === day;
  }, 'Ngày không hợp lệ');

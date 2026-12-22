import { Prisma } from '@prisma/client';
import { prisma } from '../config/prisma';

/**
 * Khóa một dòng trong database cho tới khi transaction kết thúc.
 *
 * Vì sao cần: hai khách bấm đặt cùng phòng, cùng ngày, cùng lúc. Nếu cả hai cùng kiểm tra "phòng còn trống"
 * rồi mới ghi thì cả hai đều đặt được. Với khóa, người thứ hai phải đợi người thứ nhất ghi xong rồi mới
 * kiểm tra, nên sẽ thấy phòng đã kín.
 *
 * ReadCommitted: sau khi hết đợi, câu truy vấn đọc được dữ liệu mới nhất mà người trước vừa ghi.
 */
const OPTIONS = { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted, timeout: 10_000 };

type Work<T> = (tx: Prisma.TransactionClient) => Promise<T>;

export async function withRoomLock<T>(roomId: number, work: Work<T>): Promise<T> {
  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM rooms WHERE id = ${roomId} FOR UPDATE`;
    return work(tx);
  }, OPTIONS);
}

export async function withBookingLock<T>(bookingId: number, work: Work<T>): Promise<T> {
  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM bookings WHERE id = ${bookingId} FOR UPDATE`;
    return work(tx);
  }, OPTIONS);
}

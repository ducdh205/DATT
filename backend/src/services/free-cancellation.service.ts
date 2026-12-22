import type { BookingStatus, CancellationPolicy } from '@prisma/client';
import { prisma } from '../config/prisma';
import { isFreeCancellation } from '../utils/cancellation';
import { HOST_STATUS_SELECT, isPublicHomestay } from '../utils/visibility';

type HomestayPolicy = { id: number; cancellationPolicy: CancellationPolicy };

/**
 * Khách hủy đơn lúc này có được hủy ngay không, hay phải chờ chủ nhà đồng ý?
 * Homestay bị admin ẩn hoặc chủ nhà bị khóa thì luôn được hủy ngay: có thể không còn ai trả lời yêu cầu.
 */
export async function canCancelFreely(status: BookingStatus, homestay: HomestayPolicy, checkIn: string, now: Date) {
  if (status === 'pending' || isFreeCancellation(homestay.cancellationPolicy, checkIn, now)) return true;
  const current = await prisma.homestay.findUniqueOrThrow({ where: { id: homestay.id }, include: HOST_STATUS_SELECT });
  return !isPublicHomestay(current);
}

import type { BookingStatus } from '@prisma/client';
import { HttpError, notFound } from './http-error';

/** Tên trạng thái đơn để ghi trong câu báo lỗi. */
const STATUS_NAMES: Record<BookingStatus, string> = {
  pending: 'chờ xác nhận',
  confirmed: 'đã xác nhận',
  checked_in: 'khách đang ở',
  cancelled: 'đã hủy',
  completed: 'đã hoàn thành',
  rejected: 'bị từ chối',
};

export const bookingNotFound = () => notFound('Không tìm thấy đơn đặt phòng');

export const invalidStatus = (status: BookingStatus) =>
  new HttpError(409, 'INVALID_STATUS', `Không thể thực hiện vì đơn đang ở trạng thái "${STATUS_NAMES[status]}"`);

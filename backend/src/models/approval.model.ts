/** Dữ liệu kèm theo yêu cầu hủy trễ (`late_cancellation`). */
export type LateCancellationPayload = { bookingId: number; reason?: string };

/** Ngày, số khách và giá mới mà khách muốn đổi sang. Ngày là chuỗi YYYY-MM-DD. */
export type DateChange = { checkIn: string; checkOut: string; numGuests: number; totalPrice: number };

/** Dữ liệu kèm theo yêu cầu đổi ngày (`date_change`). Không có `note` nghĩa là giữ ghi chú cũ. */
export type DateChangePayload = DateChange & { bookingId: number; note?: string | null };

export function toDateChange({ checkIn, checkOut, numGuests, totalPrice }: DateChangePayload): DateChange {
  return { checkIn, checkOut, numGuests, totalPrice };
}

import { serializeWithGuest } from '../models/booking.model';
import type { AuthUser } from '../models/user.model';
import { dateOnly, todayVN } from '../utils/dates';
import { HttpError } from '../utils/http-error';
import { assertValidStay, calcTotalPrice } from '../utils/pricing';
import type { PhoneBookingInput } from '../validators/booking.validator';
import { assertCapacity, saveNewBooking } from './booking.service';
import { findManagedRoom } from './room.service';

/**
 * Chủ nhà nhập đơn cho khách gọi điện hoặc nhắn tin đặt phòng. Khách không có tài khoản nên guestId để trống,
 * tên và số điện thoại ghi thẳng vào đơn. Đơn được xác nhận luôn, sau đó nhận phòng, trả phòng, hủy như đơn thường.
 */
export async function createPhoneBooking(user: AuthUser, input: PhoneBookingInput) {
  const room = await findManagedRoom(user, input.roomId);
  if (room.status !== 'active') throw new HttpError(409, 'ROOM_UNAVAILABLE', 'Phòng đang tạm ngưng, mở lại phòng trước khi thêm đơn');
  assertValidStay(input.checkIn, input.checkOut, todayVN());
  assertCapacity(input.numGuests, room.capacity);

  const booking = await saveNewBooking({
    roomId: room.id,
    guestId: null,
    guestName: input.guestName,
    guestPhone: input.guestPhone || null,
    checkIn: dateOnly(input.checkIn),
    checkOut: dateOnly(input.checkOut),
    numGuests: input.numGuests,
    totalPrice: input.totalPrice ?? calcTotalPrice(room, input.checkIn, input.checkOut).total,
    note: input.note || undefined,
    status: 'confirmed',
  });
  return serializeWithGuest({ ...booking, guest: null });
}

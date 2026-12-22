import { HttpError } from './http-error';

/** Giờ nhận, trả phòng hợp lý. So bằng chuỗi được vì giờ luôn viết đủ hai chữ số: '08:00' < '14:30'. */
const CHECK_IN_FROM = '08:00';
const CHECK_IN_TO = '22:00';
const CHECK_OUT_FROM = '06:00';
const CHECK_OUT_TO = '18:00';

const wrongTimes = (message: string) => new HttpError(400, 'INVALID_STAY_TIMES', message);

export function assertSensibleStayTimes(checkInTime: string, checkOutTime: string): void {
  if (checkInTime < CHECK_IN_FROM || checkInTime > CHECK_IN_TO) {
    throw wrongTimes(`Giờ nhận phòng phải trong khoảng ${CHECK_IN_FROM} đến ${CHECK_IN_TO}`);
  }
  if (checkOutTime < CHECK_OUT_FROM || checkOutTime > CHECK_OUT_TO) {
    throw wrongTimes(`Giờ trả phòng phải trong khoảng ${CHECK_OUT_FROM} đến ${CHECK_OUT_TO}`);
  }
  // Khách cũ trả phòng và khách mới nhận phòng có thể rơi vào cùng một ngày.
  if (checkOutTime > checkInTime) throw wrongTimes('Giờ trả phòng phải trước giờ nhận phòng, để khách sau có phòng trống');
}

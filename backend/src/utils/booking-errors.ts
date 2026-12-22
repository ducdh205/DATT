import { HttpError, notFound } from './http-error';

export const bookingNotFound = () => notFound('Không tìm thấy đơn đặt phòng');

export const invalidStatus = (status: string) =>
  new HttpError(409, 'INVALID_STATUS', `Không thể thực hiện với đơn ở trạng thái ${status}`);

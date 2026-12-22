/** Lỗi có mã HTTP. Service chỉ cần throw, errorHandler sẽ trả về { error: { code, message } }. */
export class HttpError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = 'HttpError';
  }
}

export const notFound = (message = 'Không tìm thấy') => new HttpError(404, 'NOT_FOUND', message);
export const forbidden = (message = 'Không có quyền thực hiện thao tác này') =>
  new HttpError(403, 'FORBIDDEN', message);

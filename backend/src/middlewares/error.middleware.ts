import { Prisma } from '@prisma/client';
import type { ErrorRequestHandler, RequestHandler } from 'express';
import { HttpError } from '../utils/http-error';

export const notFoundHandler: RequestHandler = (req, res) => {
  res.status(404).json({ error: { code: 'NOT_FOUND', message: `Route ${req.method} ${req.path} not found` } });
};

/** Đổi các lỗi quen thuộc của thư viện sang HttpError. Trả về null nếu là lỗi lạ. */
function toHttpError(err: unknown): HttpError | null {
  if (err instanceof HttpError) return err;
  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    if (err.code === 'P2003') return new HttpError(409, 'CONFLICT', 'Dữ liệu đang được tham chiếu, không thể thực hiện');
    if (err.code === 'P2025') return new HttpError(404, 'NOT_FOUND', 'Không tìm thấy');
  }
  if (err instanceof SyntaxError && 'body' in err) {
    return new HttpError(400, 'INVALID_JSON', 'Body không phải JSON hợp lệ');
  }
  return null;
}

/** Nơi duy nhất trả lỗi cho client. Lỗi lạ thì ghi log và chỉ báo chung chung, không để lộ chi tiết. */
export const errorHandler: ErrorRequestHandler = (err, _req, res, _next) => {
  const known = toHttpError(err);
  if (known) {
    res.status(known.status).json({ error: { code: known.code, message: known.message } });
    return;
  }
  console.error(err);
  res.status(500).json({ error: { code: 'INTERNAL_ERROR', message: 'Lỗi hệ thống' } });
};

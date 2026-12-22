import type { Request, RequestHandler, Response } from 'express';

// Express 4 không tự bắt lỗi của hàm async. Hai hàm bọc dưới đây chuyển lỗi sang errorHandler.

/** Bọc hàm xử lý cuối cùng của một route (hàm này tự trả lời client). */
export function asyncHandler(handler: (req: Request, res: Response) => Promise<unknown>): RequestHandler {
  return (req, res, next) => {
    handler(req, res).catch(next);
  };
}

/** Bọc một bước kiểm tra: không có lỗi thì đi tiếp sang bước sau. */
export function asyncMiddleware(check: (req: Request) => Promise<void>): RequestHandler {
  return (req, _res, next) => {
    check(req).then(() => next(), next);
  };
}

/** Lấy id trên đường dẫn, ví dụ /rooms/12 → 12. */
export function getId(req: Request): number {
  return Number(req.params.id);
}

/** Lấy query. validate() ở route đã kiểm tra và đổi kiểu, ở đây chỉ báo cho TypeScript biết kiểu đó. */
export function getQuery<T>(req: Request): T {
  return req.query as unknown as T;
}

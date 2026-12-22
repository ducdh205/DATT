import type { NextFunction, Request, RequestHandler, Response } from 'express';

/** Express 4 không tự bắt lỗi của hàm async. Hàm bọc này chuyển lỗi sang errorHandler. */
export function asyncHandler(handler: (req: Request, res: Response) => Promise<unknown>): RequestHandler {
  return (req: Request, res: Response, next: NextFunction) => {
    handler(req, res).catch(next);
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

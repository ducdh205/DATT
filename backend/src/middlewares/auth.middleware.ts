import crypto from 'crypto';
import type { Role } from '@prisma/client';
import type { RequestHandler } from 'express';
import { config } from '../config';
import { prisma } from '../config/prisma';
import type { AuthUser } from '../models/user.model';
import { accountLocked } from '../utils/account';
import { forbidden, HttpError } from '../utils/http-error';
import { verifyToken } from '../utils/jwt';
import { asyncMiddleware } from '../utils/request';

// Khai báo thêm req.user cho TypeScript.
declare global {
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}

const unauthorized = (message = 'Cần đăng nhập') => new HttpError(401, 'UNAUTHORIZED', message);

/** Lấy token từ header "Authorization: Bearer <token>". */
function readToken(header: string | undefined): string | null {
  if (!header) return null;
  const [scheme, token] = header.split(' ');
  return scheme.toLowerCase() === 'bearer' && token ? token : null;
}

function readUserId(token: string): number {
  try {
    return verifyToken(token);
  } catch {
    throw unauthorized('Token không hợp lệ hoặc đã hết hạn');
  }
}

/** Token đúng vẫn phải đọc lại tài khoản: có thể nó vừa bị xóa, bị khóa hoặc đổi vai trò. */
async function loadUser(token: string): Promise<AuthUser> {
  const user = await prisma.user.findUnique({
    where: { id: readUserId(token) },
    select: { id: true, role: true, status: true, lockedReason: true },
  });
  if (!user) throw unauthorized('Tài khoản không còn tồn tại');
  if (user.status === 'locked') throw accountLocked(user.lockedReason);
  return { id: user.id, role: user.role };
}

/** Bắt buộc đăng nhập. */
export const requireAuth = asyncMiddleware(async (req) => {
  const token = readToken(req.headers.authorization);
  if (!token) throw unauthorized();
  req.user = await loadUser(token);
});

/** Không đăng nhập vẫn vào được, nhưng nếu gửi token sai thì báo lỗi. */
export const optionalAuth = asyncMiddleware(async (req) => {
  if (!req.headers.authorization) return;
  const token = readToken(req.headers.authorization);
  if (!token) throw unauthorized('Token không hợp lệ');
  req.user = await loadUser(token);
});

export function requireRole(...roles: Role[]): RequestHandler {
  return (req, _res, next) => {
    if (!req.user) return next(unauthorized());
    if (!roles.includes(req.user.role)) return next(forbidden());
    next();
  };
}

/** Hai bộ kiểm tra dùng nhiều nhất. Trong route viết: router.get('/', ...hostOrAdmin, ...). */
export const guestOnly = [requireAuth, requireRole('guest')];
export const hostOrAdmin = [requireAuth, requireRole('host', 'admin')];

/** Chỉ cho ai-service gọi, dựa vào header X-Service-Key. */
export const requireServiceKey: RequestHandler = (req, _res, next) => {
  const given = Buffer.from(String(req.headers['x-service-key'] ?? ''));
  const expected = Buffer.from(config.serviceKey);
  // timingSafeEqual luôn so hết chuỗi, nên kẻ xấu không đo thời gian để đoán dần từng ký tự được.
  const isValid = given.length === expected.length && crypto.timingSafeEqual(given, expected);
  if (!isValid) return next(unauthorized('Sai service key'));
  next();
};

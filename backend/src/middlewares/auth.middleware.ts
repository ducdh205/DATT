import crypto from 'crypto';
import type { RequestHandler } from 'express';
import type { Role } from '@prisma/client';
import { config } from '../config';
import { prisma } from '../config/prisma';
import type { AuthUser } from '../models/user.model';
import { accountLocked } from '../utils/account';
import { forbidden, HttpError } from '../utils/http-error';
import { verifyToken } from '../utils/jwt';

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}

const unauthorized = (message = 'Cần đăng nhập') => new HttpError(401, 'UNAUTHORIZED', message);

function bearer(header: string | undefined): string | null {
  if (!header) return null;
  const [scheme, token] = header.split(' ');
  return scheme?.toLowerCase() === 'bearer' && token ? token : null;
}

/** Verify the JWT and re-read the user, so a deleted user or changed role takes effect immediately. */
async function resolveUser(token: string): Promise<AuthUser> {
  let id: number;
  try {
    id = verifyToken(token);
  } catch {
    throw unauthorized('Token không hợp lệ hoặc đã hết hạn');
  }
  const user = await prisma.user.findUnique({ where: { id }, select: { id: true, role: true, status: true, lockedReason: true } });
  if (!user) throw unauthorized('Tài khoản không còn tồn tại');
  if (user.status === 'locked') throw accountLocked(user.lockedReason);
  return { id: user.id, role: user.role };
}

export const requireAuth: RequestHandler = async (req, _res, next) => {
  try {
    const token = bearer(req.headers.authorization);
    if (!token) throw unauthorized();
    req.user = await resolveUser(token);
    next();
  } catch (e) {
    next(e);
  }
};

/** Anonymous when no Authorization header; a present-but-invalid token is still rejected. */
export const optionalAuth: RequestHandler = async (req, _res, next) => {
  try {
    const token = bearer(req.headers.authorization);
    if (token) req.user = await resolveUser(token);
    else if (req.headers.authorization) throw unauthorized('Token không hợp lệ');
    next();
  } catch (e) {
    next(e);
  }
};

export function requireRole(...roles: Role[]): RequestHandler {
  return (req, _res, next) => {
    if (!req.user) return next(unauthorized());
    if (!roles.includes(req.user.role)) return next(forbidden());
    next();
  };
}

/** Route guards shared by the routers: spread them before the handler (`...hostOrAdmin`). */
export const guestOnly = [requireAuth, requireRole('guest')];
export const hostOrAdmin = [requireAuth, requireRole('host', 'admin')];

export const requireServiceKey: RequestHandler = (req, _res, next) => {
  const given = Buffer.from(String(req.headers['x-service-key'] ?? ''));
  const expected = Buffer.from(config.serviceKey);
  const ok = given.length === expected.length && crypto.timingSafeEqual(given, expected);
  next(ok ? undefined : unauthorized('Sai service key'));
};

import crypto from 'crypto';
import type { RequestHandler } from 'express';
import jwt from 'jsonwebtoken';
import type { Role } from '@prisma/client';
import { config } from '../config';
import { HttpError } from '../lib/http-error';
import { prisma } from '../lib/prisma';

export type AuthUser = { id: number; role: Role };

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}

const unauthorized = (message = 'Cần đăng nhập') => new HttpError(401, 'UNAUTHORIZED', message);

export function signToken(user: AuthUser): string {
  return jwt.sign({ sub: user.id, role: user.role }, config.jwtSecret, {
    algorithm: 'HS256',
    expiresIn: config.jwtExpiresIn,
  });
}

function bearer(header: string | undefined): string | null {
  if (!header) return null;
  const [scheme, token] = header.split(' ');
  return scheme?.toLowerCase() === 'bearer' && token ? token : null;
}

/** Verify the JWT and re-read the user, so a deleted user or changed role takes effect immediately. */
async function resolveUser(token: string): Promise<AuthUser> {
  let payload: jwt.JwtPayload;
  try {
    payload = jwt.verify(token, config.jwtSecret, { algorithms: ['HS256'] }) as jwt.JwtPayload;
  } catch {
    throw unauthorized('Token không hợp lệ hoặc đã hết hạn');
  }
  const id = Number(payload.sub);
  if (!Number.isInteger(id)) throw unauthorized('Token không hợp lệ');
  const user = await prisma.user.findUnique({ where: { id }, select: { id: true, role: true } });
  if (!user) throw unauthorized('Tài khoản không còn tồn tại');
  return user;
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
    if (!roles.includes(req.user.role)) return next(new HttpError(403, 'FORBIDDEN', 'Không có quyền thực hiện thao tác này'));
    next();
  };
}

export const requireServiceKey: RequestHandler = (req, _res, next) => {
  const given = Buffer.from(String(req.headers['x-service-key'] ?? ''));
  const expected = Buffer.from(config.serviceKey);
  const ok = given.length === expected.length && crypto.timingSafeEqual(given, expected);
  next(ok ? undefined : unauthorized('Sai service key'));
};

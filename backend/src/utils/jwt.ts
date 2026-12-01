import jwt from 'jsonwebtoken';
import { config } from '../config';
import type { AuthUser } from '../models/user.model';

/** HS256, 7 days, payload { sub: userId, role }. */
export function signToken(user: AuthUser): string {
  return jwt.sign({ sub: user.id, role: user.role }, config.jwtSecret, {
    algorithm: 'HS256',
    expiresIn: config.jwtExpiresIn,
  });
}

/** Returns the user id from a valid token; throws on bad signature / expiry / malformed payload. */
export function verifyToken(token: string): number {
  const payload = jwt.verify(token, config.jwtSecret, { algorithms: ['HS256'] }) as jwt.JwtPayload;
  const id = Number(payload.sub);
  if (!Number.isInteger(id)) throw new Error('invalid sub');
  return id;
}

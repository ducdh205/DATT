import jwt from 'jsonwebtoken';
import { config } from '../config';
import type { AuthUser } from '../models/user.model';

/** Tạo token đăng nhập, hạn 7 ngày. `sub` (subject) là tên chuẩn của JWT cho id người dùng. */
export function signToken(user: AuthUser): string {
  return jwt.sign({ sub: user.id, role: user.role }, config.jwtSecret, {
    algorithm: 'HS256',
    expiresIn: config.jwtExpiresIn,
  });
}

/** Kiểm tra token và trả về id người dùng. Token sai chữ ký hoặc hết hạn thì ném lỗi. */
export function verifyToken(token: string): number {
  const payload = jwt.verify(token, config.jwtSecret, { algorithms: ['HS256'] }) as jwt.JwtPayload;
  const id = Number(payload.sub);
  if (!Number.isInteger(id)) throw new Error('invalid sub');
  return id;
}

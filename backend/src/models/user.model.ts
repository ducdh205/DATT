import type { Role, User } from '@prisma/client';

/** Thông tin người dùng được phép trả cho client: mọi thứ trừ mật khẩu đã mã hóa. */
export type PublicUser = Omit<User, 'passwordHash'>;

/** Người đang đăng nhập, nằm trong req.user. */
export type AuthUser = { id: number; role: Role };

export function toPublicUser(user: User): PublicUser {
  const { passwordHash: _passwordHash, ...rest } = user;
  return rest;
}

import type { Prisma } from '@prisma/client';
import type { AuthUser } from '../models/user.model';
import { forbidden } from './http-error';

/** Admin quản lý mọi homestay, chủ nhà chỉ quản lý homestay của mình. */
export function canManage(user: AuthUser | undefined, homestay: { hostId: number }): boolean {
  if (!user) return false;
  if (user.role === 'admin') return true;
  return user.role === 'host' && user.id === homestay.hostId;
}

export function assertCanManage(user: AuthUser | undefined, homestay: { hostId: number }): void {
  if (!canManage(user, homestay)) throw forbidden();
}

/** Cùng quy tắc như trên nhưng ở dạng điều kiện lọc của Prisma ({} nghĩa là không lọc). */
export function managedHomestaysWhere(user: AuthUser): Prisma.HomestayWhereInput {
  return user.role === 'admin' ? {} : { hostId: user.id };
}

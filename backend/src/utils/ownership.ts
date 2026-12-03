import type { Prisma } from '@prisma/client';
import type { AuthUser } from '../models/user.model';
import { forbidden } from './http-error';

/** Host owning the homestay, or admin. Everyone else → 403. */
export function canManage(user: AuthUser | undefined, homestay: { hostId: number }): boolean {
  return !!user && (user.role === 'admin' || (user.role === 'host' && user.id === homestay.hostId));
}

/** Homestays a user manages: every homestay for an admin, their own for a host. */
export function managedHomestaysWhere(user: AuthUser): Prisma.HomestayWhereInput {
  return user.role === 'admin' ? {} : { hostId: user.id };
}

export function assertCanManage(user: AuthUser | undefined, homestay: { hostId: number }): void {
  if (!canManage(user, homestay)) throw forbidden();
}

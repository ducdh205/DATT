import type { AuthUser } from '../models/user.model';
import { forbidden } from './http-error';

/** Host owning the homestay, or admin. Everyone else → 403. */
export function canManage(user: AuthUser | undefined, homestay: { hostId: number }): boolean {
  return !!user && (user.role === 'admin' || (user.role === 'host' && user.id === homestay.hostId));
}

export function assertCanManage(user: AuthUser | undefined, homestay: { hostId: number }): void {
  if (!canManage(user, homestay)) throw forbidden();
}

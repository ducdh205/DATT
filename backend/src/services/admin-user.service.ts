import type { Prisma } from '@prisma/client';
import { prisma } from '../config/prisma';
import { toPublicUser, type AuthUser } from '../models/user.model';
import { forbidden, notFound } from '../utils/http-error';
import { pageArgs, pageMeta } from '../utils/pagination';
import type { ListUsersQuery } from '../validators/admin.validator';
import type { Notifier } from './notifier.service';

export async function listUsers(q: ListUsersQuery) {
  const where: Prisma.UserWhereInput = {
    ...(q.role ? { role: q.role } : {}),
    ...(q.status ? { status: q.status } : {}),
    ...(q.q ? { OR: [{ name: { contains: q.q } }, { email: { contains: q.q } }, { phone: { contains: q.q } }] } : {}),
  };
  const [rows, total] = await Promise.all([
    prisma.user.findMany({ where, orderBy: { id: 'desc' }, ...pageArgs(q) }),
    prisma.user.count({ where }),
  ]);
  return { data: rows.map(toPublicUser), meta: pageMeta(q, total) };
}

/** Re-index a host's homestays so the assistant drops (or restores) them. */
async function syncHostHomestays(userId: number, notifier: Notifier) {
  const hs = await prisma.homestay.findMany({ where: { hostId: userId }, select: { id: true }, orderBy: { id: 'asc' } });
  for (const h of hs) notifier.syncHomestay(h.id);
}

async function findTarget(id: number) {
  const user = await prisma.user.findUnique({ where: { id } });
  if (!user) throw notFound('Không tìm thấy người dùng');
  return user;
}

/** Locking again just replaces the reason. Admins (including oneself) cannot be locked. */
export async function lockUser(admin: AuthUser, id: number, reason: string, notifier: Notifier) {
  const target = await findTarget(id);
  if (target.role === 'admin' || target.id === admin.id) throw forbidden('Không thể khóa tài khoản admin');
  const user = await prisma.user.update({ where: { id }, data: { status: 'locked', lockedReason: reason, lockedAt: new Date() } });
  if (user.role === 'host') await syncHostHomestays(id, notifier);
  return toPublicUser(user);
}

export async function unlockUser(id: number, notifier: Notifier) {
  await findTarget(id);
  const user = await prisma.user.update({ where: { id }, data: { status: 'active', lockedReason: null, lockedAt: null } });
  if (user.role === 'host') await syncHostHomestays(id, notifier);
  return toPublicUser(user);
}

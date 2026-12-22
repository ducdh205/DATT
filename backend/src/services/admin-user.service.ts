import type { Prisma } from '@prisma/client';
import { prisma } from '../config/prisma';
import { toPublicUser, type AuthUser } from '../models/user.model';
import { forbidden, notFound } from '../utils/http-error';
import { pageArgs, pageMeta } from '../utils/pagination';
import type { ListUsersQuery } from '../validators/admin.validator';
import { syncHomestay } from './notifier.service';

export async function listUsers(query: ListUsersQuery) {
  // Điều kiện nào là undefined thì Prisma bỏ qua, tức là không lọc theo điều kiện đó.
  const where: Prisma.UserWhereInput = { role: query.role, status: query.status };
  if (query.q) {
    where.OR = [{ name: { contains: query.q } }, { email: { contains: query.q } }, { phone: { contains: query.q } }];
  }

  const [users, total] = await Promise.all([
    prisma.user.findMany({ where, orderBy: { id: 'desc' }, ...pageArgs(query) }),
    prisma.user.count({ where }),
  ]);
  return { data: users.map(toPublicUser), meta: pageMeta(query, total) };
}

/** Khóa hay mở khóa chủ nhà thì homestay của họ bị ẩn hay hiện lại, nên trợ lý AI cũng phải cập nhật. */
async function syncHostHomestays(hostId: number) {
  const homestays = await prisma.homestay.findMany({ where: { hostId }, select: { id: true }, orderBy: { id: 'asc' } });
  for (const homestay of homestays) syncHomestay(homestay.id);
}

async function findUser(id: number) {
  const user = await prisma.user.findUnique({ where: { id } });
  if (!user) throw notFound('Không tìm thấy người dùng');
  return user;
}

/** Khóa lại một tài khoản đang bị khóa chỉ là đổi lý do. Không ai khóa được admin. */
export async function lockUser(admin: AuthUser, id: number, reason: string) {
  const target = await findUser(id);
  if (target.role === 'admin' || target.id === admin.id) throw forbidden('Không thể khóa tài khoản admin');

  const user = await prisma.user.update({
    where: { id },
    data: { status: 'locked', lockedReason: reason, lockedAt: new Date() },
  });
  if (user.role === 'host') await syncHostHomestays(id);
  return toPublicUser(user);
}

export async function unlockUser(id: number) {
  await findUser(id);
  const user = await prisma.user.update({
    where: { id },
    data: { status: 'active', lockedReason: null, lockedAt: null },
  });
  if (user.role === 'host') await syncHostHomestays(id);
  return toPublicUser(user);
}

import type { Prisma } from '@prisma/client';
import { prisma } from '../../lib/prisma';
import { HttpError, notFound } from '../../lib/http-error';
import { assertCanManage, canManage } from '../../lib/ownership';
import { pageArgs, pageMeta } from '../../lib/pagination';
import type { Notifier } from '../../lib/notifier';
import type { AuthUser } from '../../middleware/auth';
import { activeFutureBookingsWhere, roomInclude, serializeRoom } from '../rooms/rooms.service';
import type { CreateHomestayInput, ListHomestaysQuery, UpdateHomestayInput } from './homestays.schemas';

export async function listHomestays(q: ListHomestaysQuery) {
  const where: Prisma.HomestayWhereInput = {
    status: 'published',
    ...(q.province ? { province: q.province } : {}),
    ...(q.q ? { OR: [{ name: { contains: q.q } }, { description: { contains: q.q } }] } : {}),
  };
  const [items, total] = await Promise.all([
    prisma.homestay.findMany({ where, orderBy: { id: 'asc' }, ...pageArgs(q) }),
    prisma.homestay.count({ where }),
  ]);
  return { data: items, meta: pageMeta(q, total) };
}

/** Public sees only published homestays; the owner and admins also see hidden/pending ones. */
export async function getHomestay(id: number, user?: AuthUser) {
  const h = await prisma.homestay.findUnique({
    where: { id },
    include: { rooms: { where: { deletedAt: null }, include: roomInclude, orderBy: { id: 'asc' } } },
  });
  if (!h || (h.status !== 'published' && !canManage(user, h))) throw notFound('Không tìm thấy homestay');
  return { ...h, rooms: h.rooms.map(serializeRoom) };
}

async function findHomestay(id: number) {
  const h = await prisma.homestay.findUnique({ where: { id } });
  if (!h) throw notFound('Không tìm thấy homestay');
  return h;
}

export async function createHomestay(user: AuthUser, input: CreateHomestayInput, notifier: Notifier) {
  const h = await prisma.homestay.create({ data: { ...input, hostId: user.id } });
  notifier.syncHomestay(h.id);
  return h;
}

export async function updateHomestay(user: AuthUser, id: number, input: UpdateHomestayInput, notifier: Notifier) {
  assertCanManage(user, await findHomestay(id));
  const h = await prisma.homestay.update({ where: { id }, data: input });
  notifier.syncHomestay(id);
  return h;
}

/**
 * Soft delete: hide the homestay and soft-delete its rooms. Booking history is kept
 * (rooms/bookings use onDelete: Restrict). Refused while guests still have upcoming stays.
 */
export async function deleteHomestay(user: AuthUser, id: number, notifier: Notifier) {
  assertCanManage(user, await findHomestay(id));
  const blocking = await prisma.booking.count({ where: { room: { homestayId: id }, ...activeFutureBookingsWhere() } });
  if (blocking > 0) {
    throw new HttpError(409, 'HOMESTAY_HAS_FUTURE_BOOKINGS', `Homestay còn ${blocking} đơn đặt sắp tới, không thể xóa`);
  }
  await prisma.$transaction([
    prisma.room.updateMany({ where: { homestayId: id, deletedAt: null }, data: { deletedAt: new Date() } }),
    prisma.homestay.update({ where: { id }, data: { status: 'hidden' } }),
  ]);
  notifier.syncHomestay(id);
  return { id, deleted: true };
}

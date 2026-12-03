import type { Prisma } from '@prisma/client';
import { prisma } from '../config/prisma';
import { homestayDetailInclude, serializeHomestayDetail } from '../models/homestay.model';
import type { AuthUser } from '../models/user.model';
import { HttpError, notFound } from '../utils/http-error';
import { assertCanManage, canManage } from '../utils/ownership';
import { pageArgs, pageMeta } from '../utils/pagination';
import type { Notifier } from './notifier.service';
import { activeFutureBookingsWhere } from './room.service';
import type { CreateHomestayInput, ListHomestaysQuery, UpdateHomestayInput } from '../validators/homestay.validator';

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

/** A host's own homestays in every status, with rooms (admins: all homestays) — the host management page. */
export async function listForHost(user: AuthUser) {
  const items = await prisma.homestay.findMany({
    where: user.role === 'admin' ? {} : { hostId: user.id },
    include: homestayDetailInclude,
    orderBy: { id: 'asc' },
  });
  return items.map(serializeHomestayDetail);
}

/** Public sees only published homestays; the owner and admins also see hidden/pending ones. */
export async function getHomestay(id: number, user?: AuthUser) {
  const h = await prisma.homestay.findUnique({ where: { id }, include: homestayDetailInclude });
  if (!h || (h.status !== 'published' && !canManage(user, h))) throw notFound('Không tìm thấy homestay');
  return serializeHomestayDetail(h);
}

async function findHomestay(id: number) {
  const h = await prisma.homestay.findUnique({ where: { id } });
  if (!h) throw notFound('Không tìm thấy homestay');
  return h;
}

/**
 * A new homestay starts in pending_review with a homestay_publish request for an admin; it is published
 * (and indexed for the assistant) only when that request is approved — see approval.service.
 */
export async function createHomestay(user: AuthUser, input: CreateHomestayInput, _notifier: Notifier) {
  return prisma.$transaction(async (tx) => {
    const h = await tx.homestay.create({ data: { ...input, hostId: user.id, status: 'pending_review' } });
    await tx.approvalRequest.create({
      data: { type: 'homestay_publish', homestayId: h.id, requestedBy: user.id, payload: { homestayId: h.id, name: h.name } },
    });
    return h;
  });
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

import type { Prisma } from '@prisma/client';
import { prisma } from '../config/prisma';
import { BLOCKING_STATUSES } from '../models/booking.model';
import { homestayDetailInclude, serializeHomestayDetail } from '../models/homestay.model';
import type { AuthUser } from '../models/user.model';
import { notFound } from '../utils/http-error';
import { assertNoFutureBookings } from '../utils/overlap';
import { assertCanManage, canManage, managedHomestaysWhere } from '../utils/ownership';
import { pageArgs, pageMeta } from '../utils/pagination';
import { HOST_STATUS_SELECT, isPublicHomestay, PUBLIC_HOMESTAY_WHERE } from '../utils/visibility';
import type { Notifier } from './notifier.service';
import type { CreateHomestayInput, ListHomestaysQuery, UpdateHomestayInput } from '../validators/homestay.validator';
import { NO_RATING, homestayRating, homestayRatings } from './rating.service';

export async function listHomestays(q: ListHomestaysQuery) {
  const where: Prisma.HomestayWhereInput = {
    ...PUBLIC_HOMESTAY_WHERE,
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
    where: managedHomestaysWhere(user),
    include: homestayDetailInclude,
    orderBy: { id: 'asc' },
  });
  return items.map(serializeHomestayDetail);
}

/** Public sees only published homestays; the owner and admins also see hidden/pending ones. */
export async function getHomestay(id: number, user?: AuthUser) {
  const found = await prisma.homestay.findUnique({ where: { id }, include: { ...homestayDetailInclude, ...HOST_STATUS_SELECT } });
  if (!found || !(await isVisible(found, user))) throw notFound('Không tìm thấy homestay');
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { host, ...h } = found;
  return { ...serializeHomestayDetail(h), ...(await homestayRating(h.id)) };
}

/**
 * Public homestays, plus the owner/admins, plus a guest with a still-active booking there (an admin hide or a
 * host lock keeps existing bookings, and the guest must still find the address and check-in time).
 */
async function isVisible(h: Parameters<typeof isPublicHomestay>[0] & { id: number; hostId: number }, user?: AuthUser) {
  if (isPublicHomestay(h) || canManage(user, h)) return true;
  if (user?.role !== 'guest') return false;
  const active = await prisma.booking.count({
    where: { guestId: user.id, status: { in: [...BLOCKING_STATUSES] }, room: { homestayId: h.id } },
  });
  return active > 0;
}

/** The homestay if this visitor may see it (published, or they own/admin it); 404 otherwise. */
export async function findVisibleHomestay(id: number, user?: AuthUser) {
  const found = await prisma.homestay.findUnique({ where: { id }, include: HOST_STATUS_SELECT });
  if (!found || !(await isVisible(found, user))) throw notFound('Không tìm thấy homestay');
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { host, ...h } = found;
  return h;
}

const SIMILAR_MAX = 8;

/**
 * Other published homestays in the same province that have an open room, for "Mọi người cũng xem":
 * cheapest open room's price and first photo, homestay-wide rating; rated first, then by id; at most 8.
 */
export async function similarHomestays(id: number, user?: AuthUser) {
  const base = await findVisibleHomestay(id, user);
  const candidates = await prisma.homestay.findMany({
    where: { ...PUBLIC_HOMESTAY_WHERE, province: base.province, id: { not: id }, rooms: { some: { status: 'active' } } },
    select: {
      id: true,
      name: true,
      province: true,
      district: true,
      rooms: {
        where: { status: 'active' },
        orderBy: [{ pricePerNight: 'asc' }, { id: 'asc' }],
        take: 1,
        select: { pricePerNight: true, images: { orderBy: { sortOrder: 'asc' }, take: 1, select: { url: true } } },
      },
    },
  });
  const ratings = await homestayRatings(candidates.map((h) => h.id));
  return candidates
    .map(({ rooms: [cheapest], ...h }) => ({
      ...h,
      district: h.district ?? null,
      coverImage: cheapest.images[0]?.url ?? null,
      minPrice: cheapest.pricePerNight,
      ...(ratings.get(h.id) ?? NO_RATING),
    }))
    .sort((a, b) => (b.rating ?? -1) - (a.rating ?? -1) || a.id - b.id)
    .slice(0, SIMILAR_MAX);
}

export async function findHomestay(id: number) {
  const h = await prisma.homestay.findUnique({ where: { id } });
  if (!h) throw notFound('Không tìm thấy homestay');
  return h;
}

/**
 * A new homestay starts in pending_review with a homestay_publish request for an admin; it is published
 * (and indexed for the assistant) only when that request is approved — see approval.service.
 */
export async function createHomestay(user: AuthUser, input: CreateHomestayInput) {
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
  await assertNoFutureBookings({ room: { homestayId: id } }, 'HOMESTAY_HAS_FUTURE_BOOKINGS', 'Homestay');
  await prisma.$transaction([
    prisma.room.updateMany({ where: { homestayId: id, deletedAt: null }, data: { deletedAt: new Date() } }),
    prisma.homestay.update({ where: { id }, data: { status: 'hidden' } }),
  ]);
  notifier.syncHomestay(id);
  return { id, deleted: true };
}

import type { Prisma } from '@prisma/client';
import { prisma } from '../config/prisma';
import { dateOnly, todayVN } from '../utils/dates';
import { HttpError, notFound } from '../utils/http-error';
import { canManage } from '../utils/ownership';
import { HOST_STATUS_SELECT, isPublicHomestay, PUBLIC_HOMESTAY_WHERE } from '../utils/visibility';
import { overlapWhere } from '../utils/overlap';
import { pageArgs, pageMeta } from '../utils/pagination';
import { assertValidStay, calcTotalPrice, hasWeekendNight } from '../utils/pricing';
import type { AuthUser } from '../models/user.model';
import type { SearchRoomsQuery } from '../validators/room.validator';
import { roomInclude, serializeRoom } from '../models/room.model';
import { NO_RATING, roomRatings } from './rating.service';

type Stay = { checkIn: string; checkOut: string };

function stayFrom(q: { checkIn?: string; checkOut?: string }): Stay | null {
  if (!q.checkIn && !q.checkOut) return null;
  if (!q.checkIn || !q.checkOut) throw new HttpError(400, 'INVALID_DATES', 'Cần cả ngày nhận và ngày trả phòng');
  assertValidStay(q.checkIn, q.checkOut, todayVN());
  return { checkIn: q.checkIn, checkOut: q.checkOut };
}

/** Nights and total price of `stay` in `room`, as the API returns them. */
function priceFor(room: { pricePerNight: number; weekendPrice: number | null }, stay: Stay) {
  const { nights, total } = calcTotalPrice(room, stay.checkIn, stay.checkOut);
  return { nights, totalPrice: total };
}

const SORTS: Record<NonNullable<SearchRoomsQuery['sort']>, Prisma.RoomOrderByWithRelationInput[]> = {
  price_asc: [{ pricePerNight: 'asc' }, { id: 'asc' }],
  price_desc: [{ pricePerNight: 'desc' }, { id: 'asc' }],
};

/** A max price is per night: a stay with a Friday/Saturday night also needs the weekend price under it. */
function weekendPriceCap(q: SearchRoomsQuery, stay: Stay | null): Prisma.RoomWhereInput[] {
  if (q.maxPrice == null || !stay || !hasWeekendNight(stay.checkIn, stay.checkOut)) return [];
  return [{ OR: [{ weekendPrice: null }, { weekendPrice: { lte: q.maxPrice } }] }];
}

const include = {
  amenities: { include: { amenity: true } },
  homestay: true,
  images: { orderBy: { sortOrder: 'asc' }, take: 1 },
} satisfies Prisma.RoomInclude;

/** One page of rooms ordered by what the whole stay costs; the total is computed, so MySQL cannot sort by it. */
async function pageByStayTotal(where: Prisma.RoomWhereInput, q: SearchRoomsQuery, stay: Stay) {
  const { skip, take } = pageArgs(q);
  const dir = q.sort === 'price_desc' ? -1 : 1;
  const prices = await prisma.room.findMany({ where, select: { id: true, pricePerNight: true, weekendPrice: true } });
  const ids = prices
    .map((r) => ({ id: r.id, total: priceFor(r, stay).totalPrice }))
    .sort((a, b) => dir * (a.total - b.total) || a.id - b.id)
    .slice(skip, skip + take)
    .map((r) => r.id);
  const rooms = await prisma.room.findMany({ where: { id: { in: ids } }, include });
  return rooms.sort((a, b) => ids.indexOf(a.id) - ids.indexOf(b.id));
}

export async function searchRooms(q: SearchRoomsQuery) {
  const stay = stayFrom(q);
  const where: Prisma.RoomWhereInput = {
    deletedAt: null,
    status: 'active',
    homestay: { ...PUBLIC_HOMESTAY_WHERE, ...(q.province ? { province: q.province } : {}) },
    ...(q.guests ? { capacity: { gte: q.guests } } : {}),
    pricePerNight: { gte: q.minPrice, lte: q.maxPrice }, // undefined bounds are ignored by Prisma
    AND: [...q.amenities.map((code) => ({ amenities: { some: { amenity: { code } } } })), ...weekendPriceCap(q, stay)],
    ...(stay ? { bookings: { none: overlapWhere(dateOnly(stay.checkIn), dateOnly(stay.checkOut)) } } : {}),
  };
  const [rooms, total] = await Promise.all([
    q.sort && stay
      ? pageByStayTotal(where, q, stay)
      : prisma.room.findMany({ where, include, orderBy: q.sort ? SORTS[q.sort] : { id: 'asc' }, ...pageArgs(q) }),
    prisma.room.count({ where }),
  ]);
  const ratings = await roomRatings(rooms.map((r) => r.id));
  const data = rooms.map((r) => ({
    id: r.id,
    name: r.name,
    roomType: r.roomType,
    capacity: r.capacity,
    pricePerNight: r.pricePerNight,
    weekendPrice: r.weekendPrice,
    amenities: r.amenities.map((a) => a.amenity.code).sort(),
    homestay: { id: r.homestay.id, name: r.homestay.name, province: r.homestay.province, district: r.homestay.district },
    coverImage: r.images[0]?.url ?? null,
    ...(ratings.get(r.id) ?? NO_RATING),
    ...(stay ? priceFor(r, stay) : {}),
  }));
  return { data, meta: pageMeta(q, total) };
}

/** Live room whose homestay is visible to `user` (published, or managed by them). */
async function visibleRoom(id: number, user?: AuthUser) {
  const room = await prisma.room.findFirst({
    where: { id, deletedAt: null },
    include: { ...roomInclude, homestay: { include: HOST_STATUS_SELECT } },
  });
  if (!room || (!isPublicHomestay(room.homestay) && !canManage(user, room.homestay))) {
    throw notFound('Không tìm thấy phòng');
  }
  return room;
}

export async function getRoom(id: number, user?: AuthUser) {
  const { homestay, ...room } = await visibleRoom(id, user);
  return {
    ...serializeRoom(room),
    homestay: {
      id: homestay.id,
      name: homestay.name,
      province: homestay.province,
      district: homestay.district,
      address: homestay.address,
      cancellationPolicy: homestay.cancellationPolicy,
      checkInTime: homestay.checkInTime,
      checkOutTime: homestay.checkOutTime,
    },
  };
}

export async function availability(id: number, checkIn: string, checkOut: string, user?: AuthUser) {
  assertValidStay(checkIn, checkOut, todayVN());
  const [room, clash] = await Promise.all([
    visibleRoom(id, user),
    prisma.booking.count({ where: { roomId: id, ...overlapWhere(dateOnly(checkIn), dateOnly(checkOut)) } }),
  ]);
  return { available: clash === 0 && room.status === 'active', ...priceFor(room, { checkIn, checkOut }) };
}

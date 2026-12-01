import type { Prisma } from '@prisma/client';
import { prisma } from '../../lib/prisma';
import { dateOnly, todayVN } from '../../lib/dates';
import { HttpError, notFound } from '../../lib/http-error';
import { canManage } from '../../lib/ownership';
import { overlapWhere } from '../../lib/overlap';
import { pageArgs, pageMeta } from '../../lib/pagination';
import { assertValidStay, calcTotalPrice } from '../../lib/pricing';
import type { AuthUser } from '../../middleware/auth';
import type { SearchRoomsQuery } from './rooms.schemas';
import { roomInclude, serializeRoom } from './rooms.service';

function stayFrom(q: { checkIn?: string; checkOut?: string }): { checkIn: string; checkOut: string } | null {
  if (!q.checkIn && !q.checkOut) return null;
  if (!q.checkIn || !q.checkOut) throw new HttpError(400, 'INVALID_DATES', 'Cần cả ngày nhận và ngày trả phòng');
  assertValidStay(q.checkIn, q.checkOut, todayVN());
  return { checkIn: q.checkIn, checkOut: q.checkOut };
}

export async function searchRooms(q: SearchRoomsQuery) {
  const stay = stayFrom(q);
  const where: Prisma.RoomWhereInput = {
    deletedAt: null,
    status: 'active',
    homestay: { status: 'published', ...(q.province ? { province: q.province } : {}) },
    ...(q.guests ? { capacity: { gte: q.guests } } : {}),
    ...(q.minPrice != null || q.maxPrice != null
      ? { pricePerNight: { ...(q.minPrice != null ? { gte: q.minPrice } : {}), ...(q.maxPrice != null ? { lte: q.maxPrice } : {}) } }
      : {}),
    AND: q.amenities.map((code) => ({ amenities: { some: { amenity: { code } } } })),
    ...(stay ? { bookings: { none: overlapWhere(dateOnly(stay.checkIn), dateOnly(stay.checkOut)) } } : {}),
  };
  const [rooms, total] = await Promise.all([
    prisma.room.findMany({
      where,
      include: { amenities: { include: { amenity: true } }, homestay: true },
      orderBy: { id: 'asc' },
      ...pageArgs(q),
    }),
    prisma.room.count({ where }),
  ]);
  const data = rooms.map((r) => ({
    id: r.id,
    name: r.name,
    roomType: r.roomType,
    capacity: r.capacity,
    pricePerNight: r.pricePerNight,
    weekendPrice: r.weekendPrice,
    amenities: r.amenities.map((a) => a.amenity.code).sort(),
    homestay: { id: r.homestay.id, name: r.homestay.name, province: r.homestay.province, district: r.homestay.district },
    ...(stay ? (({ nights, total }) => ({ nights, totalPrice: total }))(calcTotalPrice(r, stay.checkIn, stay.checkOut)) : {}),
  }));
  return { data, meta: pageMeta(q, total) };
}

/** Live room whose homestay is visible to `user` (published, or managed by them). */
async function visibleRoom(id: number, user?: AuthUser) {
  const room = await prisma.room.findFirst({
    where: { id, deletedAt: null },
    include: { ...roomInclude, homestay: true },
  });
  if (!room || (room.homestay.status !== 'published' && !canManage(user, room.homestay))) {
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
  const room = await visibleRoom(id, user);
  const clash = await prisma.booking.count({
    where: { roomId: id, ...overlapWhere(dateOnly(checkIn), dateOnly(checkOut)) },
  });
  const { nights, total } = calcTotalPrice(room, checkIn, checkOut);
  return { available: clash === 0 && room.status === 'active', nights, totalPrice: total };
}

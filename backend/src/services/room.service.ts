import type { Prisma } from '@prisma/client';
import { prisma } from '../config/prisma';
import { roomInclude, serializeRoom } from '../models/room.model';
import type { AuthUser } from '../models/user.model';
import { foldVi } from '../utils/fold-vi';
import { HttpError, notFound } from '../utils/http-error';
import { assertNoFutureBookings } from '../utils/overlap';
import { assertCanManage, managedHomestaysWhere } from '../utils/ownership';
import { findHomestay } from './homestay.service';
import type { Notifier } from './notifier.service';
import type { CreateRoomInput, UpdateRoomInput } from '../validators/room.validator';
import type { HostRoomsQuery } from '../validators/host.validator';

async function amenityIds(tx: Prisma.TransactionClient, codes: string[]): Promise<number[]> {
  const unique = [...new Set(codes)];
  const rows = await tx.amenity.findMany({ where: { code: { in: unique } } });
  if (rows.length !== unique.length) {
    const known = new Set(rows.map((r) => r.code));
    const unknown = unique.filter((c) => !known.has(c));
    throw new HttpError(400, 'UNKNOWN_AMENITY', `Tiện ích không tồn tại: ${unknown.join(', ')}`);
  }
  return rows.map((r) => r.id);
}

/** Room that is not soft-deleted, with its homestay, that `user` manages. 404 if missing, 403 if not theirs. */
export async function findManagedRoom(user: AuthUser, id: number) {
  const room = await prisma.room.findFirst({ where: { id, deletedAt: null }, include: { homestay: true } });
  if (!room) throw notFound('Không tìm thấy phòng');
  assertCanManage(user, room.homestay);
  return room;
}

export async function createRoom(user: AuthUser, homestayId: number, input: CreateRoomInput, notifier: Notifier) {
  assertCanManage(user, await findHomestay(homestayId));
  const { amenityCodes, ...data } = input;
  const room = await prisma.$transaction(async (tx) => {
    const ids = await amenityIds(tx, amenityCodes ?? []);
    return tx.room.create({
      data: { ...data, homestayId, amenities: { create: ids.map((amenityId) => ({ amenityId })) } },
      include: roomInclude,
    });
  });
  notifier.syncHomestay(homestayId);
  return serializeRoom(room);
}

export async function updateRoom(user: AuthUser, id: number, input: UpdateRoomInput, notifier: Notifier) {
  const existing = await findManagedRoom(user, id);
  const { amenityCodes, ...data } = input;
  const room = await prisma.$transaction(async (tx) => {
    if (amenityCodes) {
      const ids = await amenityIds(tx, amenityCodes);
      await tx.roomAmenity.deleteMany({ where: { roomId: id } });
      await tx.roomAmenity.createMany({ data: ids.map((amenityId) => ({ roomId: id, amenityId })) });
    }
    return tx.room.update({ where: { id }, data, include: roomInclude });
  });
  notifier.syncHomestay(existing.homestayId);
  return serializeRoom(room);
}

export async function deleteRoom(user: AuthUser, id: number, notifier: Notifier) {
  const existing = await findManagedRoom(user, id);
  await assertNoFutureBookings({ roomId: id }, 'ROOM_HAS_FUTURE_BOOKINGS', 'Phòng');
  await prisma.room.update({ where: { id }, data: { deletedAt: new Date() } });
  notifier.syncHomestay(existing.homestayId);
  return { id, deleted: true };
}

const ROOM_SORT = { name: 'name', price: 'pricePerNight', capacity: 'capacity', createdAt: 'createdAt' } as const;

/**
 * The host's live rooms with homestay and cover photo, searched by name (case/accent-insensitive, đ = d; filtered
 * in memory because MySQL collations keep đ apart from d — a host has few rooms),
 * filtered and sorted. `meta.summary` counts the rooms of the property in scope, ignoring search/status/type filters.
 */
export async function listHostRooms(user: AuthUser, q: HostRoomsQuery) {
  const base = {
    deletedAt: null,
    homestay: { ...managedHomestaysWhere(user), ...(q.homestayId ? { id: q.homestayId } : {}) },
  } satisfies Prisma.RoomWhereInput;
  const where: Prisma.RoomWhereInput = {
    ...base,
    ...(q.status ? { status: q.status } : {}),
    ...(q.roomType ? { roomType: q.roomType } : {}),
  };
  const [rows, byStatus] = await Promise.all([
    prisma.room.findMany({
      where,
      include: { ...roomInclude, homestay: { select: { id: true, name: true } } },
      orderBy: [{ [ROOM_SORT[q.sort]]: q.order }, { id: 'asc' }],
    }),
    prisma.room.groupBy({ by: ['status'], where: base, _count: { _all: true } }),
  ]);
  const needle = q.q ? foldVi(q.q) : '';
  const matches = needle ? rows.filter((r) => foldVi(r.name).includes(needle)) : rows;
  const count = (s: 'active' | 'inactive') => byStatus.find((g) => g.status === s)?._count._all ?? 0;
  return {
    data: matches.map(({ homestay, ...room }) => {
      const r = serializeRoom(room);
      return { ...r, homestay, coverImage: r.images[0]?.url ?? null };
    }),
    meta: { summary: { total: count('active') + count('inactive'), active: count('active'), inactive: count('inactive') } },
  };
}

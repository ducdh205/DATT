import type { Prisma } from '@prisma/client';
import { prisma } from '../config/prisma';
import { roomInclude, serializeRoom } from '../models/room.model';
import type { AuthUser } from '../models/user.model';
import { foldVi } from '../utils/fold-vi';
import { HttpError, notFound } from '../utils/http-error';
import { assertNoFutureBookings } from '../utils/overlap';
import { assertCanManage, managedHomestaysWhere } from '../utils/ownership';
import { findHomestay } from './homestay.service';
import { syncHomestay } from './notifier.service';
import type { CreateRoomInput, UpdateRoomInput } from '../validators/room.validator';
import type { HostRoomsQuery } from '../validators/host.validator';

/** Mã tiện ích → id. Báo lỗi nếu có mã không tồn tại. */
async function amenityIds(tx: Prisma.TransactionClient, codes: string[]): Promise<number[]> {
  const amenities = await tx.amenity.findMany({ where: { code: { in: codes } } });
  const knownCodes = amenities.map((amenity) => amenity.code);
  const unknownCodes = codes.filter((code) => !knownCodes.includes(code));
  if (unknownCodes.length > 0) {
    throw new HttpError(400, 'UNKNOWN_AMENITY', `Tiện ích không tồn tại: ${[...new Set(unknownCodes)].join(', ')}`);
  }
  return amenities.map((amenity) => amenity.id);
}

/** Phòng chưa xóa mà người dùng quản lý. Không có phòng: 404; phòng của người khác: 403. */
export async function findManagedRoom(user: AuthUser, id: number) {
  const room = await prisma.room.findFirst({ where: { id, deletedAt: null }, include: { homestay: true } });
  if (!room) throw notFound('Không tìm thấy phòng');
  assertCanManage(user, room.homestay);
  return room;
}

export async function createRoom(user: AuthUser, homestayId: number, input: CreateRoomInput) {
  assertCanManage(user, await findHomestay(homestayId));
  const { amenityCodes, ...data } = input;
  const room = await prisma.$transaction(async (tx) => {
    const ids = await amenityIds(tx, amenityCodes ?? []);
    return tx.room.create({
      data: { ...data, homestayId, amenities: { create: ids.map((amenityId) => ({ amenityId })) } },
      include: roomInclude,
    });
  });
  syncHomestay(homestayId);
  return serializeRoom(room);
}

export async function updateRoom(user: AuthUser, id: number, input: UpdateRoomInput) {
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
  syncHomestay(existing.homestayId);
  return serializeRoom(room);
}

export async function deleteRoom(user: AuthUser, id: number) {
  const existing = await findManagedRoom(user, id);
  await assertNoFutureBookings({ roomId: id }, 'ROOM_HAS_FUTURE_BOOKINGS', 'Phòng');
  await prisma.room.update({ where: { id }, data: { deletedAt: new Date() } });
  syncHomestay(existing.homestayId);
  return { id, deleted: true };
}

const ROOM_SORT = { name: 'name', price: 'pricePerNight', capacity: 'capacity', createdAt: 'createdAt' } as const;

/** Đếm phòng theo trạng thái cho các tab, không tính ô tìm kiếm hay bộ lọc. */
async function countByStatus(where: Prisma.RoomWhereInput) {
  const [active, inactive] = await Promise.all([
    prisma.room.count({ where: { ...where, status: 'active' } }),
    prisma.room.count({ where: { ...where, status: 'inactive' } }),
  ]);
  return { total: active + inactive, active, inactive };
}

/**
 * Trang "Phòng" của chủ nhà. Tìm theo tên không phân biệt dấu ("phong doi" ra "Phòng Đôi"): MySQL coi đ khác d
 * nên phần này lọc bằng code. Mỗi chủ nhà có ít phòng nên vẫn nhanh.
 */
export async function listHostRooms(user: AuthUser, query: HostRoomsQuery) {
  const homestayWhere = managedHomestaysWhere(user);
  if (query.homestayId) homestayWhere.id = query.homestayId;
  const ownRooms: Prisma.RoomWhereInput = { deletedAt: null, homestay: homestayWhere };

  const [rooms, summary] = await Promise.all([
    prisma.room.findMany({
      where: { ...ownRooms, status: query.status, roomType: query.roomType || undefined },
      include: { ...roomInclude, homestay: { select: { id: true, name: true } } },
      orderBy: [{ [ROOM_SORT[query.sort]]: query.order }, { id: 'asc' }],
    }),
    countByStatus(ownRooms),
  ]);

  const searchText = foldVi(query.q ?? '');
  const data = rooms
    .filter((room) => foldVi(room.name).includes(searchText)) // ô tìm trống thì khớp mọi phòng
    .map(({ homestay, ...room }) => ({
      ...serializeRoom(room),
      homestay,
      coverImage: room.images[0]?.url ?? null,
    }));
  return { data, meta: { summary } };
}

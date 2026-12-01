import type { Prisma } from '@prisma/client';
import { prisma } from '../config/prisma';
import { roomInclude, serializeRoom } from '../models/room.model';
import type { AuthUser } from '../models/user.model';
import { dateOnly, todayVN } from '../utils/dates';
import { HttpError, notFound } from '../utils/http-error';
import { assertCanManage } from '../utils/ownership';
import type { Notifier } from './notifier.service';
import type { CreateRoomInput, UpdateRoomInput } from '../validators/room.validator';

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

/** Room that is not soft-deleted, with its homestay (for ownership checks). 404 otherwise. */
async function findLiveRoom(id: number) {
  const room = await prisma.room.findFirst({ where: { id, deletedAt: null }, include: { homestay: true } });
  if (!room) throw notFound('Không tìm thấy phòng');
  return room;
}

/** Bookings that still have to be honoured: pending/confirmed and not yet started. */
export function activeFutureBookingsWhere(): Prisma.BookingWhereInput {
  return { status: { in: ['pending', 'confirmed'] }, checkIn: { gte: dateOnly(todayVN()) } };
}

export async function createRoom(user: AuthUser, homestayId: number, input: CreateRoomInput, notifier: Notifier) {
  const homestay = await prisma.homestay.findUnique({ where: { id: homestayId } });
  if (!homestay) throw notFound('Không tìm thấy homestay');
  assertCanManage(user, homestay);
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
  const existing = await findLiveRoom(id);
  assertCanManage(user, existing.homestay);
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
  const existing = await findLiveRoom(id);
  assertCanManage(user, existing.homestay);
  const blocking = await prisma.booking.count({ where: { roomId: id, ...activeFutureBookingsWhere() } });
  if (blocking > 0) {
    throw new HttpError(409, 'ROOM_HAS_FUTURE_BOOKINGS', `Phòng còn ${blocking} đơn đặt sắp tới, không thể xóa`);
  }
  await prisma.room.update({ where: { id }, data: { deletedAt: new Date() } });
  notifier.syncHomestay(existing.homestayId);
  return { id, deleted: true };
}

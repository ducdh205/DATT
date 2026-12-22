import type { Prisma } from '@prisma/client';
import { roomInclude, serializeRoom } from './room.model';

/** Trang chi tiết homestay: đọc kèm các phòng chưa bị xóa. */
export const homestayDetailInclude = {
  rooms: { where: { deletedAt: null }, include: roomInclude, orderBy: { id: 'asc' } },
} satisfies Prisma.HomestayInclude;

export type HomestayDetail = Prisma.HomestayGetPayload<{ include: typeof homestayDetailInclude }>;

export function serializeHomestayDetail(homestay: HomestayDetail) {
  return { ...homestay, rooms: homestay.rooms.map(serializeRoom) };
}

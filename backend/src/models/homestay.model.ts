import type { Homestay, Prisma } from '@prisma/client';
import { roomInclude, serializeRoom } from './room.model';

export type { Homestay };

/** Homestay detail: rooms that are not soft-deleted, with their amenities and images. */
export const homestayDetailInclude = {
  rooms: { where: { deletedAt: null }, include: roomInclude, orderBy: { id: 'asc' } },
} satisfies Prisma.HomestayInclude;

export type HomestayDetail = Prisma.HomestayGetPayload<{ include: typeof homestayDetailInclude }>;

export function serializeHomestayDetail(h: HomestayDetail) {
  return { ...h, rooms: h.rooms.map(serializeRoom) };
}

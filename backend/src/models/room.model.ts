import type { Prisma } from '@prisma/client';

export const roomInclude = {
  amenities: { include: { amenity: true } },
  images: { orderBy: { sortOrder: 'asc' } },
} satisfies Prisma.RoomInclude;

export type RoomWithRelations = Prisma.RoomGetPayload<{ include: typeof roomInclude }>;

/** API shape of a room: amenity codes (sorted) instead of join rows, no deletedAt. */
export function serializeRoom(room: RoomWithRelations) {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { amenities, images, deletedAt, ...rest } = room;
  return {
    ...rest,
    amenities: amenities.map((ra) => ra.amenity.code).sort(),
    images: images.map((i) => ({ id: i.id, url: i.url, sortOrder: i.sortOrder })),
  };
}

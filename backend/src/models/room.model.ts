import type { Prisma } from '@prisma/client';

export const roomInclude = {
  amenities: { include: { amenity: true } },
  images: { orderBy: { sortOrder: 'asc' } },
} satisfies Prisma.RoomInclude;

export type RoomWithRelations = Prisma.RoomGetPayload<{ include: typeof roomInclude }>;

/** Đổi phòng đọc từ MySQL sang dạng trả cho client: tiện ích chỉ còn mã, bỏ deletedAt. */
export function serializeRoom(room: RoomWithRelations) {
  const { amenities, images, deletedAt: _deletedAt, ...rest } = room;
  return {
    ...rest,
    amenities: amenities.map((item) => item.amenity.code).sort(),
    images: images.map(({ id, url, sortOrder }) => ({ id, url, sortOrder })),
  };
}

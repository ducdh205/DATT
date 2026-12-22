import type { Prisma, RoomBlock } from '@prisma/client';
import { toDateString } from '../utils/dates';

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

/** Đổi một khoảng ngày đã chặn sang dạng trả cho client: ngày là chuỗi, tính cả đêm đầu và đêm cuối. */
export function serializeBlock({ id, firstNight, lastNight, reason }: RoomBlock) {
  return { id, from: toDateString(firstNight), to: toDateString(lastNight), reason };
}

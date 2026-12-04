import { ROOM_IMAGE_POOL, roomImageUrls } from '../src/utils/room-images';

const room = (over: Partial<Parameters<typeof roomImageUrls>[0]> = {}) => ({
  id: 1,
  roomType: 'double',
  province: 'Đà Lạt',
  amenities: [] as string[],
  ...over,
});

describe('roomImageUrls', () => {
  it('returns 3-5 distinct Unsplash URLs', () => {
    for (const id of [1, 2, 3, 4, 5, 6]) {
      const urls = roomImageUrls(room({ id }));
      expect(urls.length).toBeGreaterThanOrEqual(3);
      expect(urls.length).toBeLessThanOrEqual(5);
      expect(new Set(urls).size).toBe(urls.length);
      for (const u of urls) expect(u.startsWith('https://images.unsplash.com/')).toBe(true);
    }
  });

  it('is deterministic', () => {
    expect(roomImageUrls(room({ id: 7 }))).toEqual(roomImageUrls(room({ id: 7 })));
  });

  it('picks the cover image group from the view, then the province', () => {
    expect(ROOM_IMAGE_POOL.view_sea).toContain(roomImageUrls(room({ amenities: ['wifi', 'sea_view'] }))[0]);
    expect(ROOM_IMAGE_POOL.view_mountain).toContain(roomImageUrls(room({ amenities: ['mountain_view'] }))[0]);
    expect(ROOM_IMAGE_POOL.heritage).toContain(roomImageUrls(room({ province: 'Hội An' }))[0]);
    expect(ROOM_IMAGE_POOL.heritage).toContain(roomImageUrls(room({ province: 'Ninh Bình' }))[0]);
    expect(ROOM_IMAGE_POOL.generic).toContain(roomImageUrls(room({ province: 'Vũng Tàu' }))[0]);
  });

  it('gives different rooms of the same group different covers', () => {
    expect(roomImageUrls(room({ id: 1 }))[0]).not.toBe(roomImageUrls(room({ id: 2 }))[0]);
  });
});

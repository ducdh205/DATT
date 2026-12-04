/** Demo room photos (Unsplash licence: free for commercial use). Seed assigns 3-5 per room, deterministically. */

const u = (id: string) => `https://images.unsplash.com/photo-${id}?w=1200&q=80&auto=format&fit=crop`;

export const ROOM_IMAGE_POOL = {
  view_mountain: [
    u('1570366583862-f91883984fde'), // rice terraces
    u('1540611025311-01df3cef54b5'), // misty valley
    u('1470071459604-3b5ec3a7fe05'),
    u('1506905925346-21bda4d32df4'),
    u('1464822759023-fed622ff2c3b'),
    u('1501785888041-af3ef285b470'),
    u('1441974231531-c6227db76b6e'),
    u('1469474968028-56623f02e42e'),
  ],
  view_sea: [
    u('1507525428034-b723cf961d3e'),
    u('1519046904884-53103b34b206'),
    u('1520250497591-112f2f40a3f4'),
    u('1566073771259-6a8506099945'),
    u('1573843981267-be1999ff37cd'),
    u('1559128010-7c1ad6e1b6a5'),
    u('1540541338287-41700207dee6'),
    u('1584132967334-10e028bd69f7'),
  ],
  heritage: [
    u('1557750255-c76072a7aad1'), // Tràng An pagoda
    u('1528127269322-539801943592'), // karst bay
    u('1599708153386-62bf3f035c78'), // pagoda tower
    u('1555921015-5532091f6026'), // old street
    u('1559592413-7cec4d0cae2b'),
    u('1504214208698-ea1916a2195a'),
    u('1701397955118-79059690ef50'), // Hội An street
    u('1775795640743-9bf3ba65c9e9'), // Hội An street with flowers
  ],
  generic: [
    u('1505693416388-ac5ce068fe85'),
    u('1522708323590-d24dbb6b0267'),
    u('1540518614846-7eded433c457'),
    u('1595526114035-0d45ed16cfbf'),
    u('1618773928121-c32242e63f39'),
    u('1631049307264-da0ec9d70304'),
    u('1566665797739-1674de7a421a'),
    u('1582719478250-c89cae4dc85b'),
    u('1590490360182-c33d57733427'),
    u('1611892440504-42a792e24d32'),
    u('1502672260266-1c1ef2d93688'),
    u('1484154218962-a197022b5858'),
  ],
} as const satisfies Record<string, readonly string[]>;

type PoolName = keyof typeof ROOM_IMAGE_POOL;

const HERITAGE_PROVINCES = new Set(['Hội An', 'Ninh Bình']);

function poolFor(room: { province: string; amenities: string[] }): PoolName {
  if (room.amenities.includes('sea_view')) return 'view_sea';
  if (room.amenities.includes('mountain_view')) return 'view_mountain';
  if (HERITAGE_PROVINCES.has(room.province)) return 'heritage';
  return 'generic';
}

/** 3-5 distinct photo URLs for a room: a cover from its view/province group, then more from that group and interiors. */
export function roomImageUrls(room: { id: number; roomType: string; province: string; amenities: string[] }): string[] {
  const count = 3 + (room.id % 3);
  const main: readonly string[] = ROOM_IMAGE_POOL[poolFor(room)];
  const interiors: readonly string[] = ROOM_IMAGE_POOL.generic;
  const out: string[] = [];
  const add = (url: string) => {
    if (out.length < count && !out.includes(url)) out.push(url);
  };
  add(main[room.id % main.length]);
  // Alternate interiors and more of the main group so a room shows both the place and the bedroom.
  for (let i = 0; out.length < count && i < interiors.length + main.length; i++) {
    add(interiors[(room.id + i) % interiors.length]);
    add(main[(room.id + i + 1) % main.length]);
  }
  return out;
}

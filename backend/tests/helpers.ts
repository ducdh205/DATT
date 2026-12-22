import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import { Prisma, Role } from '@prisma/client';
import { prisma } from '../src/config/prisma';
import { todayVN } from '../src/utils/dates';

const TABLES = [
  'chat_logs',
  'knowledge_docs',
  'approval_requests',
  'reviews',
  'bookings',
  'room_blocks',
  'room_images',
  'room_amenities',
  'rooms',
  'amenities',
  'homestays',
  'users',
];

/** Truncate every table (FK checks off) so each test file starts from an empty DB. */
export async function resetDb(): Promise<void> {
  // FOREIGN_KEY_CHECKS is per-session: pin every statement to one connection via a transaction,
  // otherwise the pool may run TRUNCATE on a connection where checks are still on.
  await prisma.$transaction(async (tx) => {
    await tx.$executeRawUnsafe('SET FOREIGN_KEY_CHECKS = 0');
    try {
      for (const t of TABLES) {
        await tx.$executeRawUnsafe(`TRUNCATE TABLE \`${t}\``);
      }
    } finally {
      await tx.$executeRawUnsafe('SET FOREIGN_KEY_CHECKS = 1');
    }
  });
}

let seq = 0;
const PASSWORD_HASH = bcrypt.hashSync('Password123', 4);

export function tokenFor(user: { id: number; role: Role }, opts: jwt.SignOptions = {}): string {
  // Defaults merged under caller options so a custom option never drops the 7-day expiry.
  return jwt.sign({ sub: user.id, role: user.role }, process.env.JWT_SECRET as string, {
    algorithm: 'HS256',
    expiresIn: '7d',
    ...opts,
  });
}

export async function makeUser(role: Role, overrides: Partial<Prisma.UserCreateInput> = {}) {
  seq += 1;
  const user = await prisma.user.create({
    data: {
      name: `${role} ${seq}`,
      email: `${role}${seq}-${Date.now()}@test.local`,
      passwordHash: PASSWORD_HASH,
      role,
      ...overrides,
    },
  });
  return { user, token: tokenFor(user) };
}

export async function makeHomestay(hostId: number, overrides: Partial<Prisma.HomestayUncheckedCreateInput> = {}) {
  seq += 1;
  return prisma.homestay.create({
    data: {
      hostId,
      name: `Homestay ${seq}`,
      province: 'Đà Lạt',
      address: `${seq} Trần Phú`,
      description: 'Homestay yên tĩnh gần trung tâm.',
      houseRules: 'Không hút thuốc trong phòng.',
      cancellationPolicy: 'moderate',
      ...overrides,
    },
  });
}

export async function makeRoom(homestayId: number, overrides: Partial<Prisma.RoomUncheckedCreateInput> = {}) {
  seq += 1;
  return prisma.room.create({
    data: {
      homestayId,
      name: `Phòng ${seq}`,
      roomType: 'double',
      capacity: 2,
      pricePerNight: 500_000,
      description: 'Phòng đôi có ban công.',
      ...overrides,
    },
  });
}

export { AMENITY_CODES } from '../src/utils/amenities';

/** Insert the fixed amenity rows (resetDb truncates them). */
export async function seedAmenities(): Promise<void> {
  const { AMENITIES } = await import('../src/utils/amenities');
  await prisma.amenity.createMany({ data: [...AMENITIES], skipDuplicates: true });
}

export async function addAmenities(roomId: number, codes: string[]): Promise<void> {
  const rows = await prisma.amenity.findMany({ where: { code: { in: codes } } });
  await prisma.roomAmenity.createMany({ data: rows.map((a) => ({ roomId, amenityId: a.id })) });
}

/** Insert a booking directly (bypasses API rules) — for setting up search/delete scenarios. */
export async function makeBooking(
  roomId: number,
  guestId: number,
  checkIn: string,
  checkOut: string,
  overrides: Partial<Prisma.BookingUncheckedCreateInput> = {},
) {
  seq += 1;
  return prisma.booking.create({
    data: {
      code: `HST${String(seq).padStart(5, '0')}`, // HS + 6 chars, like real codes
      roomId,
      guestId,
      checkIn: new Date(`${checkIn}T00:00:00Z`),
      checkOut: new Date(`${checkOut}T00:00:00Z`),
      numGuests: 1,
      totalPrice: 1_000_000,
      status: 'confirmed',
      ...overrides,
    },
  });
}

/** A review on a booking (the booking should be completed, as the API requires). */
export async function makeReview(bookingId: number, rating: number, comment = 'Tốt') {
  return prisma.review.create({ data: { bookingId, rating, comment } });
}

/** Room photos with the given urls, sortOrder = position. */
export async function addImages(roomId: number, urls: string[]) {
  await prisma.roomImage.createMany({ data: urls.map((url, sortOrder) => ({ roomId, url, sortOrder })) });
}

/** YYYY-MM-DD n days from today's Vietnam calendar date (the backend's notion of "today"). */
export function daysFromNow(n: number): string {
  const d = new Date(`${todayVN()}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

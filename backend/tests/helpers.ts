import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import { Prisma, Role } from '@prisma/client';
import { prisma } from '../src/lib/prisma';

const TABLES = [
  'chat_logs',
  'knowledge_docs',
  'approval_requests',
  'reviews',
  'bookings',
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

/** Seed the fixed amenity codes (Task 4). */
export const AMENITY_CODES = [
  'wifi', 'parking', 'pool', 'kitchen', 'bbq', 'mountain_view', 'sea_view',
  'pet_friendly', 'air_conditioning', 'breakfast', 'washing_machine', 'balcony',
];

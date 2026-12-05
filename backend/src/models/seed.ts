/**
 * Load the generated dataset (data/generated/*.json, snake_case records) into MySQL.
 * Wipes every table first, so it can be re-run. Does NOT call the re-index webhook:
 * ingestion into Qdrant is a separate step (ai-service `python -m app.ingest.pipeline --full`).
 *
 *   npm run prisma -- db seed                # default ../data/generated
 *   npx tsx src/models/seed.ts <dataDir>
 */
import fs from 'fs';
import path from 'path';
import bcrypt from 'bcryptjs';
import type { Prisma, PrismaClient } from '@prisma/client';
import { roomImageUrls } from '../utils/room-images';
import { prisma as defaultClient } from '../config/prisma';
import { AMENITIES } from '../utils/amenities';
import { dateOnly, todayVN } from '../utils/dates';

/** Demo host whose overview should not be empty right after seeding. */
const DEMO_HOST_EMAIL = 'chunha@gmail.com';

/**
 * Demo touch: mark up to 2 of the host's confirmed stays that cover `today` as checked in
 * (at 14:30 Vietnam time on their check-in day), so the host overview has guests in house.
 */
export async function markInHouse(client: PrismaClient, hostEmail: string, today: string): Promise<number> {
  const day = dateOnly(today);
  const stays = await client.booking.findMany({
    where: { status: 'confirmed', checkIn: { lte: day }, checkOut: { gt: day }, room: { homestay: { host: { email: hostEmail } } } },
    orderBy: { id: 'asc' },
    take: 2,
  });
  for (const b of stays) {
    const at = new Date(b.checkIn.getTime() + (14 * 60 + 30 - 7 * 60) * 60_000); // 14:30 UTC+7
    await client.booking.update({ where: { id: b.id }, data: { status: 'checked_in', checkedInAt: at } });
  }
  return stays.length;
}

export const DEMO_PASSWORD = 'Demo@123456';
const DEFAULT_DATA_DIR = path.resolve(__dirname, '../../../data/generated');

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

type UserRec = { id: number; name: string; email: string; phone?: string | null; role: 'guest' | 'host' | 'admin' };
type HomestayRec = {
  id: number; host_id: number; name: string; province: string; district?: string | null; address: string;
  description: string; house_rules: string; cancellation_policy: 'flexible' | 'moderate' | 'strict';
  check_in_time?: string; check_out_time?: string; lat?: number | null; lng?: number | null;
  status?: 'published' | 'pending_review' | 'hidden';
};
type RoomRec = {
  id: number; homestay_id: number; name: string; room_type: string; capacity: number; price_per_night: number;
  weekend_price?: number | null; area_m2?: number | null; description: string; amenity_codes?: string[];
};
type BookingRec = {
  id: number; code: string; room_id: number; guest_id: number; check_in: string; check_out: string; num_guests: number;
  total_price: number; status: 'pending' | 'confirmed' | 'checked_in' | 'cancelled' | 'completed' | 'rejected';
  note?: string | null; status_reason?: string | null;
};
type ReviewRec = { id: number; booking_id: number; rating: number; comment: string };
type KnowledgeDocRec = { id: number; title: string; doc_type: string; province?: string | null; source: string; content: string };

export type SeedSummary = {
  users: number;
  homestays: number;
  rooms: number;
  bookings: number;
  reviews: number;
  knowledgeDocs: number;
  amenities: number;
  roomImages: number;
};

function read<T>(dir: string, name: string): T[] {
  return JSON.parse(fs.readFileSync(path.join(dir, `${name}.json`), 'utf8')) as T[];
}

async function inChunks<T>(rows: T[], size: number, fn: (chunk: T[]) => Promise<unknown>): Promise<void> {
  for (let i = 0; i < rows.length; i += size) await fn(rows.slice(i, i + size));
}

export async function seed(dataDir: string = DEFAULT_DATA_DIR, client: PrismaClient = defaultClient): Promise<SeedSummary> {
  const adminPassword = process.env.SEED_ADMIN_PASSWORD;
  if (!adminPassword) throw new Error('SEED_ADMIN_PASSWORD is not set (see .env.example)');

  const users = read<UserRec>(dataDir, 'users');
  const homestays = read<HomestayRec>(dataDir, 'homestays');
  const rooms = read<RoomRec>(dataDir, 'rooms');
  const bookings = read<BookingRec>(dataDir, 'bookings');
  const reviews = read<ReviewRec>(dataDir, 'reviews');
  const kbs = read<KnowledgeDocRec>(dataDir, 'knowledge_docs');

  let images: Prisma.RoomImageCreateManyInput[] = [];
  const [demoHash, adminHash] = await Promise.all([bcrypt.hash(DEMO_PASSWORD, 10), bcrypt.hash(adminPassword, 10)]);

  await client.$transaction(
    async (tx) => {
      await tx.$executeRawUnsafe('SET FOREIGN_KEY_CHECKS = 0');
      for (const t of TABLES) await tx.$executeRawUnsafe(`TRUNCATE TABLE \`${t}\``);
      await tx.$executeRawUnsafe('SET FOREIGN_KEY_CHECKS = 1');

      await tx.amenity.createMany({ data: AMENITIES.map((a, i) => ({ id: i + 1, ...a })) });
      const amenityId = new Map(AMENITIES.map((a, i) => [a.code as string, i + 1]));

      await tx.user.createMany({
        data: users.map((u) => ({
          id: u.id, name: u.name, email: u.email.toLowerCase(), phone: u.phone ?? null, role: u.role,
          passwordHash: u.role === 'admin' ? adminHash : demoHash,
        })),
      });

      await inChunks(homestays, 200, (chunk) =>
        tx.homestay.createMany({
          data: chunk.map((h) => ({
            id: h.id, hostId: h.host_id, name: h.name, province: h.province, district: h.district ?? null,
            address: h.address, description: h.description, houseRules: h.house_rules,
            cancellationPolicy: h.cancellation_policy, checkInTime: h.check_in_time ?? '14:00',
            checkOutTime: h.check_out_time ?? '12:00', lat: h.lat ?? null, lng: h.lng ?? null,
            status: h.status ?? 'published',
          })),
        }),
      );

      await inChunks(rooms, 500, (chunk) =>
        tx.room.createMany({
          data: chunk.map((r) => ({
            id: r.id, homestayId: r.homestay_id, name: r.name, roomType: r.room_type, capacity: r.capacity,
            pricePerNight: r.price_per_night, weekendPrice: r.weekend_price ?? null, areaM2: r.area_m2 ?? null,
            description: r.description,
          })),
        }),
      );

      const links: Prisma.RoomAmenityCreateManyInput[] = rooms.flatMap((r) =>
        (r.amenity_codes ?? []).map((code) => {
          const id = amenityId.get(code);
          if (!id) throw new Error(`room ${r.id}: unknown amenity code "${code}"`);
          return { roomId: r.id, amenityId: id };
        }),
      );
      await inChunks(links, 1000, (chunk) => tx.roomAmenity.createMany({ data: chunk }));

      const provinceOf = new Map(homestays.map((h) => [h.id, h.province]));
      images = rooms.flatMap((r) =>
        roomImageUrls({ id: r.id, roomType: r.room_type, province: provinceOf.get(r.homestay_id) ?? '', amenities: r.amenity_codes ?? [] })
          .map((url, sortOrder) => ({ roomId: r.id, url, sortOrder })),
      );
      await inChunks(images, 1000, (chunk) => tx.roomImage.createMany({ data: chunk }));

      await inChunks(bookings, 500, (chunk) =>
        tx.booking.createMany({
          data: chunk.map((b) => ({
            id: b.id, code: b.code, roomId: b.room_id, guestId: b.guest_id, checkIn: dateOnly(b.check_in),
            checkOut: dateOnly(b.check_out), numGuests: b.num_guests, totalPrice: b.total_price, status: b.status,
            note: b.note ?? null, statusReason: b.status_reason ?? null,
          })),
        }),
      );

      await inChunks(reviews, 500, (chunk) =>
        tx.review.createMany({ data: chunk.map((r) => ({ id: r.id, bookingId: r.booking_id, rating: r.rating, comment: r.comment })) }),
      );

      await inChunks(kbs, 200, (chunk) =>
        tx.knowledgeDoc.createMany({
          data: chunk.map((k) => ({
            id: k.id, title: k.title, docType: k.doc_type, province: k.province ?? null, source: k.source, content: k.content,
          })),
        }),
      );
    },
    { timeout: 120_000, maxWait: 10_000 },
  );

  await markInHouse(client, DEMO_HOST_EMAIL, todayVN());

  return {
    users: users.length,
    homestays: homestays.length,
    rooms: rooms.length,
    bookings: bookings.length,
    reviews: reviews.length,
    knowledgeDocs: kbs.length,
    amenities: AMENITIES.length,
    roomImages: images.length,
  };
}

if (require.main === module) {
  seed(process.argv[2] ? path.resolve(process.argv[2]) : DEFAULT_DATA_DIR)
    .then((summary) => console.log(JSON.stringify(summary, null, 2)))
    .catch((e) => {
      console.error(e);
      process.exitCode = 1;
    })
    .finally(() => defaultClient.$disconnect());
}

import fs from 'fs';
import path from 'path';
import request from 'supertest';
import { createApp } from '../src/app';
import { prisma } from '../src/config/prisma';
import { bookedAt, markInHouse, reviewedAt, seed } from '../src/models/seed';
import { daysFromNow as D, makeBooking, makeHomestay, makeRoom, makeUser } from './helpers';

const MINI = path.resolve(__dirname, '../../data/fixtures/mini');
const load = (dir: string, name: string) => JSON.parse(fs.readFileSync(path.join(dir, `${name}.json`), 'utf8'));
const count = (name: string) => load(MINI, name).length;

afterAll(() => prisma.$disconnect());

describe('seed', () => {
  it('loads every record from the JSON files, then can run again (wipe + reload)', async () => {
    const first = await seed(MINI);
    expect(first).toEqual({
      users: count('users'),
      homestays: count('homestays'),
      rooms: count('rooms'),
      bookings: count('bookings'),
      reviews: count('reviews'),
      knowledgeDocs: count('knowledge_docs'),
      amenities: 12,
      roomImages: expect.any(Number),
    });
    const room1Images = await prisma.roomImage.findMany({ where: { roomId: 1 }, orderBy: { sortOrder: 'asc' } });
    expect(room1Images.map((i) => i.url)).toEqual(load(MINI, 'room_images')[0].urls);
    expect(room1Images[0].sortOrder).toBe(0);
    expect(first.roomImages).toBe(await prisma.roomImage.count());
    expect(await prisma.user.count()).toBe(count('users'));
    expect(await prisma.booking.count()).toBe(count('bookings'));
    expect(await prisma.roomAmenity.count({ where: { roomId: 1 } })).toBe(3);

    const second = await seed(MINI);
    expect(second).toEqual(first);
    expect(await prisma.homestay.count()).toBe(count('homestays'));
  });

  it('dates bookings before check-in, reviews after check-out, and nothing in the future', async () => {
    await seed(MINI);
    const now = new Date();
    for (const b of await prisma.booking.findMany({ include: { review: true, room: { include: { homestay: true } } } })) {
      expect(b.createdAt.getTime()).toBeLessThan(Math.min(b.checkIn.getTime(), now.getTime()));
      expect(b.room.homestay.createdAt.getTime()).toBeLessThan(b.createdAt.getTime());
      if (b.review) expect(b.review.createdAt.getTime()).toBeGreaterThan(b.checkOut.getTime());
    }
    const early = new Date('2026-12-22T00:00:00Z');
    expect(bookedAt({ id: 5, check_in: '2027-03-30' }, early).getTime()).toBeLessThan(early.getTime());
    expect(reviewedAt({ id: 5 }, '2026-12-21', early).getTime()).toBeLessThanOrEqual(early.getTime());
  });

  it('keeps ids, dates and amenity links; demo accounts can log in', async () => {
    await seed(MINI);
    const b = await prisma.booking.findUniqueOrThrow({ where: { code: 'HSMINI01' } });
    expect(b.checkIn.toISOString().slice(0, 10)).toBe('2026-07-10');
    expect(b.status).toBe('completed');
    const room = await prisma.room.findUniqueOrThrow({ where: { id: 3 }, include: { amenities: { include: { amenity: true } } } });
    expect(room.amenities.map((a) => a.amenity.code).sort()).toEqual(['air_conditioning', 'sea_view', 'wifi']);

    const app = createApp();
    const guest = await request(app).post('/api/v1/auth/login').send({ email: 'khach@gmail.com', password: 'Demo@123456' });
    expect(guest.status).toBe(200);
    const host = await request(app).post('/api/v1/auth/login').send({ email: 'chunha@gmail.com', password: 'Demo@123456' });
    expect(host.body.data.user.role).toBe('host');
    const admin = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'admin@gmail.com', password: process.env.SEED_ADMIN_PASSWORD });
    expect(admin.body.data.user.role).toBe('admin');

    // auto-increment continues after the explicit ids
    const created = await prisma.user.create({ data: { name: 'x', email: 'new@x.vn', passwordHash: 'h', role: 'guest' } });
    expect(created.id).toBeGreaterThan(count('users'));
  });

  it('marks up to 2 confirmed stays of the demo host covering today as in-house', async () => {
    await seed(MINI);
    const host = await prisma.user.findUniqueOrThrow({ where: { email: 'chunha@gmail.com' } });
    const guest = await prisma.user.findUniqueOrThrow({ where: { email: 'khach@gmail.com' } });
    const rooms = await prisma.room.findMany({ where: { homestay: { hostId: host.id } }, orderBy: { id: 'asc' } });
    const a = await makeBooking(rooms[0].id, guest.id, D(-1), D(2));
    const b = await makeBooking(rooms[1].id, guest.id, D(0), D(1));
    const c = await makeBooking(rooms[2].id, guest.id, D(-2), D(1));
    const future = await makeBooking(rooms[0].id, guest.id, D(5), D(6));
    const other = await makeUser('host');
    const elsewhere = await makeBooking((await makeRoom((await makeHomestay(other.user.id)).id)).id, guest.id, D(0), D(1));

    await markInHouse(prisma, 'chunha@gmail.com', D(0));

    const status = async (id: number) => (await prisma.booking.findUniqueOrThrow({ where: { id } })).status;
    const changed = [await status(a.id), await status(b.id), await status(c.id)].filter((x) => x === 'checked_in');
    expect(changed).toHaveLength(2);
    expect(await status(future.id)).toBe('confirmed');
    expect(await status(elsewhere.id)).toBe('confirmed');
    const inHouse = await prisma.booking.findFirstOrThrow({ where: { status: 'checked_in' } });
    expect(inHouse.checkedInAt).not.toBeNull();
  });
});

describe('data/generated/room_images.json', () => {
  const GENERATED = path.resolve(__dirname, '../../data/generated');
  const rooms: { id: number; homestay_id: number }[] = load(GENERATED, 'rooms');
  const images: { room_id: number; urls: string[] }[] = load(GENERATED, 'room_images');

  it('gives every room 4-10 distinct photos', () => {
    expect(images.map((i) => i.room_id)).toEqual(rooms.map((r) => r.id));
    for (const { urls } of images) {
      expect(urls.length).toBeGreaterThanOrEqual(4);
      expect(urls.length).toBeLessThanOrEqual(10);
      expect(new Set(urls).size).toBe(urls.length);
      for (const u of urls) expect(u).toMatch(/^https:\/\//);
    }
  });

  it('never shows the same cover twice in one homestay', () => {
    const cover = new Map(images.map((i) => [i.room_id, i.urls[0]]));
    const seen = rooms.map((r) => `${r.homestay_id} ${cover.get(r.id)}`);
    expect(new Set(seen).size).toBe(seen.length);
  });
});

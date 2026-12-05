import fs from 'fs';
import path from 'path';
import request from 'supertest';
import { createApp } from '../src/app';
import { prisma } from '../src/config/prisma';
import { markInHouse, seed } from '../src/models/seed';
import { daysFromNow as D, makeBooking, makeHomestay, makeRoom, makeUser } from './helpers';

const MINI = path.resolve(__dirname, '../../data/fixtures/mini');
const count = (name: string) => JSON.parse(fs.readFileSync(path.join(MINI, `${name}.json`), 'utf8')).length;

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
    expect(room1Images.length).toBeGreaterThanOrEqual(3);
    expect(room1Images.length).toBeLessThanOrEqual(5);
    expect(room1Images[0].sortOrder).toBe(0);
    expect(first.roomImages).toBe(await prisma.roomImage.count());
    expect(await prisma.user.count()).toBe(count('users'));
    expect(await prisma.booking.count()).toBe(count('bookings'));
    expect(await prisma.roomAmenity.count({ where: { roomId: 1 } })).toBe(3);

    const second = await seed(MINI);
    expect(second).toEqual(first);
    expect(await prisma.homestay.count()).toBe(count('homestays'));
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

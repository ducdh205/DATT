import fs from 'fs';
import path from 'path';
import request from 'supertest';
import { createApp } from '../src/app';
import { prisma } from '../src/config/prisma';
import { seed } from '../src/models/seed';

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
    const guest = await request(app).post('/api/v1/auth/login').send({ email: 'guest1@homestay.local', password: 'Demo@123' });
    expect(guest.status).toBe(200);
    const host = await request(app).post('/api/v1/auth/login').send({ email: 'host1@homestay.local', password: 'Demo@123' });
    expect(host.body.data.user.role).toBe('host');
    const admin = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'admin@homestay.local', password: process.env.SEED_ADMIN_PASSWORD });
    expect(admin.body.data.user.role).toBe('admin');

    // auto-increment continues after the explicit ids
    const created = await prisma.user.create({ data: { name: 'x', email: 'new@x.vn', passwordHash: 'h', role: 'guest' } });
    expect(created.id).toBeGreaterThan(count('users'));
  });
});

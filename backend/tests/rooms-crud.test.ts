import request from 'supertest';
import { createApp } from '../src/app';
import { prisma } from '../src/config/prisma';
import { FakeNotifier } from './fakes';
import { daysFromNow, makeBooking, makeHomestay, makeRoom, makeUser, resetDb, seedAmenities } from './helpers';

const notifier = new FakeNotifier();
const app = createApp({ notifier });
const auth = (t: string) => ({ Authorization: `Bearer ${t}` });

const validRoom = {
  name: 'Phòng Thông',
  roomType: 'double',
  capacity: 2,
  pricePerNight: 600_000,
  weekendPrice: 800_000,
  description: 'Phòng đôi nhìn ra đồi thông.',
  amenityCodes: ['wifi', 'balcony'],
};

beforeEach(async () => {
  await resetDb();
  await seedAmenities();
  notifier.reset();
});
afterAll(() => prisma.$disconnect());

describe('rooms CRUD', () => {
  it('owner creates a room with amenities → 201 and webhook syncHomestay', async () => {
    const h = await makeUser('host');
    const hs = await makeHomestay(h.user.id);
    const r = await request(app).post(`/api/v1/homestays/${hs.id}/rooms`).set(auth(h.token)).send(validRoom);
    expect(r.status).toBe(201);
    expect(r.body.data).toMatchObject({ homestayId: hs.id, name: 'Phòng Thông', amenities: ['balcony', 'wifi'] });
    expect(notifier.calls).toContainEqual({ method: 'syncHomestay', homestayId: hs.id });
  });

  it('another host cannot add a room → 403; guest → 403', async () => {
    const owner = await makeUser('host');
    const other = await makeUser('host');
    const g = await makeUser('guest');
    const hs = await makeHomestay(owner.user.id);
    expect((await request(app).post(`/api/v1/homestays/${hs.id}/rooms`).set(auth(other.token)).send(validRoom)).status).toBe(403);
    expect((await request(app).post(`/api/v1/homestays/${hs.id}/rooms`).set(auth(g.token)).send(validRoom)).status).toBe(403);
    expect(notifier.calls).toHaveLength(0);
  });

  it('unknown amenity code → 400 UNKNOWN_AMENITY; invalid capacity → 400', async () => {
    const h = await makeUser('host');
    const hs = await makeHomestay(h.user.id);
    const r = await request(app)
      .post(`/api/v1/homestays/${hs.id}/rooms`)
      .set(auth(h.token))
      .send({ ...validRoom, amenityCodes: ['wifi', 'helipad'] });
    expect(r.status).toBe(400);
    expect(r.body.error.code).toBe('UNKNOWN_AMENITY');
    const c = await request(app).post(`/api/v1/homestays/${hs.id}/rooms`).set(auth(h.token)).send({ ...validRoom, capacity: 0 });
    expect(c.status).toBe(400);
  });

  it('PATCH with another host homestayId → 200, homestayId unchanged, webhook fired', async () => {
    const a = await makeUser('host');
    const b = await makeUser('host');
    const hsA = await makeHomestay(a.user.id);
    const hsB = await makeHomestay(b.user.id);
    const room = await makeRoom(hsA.id);
    const r = await request(app).patch(`/api/v1/rooms/${room.id}`).set(auth(a.token)).send({ homestayId: hsB.id, name: 'X' });
    expect(r.status).toBe(200);
    expect(r.body.data.name).toBe('X');
    const fresh = await prisma.room.findUniqueOrThrow({ where: { id: room.id } });
    expect(fresh.homestayId).toBe(hsA.id);
    expect(notifier.calls).toContainEqual({ method: 'syncHomestay', homestayId: hsA.id });
  });

  it('PATCH replaces amenities when amenityCodes is given', async () => {
    const h = await makeUser('host');
    const hs = await makeHomestay(h.user.id);
    const created = await request(app).post(`/api/v1/homestays/${hs.id}/rooms`).set(auth(h.token)).send(validRoom);
    const r = await request(app).patch(`/api/v1/rooms/${created.body.data.id}`).set(auth(h.token)).send({ amenityCodes: ['pool'] });
    expect(r.body.data.amenities).toEqual(['pool']);
  });

  it('non-owner PATCH/DELETE room → 403', async () => {
    const a = await makeUser('host');
    const b = await makeUser('host');
    const room = await makeRoom((await makeHomestay(a.user.id)).id);
    expect((await request(app).patch(`/api/v1/rooms/${room.id}`).set(auth(b.token)).send({ name: 'x' })).status).toBe(403);
    expect((await request(app).delete(`/api/v1/rooms/${room.id}`).set(auth(b.token))).status).toBe(403);
  });

  it('DELETE room while a guest checked in yesterday is still staying → 409 ROOM_HAS_FUTURE_BOOKINGS', async () => {
    const h = await makeUser('host');
    const g = await makeUser('guest');
    const room = await makeRoom((await makeHomestay(h.user.id)).id);
    await makeBooking(room.id, g.user.id, daysFromNow(-1), daysFromNow(2), { status: 'checked_in' });
    const r = await request(app).delete(`/api/v1/rooms/${room.id}`).set(auth(h.token));
    expect(r.status).toBe(409);
    expect(r.body.error.code).toBe('ROOM_HAS_FUTURE_BOOKINGS');
  });

  it('DELETE room with a future confirmed booking → 409 ROOM_HAS_FUTURE_BOOKINGS', async () => {
    const h = await makeUser('host');
    const g = await makeUser('guest');
    const room = await makeRoom((await makeHomestay(h.user.id)).id);
    await makeBooking(room.id, g.user.id, daysFromNow(5), daysFromNow(7));
    const r = await request(app).delete(`/api/v1/rooms/${room.id}`).set(auth(h.token));
    expect(r.status).toBe(409);
    expect(r.body.error.code).toBe('ROOM_HAS_FUTURE_BOOKINGS');
  });

  it('past or cancelled bookings do not block deletion; soft-deleted room disappears from detail', async () => {
    const h = await makeUser('host');
    const g = await makeUser('guest');
    const hs = await makeHomestay(h.user.id);
    const room = await makeRoom(hs.id);
    await makeBooking(room.id, g.user.id, daysFromNow(-10), daysFromNow(-8), { status: 'completed' });
    await makeBooking(room.id, g.user.id, daysFromNow(5), daysFromNow(7), { status: 'cancelled' });
    const r = await request(app).delete(`/api/v1/rooms/${room.id}`).set(auth(h.token));
    expect(r.status).toBe(200);
    expect((await prisma.room.findUniqueOrThrow({ where: { id: room.id } })).deletedAt).not.toBeNull();
    const d = await request(app).get(`/api/v1/homestays/${hs.id}`);
    expect(d.body.data.rooms).toHaveLength(0);
    expect(notifier.calls).toContainEqual({ method: 'syncHomestay', homestayId: hs.id });
    // a deleted room can no longer be edited or deleted again
    expect((await request(app).patch(`/api/v1/rooms/${room.id}`).set(auth(h.token)).send({ name: 'x' })).status).toBe(404);
    expect((await request(app).delete(`/api/v1/rooms/${room.id}`).set(auth(h.token))).status).toBe(404);
  });
});

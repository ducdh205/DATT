import request from 'supertest';
import { createApp } from '../src/app';
import { prisma } from '../src/config/prisma';
import { daysFromNow as D, makeBooking, makeHomestay, makeRoom, makeUser, resetDb } from './helpers';

const app = createApp();
const auth = (t: string) => ({ Authorization: `Bearer ${t}` });

type U = Awaited<ReturnType<typeof makeUser>>;
let guestA: U, guestB: U, host: U, otherHost: U, admin: U;
let roomId: number;

beforeEach(async () => {
  await resetDb();
  guestA = await makeUser('guest');
  guestB = await makeUser('guest');
  host = await makeUser('host');
  otherHost = await makeUser('host');
  admin = await makeUser('admin');
  const homestayId = (await makeHomestay(host.user.id)).id;
  roomId = (await makeRoom(homestayId, { capacity: 2, pricePerNight: 500_000, weekendPrice: null })).id;
});
afterAll(() => prisma.$disconnect());

describe('checked_in status', () => {
  it('checked_in booking blocks a new booking on its dates', async () => {
    await makeBooking(roomId, guestB.user.id, D(0), D(3), { status: 'checked_in' });
    const r = await request(app)
      .post('/api/v1/bookings')
      .set(auth(guestA.token))
      .send({ roomId, checkIn: D(1), checkOut: D(2), numGuests: 1 });
    expect(r.status).toBe(409);
    expect(r.body.error.code).toBe('BOOKING_OVERLAP');
  });

  it('checked_in booking makes the room unavailable', async () => {
    await makeBooking(roomId, guestB.user.id, D(0), D(3), { status: 'checked_in' });
    const r = await request(app).get(`/api/v1/rooms/${roomId}/availability`).query({ checkIn: D(1), checkOut: D(2) });
    expect(r.status).toBe(200);
    expect(r.body.data.available).toBe(false);
  });

  it('guest cannot cancel or edit a checked_in booking', async () => {
    const b = await makeBooking(roomId, guestA.user.id, D(0), D(3), { status: 'checked_in' });
    const c = await request(app).post(`/api/v1/bookings/${b.id}/cancel`).set(auth(guestA.token)).send({});
    expect(c.status).toBe(409);
    expect(c.body.error.code).toBe('INVALID_STATUS');
    const e = await request(app).patch(`/api/v1/bookings/${b.id}`).set(auth(guestA.token)).send({ numGuests: 1 });
    expect(e.status).toBe(409);
    expect((await prisma.booking.findUniqueOrThrow({ where: { id: b.id } })).status).toBe('checked_in');
  });

  it('host stats count checked_in revenue', async () => {
    await makeBooking(roomId, guestA.user.id, '2026-03-10', '2026-03-12', { status: 'checked_in', totalPrice: 1_000_000 });
    const r = await request(app).get('/api/v1/stats/host').set(auth(host.token)).query({ from: '2026-03-01', to: '2026-03-31' });
    expect(r.status).toBe(200);
    expect(r.body.data.revenue).toBe(1_000_000);
  });
});

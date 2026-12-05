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

const act = (u: U, id: number, action: 'check-in' | 'check-out' | 'no-show') =>
  request(app).post(`/api/v1/bookings/${id}/${action}`).set(auth(u.token)).send();

describe('host check-in / check-out / no-show', () => {
  it('host checks a guest in on the check-in day', async () => {
    const b = await makeBooking(roomId, guestA.user.id, D(0), D(2));
    const r = await act(host, b.id, 'check-in');
    expect(r.status).toBe(200);
    expect(r.body.data.status).toBe('checked_in');
    expect(r.body.data.checkedInAt).not.toBeNull();
  });

  it('check-in before the check-in date → 409 TOO_EARLY', async () => {
    const b = await makeBooking(roomId, guestA.user.id, D(1), D(3));
    const r = await act(host, b.id, 'check-in');
    expect(r.status).toBe(409);
    expect(r.body.error.code).toBe('TOO_EARLY');
  });

  it('check-in on or after the check-out date → 409 INVALID_STATUS', async () => {
    const b = await makeBooking(roomId, guestA.user.id, D(-2), D(0));
    const r = await act(host, b.id, 'check-in');
    expect(r.status).toBe(409);
    expect(r.body.error.code).toBe('INVALID_STATUS');
  });

  it('check-in of a pending booking → 409 INVALID_STATUS', async () => {
    const b = await makeBooking(roomId, guestA.user.id, D(0), D(2), { status: 'pending' });
    const r = await act(host, b.id, 'check-in');
    expect(r.status).toBe(409);
    expect(r.body.error.code).toBe('INVALID_STATUS');
  });

  it('check-out moves checked_in to completed and the guest can then review', async () => {
    const b = await makeBooking(roomId, guestA.user.id, D(-2), D(0), { status: 'checked_in', checkedInAt: new Date() });
    const r = await act(host, b.id, 'check-out');
    expect(r.status).toBe(200);
    expect(r.body.data.status).toBe('completed');
    expect(r.body.data.checkedOutAt).not.toBeNull();
    const rv = await request(app)
      .post('/api/v1/reviews')
      .set(auth(guestA.token))
      .send({ bookingId: b.id, rating: 5, comment: 'Rất tốt' });
    expect(rv.status).toBe(201);
  });

  it('check-out straight from confirmed after the check-in date (forgotten check-in)', async () => {
    const b = await makeBooking(roomId, guestA.user.id, D(-3), D(-1));
    const r = await act(host, b.id, 'check-out');
    expect(r.status).toBe(200);
    expect(r.body.data.status).toBe('completed');
    expect(r.body.data.checkedInAt).toBeNull();
  });

  it('check-out of a confirmed booking that has not started → 409 TOO_EARLY', async () => {
    const b = await makeBooking(roomId, guestA.user.id, D(2), D(4));
    const r = await act(host, b.id, 'check-out');
    expect(r.status).toBe(409);
    expect(r.body.error.code).toBe('TOO_EARLY');
  });

  it('early check-out frees the remaining nights', async () => {
    const b = await makeBooking(roomId, guestB.user.id, D(0), D(3), { status: 'checked_in' });
    expect((await act(host, b.id, 'check-out')).status).toBe(200);
    const r = await request(app)
      .post('/api/v1/bookings')
      .set(auth(guestA.token))
      .send({ roomId, checkIn: D(1), checkOut: D(2), numGuests: 1 });
    expect(r.status).toBe(201);
  });

  it('no-show cancels with reason "Khách không đến"', async () => {
    const b = await makeBooking(roomId, guestA.user.id, D(0), D(2));
    const r = await act(host, b.id, 'no-show');
    expect(r.status).toBe(200);
    expect(r.body.data).toMatchObject({ status: 'cancelled', statusReason: 'Khách không đến' });
  });

  it('no-show before the check-in date → 409 TOO_EARLY', async () => {
    const b = await makeBooking(roomId, guestA.user.id, D(1), D(2));
    const r = await act(host, b.id, 'no-show');
    expect(r.status).toBe(409);
    expect(r.body.error.code).toBe('TOO_EARLY');
  });

  it('another host gets 404 on check-in, check-out and no-show', async () => {
    const b = await makeBooking(roomId, guestA.user.id, D(0), D(2));
    for (const a of ['check-in', 'check-out', 'no-show'] as const) {
      expect((await act(otherHost, b.id, a)).status).toBe(404);
    }
    expect((await prisma.booking.findUniqueOrThrow({ where: { id: b.id } })).status).toBe('confirmed');
  });

  it('admin can check in', async () => {
    const b = await makeBooking(roomId, guestA.user.id, D(0), D(2));
    expect((await act(admin, b.id, 'check-in')).status).toBe(200);
  });

  it('host bookings list carries the guest name and phone', async () => {
    await prisma.user.update({ where: { id: guestA.user.id }, data: { name: 'Khách Hà', phone: '0900000001' } });
    await makeBooking(roomId, guestA.user.id, D(0), D(2));
    const r = await request(app).get('/api/v1/host/bookings').set(auth(host.token));
    expect(r.status).toBe(200);
    expect(r.body.data[0].guest).toMatchObject({ id: guestA.user.id, name: 'Khách Hà', phone: '0900000001' });
  });

  it('guest calling check-in → 403', async () => {
    const b = await makeBooking(roomId, guestA.user.id, D(0), D(2));
    expect((await act(guestA, b.id, 'check-in')).status).toBe(403);
  });
});

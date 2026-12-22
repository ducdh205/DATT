import request from 'supertest';
import { createApp } from '../src/app';
import { EXPIRED_REASON, expireStalePending } from '../src/services/booking-host.service';
import { prisma } from '../src/config/prisma';
import { addImages, daysFromNow as D, makeBooking, makeHomestay, makeRoom, makeUser, resetDb } from './helpers';

const app = createApp();
const auth = (t: string) => ({ Authorization: `Bearer ${t}` });

type U = Awaited<ReturnType<typeof makeUser>>;
let guestA: U, guestB: U, host: U, otherHost: U, admin: U;
let roomId: number;
let homestayId: number;

beforeEach(async () => {
  await resetDb();
  guestA = await makeUser('guest');
  guestB = await makeUser('guest');
  host = await makeUser('host');
  otherHost = await makeUser('host');
  admin = await makeUser('admin');
  homestayId = (await makeHomestay(host.user.id)).id;
  roomId = (await makeRoom(homestayId, { capacity: 2, pricePerNight: 500_000, weekendPrice: null })).id;
});
afterAll(() => prisma.$disconnect());

const book = (u: U, body: Record<string, unknown>) => request(app).post('/api/v1/bookings').set(auth(u.token)).send(body);

describe('POST /bookings', () => {
  it('creates a pending booking with computed totalPrice and HS code', async () => {
    const r = await book(guestA, { roomId, checkIn: D(10), checkOut: D(13), numGuests: 2, note: 'đến muộn' });
    expect(r.status).toBe(201);
    expect(r.body.data).toMatchObject({
      roomId,
      guestId: guestA.user.id,
      checkIn: D(10),
      checkOut: D(13),
      numGuests: 2,
      totalPrice: 1_500_000,
      status: 'pending',
      note: 'đến muộn',
    });
    expect(r.body.data.code).toMatch(/^HS[A-Z0-9]{6}$/);
  });

  it('two concurrent requests for the same room and dates → exactly one 201 and one 409 BOOKING_OVERLAP', async () => {
    const body = { roomId, checkIn: D(20), checkOut: D(22), numGuests: 1 };
    const [a, b] = await Promise.all([book(guestA, body), book(guestB, body)]);
    expect([a.status, b.status].sort()).toEqual([201, 409]);
    const loser = a.status === 409 ? a : b;
    expect(loser.body.error.code).toBe('BOOKING_OVERLAP');
    expect(await prisma.booking.count({ where: { roomId } })).toBe(1);
  });

  it('overlap with an existing booking → 409; adjacent stay is fine', async () => {
    await makeBooking(roomId, guestB.user.id, D(10), D(12));
    expect((await book(guestA, { roomId, checkIn: D(11), checkOut: D(14), numGuests: 1 })).status).toBe(409);
    expect((await book(guestA, { roomId, checkIn: D(12), checkOut: D(14), numGuests: 1 })).status).toBe(201);
  });

  it('over capacity → 400 OVER_CAPACITY', async () => {
    const r = await book(guestA, { roomId, checkIn: D(5), checkOut: D(6), numGuests: 3 });
    expect(r.status).toBe(400);
    expect(r.body.error.code).toBe('OVER_CAPACITY');
  });

  it('soft-deleted, missing or unpublished room → 404', async () => {
    const deleted = await makeRoom(homestayId, { deletedAt: new Date() });
    expect((await book(guestA, { roomId: deleted.id, checkIn: D(5), checkOut: D(6), numGuests: 1 })).status).toBe(404);
    expect((await book(guestA, { roomId: 99999, checkIn: D(5), checkOut: D(6), numGuests: 1 })).status).toBe(404);
    const hidden = await makeRoom((await makeHomestay(host.user.id, { status: 'hidden' })).id);
    expect((await book(guestA, { roomId: hidden.id, checkIn: D(5), checkOut: D(6), numGuests: 1 })).status).toBe(404);
  });

  it('inactive room → 409 ROOM_UNAVAILABLE; invalid dates → 400 INVALID_DATES; host cannot book → 403', async () => {
    const inactive = await makeRoom(homestayId, { status: 'inactive' });
    const r = await book(guestA, { roomId: inactive.id, checkIn: D(5), checkOut: D(6), numGuests: 1 });
    expect(r.status).toBe(409);
    expect(r.body.error.code).toBe('ROOM_UNAVAILABLE');
    const bad = await book(guestA, { roomId, checkIn: D(6), checkOut: D(5), numGuests: 1 });
    expect(bad.body.error.code).toBe('INVALID_DATES');
    expect((await book(host, { roomId, checkIn: D(5), checkOut: D(6), numGuests: 1 })).status).toBe(403);
  });
});

describe('reading bookings', () => {
  it('GET /bookings/mine includes the room cover image (first by sortOrder), not the image list', async () => {
    await addImages(roomId, ['a.jpg', 'b.jpg']);
    await makeBooking(roomId, guestA.user.id, D(10), D(12));
    const res = await request(app).get('/api/v1/bookings/mine').set(auth(guestA.token));
    expect(res.status).toBe(200);
    expect(res.body.data[0].room.coverImage).toBe('a.jpg');
    expect(res.body.data[0].room.images).toBeUndefined();
  });


  it('GET /bookings/mine lists only own bookings, filters by status, paginates', async () => {
    await makeBooking(roomId, guestA.user.id, D(1), D(2), { status: 'pending' });
    await makeBooking(roomId, guestA.user.id, D(3), D(4), { status: 'confirmed' });
    await makeBooking(roomId, guestB.user.id, D(5), D(6));
    const all = await request(app).get('/api/v1/bookings/mine').set(auth(guestA.token));
    expect(all.status).toBe(200);
    expect(all.body.data).toHaveLength(2);
    expect(all.body.meta.total).toBe(2);
    expect(all.body.data[0].room).toMatchObject({ id: roomId, homestay: { id: homestayId } });
    const pending = await request(app).get('/api/v1/bookings/mine').query({ status: 'pending' }).set(auth(guestA.token));
    expect(pending.body.data).toHaveLength(1);
  });

  it('GET /bookings/mine tells which stays wait for the host to approve a late cancel (cancelRequested)', async () => {
    const late = await makeBooking(roomId, guestA.user.id, D(2), D(3), { status: 'confirmed' });
    const other = await makeBooking(roomId, guestA.user.id, D(30), D(31), { status: 'confirmed' });
    await request(app).post(`/api/v1/bookings/${late.id}/cancel`).set(auth(guestA.token)).send({});
    const res = await request(app).get('/api/v1/bookings/mine').set(auth(guestA.token));
    const byId = Object.fromEntries(res.body.data.map((b: { id: number; cancelRequested: boolean }) => [b.id, b.cancelRequested]));
    expect(byId).toEqual({ [late.id]: true, [other.id]: false });
  });

  it('GET /bookings/mine gives the host contact only once the host has confirmed', async () => {
    const pending = await makeBooking(roomId, guestA.user.id, D(10), D(11), { status: 'pending' });
    const confirmed = await makeBooking(roomId, guestA.user.id, D(20), D(21), { status: 'confirmed' });
    const res = await request(app).get('/api/v1/bookings/mine').set(auth(guestA.token));
    const byId = Object.fromEntries(res.body.data.map((b: { id: number; host: unknown }) => [b.id, b.host]));
    expect(byId).toEqual({ [pending.id]: null, [confirmed.id]: { name: host.user.name, phone: host.user.phone } });
  });

  it('GET /bookings/mine gives the review of each stay and whether it can still be changed', async () => {
    const done = await makeBooking(roomId, guestA.user.id, D(-5), D(-3), { status: 'completed' });
    const replied = await makeBooking(roomId, guestA.user.id, D(-15), D(-13), { status: 'completed' });
    const open = await makeBooking(roomId, guestA.user.id, D(-9), D(-7), { status: 'completed' });
    const review = await prisma.review.create({ data: { bookingId: done.id, rating: 4, comment: 'Ổn' } });
    const answered = await prisma.review.create({ data: { bookingId: replied.id, rating: 5, comment: 'Thích', hostReply: 'Cảm ơn bạn' } });
    const res = await request(app).get('/api/v1/bookings/mine').set(auth(guestA.token));
    const byId = Object.fromEntries(res.body.data.map((b: { id: number; review: object | null }) => [b.id, b.review]));
    expect(byId).toEqual({
      [done.id]: { id: review.id, rating: 4, comment: 'Ổn', canEdit: true },
      [replied.id]: { id: answered.id, rating: 5, comment: 'Thích', canEdit: false },
      [open.id]: null,
    });
  });

  it('GET /bookings/:id says whether cancelling now is free', async () => {
    const freeOf = async (booking: { id: number }) =>
      (await request(app).get(`/api/v1/bookings/${booking.id}`).set(auth(guestA.token))).body.data.freeCancellation;
    expect(await freeOf(await makeBooking(roomId, guestA.user.id, D(1), D(2)))).toBe(false);
    expect(await freeOf(await makeBooking(roomId, guestA.user.id, D(40), D(41)))).toBe(true);
    expect(await freeOf(await makeBooking(roomId, guestA.user.id, D(3), D(4), { status: 'pending' }))).toBe(true);
  });

  it('GET /bookings/:idOrCode — owner, homestay host and admin see it; other guest and other host get 404', async () => {
    const b = await makeBooking(roomId, guestA.user.id, D(1), D(2));
    for (const u of [guestA, host, admin]) {
      const r = await request(app).get(`/api/v1/bookings/${b.id}`).set(auth(u.token));
      expect(r.status).toBe(200);
    }
    const byCode = await request(app).get(`/api/v1/bookings/${b.code}`).set(auth(guestA.token));
    expect(byCode.body.data.id).toBe(b.id);
    for (const u of [guestB, otherHost]) {
      const r = await request(app).get(`/api/v1/bookings/${b.id}`).set(auth(u.token));
      expect(r.status).toBe(404);
    }
    expect((await request(app).get(`/api/v1/bookings/${b.code}`).set(auth(guestB.token))).status).toBe(404);
    expect((await request(app).get(`/api/v1/bookings/${b.id}`)).status).toBe(401);
  });

  it('GET /host/bookings lists bookings of the host homestays only', async () => {
    const otherRoom = await makeRoom((await makeHomestay(otherHost.user.id)).id);
    await makeBooking(roomId, guestA.user.id, D(1), D(2), { status: 'pending' });
    await makeBooking(otherRoom.id, guestA.user.id, D(1), D(2));
    const r = await request(app).get('/api/v1/host/bookings').set(auth(host.token));
    expect(r.status).toBe(200);
    expect(r.body.data).toHaveLength(1);
    expect(r.body.data[0].roomId).toBe(roomId);
    expect((await request(app).get('/api/v1/host/bookings').set(auth(guestA.token))).status).toBe(403);
  });
});

describe('PATCH /bookings/:id', () => {
  it('changing dates of a pending booking recalculates price (a confirmed one: date-change.test.ts)', async () => {
    const b = await makeBooking(roomId, guestA.user.id, D(10), D(11), { status: 'pending', totalPrice: 500_000 });
    const r = await request(app).patch(`/api/v1/bookings/${b.id}`).set(auth(guestA.token)).send({ checkIn: D(10), checkOut: D(13) });
    expect(r.status).toBe(200);
    expect(r.body.data).toMatchObject({ checkOut: D(13), totalPrice: 1_500_000, status: 'pending' });
  });

  it('past the free cancellation days, a confirmed booking cannot change dates (that would skip the host approval)', async () => {
    const b = await makeBooking(roomId, guestA.user.id, D(2), D(4), { status: 'confirmed' }); // policy moderate: 5 days
    const patch = (body: object) => request(app).patch(`/api/v1/bookings/${b.id}`).set(auth(guestA.token)).send(body);
    const moved = await patch({ checkIn: D(20), checkOut: D(22) });
    expect(moved.status).toBe(409);
    expect(moved.body.error.code).toBe('LATE_CHANGE');
    expect((await patch({ numGuests: 1 })).status).toBe(200);
  });

  it('extending into own dates is fine; overlapping another booking → 409', async () => {
    const mine = await makeBooking(roomId, guestA.user.id, D(10), D(12), { status: 'pending' });
    await makeBooking(roomId, guestB.user.id, D(14), D(16));
    expect((await request(app).patch(`/api/v1/bookings/${mine.id}`).set(auth(guestA.token)).send({ checkOut: D(13) })).status).toBe(200);
    const clash = await request(app).patch(`/api/v1/bookings/${mine.id}`).set(auth(guestA.token)).send({ checkOut: D(15) });
    expect(clash.status).toBe(409);
    expect(clash.body.error.code).toBe('BOOKING_OVERLAP');
  });

  it('note-only change keeps confirmed status; numGuests over capacity → 400', async () => {
    const b = await makeBooking(roomId, guestA.user.id, D(10), D(11), { status: 'confirmed' });
    const r = await request(app).patch(`/api/v1/bookings/${b.id}`).set(auth(guestA.token)).send({ note: 'có trẻ em' });
    expect(r.body.data).toMatchObject({ status: 'confirmed', note: 'có trẻ em' });
    const over = await request(app).patch(`/api/v1/bookings/${b.id}`).set(auth(guestA.token)).send({ numGuests: 5 });
    expect(over.body.error.code).toBe('OVER_CAPACITY');
  });

  it('only the owner may edit (others 404); cancelled booking → 409 INVALID_STATUS', async () => {
    const b = await makeBooking(roomId, guestA.user.id, D(10), D(11));
    expect((await request(app).patch(`/api/v1/bookings/${b.id}`).set(auth(guestB.token)).send({ note: 'x' })).status).toBe(404);
    const c = await makeBooking(roomId, guestA.user.id, D(20), D(21), { status: 'cancelled' });
    const r = await request(app).patch(`/api/v1/bookings/${c.id}`).set(auth(guestA.token)).send({ note: 'x' });
    expect(r.status).toBe(409);
    expect(r.body.error.code).toBe('INVALID_STATUS');
  });
});

describe('confirm / reject', () => {
  it('homestay host confirms a pending booking', async () => {
    const b = await makeBooking(roomId, guestA.user.id, D(10), D(11), { status: 'pending' });
    const r = await request(app).post(`/api/v1/bookings/${b.id}/confirm`).set(auth(host.token));
    expect(r.status).toBe(200);
    expect(r.body.data.status).toBe('confirmed');
  });

  it('host rejects with a reason', async () => {
    const b = await makeBooking(roomId, guestA.user.id, D(10), D(11), { status: 'pending' });
    const r = await request(app).post(`/api/v1/bookings/${b.id}/reject`).set(auth(host.token)).send({ reason: 'Bảo trì' });
    expect(r.status).toBe(200);
    expect(r.body.data).toMatchObject({ status: 'rejected', statusReason: 'Bảo trì' });
    expect((await request(app).post(`/api/v1/bookings/${b.id}/reject`).set(auth(host.token)).send({})).status).toBe(409);
  });

  it('confirming a cancelled booking → 409 INVALID_STATUS', async () => {
    const b = await makeBooking(roomId, guestA.user.id, D(10), D(11), { status: 'cancelled' });
    const r = await request(app).post(`/api/v1/bookings/${b.id}/confirm`).set(auth(host.token));
    expect(r.status).toBe(409);
    expect(r.body.error.code).toBe('INVALID_STATUS');
  });

  it('other host → 404, guest → 403', async () => {
    const b = await makeBooking(roomId, guestA.user.id, D(10), D(11), { status: 'pending' });
    expect((await request(app).post(`/api/v1/bookings/${b.id}/confirm`).set(auth(otherHost.token))).status).toBe(404);
    expect((await request(app).post(`/api/v1/bookings/${b.id}/confirm`).set(auth(guestA.token))).status).toBe(403);
  });
});

describe('expireStalePending', () => {
  it('cancels pending bookings whose check-in day has passed, and nothing else', async () => {
    const stale = await makeBooking(roomId, guestA.user.id, D(-2), D(1), { status: 'pending' });
    const today = await makeBooking(roomId, guestA.user.id, D(1), D(2), { status: 'pending', checkIn: new Date(`${D(0)}T00:00:00Z`) });
    const future = await makeBooking(roomId, guestB.user.id, D(5), D(6), { status: 'pending' });
    const confirmed = await makeBooking(roomId, guestB.user.id, D(-5), D(-3));

    expect(await expireStalePending()).toBe(1);

    const status = async (id: number) => (await prisma.booking.findUniqueOrThrow({ where: { id } })).status;
    expect(await prisma.booking.findUniqueOrThrow({ where: { id: stale.id } })).toMatchObject({ status: 'cancelled', statusReason: EXPIRED_REASON });
    expect(await status(today.id)).toBe('pending');
    expect(await status(future.id)).toBe('pending');
    expect(await status(confirmed.id)).toBe('confirmed');
  });
});

import request from 'supertest';
import { createApp } from '../src/app';
import { prisma } from '../src/config/prisma';
import { daysFromNow as D, makeBooking, makeHomestay, makeRoom, makeUser, resetDb } from './helpers';

const app = createApp();
const auth = (token: string) => ({ Authorization: `Bearer ${token}` });

type TestUser = Awaited<ReturnType<typeof makeUser>>;
let guest: TestUser, host: TestUser, otherHost: TestUser;
let roomId: number;

beforeEach(async () => {
  await resetDb();
  guest = await makeUser('guest');
  host = await makeUser('host');
  otherHost = await makeUser('host');
  roomId = (await makeRoom((await makeHomestay(host.user.id)).id, { name: 'Phòng A' })).id;
});
afterAll(() => prisma.$disconnect());

const block = (user: TestUser, body: object) => request(app).post(`/api/v1/rooms/${roomId}/blocks`).set(auth(user.token)).send(body);
const unblock = (user: TestUser, blockId: number) => request(app).delete(`/api/v1/rooms/${roomId}/blocks/${blockId}`).set(auth(user.token));
const book = (checkIn: string, checkOut: string) =>
  request(app).post('/api/v1/bookings').set(auth(guest.token)).send({ roomId, checkIn, checkOut, numGuests: 1 });
const availability = (checkIn: string, checkOut: string) => request(app).get(`/api/v1/rooms/${roomId}/availability`).query({ checkIn, checkOut });
const searchTotal = async (checkIn: string, checkOut: string) =>
  (await request(app).get('/api/v1/rooms/search').query({ checkIn, checkOut })).body.meta.total;
const calendarRoom = async () => (await request(app).get('/api/v1/host/calendar').set(auth(host.token))).body.data.rooms[0];
const freeTonight = async () => (await request(app).get('/api/v1/host/overview').set(auth(host.token))).body.data.freeTonight;

describe('host closes a room for some days', () => {
  it('guests cannot find or book the closed nights, but the days around them stay open', async () => {
    const closed = await block(host, { from: D(5), to: D(7), reason: 'Sửa mái' });
    expect(closed.status).toBe(201);
    expect(closed.body.data).toMatchObject({ roomId, from: D(5), to: D(7), reason: 'Sửa mái' });

    const refused = await book(D(7), D(9));
    expect(refused.status).toBe(409);
    expect(refused.body.error).toMatchObject({ code: 'BOOKING_OVERLAP', message: 'Phòng không nhận khách trong khoảng ngày này' });
    expect(await searchTotal(D(6), D(7))).toBe(0);
    expect((await availability(D(4), D(6))).body.data).toMatchObject({ available: false, closedByHost: true });

    expect(await searchTotal(D(3), D(5))).toBe(1);
    expect((await availability(D(8), D(9))).body.data).toMatchObject({ available: true, closedByHost: false });
    expect((await book(D(3), D(5))).status).toBe(201); // khách trả phòng đúng ngày bắt đầu chặn
    expect((await book(D(8), D(9))).status).toBe(201); // ngày sau đêm chặn cuối cùng
  });

  it('opening the days again makes them bookable', async () => {
    const { id } = (await block(host, { from: D(5), to: D(5) })).body.data;
    expect((await unblock(host, id)).status).toBe(200);
    expect((await book(D(5), D(6))).status).toBe(201);
    expect((await unblock(host, id)).status).toBe(404);
  });

  it('a guest cannot move a booking onto closed days', async () => {
    const booking = await makeBooking(roomId, guest.user.id, D(20), D(21), { status: 'pending' });
    await block(host, { from: D(25), to: D(26) });
    const moved = await request(app)
      .patch(`/api/v1/bookings/${booking.id}`)
      .set(auth(guest.token))
      .send({ checkIn: D(25), checkOut: D(27) });
    expect(moved.status).toBe(409);
  });

  it('days with a booking, also one still waiting, cannot be closed', async () => {
    const booking = await makeBooking(roomId, guest.user.id, D(5), D(7), { status: 'pending' });
    const refused = await block(host, { from: D(6), to: D(8) });
    expect(refused.status).toBe(409);
    expect(refused.body.error.code).toBe('ROOM_HAS_BOOKINGS');
    expect(refused.body.error.message).toContain(booking.code);
    expect((await block(host, { from: D(7), to: D(8) })).status).toBe(201); // khách trả phòng ngày này
  });

  it('days already closed cannot be closed twice', async () => {
    await block(host, { from: D(5), to: D(7) });
    const again = await block(host, { from: D(7), to: D(9) });
    expect(again.status).toBe(409);
    expect(again.body.error.code).toBe('ALREADY_BLOCKED');
  });

  it('refuses past days, days in the wrong order and very long periods', async () => {
    for (const body of [{ from: D(-1), to: D(2) }, { from: D(5), to: D(4) }, { from: D(1), to: D(400) }]) {
      const r = await block(host, body);
      expect(r.status).toBe(400);
      expect(r.body.error.code).toBe('INVALID_DATES');
    }
  });

  it('only the host of the room may close and open days', async () => {
    expect((await block(guest, { from: D(5), to: D(5) })).status).toBe(403);
    expect((await block(otherHost, { from: D(5), to: D(5) })).status).toBe(403);
    const { id } = (await block(host, { from: D(5), to: D(5) })).body.data;
    expect((await unblock(otherHost, id)).status).toBe(403);
  });

  it('the calendar shows the closed days and tonight counts one room less', async () => {
    expect(await freeTonight()).toBe(1);
    const { id } = (await block(host, { from: D(0), to: D(2), reason: 'Sửa mái' })).body.data;
    await block(host, { from: D(20), to: D(21) }); // ngoài 14 ngày đang xem
    expect((await calendarRoom()).blocks).toEqual([{ id, from: D(0), to: D(2), reason: 'Sửa mái' }]);
    expect(await freeTonight()).toBe(0);
  });
});

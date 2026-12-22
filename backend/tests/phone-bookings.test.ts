import request from 'supertest';
import { createApp } from '../src/app';
import { prisma } from '../src/config/prisma';
import { daysFromNow as D, makeBooking, makeHomestay, makeRoom, makeUser, resetDb } from './helpers';

const app = createApp();
const auth = (token: string) => ({ Authorization: `Bearer ${token}` });

type TestUser = Awaited<ReturnType<typeof makeUser>>;
let guest: TestUser, host: TestUser, otherHost: TestUser, admin: TestUser;
let roomId: number;

beforeEach(async () => {
  await resetDb();
  guest = await makeUser('guest');
  host = await makeUser('host');
  otherHost = await makeUser('host');
  admin = await makeUser('admin');
  roomId = (await makeRoom((await makeHomestay(host.user.id)).id, { pricePerNight: 500_000, capacity: 2 })).id;
});
afterAll(() => prisma.$disconnect());

const stay = () => ({ roomId, checkIn: D(0), checkOut: D(2), numGuests: 2, guestName: 'Cô Hạnh', guestPhone: '0912 345 678' });
const add = (user: TestUser, body: object = {}) => request(app).post('/api/v1/host/bookings').set(auth(user.token)).send({ ...stay(), ...body });
const get = async (user: TestUser, path: string) => (await request(app).get(`/api/v1${path}`).set(auth(user.token))).body.data;
const press = (id: number, action: string, body = {}) => request(app).post(`/api/v1/bookings/${id}/${action}`).set(auth(host.token)).send(body);

describe('host enters a booking for a guest who called', () => {
  it('is confirmed at once, priced by the room, and holds the nights', async () => {
    const added = await add(host, { note: 'Đến muộn' });
    expect(added.status).toBe(201);
    expect(added.body.data).toMatchObject({
      status: 'confirmed',
      checkIn: D(0),
      checkOut: D(2),
      totalPrice: 1_000_000,
      note: 'Đến muộn',
      guestId: null,
      guest: { id: null, name: 'Cô Hạnh', phone: '0912 345 678' },
    });
    expect(added.body.data.code).toMatch(/^HS[A-Z0-9]{6}$/);

    const taken = await request(app)
      .post('/api/v1/bookings')
      .set(auth(guest.token))
      .send({ roomId, checkIn: D(1), checkOut: D(3), numGuests: 1 });
    expect(taken.body.error.code).toBe('BOOKING_OVERLAP');
  });

  it('takes the price agreed on the phone, and the phone number is optional', async () => {
    const added = await add(host, { totalPrice: 850_000, guestPhone: '' });
    expect(added.body.data).toMatchObject({ totalPrice: 850_000, guest: { name: 'Cô Hạnh', phone: null } });
  });

  it('shows the guest on every host page', async () => {
    const { id } = (await add(host)).body.data;
    expect((await get(host, '/host/bookings'))[0]).toMatchObject({ id, guestId: null, guest: { name: 'Cô Hạnh', phone: '0912 345 678' } });
    expect((await get(host, '/host/overview')).arrivals[0].guest).toMatchObject({ name: 'Cô Hạnh', phone: '0912 345 678' });
    expect((await get(host, '/host/calendar')).rooms[0].bookings[0].guestName).toBe('Cô Hạnh');
    expect(await get(guest, '/bookings/mine')).toEqual([]);
  });

  it('checks in, checks out and cancels like any booking', async () => {
    const first = (await add(host)).body.data;
    expect((await press(first.id, 'check-in')).body.data.status).toBe('checked_in');
    expect((await press(first.id, 'check-out')).body.data.status).toBe('completed');
    const second = (await add(host, { checkIn: D(5), checkOut: D(6) })).body.data;
    expect((await press(second.id, 'host-cancel', { reason: 'Khách đổi ý' })).body.data.status).toBe('cancelled');
  });

  it('the admin sees it and finds it by the name or the phone of the guest', async () => {
    const { id } = (await add(host)).body.data;
    for (const q of ['Hạnh', '0912']) {
      const found = await get(admin, `/admin/bookings?q=${encodeURIComponent(q)}`);
      expect(found).toHaveLength(1);
      expect(found[0]).toMatchObject({ id, guest: { id: null, name: 'Cô Hạnh', email: null, phone: '0912 345 678' } });
    }
    expect((await get(admin, `/admin/bookings/${id}`)).guest.name).toBe('Cô Hạnh');
  });

  it('nobody else can open it', async () => {
    const { code } = (await add(host)).body.data;
    for (const user of [guest, otherHost]) {
      expect((await request(app).get(`/api/v1/bookings/${code}`).set(auth(user.token))).status).toBe(404);
    }
  });

  it('refuses taken or closed nights, too many people, a paused room and past days', async () => {
    await makeBooking(roomId, guest.user.id, D(5), D(6), { status: 'pending' });
    await prisma.roomBlock.create({ data: { roomId, firstNight: new Date(D(8)), lastNight: new Date(D(8)) } });
    const codeOf = async (body: object) => (await add(host, body)).body.error.code;
    expect(await codeOf({ checkIn: D(5), checkOut: D(6) })).toBe('BOOKING_OVERLAP');
    expect(await codeOf({ checkIn: D(8), checkOut: D(9) })).toBe('BOOKING_OVERLAP');
    expect(await codeOf({ numGuests: 3 })).toBe('OVER_CAPACITY');
    expect(await codeOf({ checkIn: D(-1) })).toBe('INVALID_DATES');
    expect(await codeOf({ guestName: ' ' })).toBe('VALIDATION_ERROR');
    expect(await codeOf({ guestPhone: 'abc' })).toBe('VALIDATION_ERROR');
    await prisma.room.update({ where: { id: roomId }, data: { status: 'inactive' } });
    expect(await codeOf({})).toBe('ROOM_UNAVAILABLE');
  });

  it("only for the host's own rooms", async () => {
    expect((await add(guest)).status).toBe(403);
    expect((await add(otherHost)).status).toBe(403);
  });
});

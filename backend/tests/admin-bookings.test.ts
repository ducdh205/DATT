import request from 'supertest';
import { createApp } from '../src/app';
import { prisma } from '../src/config/prisma';
import { daysFromNow as D, makeBooking, makeHomestay, makeRoom, makeUser, resetDb } from './helpers';

const app = createApp();
const auth = (t: string) => ({ Authorization: `Bearer ${t}` });

type U = Awaited<ReturnType<typeof makeUser>>;
let admin: U, guest: U, guestB: U, host: U, otherHost: U;
let roomId: number, otherRoomId: number;

beforeEach(async () => {
  await resetDb();
  admin = await makeUser('admin');
  guest = await makeUser('guest', { email: 'khach.mot@test.local' });
  guestB = await makeUser('guest');
  host = await makeUser('host');
  otherHost = await makeUser('host');
  roomId = (await makeRoom((await makeHomestay(host.user.id)).id)).id;
  otherRoomId = (await makeRoom((await makeHomestay(otherHost.user.id)).id)).id;
});
afterAll(() => prisma.$disconnect());

const list = (qs = '') => request(app).get(`/api/v1/admin/bookings${qs}`).set(auth(admin.token));
const cancel = (id: number, body: Record<string, unknown> = { reason: 'Lừa đảo' }) =>
  request(app).post(`/api/v1/admin/bookings/${id}/cancel`).set(auth(admin.token)).send(body);
const ids = (r: { body: { data: { id: number }[] } }) => r.body.data.map((b) => b.id);

describe('admin bookings', () => {
  it('finds a booking by code (any case) and by part of the guest email, with guest and host info', async () => {
    const a = await makeBooking(roomId, guest.user.id, D(5), D(6));
    const b = await makeBooking(roomId, guestB.user.id, D(7), D(8));
    const byCode = await list(`?q=${a.code.toLowerCase()}`);
    expect(byCode.status).toBe(200);
    expect(ids(byCode)).toEqual([a.id]);
    expect(byCode.body.data[0]).toMatchObject({
      guest: { id: guest.user.id, email: 'khach.mot@test.local' },
      room: { homestay: { host: { id: host.user.id, status: 'active' } } },
    });
    expect(ids(await list('?q=khach.mot'))).toEqual([a.id]);
    expect(ids(await list())).toEqual([b.id, a.id]); // newest check-in first
  });

  it('finds a booking by guest name or phone, but not by the middle of an email', async () => {
    const named = await makeUser('guest', { name: 'Hồ Văn Hà', phone: '0911222333', email: 'ha@test.local' });
    const a = await makeBooking(roomId, named.user.id, D(5), D(6));
    await makeBooking(roomId, guest.user.id, D(7), D(8));
    const byName = await list(`?q=${encodeURIComponent('Hồ')}`);
    expect(ids(byName)).toEqual([a.id]);
    expect(byName.body.data[0].guest.phone).toBe('0911222333');
    expect(ids(await list('?q=0911222'))).toEqual([a.id]);
    expect(ids(await list('?q=test.local'))).toEqual([]);
  });

  it('lists work still to come soonest first: pending, from a date, or of locked hosts', async () => {
    const late = await makeBooking(roomId, guest.user.id, D(20), D(21), { status: 'pending' });
    const soon = await makeBooking(roomId, guest.user.id, D(5), D(6), { status: 'pending' });
    expect(ids(await list('?status=pending'))).toEqual([soon.id, late.id]);
    expect(ids(await list(`?from=${D(0)}`))).toEqual([soon.id, late.id]);
    expect(ids(await list())).toEqual([late.id, soon.id]);
  });

  it('filters by status and check-in range (inclusive)', async () => {
    const a = await makeBooking(roomId, guest.user.id, D(5), D(6), { status: 'pending' });
    const b = await makeBooking(roomId, guest.user.id, D(10), D(11));
    expect(ids(await list('?status=pending'))).toEqual([a.id]);
    expect(ids(await list(`?from=${D(10)}&to=${D(10)}`))).toEqual([b.id]);
  });

  it('dateBy=createdAt filters by the day the booking was made, in Vietnam time', async () => {
    const make = async (createdAt: string) => {
      const booking = await makeBooking(roomId, guest.user.id, D(5), D(6), { status: 'cancelled' });
      await prisma.booking.update({ where: { id: booking.id }, data: { createdAt: new Date(createdAt) } });
      return booking.id;
    };
    const first = await make('2026-11-30T17:30:00Z'); // 0:30 ngày 1/12 ở Việt Nam
    const last = await make('2026-12-31T16:30:00Z'); // 23:30 ngày 31/12
    await make('2026-11-30T16:30:00Z'); // 23:30 ngày 30/11
    await make('2026-12-31T17:30:00Z'); // 0:30 ngày 1/1
    expect(ids(await list('?dateBy=createdAt&from=2026-12-01&to=2026-12-31'))).toEqual([last, first]);
  });

  it('stage: upcoming = still to come, stayed = the guest came; homestayId keeps one homestay', async () => {
    const pending = await makeBooking(roomId, guest.user.id, D(5), D(6), { status: 'pending' });
    const confirmed = await makeBooking(otherRoomId, guest.user.id, D(7), D(8));
    await makeBooking(roomId, guest.user.id, D(-3), D(-2)); // quá ngày mà chưa chốt
    const inHouse = await makeBooking(roomId, guest.user.id, D(-1), D(1), { status: 'checked_in' });
    const done = await makeBooking(roomId, guest.user.id, D(-9), D(-8), { status: 'completed' });
    expect(ids(await list('?stage=upcoming'))).toEqual([pending.id, confirmed.id]);
    expect(ids(await list('?stage=stayed'))).toEqual([inHouse.id, done.id]);
    const { homestayId } = await prisma.room.findUniqueOrThrow({ where: { id: otherRoomId } });
    expect(ids(await list(`?stage=upcoming&homestayId=${homestayId}`))).toEqual([confirmed.id]);
  });

  it('detail returns the note, status reason and stay times', async () => {
    const a = await makeBooking(roomId, guest.user.id, D(5), D(6), { note: 'Đến muộn', statusReason: null });
    const r = await request(app).get(`/api/v1/admin/bookings/${a.id}`).set(auth(admin.token));
    expect(r.status).toBe(200);
    expect(r.body.data).toMatchObject({ id: a.id, note: 'Đến muộn', checkedInAt: null, checkedOutAt: null, guest: { id: guest.user.id } });
    expect((await request(app).get('/api/v1/admin/bookings/999999').set(auth(admin.token))).status).toBe(404);
  });

  it('cancels a pending or confirmed booking with "Admin hủy: <reason>"', async () => {
    const p = await makeBooking(roomId, guest.user.id, D(5), D(6), { status: 'pending' });
    const c = await makeBooking(roomId, guest.user.id, D(8), D(9));
    const r = await cancel(p.id);
    expect(r.status).toBe(200);
    expect(r.body.data).toMatchObject({ id: p.id, status: 'cancelled', statusReason: 'Admin hủy: Lừa đảo' });
    expect((await cancel(c.id)).body.data.status).toBe('cancelled');
  });

  it.each(['checked_in', 'completed', 'cancelled', 'rejected'] as const)('cancel a %s booking → 409, unchanged', async (status) => {
    const b = await makeBooking(roomId, guest.user.id, D(-1), D(1), { status });
    const r = await cancel(b.id);
    expect(r.status).toBe(409);
    expect(r.body.error.code).toBe('INVALID_STATUS');
    expect((await prisma.booking.findUniqueOrThrow({ where: { id: b.id } })).status).toBe(status);
  });

  it('cancel needs a reason → 400; unknown booking → 404', async () => {
    const b = await makeBooking(roomId, guest.user.id, D(5), D(6));
    expect((await cancel(b.id, { reason: '' })).status).toBe(400);
    expect((await cancel(999_999)).status).toBe(404);
  });

  it("rejects the booking's pending late-cancellation request", async () => {
    const b = await makeBooking(roomId, guest.user.id, D(1), D(3));
    const ar = await prisma.approvalRequest.create({
      data: { type: 'late_cancellation', payload: { bookingId: b.id }, requestedBy: guest.user.id, status: 'pending' },
    });
    expect((await cancel(b.id)).status).toBe(200);
    const after = await prisma.approvalRequest.findUniqueOrThrow({ where: { id: ar.id } });
    expect(after).toMatchObject({ status: 'rejected', decisionReason: 'Đơn đã được admin hủy', decidedBy: admin.user.id });
    expect(after.decidedAt).not.toBeNull();
  });

  it('lockedHost=true lists upcoming bookings of locked hosts only; locking left them confirmed', async () => {
    const mine = await makeBooking(roomId, guest.user.id, D(5), D(6));
    await makeBooking(roomId, guest.user.id, D(-5), D(-4), { status: 'completed' });
    await makeBooking(otherRoomId, guest.user.id, D(5), D(6));
    await request(app).post(`/api/v1/admin/users/${host.user.id}/lock`).set(auth(admin.token)).send({ reason: 'Lừa đảo' });
    const r = await list('?lockedHost=true');
    expect(ids(r)).toEqual([mine.id]);
    expect(r.body.data[0].status).toBe('confirmed');
    expect((await cancel(mine.id)).status).toBe(200);
  });

  it('non-admins → 403', async () => {
    expect((await request(app).get('/api/v1/admin/bookings').set(auth(host.token))).status).toBe(403);
  });
});

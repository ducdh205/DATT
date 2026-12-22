import request from 'supertest';
import { createApp } from '../src/app';
import { prisma } from '../src/config/prisma';
import { makeBooking, makeHomestay, makeRoom, makeUser, resetDb } from './helpers';

const app = createApp();
const auth = (t: string) => ({ Authorization: `Bearer ${t}` });

type U = Awaited<ReturnType<typeof makeUser>>;
let guest: U, host: U, otherHost: U, admin: U;
let homestayId: number;
let roomA: number, roomB: number, otherRoom: number;

beforeEach(async () => {
  await resetDb();
  guest = await makeUser('guest');
  host = await makeUser('host');
  otherHost = await makeUser('host');
  admin = await makeUser('admin');
  const hs = await makeHomestay(host.user.id);
  homestayId = hs.id;
  roomA = (await makeRoom(hs.id)).id;
  roomB = (await makeRoom(hs.id)).id;
  otherRoom = (await makeRoom((await makeHomestay(otherHost.user.id)).id)).id;
});
afterAll(() => prisma.$disconnect());

const stats = (u: U, query: Record<string, string>) => request(app).get('/api/v1/stats/host').set(auth(u.token)).query(query);

describe('GET /stats/host', () => {
  it('sums confirmed and completed bookings by month; cancelled, rejected, pending do not count', async () => {
    await makeBooking(roomA, guest.user.id, '2026-01-10', '2026-01-12', { status: 'completed', totalPrice: 1_000_000 });
    await makeBooking(roomB, guest.user.id, '2026-01-20', '2026-01-21', { status: 'confirmed', totalPrice: 500_000 });
    await makeBooking(roomA, guest.user.id, '2026-02-03', '2026-02-05', { status: 'completed', totalPrice: 2_000_000 });
    await makeBooking(roomA, guest.user.id, '2026-01-25', '2026-01-27', { status: 'cancelled', totalPrice: 9_000_000 });
    await makeBooking(roomB, guest.user.id, '2026-02-10', '2026-02-11', { status: 'rejected', totalPrice: 9_000_000 });
    await makeBooking(roomB, guest.user.id, '2026-02-12', '2026-02-13', { status: 'pending', totalPrice: 9_000_000 });
    await makeBooking(otherRoom, guest.user.id, '2026-01-10', '2026-01-12', { status: 'completed', totalPrice: 7_000_000 });

    const r = await stats(host, { from: '2026-01-01', to: '2026-02-28' });
    expect(r.status).toBe(200);
    expect(r.body.data).toMatchObject({
      revenue: 3_500_000,
      bookings: 3,
      byMonth: [
        { month: '2026-01', revenue: 1_500_000, bookings: 2 },
        { month: '2026-02', revenue: 2_000_000, bookings: 1 },
      ],
    });
    // 2 rooms × 59 nights in the window; 2 + 1 + 2 nights booked
    expect(r.body.data.occupancyRate).toBeCloseTo(5 / 118, 4);
  });

  it('counts only nights inside the window for occupancy, bookings by check-in date', async () => {
    await makeBooking(roomA, guest.user.id, '2026-03-30', '2026-04-03', { status: 'completed', totalPrice: 800_000 });
    const r = await stats(host, { from: '2026-04-01', to: '2026-04-30' });
    expect(r.body.data).toMatchObject({ revenue: 0, bookings: 0, byMonth: [] });
    expect(r.body.data.occupancyRate).toBeCloseTo(2 / 60, 4); // Apr 1 and Apr 2 nights, 2 rooms × 30 nights
  });

  it('splits the money of guests who came from bookings still to come, and by homestay', async () => {
    const quiet = await makeHomestay(host.user.id, { name: 'Nhà Vắng' });
    const second = await makeHomestay(host.user.id, { name: 'Nhà Hai' });
    await makeRoom(quiet.id);
    const roomC = (await makeRoom(second.id)).id;
    await makeBooking(roomA, guest.user.id, '2026-01-10', '2026-01-12', { status: 'completed', totalPrice: 1_000_000 });
    await makeBooking(roomA, guest.user.id, '2026-01-20', '2026-01-21', { status: 'confirmed', totalPrice: 500_000 });
    await makeBooking(roomC, guest.user.id, '2026-02-03', '2026-02-05', { status: 'checked_in', totalPrice: 2_000_000 });

    const { data } = (await stats(host, { from: '2026-01-01', to: '2026-02-28' })).body;
    expect(data).toMatchObject({ revenue: 3_500_000, upcomingRevenue: 500_000 });
    expect(data.byMonth).toEqual([
      { month: '2026-01', revenue: 1_500_000, upcomingRevenue: 500_000, bookings: 2 },
      { month: '2026-02', revenue: 2_000_000, upcomingRevenue: 0, bookings: 1 },
    ]);
    // nhiều tiền đứng trước; homestay không có đơn thì không có trong danh sách
    expect(data.byHomestay).toEqual([
      { id: second.id, name: 'Nhà Hai', revenue: 2_000_000, upcomingRevenue: 0, bookings: 1 },
      { id: homestayId, name: expect.any(String), revenue: 1_500_000, upcomingRevenue: 500_000, bookings: 2 },
    ]);
  });

  it('can look at one homestay only, never at one of another host', async () => {
    await makeBooking(roomA, guest.user.id, '2026-01-10', '2026-01-12', { status: 'completed', totalPrice: 1_000_000 });
    const roomC = (await makeRoom((await makeHomestay(host.user.id)).id)).id;
    await makeBooking(roomC, guest.user.id, '2026-01-10', '2026-01-12', { status: 'completed', totalPrice: 3_000_000 });
    const january = { from: '2026-01-01', to: '2026-01-31', homestayId: String(homestayId) };
    const mine = (await stats(host, january)).body.data;
    expect(mine.revenue).toBe(1_000_000);
    expect(mine.occupancyRate).toBeCloseTo(2 / 62, 4); // homestay này có 2 phòng × 31 đêm
    expect((await stats(otherHost, january)).body.data).toMatchObject({ revenue: 0, byHomestay: [] });
  });

  it('admin sees every homestay; guest → 403; bad range → 400', async () => {
    await makeBooking(roomA, guest.user.id, '2026-01-10', '2026-01-12', { status: 'completed', totalPrice: 1_000_000 });
    await makeBooking(otherRoom, guest.user.id, '2026-01-10', '2026-01-12', { status: 'completed', totalPrice: 7_000_000 });
    expect((await stats(admin, { from: '2026-01-01', to: '2026-01-31' })).body.data.revenue).toBe(8_000_000);
    expect((await stats(guest, { from: '2026-01-01', to: '2026-01-31' })).status).toBe(403);
    expect((await stats(host, { from: '2026-02-01', to: '2026-01-01' })).status).toBe(400);
    expect((await stats(host, { from: '2026-01-01' })).status).toBe(400);
    expect((await stats(host, { from: '2024-01-01', to: '2026-01-31' })).status).toBe(400); // over 366 days
  });
});

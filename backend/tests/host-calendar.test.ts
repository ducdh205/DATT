import request from 'supertest';
import { createApp } from '../src/app';
import { prisma } from '../src/config/prisma';
import { daysFromNow as D, makeBooking, makeHomestay, makeRoom, makeUser, resetDb } from './helpers';

const app = createApp();
const auth = (t: string) => ({ Authorization: `Bearer ${t}` });

type U = Awaited<ReturnType<typeof makeUser>>;
let guest: U, host: U, otherHost: U;
let roomId: number;

beforeEach(async () => {
  await resetDb();
  guest = await makeUser('guest', { name: 'Khách Lan' });
  host = await makeUser('host');
  otherHost = await makeUser('host');
  roomId = (await makeRoom((await makeHomestay(host.user.id)).id, { name: 'Phòng A' })).id;
  await makeRoom((await makeHomestay(otherHost.user.id)).id, { name: 'Phòng khác' });
});
afterAll(() => prisma.$disconnect());

const calendar = (u: U, query: Record<string, string | number> = {}) =>
  request(app).get('/api/v1/host/calendar').set(auth(u.token)).query(query);

describe('GET /host/calendar', () => {
  it('returns 14 days from today and the blocking bookings that touch them', async () => {
    const before = await makeBooking(roomId, guest.user.id, D(-2), D(1), { status: 'checked_in' });
    const edge = await makeBooking(roomId, guest.user.id, D(13), D(16), { status: 'pending' });
    await makeBooking(roomId, guest.user.id, D(14), D(15));
    await makeBooking(roomId, guest.user.id, D(3), D(5), { status: 'cancelled' });

    const r = await calendar(host);
    expect(r.status).toBe(200);
    expect(r.body.data.days).toHaveLength(14);
    expect(r.body.data.days[0]).toBe(D(0));
    expect(r.body.data.days[13]).toBe(D(13));
    expect(r.body.data.rooms).toHaveLength(1);
    const room = r.body.data.rooms[0];
    expect(room).toMatchObject({ id: roomId, name: 'Phòng A', status: 'active' });
    expect(room.bookings.map((b: { id: number }) => b.id)).toEqual([before.id, edge.id]);
    expect(room.bookings[0]).toMatchObject({ status: 'checked_in', checkIn: D(-2), checkOut: D(1), guestName: 'Khách Lan' });
  });

  it('an earlier period shows the stays that were completed', async () => {
    const done = await makeBooking(roomId, guest.user.id, D(-6), D(-4), { status: 'completed' });
    await makeBooking(roomId, guest.user.id, D(-3), D(-2), { status: 'cancelled' });
    const leftEarly = await makeBooking(roomId, guest.user.id, D(-1), D(3), { status: 'completed' }); // room is free again
    const shown = async (from: string) => (await calendar(host, { from })).body.data.rooms[0].bookings.map((b: { id: number }) => b.id);
    expect(await shown(D(-14))).toEqual([done.id]);
    expect(await shown(D(0))).not.toContain(leftEarly.id);
  });

  it('days above 31 → 400', async () => {
    expect((await calendar(host, { days: 40 })).status).toBe(400);
  });

  it("other hosts' rooms are not listed", async () => {
    const r = await calendar(otherHost);
    expect(r.body.data.rooms.map((x: { name: string }) => x.name)).toEqual(['Phòng khác']);
  });
});

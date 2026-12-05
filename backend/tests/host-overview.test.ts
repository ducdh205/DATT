import request from 'supertest';
import { createApp } from '../src/app';
import { prisma } from '../src/config/prisma';
import { daysFromNow as D, makeBooking, makeHomestay, makeRoom, makeUser, resetDb } from './helpers';

const app = createApp();
const auth = (t: string) => ({ Authorization: `Bearer ${t}` });

type U = Awaited<ReturnType<typeof makeUser>>;
let guest: U, host: U, otherHost: U;
let homestayId: number, otherHomestayId: number;
let r1: number, r2: number, r3: number;

beforeEach(async () => {
  await resetDb();
  guest = await makeUser('guest', { name: 'Khách Hà', phone: '0900000001' });
  host = await makeUser('host');
  otherHost = await makeUser('host');
  homestayId = (await makeHomestay(host.user.id)).id;
  otherHomestayId = (await makeHomestay(otherHost.user.id)).id;
  r1 = (await makeRoom(homestayId, { name: 'R1' })).id;
  r2 = (await makeRoom(homestayId, { name: 'R2' })).id;
  r3 = (await makeRoom(homestayId, { name: 'R3' })).id;
  await makeRoom(homestayId, { name: 'R4', status: 'inactive' });

  await makeBooking(r1, guest.user.id, D(0), D(2)); // arrival
  await makeBooking(r2, guest.user.id, D(-2), D(1), { status: 'checked_in' }); // in house
  await makeBooking(r3, guest.user.id, D(-1), D(0), { status: 'checked_in' }); // departs today
  await makeBooking(r3, guest.user.id, D(-3), D(-1)); // stale confirmed
  await makeBooking(r1, guest.user.id, D(5), D(6), { status: 'pending' });
});
afterAll(() => prisma.$disconnect());

const overview = (u: U, query: Record<string, string | number> = {}) =>
  request(app).get('/api/v1/host/overview').set(auth(u.token)).query(query);

describe('GET /host/overview', () => {
  it('splits today into arrivals, in-house and departures', async () => {
    const r = await overview(host);
    expect(r.status).toBe(200);
    const d = r.body.data;
    expect(d.date).toBe(D(0));
    expect(d.arrivals.map((b: { room: { name: string } }) => b.room.name)).toEqual(['R1']);
    expect(d.inHouse.map((b: { room: { name: string } }) => b.room.name)).toEqual(['R2']);
    expect(d.departures.map((b: { room: { name: string } }) => b.room.name)).toEqual(['R3']);
    expect(d.arrivals[0].guest).toEqual({ id: guest.user.id, name: 'Khách Hà', phone: '0900000001' });
    expect(d.arrivals[0].flags).toEqual({ lateArrival: expect.any(Boolean), overdueCheckout: false });
    expect(d.pendingCount).toBe(1);
    expect(d.staleConfirmedCount).toBe(1);
  });

  it('counts rooms free tonight among active rooms', async () => {
    const d = (await overview(host)).body.data;
    expect(d.totalActiveRooms).toBe(3);
    expect(d.freeTonight).toBe(1); // R3 is free after its guest leaves; R1, R2 occupied; R4 inactive
  });

  it("another host's homestayId leaks nothing", async () => {
    const d = (await overview(host, { homestayId: otherHomestayId })).body.data;
    expect(d).toMatchObject({ arrivals: [], inHouse: [], departures: [], pendingCount: 0, staleConfirmedCount: 0, freeTonight: 0, totalActiveRooms: 0 });
    const o = (await overview(otherHost)).body.data;
    expect(o.arrivals).toEqual([]);
    expect(o.totalActiveRooms).toBe(0);
  });

  it('filters by own homestayId', async () => {
    const d = (await overview(host, { homestayId })).body.data;
    expect(d.arrivals).toHaveLength(1);
    expect(d.totalActiveRooms).toBe(3);
  });

  it('guest → 403', async () => {
    expect((await overview(guest)).status).toBe(403);
  });
});

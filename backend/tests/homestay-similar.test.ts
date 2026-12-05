import request from 'supertest';
import { createApp } from '../src/app';
import { prisma } from '../src/config/prisma';
import { FakeNotifier } from './fakes';
import { addImages, daysFromNow as D, makeBooking, makeHomestay, makeReview, makeRoom, makeUser, resetDb } from './helpers';

const app = createApp({ notifier: new FakeNotifier() });

type U = Awaited<ReturnType<typeof makeUser>>;
let host: U, guest: U;
let baseId: number;

beforeEach(async () => {
  await resetDb();
  host = await makeUser('host');
  guest = await makeUser('guest');
  baseId = (await makeHomestay(host.user.id)).id;
  await makeRoom(baseId);
});
afterAll(() => prisma.$disconnect());

/** A published homestay in Đà Lạt (unless overridden) with one active room. */
async function homestay(overrides: Parameters<typeof makeHomestay>[1] = {}) {
  const h = await makeHomestay(host.user.id, overrides);
  const room = await makeRoom(h.id);
  return { id: h.id, roomId: room.id };
}

async function rate(roomId: number, rating: number) {
  const b = await makeBooking(roomId, guest.user.id, D(-10), D(-8), { status: 'completed' });
  await makeReview(b.id, rating);
}

const similar = (id: number) => request(app).get(`/api/v1/homestays/${id}/similar`);
const ids = (body: { data: { id: number }[] }) => body.data.map((h) => h.id);

describe('GET /homestays/:id/similar', () => {
  it('lists published homestays of the same province, excluding itself', async () => {
    const a = await homestay();
    await homestay({ province: 'Huế' });
    await homestay({ status: 'hidden' });
    const r = await similar(baseId);
    expect(r.status).toBe(200);
    expect(ids(r.body)).toEqual([a.id]);
  });

  it('skips homestays without an active room', async () => {
    const d = await makeHomestay(host.user.id);
    await makeRoom(d.id, { status: 'inactive' });
    expect(ids((await similar(baseId)).body)).toEqual([]);
  });

  it("minPrice is the cheapest active room; cover is that room's first photo", async () => {
    const h = await makeHomestay(host.user.id, { name: 'Nhà Thông', district: 'Phường 3' });
    const pricey = await makeRoom(h.id, { pricePerNight: 700_000 });
    await addImages(pricey.id, ['x']);
    const cheap = await makeRoom(h.id, { pricePerNight: 400_000 });
    await addImages(cheap.id, ['p2', 'p1']);
    await makeRoom(h.id, { pricePerNight: 100_000, status: 'inactive' });

    const [item] = (await similar(baseId)).body.data;
    expect(item).toEqual({
      id: h.id,
      name: 'Nhà Thông',
      province: 'Đà Lạt',
      district: 'Phường 3',
      coverImage: 'p2',
      minPrice: 400_000,
      rating: null,
      reviewCount: 0,
    });
  });

  it('rating is homestay-wide; rated first, then by id', async () => {
    const e = await homestay();
    const f = await homestay();
    const g = await homestay();
    await rate(e.roomId, 5);
    await rate(g.roomId, 4);
    const r = await similar(baseId);
    expect(ids(r.body)).toEqual([e.id, g.id, f.id]);
    expect(r.body.data[0]).toMatchObject({ rating: 5, reviewCount: 1 });
    expect(r.body.data[2]).toMatchObject({ rating: null, reviewCount: 0 });
  });

  it('returns at most 8', async () => {
    for (let i = 0; i < 10; i++) await homestay();
    expect((await similar(baseId)).body.data).toHaveLength(8);
  });

  it('unknown or hidden base homestay → 404 for anonymous', async () => {
    const hidden = await homestay({ status: 'hidden' });
    expect((await similar(hidden.id)).status).toBe(404);
    expect((await similar(999999)).status).toBe(404);
  });
});

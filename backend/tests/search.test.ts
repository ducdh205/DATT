import request from 'supertest';
import { createApp } from '../src/app';
import { prisma } from '../src/config/prisma';
import { addAmenities, addImages, daysFromNow, makeBooking, makeHomestay, makeReview, makeRoom, makeUser, resetDb, seedAmenities } from './helpers';

const app = createApp();
const search = (q: Record<string, unknown>) => request(app).get('/api/v1/rooms/search').query(q);
const ids = (res: request.Response) => res.body.data.map((r: { id: number }) => r.id).sort((a: number, b: number) => a - b);

// Day offsets relative to today: booked [D10, D12)
const D = (n: number) => daysFromNow(n);

let guestId: number;
let hostId: number;

beforeEach(async () => {
  await resetDb();
  await seedAmenities();
  guestId = (await makeUser('guest')).user.id;
  hostId = (await makeUser('host')).user.id;
});
afterAll(() => prisma.$disconnect());

describe('GET /rooms/search', () => {
  it('returns coverImage, rating and reviewCount', async () => {
    const hs = await makeHomestay(hostId);
    const a = await makeRoom(hs.id);
    const b = await makeRoom(hs.id);
    await prisma.roomImage.createMany({ data: [{ roomId: a.id, url: 'b.jpg', sortOrder: 1 }, { roomId: a.id, url: 'a.jpg', sortOrder: 0 }] });
    for (const rating of [5, 4]) {
      const bk = await makeBooking(a.id, guestId, D(-20 - rating * 3), D(-19 - rating * 3), { status: 'completed' });
      await makeReview(bk.id, rating);
    }
    const res = await search({});
    const byId = new Map(res.body.data.map((r: { id: number }) => [r.id, r]));
    expect(byId.get(a.id)).toMatchObject({ coverImage: 'a.jpg', rating: 4.5, reviewCount: 2 });
    expect(byId.get(b.id)).toMatchObject({ coverImage: null, rating: null, reviewCount: 0 });
  });


  it('excludes a room with an overlapping confirmed booking; check-out day == check-in day is not an overlap', async () => {
    const hs = await makeHomestay(hostId);
    const booked = await makeRoom(hs.id);
    const free = await makeRoom(hs.id);
    await makeBooking(booked.id, guestId, D(10), D(12));

    const overlapping = await search({ checkIn: D(11), checkOut: D(13) });
    expect(overlapping.status).toBe(200);
    expect(ids(overlapping)).toEqual([free.id]);

    const touching = await search({ checkIn: D(12), checkOut: D(14) });
    expect(ids(touching)).toEqual([booked.id, free.id]);

    const before = await search({ checkIn: D(8), checkOut: D(10) });
    expect(ids(before)).toEqual([booked.id, free.id]);

    const enclosing = await search({ checkIn: D(9), checkOut: D(15) });
    expect(ids(enclosing)).toEqual([free.id]);
  });

  it('pending blocks; cancelled and rejected do not', async () => {
    const hs = await makeHomestay(hostId);
    const p = await makeRoom(hs.id);
    const c = await makeRoom(hs.id);
    const r = await makeRoom(hs.id);
    await makeBooking(p.id, guestId, D(10), D(12), { status: 'pending' });
    await makeBooking(c.id, guestId, D(10), D(12), { status: 'cancelled' });
    await makeBooking(r.id, guestId, D(10), D(12), { status: 'rejected' });
    expect(ids(await search({ checkIn: D(10), checkOut: D(12) }))).toEqual([c.id, r.id]);
  });

  it('filters by guests (capacity), province, price range and requires ALL amenities', async () => {
    const dl = await makeHomestay(hostId, { province: 'Đà Lạt' });
    const vt = await makeHomestay(hostId, { province: 'Vũng Tàu' });
    const small = await makeRoom(dl.id, { capacity: 2, pricePerNight: 300_000 });
    const big = await makeRoom(dl.id, { capacity: 4, pricePerNight: 900_000 });
    const sea = await makeRoom(vt.id, { capacity: 6, pricePerNight: 1_500_000 });
    await addAmenities(small.id, ['wifi']);
    await addAmenities(big.id, ['wifi', 'pool']);
    await addAmenities(sea.id, ['pool']);

    expect(ids(await search({ guests: 4 }))).toEqual([big.id, sea.id]);
    expect(ids(await search({ province: 'Đà Lạt' }))).toEqual([small.id, big.id]);
    expect(ids(await search({ minPrice: 500_000, maxPrice: 1_000_000 }))).toEqual([big.id]);
    expect(ids(await search({ amenities: 'wifi,pool' }))).toEqual([big.id]);
    expect(ids(await search({ amenities: 'pool' }))).toEqual([big.id, sea.id]);
  });

  it('finds rooms by room name or homestay name (q)', async () => {
    const pine = await makeHomestay(hostId, { name: 'Rừng Thông' });
    const lake = await makeHomestay(hostId, { name: 'Ven Hồ' });
    const attic = await makeRoom(pine.id, { name: 'Gác mái' });
    const twin = await makeRoom(pine.id, { name: 'Phòng đôi' });
    const lakeAttic = await makeRoom(lake.id, { name: 'Gác mái ven hồ' });
    expect(ids(await search({ q: 'gác mái' }))).toEqual([attic.id, lakeAttic.id]);
    expect(ids(await search({ q: 'Rừng Thông' }))).toEqual([attic.id, twin.id]);
    expect(ids(await search({ q: 'không có' }))).toEqual([]);
  });

  it('hides soft-deleted rooms, inactive rooms and rooms of unpublished homestays', async () => {
    const hs = await makeHomestay(hostId);
    const hidden = await makeHomestay(hostId, { status: 'hidden' });
    const ok = await makeRoom(hs.id);
    await makeRoom(hs.id, { deletedAt: new Date() });
    await makeRoom(hs.id, { status: 'inactive' });
    await makeRoom(hidden.id);
    expect(ids(await search({}))).toEqual([ok.id]);
  });

  it('returns the documented shape; totalPrice/nights only when both dates are given', async () => {
    const hs = await makeHomestay(hostId, { name: 'Gió', province: 'Sa Pa', district: 'Tả Van' });
    const room = await makeRoom(hs.id, { pricePerNight: 500_000, weekendPrice: null });
    await addAmenities(room.id, ['wifi']);

    const noDates = await search({});
    expect(noDates.body.data[0]).toEqual({
      id: room.id,
      name: room.name,
      roomType: 'double',
      capacity: 2,
      pricePerNight: 500_000,
      weekendPrice: null,
      amenities: ['wifi'],
      homestay: { id: hs.id, name: 'Gió', province: 'Sa Pa', district: 'Tả Van' },
      coverImage: null,
      rating: null,
      reviewCount: 0,
    });
    expect(noDates.body.meta).toEqual({ page: 1, limit: 10, total: 1 });

    const withDates = await search({ checkIn: D(3), checkOut: D(5) });
    expect(withDates.body.data[0]).toMatchObject({ nights: 2, totalPrice: 1_000_000 });
  });

  it('invalid dates → 400 INVALID_DATES (checkOut<=checkIn, past checkIn, >30 nights, only one date)', async () => {
    for (const q of [
      { checkIn: D(5), checkOut: D(5) },
      { checkIn: D(5), checkOut: D(4) },
      { checkIn: D(-1), checkOut: D(2) },
      { checkIn: D(1), checkOut: D(32) },
      { checkIn: D(1) },
    ]) {
      const r = await search(q);
      expect(r.status).toBe(400);
      expect(r.body.error.code).toBe('INVALID_DATES');
    }
    expect((await search({ checkIn: '2026-02-30', checkOut: '2026-03-02' })).status).toBe(400);
    expect((await search({ checkIn: D(0), checkOut: D(1) })).status).toBe(200);
  });
});

/** First date at least `from` days ahead that falls on `weekday` (0 = Sun … 5 = Fri). */
function nextWeekday(weekday: number, from = 7): string {
  for (let n = from; ; n++) if (new Date(`${D(n)}T00:00:00Z`).getUTCDay() === weekday) return D(n);
}
const plusDays = (iso: string, n: number) => new Date(Date.parse(`${iso}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

describe('GET /rooms/search price rules', () => {
  it('maxPrice also caps the weekend price when the stay has a Friday/Saturday night', async () => {
    const hs = await makeHomestay(hostId);
    const pricey = await makeRoom(hs.id, { pricePerNight: 500_000, weekendPrice: 900_000 });
    const flat = await makeRoom(hs.id, { pricePerNight: 500_000, weekendPrice: null });
    const cheap = await makeRoom(hs.id, { pricePerNight: 500_000, weekendPrice: 700_000 });

    const fri = nextWeekday(5);
    expect(ids(await search({ maxPrice: 800_000, checkIn: fri, checkOut: plusDays(fri, 1) }))).toEqual([flat.id, cheap.id]);

    const mon = nextWeekday(1);
    expect(ids(await search({ maxPrice: 800_000, checkIn: mon, checkOut: plusDays(mon, 1) }))).toEqual([pricey.id, flat.id, cheap.id]);
    expect(ids(await search({ maxPrice: 800_000 }))).toEqual([pricey.id, flat.id, cheap.id]);
  });

  it('on a weekend, every room falls in exactly one price band (min and max use the same price)', async () => {
    const hs = await makeHomestay(hostId);
    const crossing = await makeRoom(hs.id, { pricePerNight: 450_000, weekendPrice: 600_000 });
    const flat = await makeRoom(hs.id, { pricePerNight: 450_000, weekendPrice: null });
    const fri = nextWeekday(5);
    const stay = { checkIn: fri, checkOut: plusDays(fri, 2) };
    expect(ids(await search({ ...stay, maxPrice: 500_000 }))).toEqual([flat.id]);
    expect(ids(await search({ ...stay, minPrice: 500_000, maxPrice: 1_000_000 }))).toEqual([crossing.id]);
  });

  it('with dates, sorts by the total of the stay (weekend nights included), across pages', async () => {
    const hs = await makeHomestay(hostId);
    const pricey = await makeRoom(hs.id, { pricePerNight: 400_000, weekendPrice: 900_000 });
    const flat = await makeRoom(hs.id, { pricePerNight: 500_000, weekendPrice: null });
    const mid = await makeRoom(hs.id, { pricePerNight: 450_000, weekendPrice: 700_000 });
    const fri = nextWeekday(5);
    const stay = { checkIn: fri, checkOut: plusDays(fri, 1), limit: 2 };
    const order = (res: request.Response) => res.body.data.map((r: { id: number }) => r.id);

    const first = await search({ ...stay, sort: 'price_asc' });
    expect(order(first)).toEqual([flat.id, mid.id]);
    expect(first.body.meta.total).toBe(3);
    expect(order(await search({ ...stay, sort: 'price_asc', page: 2 }))).toEqual([pricey.id]);
    expect(order(await search({ ...stay, sort: 'price_desc' }))).toEqual([pricey.id, mid.id]);
  });

  it('sorts by nightly price with sort=price_asc / price_desc; rejects other values', async () => {
    const hs = await makeHomestay(hostId);
    const mid = await makeRoom(hs.id, { pricePerNight: 600_000 });
    const low = await makeRoom(hs.id, { pricePerNight: 300_000 });
    const high = await makeRoom(hs.id, { pricePerNight: 900_000 });
    const order = (res: request.Response) => res.body.data.map((r: { id: number }) => r.id);

    expect(order(await search({ sort: 'price_asc' }))).toEqual([low.id, mid.id, high.id]);
    expect(order(await search({ sort: 'price_desc' }))).toEqual([high.id, mid.id, low.id]);
    expect((await search({ sort: 'rating' })).status).toBe(400);
  });
});

describe('GET /rooms/:id and /rooms/:id/availability', () => {
  it('room detail includes amenities and homestay summary; deleted room → 404', async () => {
    const hs = await makeHomestay(hostId);
    const room = await makeRoom(hs.id);
    await addAmenities(room.id, ['balcony']);
    const r = await request(app).get(`/api/v1/rooms/${room.id}`);
    expect(r.status).toBe(200);
    expect(r.body.data).toMatchObject({ id: room.id, amenities: ['balcony'], homestay: { id: hs.id, name: hs.name } });
    const gone = await makeRoom(hs.id, { deletedAt: new Date() });
    expect((await request(app).get(`/api/v1/rooms/${gone.id}`)).status).toBe(404);
  });

  it('availability reports overlap and price', async () => {
    const hs = await makeHomestay(hostId);
    const room = await makeRoom(hs.id, { pricePerNight: 500_000, weekendPrice: null });
    await makeBooking(room.id, guestId, D(10), D(12));
    const busy = await request(app).get(`/api/v1/rooms/${room.id}/availability`).query({ checkIn: D(11), checkOut: D(13) });
    expect(busy.status).toBe(200);
    expect(busy.body.data).toEqual({ available: false, closedByHost: false, yourBookingCode: null, nights: 2, totalPrice: 1_000_000 });
    const free = await request(app).get(`/api/v1/rooms/${room.id}/availability`).query({ checkIn: D(12), checkOut: D(13) });
    expect(free.body.data).toEqual({ available: true, closedByHost: false, yourBookingCode: null, nights: 1, totalPrice: 500_000 });
    const bad = await request(app).get(`/api/v1/rooms/${room.id}/availability`).query({ checkIn: D(13), checkOut: D(12) });
    expect(bad.status).toBe(400);
    expect(bad.body.error.code).toBe('INVALID_DATES');
  });
});

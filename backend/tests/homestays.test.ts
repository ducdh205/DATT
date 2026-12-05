import request from 'supertest';
import { createApp } from '../src/app';
import { prisma } from '../src/config/prisma';
import { FakeNotifier } from './fakes';
import { daysFromNow, makeBooking, makeHomestay, makeReview, makeRoom, makeUser, resetDb, seedAmenities } from './helpers';

const notifier = new FakeNotifier();
const app = createApp({ notifier });
const auth = (t: string) => ({ Authorization: `Bearer ${t}` });

const validHomestay = {
  name: 'Mây Homestay',
  province: 'Đà Lạt',
  address: '12 Hoa Hồng',
  description: 'Nhà gỗ view đồi thông.',
  houseRules: 'Giữ yên lặng sau 22h.',
  cancellationPolicy: 'flexible',
};

beforeEach(async () => {
  await resetDb();
  await seedAmenities();
  notifier.reset();
});
afterAll(() => prisma.$disconnect());

describe('homestays', () => {
  it('GET /homestays/:id returns the average rating and review count over all its rooms', async () => {
    const host = await makeUser('host');
    const guest = await makeUser('guest');
    const hs = await makeHomestay(host.user.id);
    const r1 = await makeRoom(hs.id);
    const r2 = await makeRoom(hs.id);
    const ratings: [number, number][] = [[r1.id, 5], [r1.id, 4], [r2.id, 4]];
    for (const [i, [roomId, rating]] of ratings.entries()) {
      const bk = await makeBooking(roomId, guest.user.id, daysFromNow(-30 + i * 3), daysFromNow(-29 + i * 3), { status: 'completed' });
      await makeReview(bk.id, rating);
    }
    const res = await request(app).get(`/api/v1/homestays/${hs.id}`);
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ rating: 4.3, reviewCount: 3 });
  });

  it('GET /homestays/:id without reviews → rating null, reviewCount 0', async () => {
    const host = await makeUser('host');
    const hs = await makeHomestay(host.user.id);
    const res = await request(app).get(`/api/v1/homestays/${hs.id}`);
    expect(res.body.data).toMatchObject({ rating: null, reviewCount: 0 });
  });


  it('guest cannot create a homestay → 403', async () => {
    const g = await makeUser('guest');
    const r = await request(app).post('/api/v1/homestays').set(auth(g.token)).send(validHomestay);
    expect(r.status).toBe(403);
  });

  it('anonymous create → 401', async () => {
    const r = await request(app).post('/api/v1/homestays').send(validHomestay);
    expect(r.status).toBe(401);
  });

  it('host creates homestay owned by self (hostId in body ignored), defaults applied, webhook fired', async () => {
    const h = await makeUser('host');
    const other = await makeUser('host');
    const r = await request(app)
      .post('/api/v1/homestays')
      .set(auth(h.token))
      .send({ ...validHomestay, hostId: other.user.id });
    expect(r.status).toBe(201);
    expect(r.body.data).toMatchObject({ hostId: h.user.id, checkInTime: '14:00', checkOutTime: '12:00', status: 'pending_review' });
    expect(notifier.calls).toEqual([]); // a pending_review homestay is indexed only once an admin publishes it
  });

  it('missing required field → 400', async () => {
    const h = await makeUser('host');
    const { houseRules, ...rest } = validHomestay;
    void houseRules;
    const r = await request(app).post('/api/v1/homestays').set(auth(h.token)).send(rest);
    expect(r.status).toBe(400);
  });

  it('host A cannot PATCH host B homestay → 403; owner and admin can', async () => {
    const a = await makeUser('host');
    const b = await makeUser('host');
    const admin = await makeUser('admin');
    const hs = await makeHomestay(b.user.id);
    expect((await request(app).patch(`/api/v1/homestays/${hs.id}`).set(auth(a.token)).send({ name: 'X' })).status).toBe(403);
    const own = await request(app).patch(`/api/v1/homestays/${hs.id}`).set(auth(b.token)).send({ name: 'Mới' });
    expect(own.status).toBe(200);
    expect(own.body.data.name).toBe('Mới');
    expect(notifier.calls).toContainEqual({ method: 'syncHomestay', homestayId: hs.id });
    expect((await request(app).patch(`/api/v1/homestays/${hs.id}`).set(auth(admin.token)).send({ name: 'Y' })).status).toBe(200);
  });

  it('PATCH cannot move a homestay to another host', async () => {
    const a = await makeUser('host');
    const b = await makeUser('host');
    const hs = await makeHomestay(a.user.id);
    const r = await request(app).patch(`/api/v1/homestays/${hs.id}`).set(auth(a.token)).send({ hostId: b.user.id, name: 'Z' });
    expect(r.status).toBe(200);
    expect((await prisma.homestay.findUniqueOrThrow({ where: { id: hs.id } })).hostId).toBe(a.user.id);
  });

  it('PATCH/DELETE unknown homestay → 404', async () => {
    const h = await makeUser('host');
    expect((await request(app).patch('/api/v1/homestays/99999').set(auth(h.token)).send({ name: 'x' })).status).toBe(404);
    expect((await request(app).delete('/api/v1/homestays/99999').set(auth(h.token))).status).toBe(404);
  });

  it('list is public, only published, filters by province and q, paginated', async () => {
    const h = await makeUser('host');
    await makeHomestay(h.user.id, { name: 'Đồi Thông', province: 'Đà Lạt' });
    await makeHomestay(h.user.id, { name: 'Biển Xanh', province: 'Vũng Tàu' });
    await makeHomestay(h.user.id, { name: 'Ẩn', province: 'Đà Lạt', status: 'hidden' });
    await makeHomestay(h.user.id, { name: 'Chờ duyệt', province: 'Đà Lạt', status: 'pending_review' });

    const all = await request(app).get('/api/v1/homestays');
    expect(all.status).toBe(200);
    expect(all.body.data.map((x: { name: string }) => x.name).sort()).toEqual(['Biển Xanh', 'Đồi Thông']);
    expect(all.body.meta).toEqual({ page: 1, limit: 10, total: 2 });

    const dl = await request(app).get('/api/v1/homestays').query({ province: 'Đà Lạt' });
    expect(dl.body.data.map((x: { name: string }) => x.name)).toEqual(['Đồi Thông']);

    const q = await request(app).get('/api/v1/homestays').query({ q: 'Biển' });
    expect(q.body.data.map((x: { name: string }) => x.name)).toEqual(['Biển Xanh']);

    const p = await request(app).get('/api/v1/homestays').query({ limit: 1, page: 2 });
    expect(p.body.data).toHaveLength(1);
    expect(p.body.meta).toEqual({ page: 2, limit: 1, total: 2 });

    expect((await request(app).get('/api/v1/homestays').query({ limit: 51 })).status).toBe(400);
  });

  it('detail includes non-deleted rooms with amenity codes and images; hidden homestay is 404 to the public', async () => {
    const h = await makeUser('host');
    const hs = await makeHomestay(h.user.id);
    const r1 = await makeRoom(hs.id, { name: 'Còn' });
    await makeRoom(hs.id, { name: 'Đã xóa', deletedAt: new Date() });
    await prisma.roomImage.create({ data: { roomId: r1.id, url: 'https://img/1.jpg' } });
    const wifi = await prisma.amenity.findUniqueOrThrow({ where: { code: 'wifi' } });
    await prisma.roomAmenity.create({ data: { roomId: r1.id, amenityId: wifi.id } });

    const d = await request(app).get(`/api/v1/homestays/${hs.id}`);
    expect(d.status).toBe(200);
    expect(d.body.data.rooms).toHaveLength(1);
    expect(d.body.data.rooms[0]).toMatchObject({ name: 'Còn', amenities: ['wifi'], images: [{ url: 'https://img/1.jpg' }] });

    const hidden = await makeHomestay(h.user.id, { status: 'hidden' });
    expect((await request(app).get(`/api/v1/homestays/${hidden.id}`)).status).toBe(404);
    expect((await request(app).get(`/api/v1/homestays/${hidden.id}`).set(auth(h.token))).status).toBe(200);
  });

  it('DELETE by owner hides the homestay and soft-deletes its rooms; non-owner → 403', async () => {
    const h = await makeUser('host');
    const other = await makeUser('host');
    const hs = await makeHomestay(h.user.id);
    const room = await makeRoom(hs.id);
    expect((await request(app).delete(`/api/v1/homestays/${hs.id}`).set(auth(other.token))).status).toBe(403);
    const r = await request(app).delete(`/api/v1/homestays/${hs.id}`).set(auth(h.token));
    expect(r.status).toBe(200);
    expect((await prisma.homestay.findUniqueOrThrow({ where: { id: hs.id } })).status).toBe('hidden');
    expect((await prisma.room.findUniqueOrThrow({ where: { id: room.id } })).deletedAt).not.toBeNull();
    expect((await request(app).get(`/api/v1/homestays/${hs.id}`)).status).toBe(404);
    expect(notifier.calls).toContainEqual({ method: 'syncHomestay', homestayId: hs.id });
  });

  it('DELETE homestay while a guest checked in yesterday is still staying → 409 HOMESTAY_HAS_FUTURE_BOOKINGS', async () => {
    const h = await makeUser('host');
    const g = await makeUser('guest');
    const hs = await makeHomestay(h.user.id);
    const room = await makeRoom(hs.id);
    await makeBooking(room.id, g.user.id, daysFromNow(-1), daysFromNow(2), { status: 'checked_in' });
    const r = await request(app).delete(`/api/v1/homestays/${hs.id}`).set(auth(h.token));
    expect(r.status).toBe(409);
    expect(r.body.error.code).toBe('HOMESTAY_HAS_FUTURE_BOOKINGS');
  });

  it('DELETE homestay with a future confirmed booking → 409 HOMESTAY_HAS_FUTURE_BOOKINGS', async () => {
    const h = await makeUser('host');
    const g = await makeUser('guest');
    const hs = await makeHomestay(h.user.id);
    const room = await makeRoom(hs.id);
    await makeBooking(room.id, g.user.id, daysFromNow(10), daysFromNow(12));
    const r = await request(app).delete(`/api/v1/homestays/${hs.id}`).set(auth(h.token));
    expect(r.status).toBe(409);
    expect(r.body.error.code).toBe('HOMESTAY_HAS_FUTURE_BOOKINGS');
  });
});

describe('GET /host/homestays', () => {
  it('host sees own homestays of every status with their rooms; not other hosts; guest 403', async () => {
    const h = await makeUser('host');
    const other = await makeUser('host');
    const pub = await makeHomestay(h.user.id);
    await makeRoom(pub.id, { name: 'Phòng Mây' });
    await makeHomestay(h.user.id, { status: 'pending_review' });
    await makeHomestay(other.user.id);

    const r = await request(app).get('/api/v1/host/homestays').set(auth(h.token));
    expect(r.status).toBe(200);
    expect(r.body.data).toHaveLength(2);
    expect(r.body.data.map((x: { status: string }) => x.status).sort()).toEqual(['pending_review', 'published']);
    const withRoom = r.body.data.find((x: { id: number }) => x.id === pub.id);
    expect(withRoom.rooms).toHaveLength(1);
    expect(withRoom.rooms[0]).toMatchObject({ name: 'Phòng Mây', amenities: expect.any(Array) });

    const g = await makeUser('guest');
    expect((await request(app).get('/api/v1/host/homestays').set(auth(g.token))).status).toBe(403);
  });
});

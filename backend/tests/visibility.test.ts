import request from 'supertest';
import { createApp } from '../src/app';
import { prisma } from '../src/config/prisma';
import { fetchSourceDocs } from '../src/services/doc-builder.service';
import { daysFromNow as D, makeBooking, makeHomestay, makeReview, makeRoom, makeUser, resetDb } from './helpers';

const app = createApp();
const auth = (t: string) => ({ Authorization: `Bearer ${t}` });

type U = Awaited<ReturnType<typeof makeUser>>;
let host: U, guest: U, admin: U;
let homestayId: number, roomId: number, lowReviewId: number;

beforeEach(async () => {
  await resetDb();
  host = await makeUser('host');
  guest = await makeUser('guest');
  admin = await makeUser('admin');
  homestayId = (await makeHomestay(host.user.id)).id;
  roomId = (await makeRoom(homestayId)).id;
  const b1 = await makeBooking(roomId, guest.user.id, D(-10), D(-8), { status: 'completed' });
  const b2 = await makeBooking(roomId, guest.user.id, D(-6), D(-5), { status: 'completed' });
  await makeReview(b1.id, 5, 'Tuyệt vời');
  lowReviewId = (await makeReview(b2.id, 1, 'Quảng cáo spam')).id;
});
afterAll(() => prisma.$disconnect());

const searchIds = async () => {
  const r = await request(app).get('/api/v1/rooms/search');
  expect(r.status).toBe(200);
  return r.body.data.map((x: { id: number }) => x.id);
};
const detail = (token?: string) => {
  const req = request(app).get(`/api/v1/homestays/${homestayId}`);
  return token ? req.set(auth(token)) : req;
};
const book = () =>
  request(app).post('/api/v1/bookings').set(auth(guest.token)).send({ roomId, checkIn: D(20), checkOut: D(22), numGuests: 1 });

async function expectHiddenFromPublic() {
  expect(await searchIds()).not.toContain(roomId);
  expect((await detail()).status).toBe(404);
  expect((await detail(guest.token)).status).toBe(404);
  expect((await detail(host.token)).status).toBe(200);
  expect((await detail(admin.token)).status).toBe(200);
  expect((await book()).status).toBe(404);
  expect(await fetchSourceDocs({ homestayId })).toEqual([]);
}

describe('public visibility', () => {
  it('an admin-hidden homestay is hidden from search, detail, booking and AI docs; owner and admin still see it', async () => {
    await prisma.homestay.update({ where: { id: homestayId }, data: { adminHiddenAt: new Date(), adminHiddenReason: 'Lừa đảo' } });
    await expectHiddenFromPublic();
  });

  it('a homestay of a locked host is hidden the same way, and its status column stays published', async () => {
    await prisma.user.update({ where: { id: host.user.id }, data: { status: 'locked', lockedReason: 'x', lockedAt: new Date() } });
    // the locked host cannot open it any more (their token is rejected), so check owner access via admin only
    expect(await searchIds()).not.toContain(roomId);
    expect((await detail()).status).toBe(404);
    expect((await detail(admin.token)).status).toBe(200);
    expect((await book()).status).toBe(404);
    expect(await fetchSourceDocs({ homestayId })).toEqual([]);
    expect((await prisma.homestay.findUniqueOrThrow({ where: { id: homestayId } })).status).toBe('published');
  });

  it('unhiding / unlocking restores public visibility', async () => {
    await prisma.homestay.update({ where: { id: homestayId }, data: { adminHiddenAt: new Date() } });
    await prisma.homestay.update({ where: { id: homestayId }, data: { adminHiddenAt: null } });
    await prisma.user.update({ where: { id: host.user.id }, data: { status: 'locked' } });
    await prisma.user.update({ where: { id: host.user.id }, data: { status: 'active' } });
    expect(await searchIds()).toContain(roomId);
    expect((await detail()).status).toBe(200);
  });

  it('a hidden review is left out of the public list, the distribution, the rating and the AI docs', async () => {
    await prisma.review.update({ where: { id: lowReviewId }, data: { hiddenAt: new Date(), hiddenReason: 'spam' } });
    const list = await request(app).get(`/api/v1/homestays/${homestayId}/reviews`);
    expect(list.body.data.map((r: { id: number }) => r.id)).not.toContain(lowReviewId);
    expect(list.body.meta.total).toBe(1);
    expect(list.body.meta.distribution['1']).toBe(0);
    const d = await detail();
    expect(d.body.data).toMatchObject({ rating: 5, reviewCount: 1 });
    const docs = JSON.stringify(await fetchSourceDocs({ homestayId }));
    expect(docs).not.toContain('Quảng cáo spam');
    expect(docs).toContain('Tuyệt vời');
  });
});

describe('guests with a kept booking', () => {
  it('a guest with an upcoming booking can still open an admin-hidden homestay (address, times); other guests cannot', async () => {
    await makeBooking(roomId, guest.user.id, D(10), D(12), { status: 'confirmed' });
    await prisma.homestay.update({ where: { id: homestayId }, data: { adminHiddenAt: new Date() } });
    expect((await detail(guest.token)).status).toBe(200);
    const other = await makeUser('guest');
    expect((await detail(other.token)).status).toBe(404);
  });

  it('only active bookings count: a guest whose stays are all completed gets 404', async () => {
    await prisma.homestay.update({ where: { id: homestayId }, data: { adminHiddenAt: new Date() } });
    expect((await detail(guest.token)).status).toBe(404); // guest only has completed bookings from beforeEach
  });
});

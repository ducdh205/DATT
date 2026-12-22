import request from 'supertest';
import { createApp } from '../src/app';
import { prisma } from '../src/config/prisma';
import { daysFromNow as D, makeBooking, makeHomestay, makeReview, makeRoom, makeUser, resetDb } from './helpers';

const app = createApp();

type U = Awaited<ReturnType<typeof makeUser>>;
let guest: U, host: U, otherHost: U;
let homestayId: number;
let reviewId: number;

async function addReview(hostUser: U, rating: number) {
  const homestay = await makeHomestay(hostUser.user.id);
  const room = await makeRoom(homestay.id);
  const booking = await makeBooking(room.id, guest.user.id, D(-5), D(-3), { status: 'completed' });
  return { homestayId: homestay.id, review: await makeReview(booking.id, rating) };
}

beforeEach(async () => {
  await resetDb();
  guest = await makeUser('guest', { name: 'Nguyễn Thị Hoa' });
  host = await makeUser('host');
  otherHost = await makeUser('host');
  const mine = await addReview(host, 2);
  homestayId = mine.homestayId;
  reviewId = mine.review.id;
  await addReview(otherHost, 5);
});
afterAll(() => prisma.$disconnect());

const auth = (u: U) => ({ Authorization: `Bearer ${u.token}` });
const list = (u: U, query: object = {}) => request(app).get('/api/v1/host/reviews').set(auth(u)).query(query);
const reply = (u: U, text: unknown, id = reviewId) => request(app).put(`/api/v1/reviews/${id}/reply`).set(auth(u)).send({ reply: text });

describe('GET /host/reviews', () => {
  it('lists only reviews of the homestays this host runs', async () => {
    const r = await list(host);
    expect(r.status).toBe(200);
    expect(r.body.meta.total).toBe(1);
    expect(r.body.data[0]).toMatchObject({ id: reviewId, rating: 2, guestName: 'Nguyễn Thị Hoa', hostReply: null, homestay: { id: homestayId } });
    expect(r.body.data[0].bookingCode).toMatch(/^HS/);
  });

  it('filters by stars, homestay and "not answered yet"', async () => {
    expect((await list(host, { rating: 5 })).body.meta.total).toBe(0);
    expect((await list(host, { homestayId })).body.meta.total).toBe(1);
    expect((await list(host, { unanswered: 'true' })).body.meta.total).toBe(1);
    await reply(host, 'Cảm ơn bạn');
    expect((await list(host, { unanswered: 'true' })).body.meta.total).toBe(0);
  });

  it('leaves out reviews an admin has hidden; guests cannot open it', async () => {
    await prisma.review.update({ where: { id: reviewId }, data: { hiddenAt: new Date() } });
    expect((await list(host)).body.meta.total).toBe(0);
    expect((await list(guest)).status).toBe(403);
  });
});

describe('PUT /reviews/:id/reply', () => {
  it('saves the reply, shows it on the public page, and can be edited', async () => {
    expect((await reply(host, 'Xin lỗi bạn')).status).toBe(200);
    const r = await reply(host, 'Xin lỗi bạn, chúng tôi đã sửa vòi nước.');
    expect(r.body.data).toMatchObject({ id: reviewId, hostReply: 'Xin lỗi bạn, chúng tôi đã sửa vòi nước.' });
    const page = await request(app).get(`/api/v1/homestays/${homestayId}/reviews`);
    expect(page.body.data[0].hostReply).toBe('Xin lỗi bạn, chúng tôi đã sửa vòi nước.');
  });

  it('needs some text; another host gets 404, a guest 403', async () => {
    expect((await reply(host, '   ')).status).toBe(400);
    expect((await reply(otherHost, 'x')).status).toBe(404);
    expect((await reply(host, 'x', 9999)).status).toBe(404);
    expect((await reply(guest, 'x')).status).toBe(403);
  });
});

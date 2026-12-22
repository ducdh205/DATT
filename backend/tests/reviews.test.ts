import request from 'supertest';
import { createApp } from '../src/app';
import { prisma } from '../src/config/prisma';
import { FakeNotifier } from './fakes';
import { daysFromNow as D, makeBooking, makeHomestay, makeRoom, makeUser, resetDb } from './helpers';

const notifier = new FakeNotifier();
const app = createApp({ notifier });
const auth = (t: string) => ({ Authorization: `Bearer ${t}` });

type U = Awaited<ReturnType<typeof makeUser>>;
let guest: U, otherGuest: U, host: U;
let homestayId: number, roomId: number;

beforeEach(async () => {
  await resetDb();
  notifier.reset();
  guest = await makeUser('guest');
  otherGuest = await makeUser('guest');
  host = await makeUser('host');
  homestayId = (await makeHomestay(host.user.id)).id;
  roomId = (await makeRoom(homestayId)).id;
});
afterAll(() => prisma.$disconnect());

const post = (u: U | null, body: Record<string, unknown>) => {
  const req = request(app).post('/api/v1/reviews');
  return (u ? req.set(auth(u.token)) : req).send(body);
};

describe('POST /reviews', () => {
  it('owner of a completed booking → 201, stored, homestay re-indexed', async () => {
    const b = await makeBooking(roomId, guest.user.id, D(-10), D(-8), { status: 'completed' });
    const r = await post(guest, { bookingId: b.id, rating: 5, comment: 'Phòng sạch, chủ nhà thân thiện.' });
    expect(r.status).toBe(201);
    expect(r.body.data).toMatchObject({ bookingId: b.id, rating: 5, comment: 'Phòng sạch, chủ nhà thân thiện.' });
    expect(await prisma.review.count()).toBe(1);
    expect(notifier.calls).toEqual([{ method: 'syncHomestay', homestayId }]);
  });

  it('confirmed (not yet completed) booking → 400', async () => {
    const b = await makeBooking(roomId, guest.user.id, D(5), D(7), { status: 'confirmed' });
    const r = await post(guest, { bookingId: b.id, rating: 4, comment: 'Tốt' });
    expect(r.status).toBe(400);
    expect(r.body.error.code).toBe('BOOKING_NOT_COMPLETED');
    expect(notifier.calls).toEqual([]);
  });

  it('second review of the same booking → 409', async () => {
    const b = await makeBooking(roomId, guest.user.id, D(-10), D(-8), { status: 'completed' });
    expect((await post(guest, { bookingId: b.id, rating: 5, comment: 'Lần một' })).status).toBe(201);
    const again = await post(guest, { bookingId: b.id, rating: 1, comment: 'Lần hai' });
    expect(again.status).toBe(409);
    expect(again.body.error.code).toBe('REVIEW_EXISTS');
    expect(await prisma.review.count()).toBe(1);
  });

  it("someone else's booking → 404; host → 403; anonymous → 401", async () => {
    const b = await makeBooking(roomId, guest.user.id, D(-10), D(-8), { status: 'completed' });
    expect((await post(otherGuest, { bookingId: b.id, rating: 5, comment: 'x' })).status).toBe(404);
    expect((await post(host, { bookingId: b.id, rating: 5, comment: 'x' })).status).toBe(403);
    expect((await post(null, { bookingId: b.id, rating: 5, comment: 'x' })).status).toBe(401);
  });

  it('rating outside 1..5 or empty comment → 400', async () => {
    const b = await makeBooking(roomId, guest.user.id, D(-10), D(-8), { status: 'completed' });
    expect((await post(guest, { bookingId: b.id, rating: 0, comment: 'x' })).status).toBe(400);
    expect((await post(guest, { bookingId: b.id, rating: 6, comment: 'x' })).status).toBe(400);
    expect((await post(guest, { bookingId: b.id, rating: 3, comment: '   ' })).status).toBe(400);
  });
});

describe('PATCH /reviews/:id', () => {
  const patch = (u: U | null, id: number, body: Record<string, unknown>) => {
    const req = request(app).patch(`/api/v1/reviews/${id}`);
    return (u ? req.set(auth(u.token)) : req).send(body);
  };
  async function makeReview(data: { hostReply?: string; hiddenAt?: Date } = {}) {
    const booking = await makeBooking(roomId, guest.user.id, D(-10), D(-8), { status: 'completed' });
    return prisma.review.create({ data: { bookingId: booking.id, rating: 2, comment: 'Bấm nhầm', ...data } });
  }

  it('the guest corrects the stars and the comment; the homestay is re-indexed', async () => {
    const review = await makeReview();
    const res = await patch(guest, review.id, { rating: 5, comment: 'Rất sạch' });
    expect(res.status).toBe(200);
    expect(res.body.data).toEqual({ id: review.id, rating: 5, comment: 'Rất sạch', canEdit: true });
    expect(await prisma.review.findUniqueOrThrow({ where: { id: review.id } })).toMatchObject({ rating: 5, comment: 'Rất sạch' });
    expect(notifier.calls).toEqual([{ method: 'syncHomestay', homestayId }]);
  });

  it('is closed once the host has replied or an admin has hidden it → 409', async () => {
    const replied = await makeReview({ hostReply: 'Cảm ơn bạn' });
    const hidden = await makeReview({ hiddenAt: new Date() });
    for (const review of [replied, hidden]) {
      const res = await patch(guest, review.id, { rating: 5, comment: 'Đổi ý' });
      expect(res.status).toBe(409);
      expect(res.body.error.code).toBe('REVIEW_LOCKED');
    }
    expect(await prisma.review.count({ where: { rating: 2 } })).toBe(2);
    expect(notifier.calls).toEqual([]);
  });

  it("someone else's review or none at all → 404; host → 403; anonymous → 401; bad stars → 400", async () => {
    const { id } = await makeReview();
    const body = { rating: 5, comment: 'x' };
    expect((await patch(otherGuest, id, body)).status).toBe(404);
    expect((await patch(guest, id + 999, body)).status).toBe(404);
    expect((await patch(host, id, body)).status).toBe(403);
    expect((await patch(null, id, body)).status).toBe(401);
    expect((await patch(guest, id, { rating: 6, comment: 'x' })).status).toBe(400);
  });
});

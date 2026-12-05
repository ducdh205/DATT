import request from 'supertest';
import { createApp } from '../src/app';
import { prisma } from '../src/config/prisma';
import { FakeNotifier } from './fakes';
import { daysFromNow as D, makeBooking, makeHomestay, makeReview, makeRoom, makeUser, resetDb } from './helpers';

const notifier = new FakeNotifier();
const app = createApp({ notifier });
const auth = (t: string) => ({ Authorization: `Bearer ${t}` });

type U = Awaited<ReturnType<typeof makeUser>>;
let admin: U, guest: U;
let homestayId: number, goodId: number, badId: number;

beforeEach(async () => {
  await resetDb();
  admin = await makeUser('admin');
  guest = await makeUser('guest');
  const host = await makeUser('host');
  homestayId = (await makeHomestay(host.user.id, { name: 'Mây' })).id;
  const roomId = (await makeRoom(homestayId, { name: 'Phòng Thông' })).id;
  const b1 = await makeBooking(roomId, guest.user.id, D(-10), D(-9), { status: 'completed' });
  const b2 = await makeBooking(roomId, guest.user.id, D(-8), D(-7), { status: 'completed' });
  goodId = (await makeReview(b1.id, 5, 'Rất đẹp')).id;
  badId = (await makeReview(b2.id, 1, 'Spam quảng cáo')).id;
  notifier.reset();
});
afterAll(() => prisma.$disconnect());

const list = (qs = '') => request(app).get(`/api/v1/admin/reviews${qs}`).set(auth(admin.token));
const hide = (id: number, body: Record<string, unknown> = { reason: 'Spam' }) =>
  request(app).post(`/api/v1/admin/reviews/${id}/hide`).set(auth(admin.token)).send(body);
const unhide = (id: number) => request(app).post(`/api/v1/admin/reviews/${id}/unhide`).set(auth(admin.token));
const ids = (r: { body: { data: { id: number }[] } }) => r.body.data.map((x) => x.id);

describe('admin reviews', () => {
  it('lists reviews newest first with guest, homestay and room', async () => {
    const r = await list();
    expect(r.status).toBe(200);
    expect(ids(r)).toEqual([badId, goodId]);
    expect(r.body.data[0]).toMatchObject({
      rating: 1,
      comment: 'Spam quảng cáo',
      hiddenAt: null,
      guest: { id: guest.user.id, email: guest.user.email },
      homestay: { id: homestayId, name: 'Mây' },
      room: { name: 'Phòng Thông' },
    });
  });

  it('filters by rating and visibility', async () => {
    expect(ids(await list('?rating=5'))).toEqual([goodId]);
    await hide(badId);
    expect(ids(await list('?visibility=hidden'))).toEqual([badId]);
    expect(ids(await list('?visibility=visible'))).toEqual([goodId]);
  });

  it('hide → reason stored, re-synced, gone from the public list', async () => {
    const r = await hide(badId);
    expect(r.status).toBe(200);
    expect(r.body.data).toMatchObject({ id: badId, hiddenReason: 'Spam' });
    expect(r.body.data.hiddenAt).toEqual(expect.any(String));
    expect(notifier.calls).toEqual([{ method: 'syncHomestay', homestayId }]);
    const pub = await request(app).get(`/api/v1/homestays/${homestayId}/reviews`);
    expect(ids(pub)).toEqual([goodId]);
  });

  it('unhide → cleared and re-synced', async () => {
    await hide(badId);
    notifier.reset();
    const r = await unhide(badId);
    expect(r.body.data).toMatchObject({ hiddenAt: null, hiddenReason: null });
    expect(notifier.calls).toEqual([{ method: 'syncHomestay', homestayId }]);
  });

  it('hide an already hidden review or unhide a visible one → 409; no reason → 400; unknown → 404', async () => {
    await hide(badId);
    expect((await hide(badId)).status).toBe(409);
    expect((await unhide(goodId)).status).toBe(409);
    expect((await hide(goodId, {})).status).toBe(400);
    expect((await hide(999_999)).status).toBe(404);
  });
});

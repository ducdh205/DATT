import request from 'supertest';
import { createApp } from '../src/app';
import { prisma } from '../src/config/prisma';
import { FakeNotifier } from './fakes';
import { daysFromNow as D, makeBooking, makeHomestay, makeReview, makeRoom, makeUser, resetDb } from './helpers';

const app = createApp({ notifier: new FakeNotifier() });
const auth = (t: string) => ({ Authorization: `Bearer ${t}` });

type U = Awaited<ReturnType<typeof makeUser>>;
let guest: U, host: U;
let homestayId: number, roomId: number;

beforeEach(async () => {
  await resetDb();
  guest = await makeUser('guest', { name: 'Hoàng Phương Thảo' });
  host = await makeUser('host');
  homestayId = (await makeHomestay(host.user.id)).id;
  roomId = (await makeRoom(homestayId)).id;
});
afterAll(() => prisma.$disconnect());

/** A completed stay on `room` reviewed with `rating`; `ago` days back so later calls are newer. */
async function review(room: number, rating: number, comment = 'Tốt', createdAt?: Date) {
  const b = await makeBooking(room, guest.user.id, D(-10), D(-8), { status: 'completed' });
  const r = await makeReview(b.id, rating, comment);
  if (createdAt) await prisma.review.update({ where: { id: r.id }, data: { createdAt } });
  return r;
}

const get = (id: number, query = '', token?: string) => {
  const req = request(app).get(`/api/v1/homestays/${id}/reviews${query}`);
  return token ? req.set(auth(token)) : req;
};

describe('GET /homestays/:id/reviews', () => {
  it('returns newest first with room name and short guest name, no email', async () => {
    const room2 = await makeRoom(homestayId, { name: 'Phòng Gác Mái' });
    await review(roomId, 4, 'Cũ hơn', new Date('2026-01-01T00:00:00Z'));
    await review(room2.id, 5, 'Mới hơn', new Date('2026-06-01T00:00:00Z'));

    const r = await get(homestayId);
    expect(r.status).toBe(200);
    expect(r.body.data).toHaveLength(2);
    expect(r.body.data[0]).toMatchObject({ rating: 5, comment: 'Mới hơn', roomName: 'Phòng Gác Mái', guestName: 'H. P. Thảo' });
    expect(r.body.data[1]).toMatchObject({ rating: 4, comment: 'Cũ hơn' });
    expect(JSON.stringify(r.body)).not.toContain(guest.user.email);
  });

  it('paginates 6 per page by default', async () => {
    for (let i = 0; i < 7; i++) await review(roomId, 5);
    const p1 = await get(homestayId);
    expect(p1.body.data).toHaveLength(6);
    expect(p1.body.meta).toMatchObject({ page: 1, limit: 6, total: 7 });
    const p2 = await get(homestayId, '?page=2');
    expect(p2.body.data).toHaveLength(1);
  });

  it('distribution counts every review of the homestay, not just the page', async () => {
    for (const n of [5, 5, 4, 1, 5, 5, 3]) await review(roomId, n);
    const r = await get(homestayId, '?limit=2');
    expect(r.body.data).toHaveLength(2);
    expect(r.body.meta.distribution).toEqual({ '5': 4, '4': 1, '3': 1, '2': 0, '1': 1 });
  });

  it('homestay without reviews → empty data and all-zero distribution', async () => {
    const r = await get(homestayId);
    expect(r.status).toBe(200);
    expect(r.body.data).toEqual([]);
    expect(r.body.meta).toMatchObject({ total: 0, distribution: { '5': 0, '4': 0, '3': 0, '2': 0, '1': 0 } });
  });

  it('excludes reviews of other homestays', async () => {
    const other = await makeHomestay(host.user.id);
    const otherRoom = await makeRoom(other.id);
    await review(otherRoom.id, 2, 'Chỗ khác');
    await review(roomId, 5, 'Chỗ này');
    const r = await get(homestayId);
    expect(r.body.data.map((x: { comment: string }) => x.comment)).toEqual(['Chỗ này']);
  });

  it('unpublished homestay → 404 for anonymous, 200 for its host', async () => {
    const hidden = await makeHomestay(host.user.id, { status: 'hidden' });
    expect((await get(hidden.id)).status).toBe(404);
    expect((await get(hidden.id, '', host.token)).status).toBe(200);
    expect((await get(999999)).status).toBe(404);
  });
});

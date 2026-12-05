import request from 'supertest';
import { createApp } from '../src/app';
import { prisma } from '../src/config/prisma';
import { addImages, makeHomestay, makeRoom, makeUser, resetDb } from './helpers';

const app = createApp();
const auth = (t: string) => ({ Authorization: `Bearer ${t}` });

type U = Awaited<ReturnType<typeof makeUser>>;
let host: U, otherHost: U, guest: U;
let homestayId: number;

beforeEach(async () => {
  await resetDb();
  host = await makeUser('host');
  otherHost = await makeUser('host');
  guest = await makeUser('guest');
  homestayId = (await makeHomestay(host.user.id, { name: 'Mây Núi' })).id;
  const a = await makeRoom(homestayId, { name: 'Phòng Đôi Ban Công', pricePerNight: 1_000_000, capacity: 2, roomType: 'double' });
  await makeRoom(homestayId, { name: 'Phòng Đơn', pricePerNight: 500_000, capacity: 1, roomType: 'single', status: 'inactive' });
  await makeRoom(homestayId, { name: 'Tập Thể', pricePerNight: 1_900_000, capacity: 8, roomType: 'dorm' });
  await makeRoom(homestayId, { name: 'Đã Xóa', deletedAt: new Date() });
  await makeRoom((await makeHomestay(otherHost.user.id)).id, { name: 'Phòng Người Khác' });
  await addImages(a.id, ['https://img/a-cover.jpg', 'https://img/a-2.jpg']);
});
afterAll(() => prisma.$disconnect());

const rooms = (u: U, query: Record<string, string | number> = {}) =>
  request(app).get('/api/v1/host/rooms').set(auth(u.token)).query(query);
const names = (r: request.Response) => r.body.data.map((x: { name: string }) => x.name);

describe('GET /host/rooms', () => {
  it('lists own live rooms by name with homestay, cover and summary', async () => {
    const r = await rooms(host);
    expect(r.status).toBe(200);
    expect(names(r)).toEqual(['Phòng Đôi Ban Công', 'Phòng Đơn', 'Tập Thể']);
    expect(r.body.data[0]).toMatchObject({ homestay: { id: homestayId, name: 'Mây Núi' }, coverImage: 'https://img/a-cover.jpg' });
    expect(r.body.data[1].coverImage).toBeNull();
    expect(r.body.meta.summary).toEqual({ total: 3, active: 2, inactive: 1 });
  });

  it('search ignores case and Vietnamese accents', async () => {
    expect(names(await rooms(host, { q: 'phong doi' }))).toEqual(['Phòng Đôi Ban Công']);
  });

  it('sorts by price descending', async () => {
    expect(names(await rooms(host, { sort: 'price', order: 'desc' }))).toEqual(['Tập Thể', 'Phòng Đôi Ban Công', 'Phòng Đơn']);
  });

  it('filters by status and room type; summary describes the whole property', async () => {
    const r = await rooms(host, { status: 'inactive' });
    expect(names(r)).toEqual(['Phòng Đơn']);
    expect(r.body.meta.summary).toEqual({ total: 3, active: 2, inactive: 1 });
    expect(names(await rooms(host, { roomType: 'dorm' }))).toEqual(['Tập Thể']);
  });

  it("never shows another host's or deleted rooms", async () => {
    expect(names(await rooms(otherHost))).toEqual(['Phòng Người Khác']);
    expect(names(await rooms(host))).not.toContain('Đã Xóa');
  });

  it('guest → 403; unknown sort → 400', async () => {
    expect((await rooms(guest)).status).toBe(403);
    expect((await rooms(host, { sort: 'bogus' })).status).toBe(400);
  });
});

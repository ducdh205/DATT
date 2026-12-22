import request from 'supertest';
import { createApp } from '../src/app';
import { prisma } from '../src/config/prisma';
import { FakeNotifier } from './fakes';
import { daysFromNow as D, makeBooking, makeHomestay, makeReview, makeRoom, makeUser, resetDb } from './helpers';

const app = createApp({ notifier: new FakeNotifier() });

let token: string;
let guestId: number, homestayId: number, otherHomestayId: number;
let bookingId: number, otherBookingId: number, reviewId: number;

beforeAll(async () => {
  await resetDb();
  token = (await makeUser('admin')).token;
  guestId = (await makeUser('guest', { name: 'Đỗ Thị Bình', email: 'x1@test.local' })).user.id;
  const otherGuestId = (await makeUser('guest', { name: 'Lê Hoa', email: 'x2@test.local' })).user.id;
  const host = (await makeUser('host', { name: 'Đặng Văn Sơn', email: 'son.chu@test.local' })).user;
  const otherHost = (await makeUser('host', { name: 'Trần Mai', email: 'mai.chu@test.local' })).user;
  homestayId = (await makeHomestay(host.id, { name: 'Đồi Thông Xanh' })).id;
  otherHomestayId = (await makeHomestay(otherHost.id, { name: 'Biển 100% gió' })).id;
  const booking = await makeBooking((await makeRoom(homestayId)).id, guestId, D(5), D(6));
  bookingId = booking.id;
  const stayed = await makeBooking((await makeRoom(otherHomestayId)).id, otherGuestId, D(-5), D(-4), { status: 'completed' });
  otherBookingId = stayed.id;
  reviewId = (await makeReview(stayed.id, 5, 'Phòng đẹp, sạch')).id;
});
afterAll(() => prisma.$disconnect());

/** Tìm `q` ở một danh sách của admin, trả về id các dòng tìm được. */
async function search(resource: string, q: string): Promise<number[]> {
  const response = await request(app).get(`/api/v1/admin/${resource}`).query({ q }).set({ Authorization: `Bearer ${token}` });
  expect(response.status).toBe(200);
  return response.body.data.map((row: { id: number }) => row.id);
}

describe('admin search without Vietnamese marks', () => {
  it.each(['do thi binh', 'Đỗ Thị Bình', 'ĐỖ THỊ', 'đo thi'])('finds the guest by "%s"', async (q) => {
    expect(await search('users', q)).toEqual([guestId]);
    expect(await search('bookings', q)).toEqual([bookingId]);
  });

  it('finds homestays by their name or the host name', async () => {
    expect(await search('homestays', 'doi thong')).toEqual([homestayId]);
    expect(await search('homestays', 'dang van')).toEqual([homestayId]);
  });

  it('finds bookings by homestay name, host name and host email', async () => {
    expect(await search('bookings', 'doi thong')).toEqual([bookingId]);
    expect(await search('bookings', 'tran mai')).toEqual([otherBookingId]);
    expect(await search('bookings', 'mai.chu@test.local')).toEqual([otherBookingId]);
  });

  it('finds reviews by guest, homestay or words of the comment', async () => {
    expect(await search('reviews', 'le hoa')).toEqual([reviewId]);
    expect(await search('reviews', 'bien 100')).toEqual([reviewId]);
    expect(await search('reviews', 'phong dep')).toEqual([reviewId]);
    expect(await search('reviews', 'do thi binh')).toEqual([]);
  });

  it('% and _ are ordinary characters', async () => {
    expect(await search('homestays', '100%')).toEqual([otherHomestayId]);
    expect(await search('homestays', '_')).toEqual([]);
  });
});

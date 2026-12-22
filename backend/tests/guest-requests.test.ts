import request from 'supertest';
import { createApp } from '../src/app';
import { prisma } from '../src/config/prisma';
import { MAX_PENDING_BOOKINGS } from '../src/services/booking.service';
import { daysFromNow as D, makeBooking, makeHomestay, makeRoom, makeUser, resetDb } from './helpers';

const app = createApp();
const auth = (t: string) => ({ Authorization: `Bearer ${t}` });

type U = Awaited<ReturnType<typeof makeUser>>;
let guest: U, guestB: U, host: U;
let roomId: number;

beforeEach(async () => {
  await resetDb();
  guest = await makeUser('guest');
  guestB = await makeUser('guest');
  host = await makeUser('host', { phone: '0900000009' });
  const homestay = await makeHomestay(host.user.id, { cancellationPolicy: 'moderate' });
  roomId = (await makeRoom(homestay.id)).id;
});
afterAll(() => prisma.$disconnect());

const post = (path: string, u: U, body: object = {}) => request(app).post(`/api/v1${path}`).set(auth(u.token)).send(body);
const get = (path: string, u: U) => request(app).get(`/api/v1${path}`).set(auth(u.token));
const mine = async () => (await get('/bookings/mine', guest)).body.data[0];

describe('withdrawing a request', () => {
  it('a late cancel can be taken back; the booking stays', async () => {
    const booking = await makeBooking(roomId, guest.user.id, D(2), D(3));
    expect((await post(`/bookings/${booking.id}/cancel`, guest)).status).toBe(202);
    expect((await mine()).cancelRequested).toBe(true);

    expect((await post(`/bookings/${booking.id}/withdraw`, guest)).status).toBe(200);
    expect(await mine()).toMatchObject({ status: 'confirmed', cancelRequested: false, refusedRequest: null });
  });

  it('nothing is waiting → 409; another guest → 404', async () => {
    const booking = await makeBooking(roomId, guest.user.id, D(2), D(3));
    expect((await post(`/bookings/${booking.id}/withdraw`, guest)).body.error.code).toBe('NO_WAITING_REQUEST');
    expect((await post(`/bookings/${booking.id}/withdraw`, guestB)).status).toBe(404);
  });
});

describe('a refused request', () => {
  it('the guest sees that the host said no, and why', async () => {
    const booking = await makeBooking(roomId, guest.user.id, D(2), D(3));
    await post(`/bookings/${booking.id}/cancel`, guest);
    const waiting = await prisma.approvalRequest.findFirstOrThrow();
    await post(`/approvals/${waiting.id}/reject`, host, { reason: 'Đã chuẩn bị phòng' });
    expect(await mine()).toMatchObject({ cancelRequested: false, refusedRequest: { type: 'late_cancellation', reason: 'Đã chuẩn bị phòng' } });
  });

  it('asking again replaces the old answer', async () => {
    const booking = await makeBooking(roomId, guest.user.id, D(2), D(3));
    await post(`/bookings/${booking.id}/cancel`, guest);
    const waiting = await prisma.approvalRequest.findFirstOrThrow();
    await post(`/approvals/${waiting.id}/reject`, host, { reason: 'Không' });
    await post(`/bookings/${booking.id}/cancel`, guest);
    expect(await mine()).toMatchObject({ cancelRequested: true, refusedRequest: null });
  });
});

describe('own bookings and free rooms', () => {
  const availability = (u: U, query = '') => get(`/rooms/${roomId}/availability?checkIn=${D(10)}&checkOut=${D(12)}${query}`, u);

  it('tells the guest that the dates are taken by their own booking', async () => {
    const booking = await makeBooking(roomId, guest.user.id, D(10), D(12), { status: 'pending' });
    expect((await availability(guest)).body.data).toMatchObject({ available: false, yourBookingCode: booking.code });
    expect((await availability(guestB)).body.data).toMatchObject({ available: false, yourBookingCode: null });
  });

  it('when moving a booking, that booking itself does not count as taken', async () => {
    const booking = await makeBooking(roomId, guest.user.id, D(10), D(12));
    expect((await availability(guest, `&movingBookingId=${booking.id}`)).body.data.available).toBe(true);
    // Người khác gửi id đơn này thì không được bỏ qua nó.
    expect((await availability(guestB, `&movingBookingId=${booking.id}`)).body.data.available).toBe(false);
  });

  it('keeps the host contact after the stay', async () => {
    await makeBooking(roomId, guest.user.id, D(-5), D(-3), { status: 'completed', note: 'Đến muộn' });
    expect(await mine()).toMatchObject({ note: 'Đến muộn', host: { name: host.user.name, phone: '0900000009' } });
  });
});

describe('limits on new bookings', () => {
  const book = (checkIn: string, checkOut: string) => post('/bookings', guest, { roomId, checkIn, checkOut, numGuests: 1 });

  it('at most one year ahead', async () => {
    expect((await book(D(365), D(366))).status).toBe(201);
    const tooFar = await book(D(367), D(368));
    expect(tooFar.status).toBe(400);
    expect(tooFar.body.error.code).toBe('INVALID_DATES');
  });

  it('a guest may only have a few bookings waiting for a host at once', async () => {
    for (let i = 0; i < MAX_PENDING_BOOKINGS; i++) expect((await book(D(10 + i * 2), D(11 + i * 2))).status).toBe(201);
    const oneMore = await book(D(40), D(41));
    expect(oneMore.status).toBe(409);
    expect(oneMore.body.error.code).toBe('TOO_MANY_PENDING');

    // Đơn đã được xác nhận thì không tính nữa.
    await prisma.booking.updateMany({ data: { status: 'confirmed' } });
    expect((await book(D(40), D(41))).status).toBe(201);
  });
});

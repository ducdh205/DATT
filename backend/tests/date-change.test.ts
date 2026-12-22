import request from 'supertest';
import { createApp } from '../src/app';
import { prisma } from '../src/config/prisma';
import { daysFromNow as D, makeBooking, makeHomestay, makeRoom, makeUser, resetDb } from './helpers';

const app = createApp();
const auth = (t: string) => ({ Authorization: `Bearer ${t}` });

type U = Awaited<ReturnType<typeof makeUser>>;
let guest: U, guestB: U, host: U, otherHost: U;
let roomId: number;

beforeEach(async () => {
  await resetDb();
  guest = await makeUser('guest');
  guestB = await makeUser('guest');
  host = await makeUser('host');
  otherHost = await makeUser('host');
  const homestay = await makeHomestay(host.user.id, { cancellationPolicy: 'moderate' });
  roomId = (await makeRoom(homestay.id, { capacity: 2, pricePerNight: 500_000 })).id;
});
afterAll(() => prisma.$disconnect());

const patch = (id: number, body: object) => request(app).patch(`/api/v1/bookings/${id}`).set(auth(guest.token)).send(body);
const post = (path: string, u: U, body: object = {}) => request(app).post(`/api/v1${path}`).set(auth(u.token)).send(body);
const get = (path: string, u: U) => request(app).get(`/api/v1${path}`).set(auth(u.token));

const confirmed = () => makeBooking(roomId, guest.user.id, D(20), D(21), { totalPrice: 500_000 });
const saved = (id: number) => prisma.booking.findUniqueOrThrow({ where: { id } });
const day = (date: Date) => date.toISOString().slice(0, 10);
const waitingRequest = () => prisma.approvalRequest.findFirstOrThrow({ where: { type: 'date_change', status: 'pending' } });

/** Đơn đã xác nhận D(20)→D(21), khách vừa xin chuyển sang D(25)→D(28). */
async function askedToMove() {
  const booking = await confirmed();
  const response = await patch(booking.id, { checkIn: D(25), checkOut: D(28), numGuests: 2 });
  expect(response.status).toBe(202);
  return { booking, response, requestId: (await waitingRequest()).id };
}

describe('changing the dates of a confirmed booking', () => {
  it('asks the host first: 202, the booking keeps its dates, price and status', async () => {
    const { booking, response } = await askedToMove();
    expect(response.body.data).toMatchObject({
      status: 'confirmed',
      checkIn: D(20),
      checkOut: D(21),
      totalPrice: 500_000,
      dateChangeRequest: { checkIn: D(25), checkOut: D(28), numGuests: 2 },
    });
    expect(day((await saved(booking.id)).checkIn)).toBe(D(20));
  });

  it('host rejects → the guest still has the booking with the old dates', async () => {
    const { booking, requestId } = await askedToMove();
    expect((await post(`/approvals/${requestId}/reject`, host, { reason: 'Kín phòng' })).status).toBe(200);
    const after = await saved(booking.id);
    expect(after).toMatchObject({ status: 'confirmed', totalPrice: 500_000, numGuests: 1 });
    expect(day(after.checkIn)).toBe(D(20));
    expect(day(after.checkOut)).toBe(D(21));
  });

  it('host approves → new dates, guests and price; the booking stays confirmed', async () => {
    const { booking, response, requestId } = await askedToMove();
    expect((await post(`/approvals/${requestId}/approve`, host)).status).toBe(200);
    const after = await saved(booking.id);
    expect(after).toMatchObject({
      status: 'confirmed',
      numGuests: 2,
      totalPrice: response.body.data.dateChangeRequest.totalPrice,
    });
    expect(after.totalPrice).toBeGreaterThan(500_000);
    expect(day(after.checkIn)).toBe(D(25));
    expect(day(after.checkOut)).toBe(D(28));
  });

  it('another host may not decide it', async () => {
    const { requestId } = await askedToMove();
    expect((await post(`/approvals/${requestId}/approve`, otherHost)).status).toBe(403);
  });

  it('the new dates were taken while waiting → approve 409, request still waiting, booking unchanged', async () => {
    const { booking, requestId } = await askedToMove();
    await makeBooking(roomId, guestB.user.id, D(26), D(27));
    const approve = await post(`/approvals/${requestId}/approve`, host);
    expect(approve.status).toBe(409);
    expect(approve.body.error.code).toBe('BOOKING_OVERLAP');
    expect((await waitingRequest()).id).toBe(requestId);
    expect(day((await saved(booking.id)).checkIn)).toBe(D(20));
  });

  it('dates already taken → 409 at once, no request is made', async () => {
    const booking = await confirmed();
    await makeBooking(roomId, guestB.user.id, D(26), D(27));
    const r = await patch(booking.id, { checkIn: D(25), checkOut: D(28) });
    expect(r.body.error.code).toBe('BOOKING_OVERLAP');
    expect(await prisma.approvalRequest.count()).toBe(0);
  });

  it('while one is waiting, another change → 409 APPROVAL_PENDING', async () => {
    const { booking } = await askedToMove();
    const again = await patch(booking.id, { checkIn: D(30), checkOut: D(31) });
    expect(again.status).toBe(409);
    expect(again.body.error.code).toBe('APPROVAL_PENDING');
  });

  it('guest and host both see the waiting request in their lists', async () => {
    const { booking } = await askedToMove();
    const wanted = { checkIn: D(25), checkOut: D(28), numGuests: 2 };
    expect((await get('/bookings/mine', guest)).body.data[0].dateChangeRequest).toMatchObject(wanted);
    expect((await get('/host/bookings', host)).body.data[0].dateChangeRequest).toMatchObject(wanted);
    const approval = (await get('/approvals?type=date_change', host)).body.data[0];
    expect(approval.payload).toMatchObject({ bookingId: booking.id, ...wanted });
    expect(approval.booking).toMatchObject({ id: booking.id, totalPrice: 500_000, numGuests: 1 });
  });

  it('cancelling the booking closes the waiting request', async () => {
    const { booking, requestId } = await askedToMove();
    expect((await post(`/bookings/${booking.id}/cancel`, guest)).status).toBe(200);
    expect((await prisma.approvalRequest.findUniqueOrThrow({ where: { id: requestId } })).status).toBe('rejected');
  });
});

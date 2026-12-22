import request from 'supertest';
import { createApp } from '../src/app';
import { prisma } from '../src/config/prisma';
import { daysFromNow as D, makeBooking, makeHomestay, makeRoom, makeUser, resetDb } from './helpers';

const app = createApp();
const auth = (t: string) => ({ Authorization: `Bearer ${t}` });

type U = Awaited<ReturnType<typeof makeUser>>;
let guest: U, host: U, otherHost: U;
let roomId: number;

beforeEach(async () => {
  await resetDb();
  guest = await makeUser('guest');
  host = await makeUser('host');
  otherHost = await makeUser('host');
  const homestay = await makeHomestay(host.user.id, { cancellationPolicy: 'moderate' });
  roomId = (await makeRoom(homestay.id)).id;
});
afterAll(() => prisma.$disconnect());

const post = (path: string, u: U, body: object = {}) => request(app).post(`/api/v1${path}`).set(auth(u.token)).send(body);
const get = (path: string, u: U) => request(app).get(`/api/v1${path}`).set(auth(u.token));
const requestStatus = async (id: number) => (await prisma.approvalRequest.findUniqueOrThrow({ where: { id } })).status;

/** Khách xin hủy khi đã quá hạn miễn phí. Trả về id yêu cầu. */
async function askToCancel(bookingId: number): Promise<number> {
  const r = await post(`/bookings/${bookingId}/cancel`, guest, { reason: 'ốm' });
  expect(r.status).toBe(202);
  return r.body.data.approvalRequest.id;
}

describe('POST /bookings/:id/host-cancel', () => {
  it('host cancels a confirmed booking; the guest sees who cancelled and why', async () => {
    const booking = await makeBooking(roomId, guest.user.id, D(10), D(12));
    const r = await post(`/bookings/${booking.id}/host-cancel`, host, { reason: 'Phòng hỏng điều hòa' });
    expect(r.status).toBe(200);
    expect(r.body.data).toMatchObject({ status: 'cancelled', statusReason: 'Chủ nhà hủy: Phòng hỏng điều hòa' });
  });

  it('needs a reason; other host 404, guest 403; not for pending or checked-in bookings', async () => {
    const booking = await makeBooking(roomId, guest.user.id, D(10), D(12));
    const path = `/bookings/${booking.id}/host-cancel`;
    expect((await post(path, host, {})).status).toBe(400);
    expect((await post(path, otherHost, { reason: 'x' })).status).toBe(404);
    expect((await post(path, guest, { reason: 'x' })).status).toBe(403);
    for (const status of ['pending', 'checked_in'] as const) {
      const other = await makeBooking(roomId, guest.user.id, D(20), D(21), { status });
      const r = await post(`/bookings/${other.id}/host-cancel`, host, { reason: 'x' });
      expect(r.status).toBe(409);
      expect(r.body.error.code).toBe('INVALID_STATUS');
    }
  });
});

describe('a late-cancel request the host has not answered', () => {
  it('shows on the host booking list and on the overview', async () => {
    const booking = await makeBooking(roomId, guest.user.id, D(0), D(2));
    const before = (await get('/host/overview', host)).body.data;
    expect(before.waitingRequestCount).toBe(0);
    expect(before.arrivals[0].cancelRequested).toBe(false);

    await askToCancel(booking.id);
    expect((await get('/host/bookings', host)).body.data[0].cancelRequested).toBe(true);
    const after = (await get('/host/overview', host)).body.data;
    expect(after.waitingRequestCount).toBe(1);
    expect(after.arrivals[0].cancelRequested).toBe(true);
    expect((await get('/host/overview', otherHost)).body.data.waitingRequestCount).toBe(0);
  });

  it.each([
    ['check-in', {}],
    ['check-out', {}],
    ['no-show', {}],
    ['host-cancel', { reason: 'theo ý khách' }],
  ])('is closed when the host presses %s, so it does not wait forever', async (action, body) => {
    const booking = await makeBooking(roomId, guest.user.id, D(0), D(2));
    const requestId = await askToCancel(booking.id);
    expect((await post(`/bookings/${booking.id}/${action}`, host, body)).status).toBe(200);
    expect(await requestStatus(requestId)).toBe('rejected');
  });

  it('error text names the booking status in Vietnamese', async () => {
    const booking = await makeBooking(roomId, guest.user.id, D(2), D(4));
    const requestId = await askToCancel(booking.id);
    await prisma.booking.update({ where: { id: booking.id }, data: { status: 'checked_in' } });
    const approve = await post(`/approvals/${requestId}/approve`, host);
    expect(approve.body.error.message).toContain('đang ở');
    expect(approve.body.error.message).not.toContain('checked_in');
    const cancel = await post(`/bookings/${booking.id}/cancel`, guest);
    expect(cancel.body.error.message).not.toContain('checked_in');
  });
});

import request from 'supertest';
import { createApp } from '../src/app';
import { prisma } from '../src/config/prisma';
import { daysFromNow as D, makeBooking, makeHomestay, makeRoom, makeUser, resetDb } from './helpers';

const app = createApp();
const auth = (t: string) => ({ Authorization: `Bearer ${t}` });

type U = Awaited<ReturnType<typeof makeUser>>;
let guest: U, guestB: U, host: U, otherHost: U, admin: U;
let roomId: number;
let homestayId: number;

beforeEach(async () => {
  await resetDb();
  guest = await makeUser('guest');
  guestB = await makeUser('guest');
  host = await makeUser('host');
  otherHost = await makeUser('host');
  admin = await makeUser('admin');
  homestayId = (await makeHomestay(host.user.id, { cancellationPolicy: 'moderate' })).id;
  roomId = (await makeRoom(homestayId)).id;
});
afterAll(() => prisma.$disconnect());

const cancel = (u: U, id: number, body: Record<string, unknown> = {}, headers: Record<string, string> = {}) =>
  request(app).post(`/api/v1/bookings/${id}/cancel`).set({ ...auth(u.token), ...headers }).send(body);

describe('POST /bookings/:id/cancel', () => {
  it('confirmed booking within the free window → 200 cancelled', async () => {
    const b = await makeBooking(roomId, guest.user.id, D(20), D(22));
    const r = await cancel(guest, b.id, { reason: 'đổi lịch' });
    expect(r.status).toBe(200);
    expect(r.body.data.status).toBe('cancelled');
    expect(r.body.data.booking).toMatchObject({ id: b.id, status: 'cancelled', statusReason: 'đổi lịch' });
  });

  it('pending booking can always be cancelled immediately, even late', async () => {
    const b = await makeBooking(roomId, guest.user.id, D(1), D(2), { status: 'pending' });
    const r = await cancel(guest, b.id);
    expect(r.status).toBe(200);
    expect(r.body.data.status).toBe('cancelled');
  });

  it('late cancel of a confirmed booking → 202 pending_approval, booking stays confirmed; host approves → cancelled', async () => {
    const b = await makeBooking(roomId, guest.user.id, D(2), D(4));
    const r = await cancel(guest, b.id, { reason: 'ốm' }, { 'X-Thread-Id': 'thread-1' });
    expect(r.status).toBe(202);
    expect(r.body.data.status).toBe('pending_approval');
    expect(r.body.data.approvalRequest).toMatchObject({
      type: 'late_cancellation',
      status: 'pending',
      payload: { bookingId: b.id, reason: 'ốm' },
      requestedBy: guest.user.id,
      homestayId,
      threadId: 'thread-1',
    });
    expect((await prisma.booking.findUniqueOrThrow({ where: { id: b.id } })).status).toBe('confirmed');

    const ok = await request(app).post(`/api/v1/approvals/${r.body.data.approvalRequest.id}/approve`).set(auth(host.token));
    expect(ok.status).toBe(200);
    expect(ok.body.data).toMatchObject({ status: 'approved', decidedBy: host.user.id });
    expect((await prisma.booking.findUniqueOrThrow({ where: { id: b.id } })).status).toBe('cancelled');
  });

  it('approving a late cancel after the guest checked in → 409 INVALID_STATUS, request stays pending', async () => {
    const b = await makeBooking(roomId, guest.user.id, D(2), D(4));
    const r = await cancel(guest, b.id, { reason: 'ốm' });
    expect(r.status).toBe(202);
    await prisma.booking.update({ where: { id: b.id }, data: { status: 'checked_in' } });
    const id = r.body.data.approvalRequest.id;
    const ok = await request(app).post(`/api/v1/approvals/${id}/approve`).set(auth(host.token));
    expect(ok.status).toBe(409);
    expect(ok.body.error.code).toBe('INVALID_STATUS');
    expect((await prisma.approvalRequest.findUniqueOrThrow({ where: { id } })).status).toBe('pending');
    expect((await prisma.booking.findUniqueOrThrow({ where: { id: b.id } })).status).toBe('checked_in');
  });

  it('second late cancel while one is pending → 409 APPROVAL_PENDING', async () => {
    const b = await makeBooking(roomId, guest.user.id, D(2), D(4));
    expect((await cancel(guest, b.id)).status).toBe(202);
    const again = await cancel(guest, b.id);
    expect(again.status).toBe(409);
    expect(again.body.error.code).toBe('APPROVAL_PENDING');
  });

  it('other guest → 404; already cancelled → 409 INVALID_STATUS', async () => {
    const b = await makeBooking(roomId, guest.user.id, D(20), D(22));
    expect((await cancel(guestB, b.id)).status).toBe(404);
    const c = await makeBooking(roomId, guest.user.id, D(30), D(31), { status: 'cancelled' });
    const r = await cancel(guest, c.id);
    expect(r.status).toBe(409);
    expect(r.body.error.code).toBe('INVALID_STATUS');
  });
});

describe('approvals queue', () => {
  async function lateRequest() {
    const b = await makeBooking(roomId, guest.user.id, D(2), D(4));
    const r = await cancel(guest, b.id, { reason: 'bận' });
    return { booking: b, approvalId: r.body.data.approvalRequest.id as number };
  }

  it('guest cannot approve → 403; other host → 403', async () => {
    const { approvalId } = await lateRequest();
    expect((await request(app).post(`/api/v1/approvals/${approvalId}/approve`).set(auth(guest.token))).status).toBe(403);
    expect((await request(app).post(`/api/v1/approvals/${approvalId}/approve`).set(auth(otherHost.token))).status).toBe(403);
  });

  it('reject keeps the booking; deciding twice → 409', async () => {
    const { booking, approvalId } = await lateRequest();
    const r = await request(app).post(`/api/v1/approvals/${approvalId}/reject`).set(auth(host.token)).send({ reason: 'quá sát ngày' });
    expect(r.status).toBe(200);
    expect(r.body.data).toMatchObject({ status: 'rejected', decisionReason: 'quá sát ngày' });
    expect((await prisma.booking.findUniqueOrThrow({ where: { id: booking.id } })).status).toBe('confirmed');
    expect((await request(app).post(`/api/v1/approvals/${approvalId}/approve`).set(auth(host.token))).status).toBe(409);
    // after a rejection the guest may ask again
    expect((await cancel(guest, booking.id)).status).toBe(202);
  });

  it('admin can approve any request', async () => {
    const { booking, approvalId } = await lateRequest();
    expect((await request(app).post(`/api/v1/approvals/${approvalId}/approve`).set(auth(admin.token))).status).toBe(200);
    expect((await prisma.booking.findUniqueOrThrow({ where: { id: booking.id } })).status).toBe('cancelled');
  });

  it('GET /approvals: host sees own homestay requests only, admin sees all, filters work, guest 403', async () => {
    await lateRequest();
    const otherHs = await makeHomestay(otherHost.user.id, { cancellationPolicy: 'strict' });
    const otherRoom = await makeRoom(otherHs.id);
    const ob = await makeBooking(otherRoom.id, guestB.user.id, D(3), D(4));
    expect((await cancel(guestB, ob.id)).status).toBe(202);

    const mine = await request(app).get('/api/v1/approvals').set(auth(host.token));
    expect(mine.status).toBe(200);
    expect(mine.body.data).toHaveLength(1);
    expect(mine.body.data[0].homestayId).toBe(homestayId);

    const all = await request(app).get('/api/v1/approvals').query({ status: 'pending', type: 'late_cancellation' }).set(auth(admin.token));
    expect(all.body.data).toHaveLength(2);
    const none = await request(app).get('/api/v1/approvals').query({ status: 'approved' }).set(auth(admin.token));
    expect(none.body.data).toHaveLength(0);

    expect((await request(app).get('/api/v1/approvals').set(auth(guest.token))).status).toBe(403);
  });

  it('GET /approvals items carry requester, homestay name and the booking code (for the approvals page)', async () => {
    const { booking } = await lateRequest();
    const r = await request(app).get('/api/v1/approvals').set(auth(host.token));
    const item = r.body.data[0];
    expect(item.requester).toEqual({ id: guest.user.id, name: guest.user.name, phone: null });
    expect(item.homestay).toMatchObject({ id: homestayId });
    expect(item.booking).toMatchObject({ id: booking.id, code: booking.code, checkIn: expect.any(String), totalPrice: booking.totalPrice });
    expect(item.requester.passwordHash).toBeUndefined();
  });

  it('homestay_publish: only admin may approve; approval publishes the homestay', async () => {
    const hs = await makeHomestay(host.user.id, { status: 'pending_review' });
    const ar = await prisma.approvalRequest.create({
      data: { type: 'homestay_publish', payload: { homestayId: hs.id }, requestedBy: host.user.id, homestayId: hs.id },
    });
    expect((await request(app).post(`/api/v1/approvals/${ar.id}/approve`).set(auth(host.token))).status).toBe(403);
    expect((await request(app).post(`/api/v1/approvals/${ar.id}/approve`).set(auth(admin.token))).status).toBe(200);
    expect((await prisma.homestay.findUniqueOrThrow({ where: { id: hs.id } })).status).toBe('published');
  });
});

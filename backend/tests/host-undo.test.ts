import request from 'supertest';
import { createApp } from '../src/app';
import { prisma } from '../src/config/prisma';
import { daysFromNow as D, makeBooking, makeHomestay, makeReview, makeRoom, makeUser, resetDb } from './helpers';

const app = createApp();

type U = Awaited<ReturnType<typeof makeUser>>;
let guest: U, host: U, otherHost: U;
let roomId: number;

beforeEach(async () => {
  await resetDb();
  guest = await makeUser('guest');
  host = await makeUser('host');
  otherHost = await makeUser('host');
  roomId = (await makeRoom((await makeHomestay(host.user.id)).id)).id;
});
afterAll(() => prisma.$disconnect());

const act = (id: number, action: string, user: U = host) =>
  request(app).post(`/api/v1/bookings/${id}/${action}`).set({ Authorization: `Bearer ${user.token}` }).send({});
const hoursAgo = (hours: number) => new Date(Date.now() - hours * 3_600_000);

describe('POST /bookings/:id/undo', () => {
  it('takes back a check-in', async () => {
    const booking = await makeBooking(roomId, guest.user.id, D(0), D(2));
    await act(booking.id, 'check-in');
    const r = await act(booking.id, 'undo');
    expect(r.status).toBe(200);
    expect(r.body.data).toMatchObject({ status: 'confirmed', checkedInAt: null });
  });

  it('takes back a check-out: the guest is staying again, one step at a time', async () => {
    const booking = await makeBooking(roomId, guest.user.id, D(0), D(2));
    await act(booking.id, 'check-in');
    await act(booking.id, 'check-out');
    const r = await act(booking.id, 'undo');
    expect(r.body.data).toMatchObject({ status: 'checked_in', checkedOutAt: null });
    expect(r.body.data.checkedInAt).not.toBeNull();
  });

  it('a check-out pressed without a check-in goes back to confirmed', async () => {
    const booking = await makeBooking(roomId, guest.user.id, D(-1), D(1));
    await act(booking.id, 'check-out');
    expect((await act(booking.id, 'undo')).body.data.status).toBe('confirmed');
  });

  it('takes back a no-show', async () => {
    const booking = await makeBooking(roomId, guest.user.id, D(0), D(2));
    await act(booking.id, 'no-show');
    expect((await act(booking.id, 'undo')).body.data).toMatchObject({ status: 'confirmed', statusReason: null });
  });

  it('refuses when someone else has booked the freed nights', async () => {
    const booking = await makeBooking(roomId, guest.user.id, D(0), D(3));
    await act(booking.id, 'no-show');
    await makeBooking(roomId, guest.user.id, D(1), D(2));
    const r = await act(booking.id, 'undo');
    expect(r.status).toBe(409);
    expect(r.body.error.code).toBe('BOOKING_OVERLAP');
    expect((await prisma.booking.findUniqueOrThrow({ where: { id: booking.id } })).status).toBe('cancelled');
  });

  it('refuses after 24 hours', async () => {
    const booking = await makeBooking(roomId, guest.user.id, D(-2), D(1), { status: 'checked_in', checkedInAt: hoursAgo(25) });
    const r = await act(booking.id, 'undo');
    expect(r.status).toBe(409);
    expect(r.body.error.code).toBe('UNDO_EXPIRED');
  });

  it('refuses a check-out the guest has already reviewed', async () => {
    const booking = await makeBooking(roomId, guest.user.id, D(-2), D(0), { status: 'completed', checkedOutAt: hoursAgo(1) });
    await makeReview(booking.id, 5);
    expect((await act(booking.id, 'undo')).body.error.code).toBe('REVIEW_EXISTS');
  });

  it('refuses bookings with nothing to undo; other host 404, guest 403', async () => {
    const confirmed = await makeBooking(roomId, guest.user.id, D(0), D(2));
    expect((await act(confirmed.id, 'undo')).body.error.code).toBe('INVALID_STATUS');
    const cancelled = await makeBooking(roomId, guest.user.id, D(5), D(6), { status: 'cancelled', statusReason: 'đổi lịch' });
    expect((await act(cancelled.id, 'undo')).body.error.code).toBe('INVALID_STATUS');
    expect((await act(confirmed.id, 'undo', otherHost)).status).toBe(404);
    expect((await act(confirmed.id, 'undo', guest)).status).toBe(403);
  });
});

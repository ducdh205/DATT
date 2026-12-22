import request from 'supertest';
import { createApp } from '../src/app';
import { prisma } from '../src/config/prisma';
import { FakeNotifier } from './fakes';
import { daysFromNow as D, makeBooking, makeHomestay, makeRoom, makeUser, resetDb } from './helpers';

/** Admin ẩn homestay hoặc khóa chủ nhà: đơn của khách vẫn còn, nên khách phải được báo và được hủy ngay. */

const app = createApp({ notifier: new FakeNotifier() });
const auth = (t: string) => ({ Authorization: `Bearer ${t}` });

type U = Awaited<ReturnType<typeof makeUser>>;
let guest: U, host: U;
let homestayId: number, bookingId: number;

beforeEach(async () => {
  await resetDb();
  guest = await makeUser('guest');
  host = await makeUser('host');
  homestayId = (await makeHomestay(host.user.id, { address: '12 Trại Mát', cancellationPolicy: 'strict', checkInTime: '15:00' })).id;
  bookingId = (await makeBooking((await makeRoom(homestayId)).id, guest.user.id, D(2), D(3))).id; // quá hạn hủy miễn phí
});
afterAll(() => prisma.$disconnect());

const mine = async () => (await request(app).get('/api/v1/bookings/mine').set(auth(guest.token))).body.data[0];
const cancel = () => request(app).post(`/api/v1/bookings/${bookingId}/cancel`).set(auth(guest.token)).send({});
const hideHomestay = () => prisma.homestay.update({ where: { id: homestayId }, data: { adminHiddenAt: new Date() } });
const lockHost = () => prisma.user.update({ where: { id: host.user.id }, data: { status: 'locked' } });

describe('booking of a homestay that is no longer public', () => {
  it('/bookings/mine carries the address and times, and says whether the homestay is paused', async () => {
    const before = await mine();
    expect(before.homestayPaused).toBe(false);
    expect(before.room.homestay).toMatchObject({ address: '12 Trại Mát', checkInTime: '15:00', checkOutTime: '12:00' });
    await hideHomestay();
    const after = await mine();
    expect(after.homestayPaused).toBe(true);
    expect(after.room.homestay.address).toBe('12 Trại Mát');
    expect(JSON.stringify(after)).not.toContain('adminHidden'); // lý do admin ẩn là chuyện của admin và chủ nhà
  });

  it.each([
    ['hidden by an admin', hideHomestay],
    ['whose host is locked', lockHost],
  ])('a late cancel at a homestay %s goes through at once', async (_name, pause) => {
    await pause();
    const booking = await request(app).get(`/api/v1/bookings/${bookingId}`).set(auth(guest.token));
    expect(booking.body.data.freeCancellation).toBe(true);
    const response = await cancel();
    expect(response.status).toBe(200);
    expect(response.body.data.status).toBe('cancelled');
  });

  it('a late cancel at an open homestay still needs the host', async () => {
    expect((await cancel()).body.data.status).toBe('pending_approval');
  });
});

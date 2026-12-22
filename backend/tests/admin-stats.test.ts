import request from 'supertest';
import { createApp } from '../src/app';
import { prisma } from '../src/config/prisma';
import { todayVN } from '../src/utils/dates';
import { daysFromNow as D, makeBooking, makeHomestay, makeRoom, makeUser, resetDb } from './helpers';

const app = createApp();
const auth = (t: string) => ({ Authorization: `Bearer ${t}` });

afterAll(() => prisma.$disconnect());

describe('GET /admin/stats', () => {
  it('counts users, public homestays, this month bookings and revenue, 30 days of bookings, pending approvals', async () => {
    await resetDb();
    const admin = await makeUser('admin');
    const guest = await makeUser('guest');
    await makeUser('guest', { status: 'locked' });
    const host = await makeUser('host');
    const pub = await makeHomestay(host.user.id);
    await makeHomestay(host.user.id, { adminHiddenAt: new Date() });
    const roomId = (await makeRoom(pub.id)).id;
    const today = todayVN();
    await makeBooking(roomId, guest.user.id, today, D(1), { totalPrice: 1_000_000, status: 'confirmed' });
    await makeBooking(roomId, guest.user.id, today, D(1), { totalPrice: 2_000_000, status: 'cancelled' });
    await makeBooking(roomId, guest.user.id, today, D(1), { totalPrice: 500_000, status: 'completed' });
    // đã xác nhận nhưng quá ngày nhận phòng mà chủ nhà chưa bấm gì; ngày 1 của tháng thì hôm qua thuộc tháng trước
    await makeBooking(roomId, guest.user.id, D(-1), today, { totalPrice: 300_000, status: 'confirmed' });
    const old = await makeBooking(roomId, guest.user.id, D(-40), D(-39), { totalPrice: 9_000_000, status: 'completed' });
    await prisma.booking.update({ where: { id: old.id }, data: { createdAt: new Date(Date.now() - 40 * 86_400_000) } });
    await prisma.approvalRequest.create({ data: { type: 'homestay_publish', payload: {}, requestedBy: host.user.id } });

    const r = await request(app).get('/api/v1/admin/stats').set(auth(admin.token));
    expect(r.status).toBe(200);
    const s = r.body.data;
    expect(s.users).toEqual({ guests: 2, hosts: 1, admins: 1, locked: 1 });
    expect(s.publishedHomestays).toBe(1);
    expect(s.bookingsThisMonth).toBe(4);
    const unclosed = today.endsWith('-01') ? 0 : 300_000;
    expect(s.revenueThisMonth).toEqual({ stayed: 500_000, upcoming: 1_000_000, unclosed });
    expect(s.pendingApprovals).toBe(1);
    expect(s.bookingsByDay).toHaveLength(30);
    expect(s.bookingsByDay[29]).toEqual({ date: today, count: 4 });
    expect(s.bookingsByDay.reduce((n: number, d: { count: number }) => n + d.count, 0)).toBe(4);
    expect(s.bookingsByDay[0].date).toBe(D(-29));
  });

  it('non-admins → 403', async () => {
    const host = await makeUser('host');
    expect((await request(app).get('/api/v1/admin/stats').set(auth(host.token))).status).toBe(403);
  });
});

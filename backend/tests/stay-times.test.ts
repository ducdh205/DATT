import request from 'supertest';
import { createApp } from '../src/app';
import { prisma } from '../src/config/prisma';
import { makeHomestay, makeUser, resetDb } from './helpers';

const app = createApp();
let token: string;
let homestayId: number;

beforeEach(async () => {
  await resetDb();
  const host = await makeUser('host');
  token = host.token;
  homestayId = (await makeHomestay(host.user.id)).id; // 14:00 / 12:00
});
afterAll(() => prisma.$disconnect());

const save = (body: object) => request(app).patch(`/api/v1/homestays/${homestayId}`).set({ Authorization: `Bearer ${token}` }).send(body);

describe('check-in and check-out times', () => {
  it.each([
    { checkInTime: '02:00' },
    { checkInTime: '23:30' },
    { checkOutTime: '03:00' },
    { checkOutTime: '23:30' },
    { checkInTime: '11:00' }, // khách cũ trả lúc 12:00, phòng chưa trống
    { checkInTime: '10:00', checkOutTime: '11:00' },
  ])('refuses %j', async (body) => {
    const r = await save(body);
    expect(r.status).toBe(400);
    expect(r.body.error.code).toBe('INVALID_STAY_TIMES');
  });

  it('accepts ordinary times, and leaves other edits of an old homestay alone', async () => {
    expect((await save({ checkInTime: '13:00', checkOutTime: '11:00' })).status).toBe(200);
    expect((await save({ checkInTime: '12:00', checkOutTime: '12:00' })).status).toBe(200);
    await prisma.homestay.update({ where: { id: homestayId }, data: { checkInTime: '02:00' } });
    expect((await save({ name: 'Tên mới' })).status).toBe(200);
  });

  it('checks a new homestay too', async () => {
    const body = { name: 'A', province: 'Sa Pa', address: 'x', description: 'x', houseRules: 'x', cancellationPolicy: 'strict', checkInTime: '02:00' };
    const r = await request(app).post('/api/v1/homestays').set({ Authorization: `Bearer ${token}` }).send(body);
    expect(r.body.error.code).toBe('INVALID_STAY_TIMES');
  });
});

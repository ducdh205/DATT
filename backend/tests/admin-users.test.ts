import request from 'supertest';
import { createApp } from '../src/app';
import { prisma } from '../src/config/prisma';
import { FakeNotifier } from './fakes';
import { makeHomestay, makeUser, resetDb } from './helpers';

const notifier = new FakeNotifier();
const app = createApp({ notifier });
const auth = (t: string) => ({ Authorization: `Bearer ${t}` });

type U = Awaited<ReturnType<typeof makeUser>>;
let admin: U, guest: U, host: U;

beforeEach(async () => {
  await resetDb();
  admin = await makeUser('admin');
  guest = await makeUser('guest', { name: 'Nguyễn An', email: 'an.nguyen@test.local' });
  host = await makeUser('host', { email: 'chu.nha@test.local' });
  notifier.reset();
});
afterAll(() => prisma.$disconnect());

const lock = (id: number, body: Record<string, unknown> = { reason: 'Spam' }, t = admin.token) =>
  request(app).post(`/api/v1/admin/users/${id}/lock`).set(auth(t)).send(body);
const unlock = (id: number) => request(app).post(`/api/v1/admin/users/${id}/unlock`).set(auth(admin.token));

describe('admin users', () => {
  it('lists users filtered by role and a part of the email, never exposing the password hash', async () => {
    const r = await request(app).get('/api/v1/admin/users?role=host&q=chu.nha').set(auth(admin.token));
    expect(r.status).toBe(200);
    expect(r.body.data.map((u: { id: number }) => u.id)).toEqual([host.user.id]);
    expect(r.body.meta).toMatchObject({ total: 1 });
    expect(JSON.stringify(r.body)).not.toMatch(/passwordHash/);
  });

  it('searches by name and filters by status', async () => {
    await prisma.user.update({ where: { id: guest.user.id }, data: { status: 'locked' } });
    const r = await request(app).get('/api/v1/admin/users?q=An&status=locked').set(auth(admin.token));
    expect(r.body.data.map((u: { id: number }) => u.id)).toEqual([guest.user.id]);
  });

  it('searches by phone', async () => {
    const u = await makeUser('guest', { phone: '0988777666' });
    const r = await request(app).get('/api/v1/admin/users?q=0988777').set(auth(admin.token));
    expect(r.body.data.map((x: { id: number }) => x.id)).toEqual([u.user.id]);
  });

  it("lock → locked with reason and time; the user's token is rejected afterwards", async () => {
    const r = await lock(guest.user.id);
    expect(r.status).toBe(200);
    expect(r.body.data).toMatchObject({ id: guest.user.id, status: 'locked', lockedReason: 'Spam' });
    expect(r.body.data.lockedAt).toEqual(expect.any(String));
    const me = await request(app).get('/api/v1/auth/me').set(auth(guest.token));
    expect(me.body.error.code).toBe('ACCOUNT_LOCKED');
  });

  it('lock without a reason or with a blank one → 400', async () => {
    expect((await lock(guest.user.id, {})).status).toBe(400);
    expect((await lock(guest.user.id, { reason: '   ' })).status).toBe(400);
  });

  it('an admin cannot lock themself or another admin → 403', async () => {
    const other = await makeUser('admin');
    expect((await lock(admin.user.id)).status).toBe(403);
    expect((await lock(other.user.id)).status).toBe(403);
  });

  it('unknown user → 404', async () => {
    expect((await lock(999_999)).status).toBe(404);
  });

  it("locking and unlocking a host re-syncs each of the host's homestays", async () => {
    const h1 = await makeHomestay(host.user.id);
    const h2 = await makeHomestay(host.user.id);
    await lock(host.user.id);
    expect(notifier.calls).toEqual([
      { method: 'syncHomestay', homestayId: h1.id },
      { method: 'syncHomestay', homestayId: h2.id },
    ]);
    notifier.reset();
    const r = await unlock(host.user.id);
    expect(r.status).toBe(200);
    expect(r.body.data).toMatchObject({ status: 'active', lockedReason: null, lockedAt: null });
    expect(notifier.calls).toHaveLength(2);
  });

  it('guests and hosts cannot use the admin user endpoints → 403', async () => {
    expect((await request(app).get('/api/v1/admin/users').set(auth(guest.token))).status).toBe(403);
    expect((await lock(guest.user.id, { reason: 'x' }, host.token)).status).toBe(403);
  });
});

import request from 'supertest';
import { createApp } from '../src/app';
import { prisma } from '../src/config/prisma';
import { FakeNotifier } from './fakes';
import { makeHomestay, makeRoom, makeUser, resetDb } from './helpers';

const notifier = new FakeNotifier();
const app = createApp({ notifier });
const auth = (t: string) => ({ Authorization: `Bearer ${t}` });

type U = Awaited<ReturnType<typeof makeUser>>;
let admin: U, host: U;
let pubId: number, pendingId: number, deletedId: number;

beforeEach(async () => {
  await resetDb();
  admin = await makeUser('admin');
  host = await makeUser('host');
  pubId = (await makeHomestay(host.user.id, { name: 'Mây Đà Lạt', province: 'Đà Lạt' })).id;
  await makeRoom(pubId);
  pendingId = (await makeHomestay(host.user.id, { name: 'Gió Sa Pa', province: 'Sa Pa', status: 'pending_review' })).id;
  deletedId = (await makeHomestay(host.user.id, { name: 'Cũ', province: 'Sa Pa', status: 'hidden' })).id;
  await makeRoom(deletedId, { deletedAt: new Date() });
  notifier.reset();
});
afterAll(() => prisma.$disconnect());

const list = (qs = '') => request(app).get(`/api/v1/admin/homestays${qs}`).set(auth(admin.token));
const hide = (id: number, body: Record<string, unknown> = { reason: 'Ảnh sai sự thật' }) =>
  request(app).post(`/api/v1/admin/homestays/${id}/hide`).set(auth(admin.token)).send(body);
const unhide = (id: number) => request(app).post(`/api/v1/admin/homestays/${id}/unhide`).set(auth(admin.token));
const stateOf = (body: { data: { id: number; state: string }[] }, id: number) => body.data.find((h) => h.id === id)?.state;

describe('admin homestays', () => {
  it('lists every homestay with a derived state, host and live room count', async () => {
    const r = await list();
    expect(r.status).toBe(200);
    expect(r.body.meta.total).toBe(3);
    expect(stateOf(r.body, pubId)).toBe('published');
    expect(stateOf(r.body, pendingId)).toBe('pending_review');
    expect(stateOf(r.body, deletedId)).toBe('deleted');
    const pub = r.body.data.find((h: { id: number }) => h.id === pubId);
    expect(pub).toMatchObject({ name: 'Mây Đà Lạt', roomCount: 1, host: { id: host.user.id, status: 'active' }, rating: null });
    expect(r.body.data.find((h: { id: number }) => h.id === deletedId).roomCount).toBe(0);
  });

  it('filters by province, name and state', async () => {
    expect((await list('?province=Sa%20Pa')).body.meta.total).toBe(2);
    expect((await list('?q=M%C3%A2y')).body.data.map((h: { id: number }) => h.id)).toEqual([pubId]);
    expect((await list(`?q=${encodeURIComponent(host.user.name)}`)).body.data.map((h: { id: number }) => h.id)).toContain(pubId);
    expect((await list('?state=deleted')).body.data.map((h: { id: number }) => h.id)).toEqual([deletedId]);
    await hide(pubId);
    expect((await list('?state=admin_hidden')).body.data.map((h: { id: number }) => h.id)).toEqual([pubId]);
    expect((await list('?state=published')).body.meta.total).toBe(0);
  });

  it('a published homestay of a locked host is not public, so it has its own state', async () => {
    await prisma.user.update({ where: { id: host.user.id }, data: { status: 'locked' } });
    expect(stateOf((await list()).body, pubId)).toBe('host_locked');
    expect((await list('?state=published')).body.meta.total).toBe(0);
    expect((await list('?state=host_locked')).body.data.map((h: { id: number }) => h.id)).toEqual([pubId]);
  });

  it('hide → admin_hidden with the reason, status column unchanged, re-synced', async () => {
    const r = await hide(pubId);
    expect(r.status).toBe(200);
    expect(r.body.data).toMatchObject({ id: pubId, state: 'admin_hidden', adminHiddenReason: 'Ảnh sai sự thật' });
    expect((await prisma.homestay.findUniqueOrThrow({ where: { id: pubId } })).status).toBe('published');
    expect(notifier.calls).toEqual([{ method: 'syncHomestay', homestayId: pubId }]);
  });

  it('a pending_review homestay can be hidden too', async () => {
    expect((await hide(pendingId)).status).toBe(200);
  });

  it('hide needs a reason → 400', async () => {
    expect((await hide(pubId, {})).status).toBe(400);
  });

  it('hiding a host-deleted homestay or unhiding one that is not admin-hidden → 409, nothing changes', async () => {
    const a = await hide(deletedId);
    expect(a.status).toBe(409);
    expect(a.body.error.code).toBe('INVALID_STATUS');
    expect((await unhide(pubId)).status).toBe(409);
    expect(notifier.calls).toEqual([]);
  });

  it('unhide → published again, reason cleared, re-synced', async () => {
    await hide(pubId);
    notifier.reset();
    const r = await unhide(pubId);
    expect(r.status).toBe(200);
    expect(r.body.data).toMatchObject({ state: 'published', adminHiddenReason: null });
    expect(notifier.calls).toEqual([{ method: 'syncHomestay', homestayId: pubId }]);
  });

  it('unknown homestay → 404', async () => {
    expect((await hide(999_999)).status).toBe(404);
  });

  it("the owner's /host/homestays shows the admin's reason", async () => {
    await hide(pubId);
    const r = await request(app).get('/api/v1/host/homestays').set(auth(host.token));
    expect(r.body.data.find((h: { id: number }) => h.id === pubId).adminHiddenReason).toBe('Ảnh sai sự thật');
  });
});

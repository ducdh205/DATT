import request from 'supertest';
import { createApp } from '../src/app';
import { prisma } from '../src/config/prisma';
import { FakeNotifier } from './fakes';
import { makeUser, resetDb } from './helpers';

const notifier = new FakeNotifier();
const app = createApp({ notifier });
const auth = (t: string) => ({ Authorization: `Bearer ${t}` });

type U = Awaited<ReturnType<typeof makeUser>>;
let host: U, admin: U;

const validHomestay = {
  name: 'Nhà Gỗ Đồi Chè',
  province: 'Mộc Châu',
  address: 'Bản Áng, tiểu khu 1',
  description: 'Nhà gỗ giữa đồi chè.',
  houseRules: 'Không hút thuốc trong nhà.',
  cancellationPolicy: 'moderate',
};

beforeEach(async () => {
  await resetDb();
  notifier.reset();
  host = await makeUser('host');
  admin = await makeUser('admin');
});
afterAll(() => prisma.$disconnect());

async function createAsHost() {
  const r = await request(app).post('/api/v1/homestays').set(auth(host.token)).send(validHomestay);
  expect(r.status).toBe(201);
  return r.body.data as { id: number; status: string };
}

describe('homestay publish approval', () => {
  it('a new homestay waits for review and files one homestay_publish request; nothing is indexed yet', async () => {
    const h = await createAsHost();
    expect(h.status).toBe('pending_review');
    const reqs = await prisma.approvalRequest.findMany();
    expect(reqs).toHaveLength(1);
    expect(reqs[0]).toMatchObject({ type: 'homestay_publish', status: 'pending', homestayId: h.id, requestedBy: host.user.id });
    expect(notifier.calls).toEqual([]);
  });

  it('is hidden from GET /homestays and from other users until an admin approves it', async () => {
    const h = await createAsHost();
    const list = await request(app).get('/api/v1/homestays').query({ province: 'Mộc Châu' });
    expect(list.body.data.map((x: { id: number }) => x.id)).not.toContain(h.id);
    expect((await request(app).get(`/api/v1/homestays/${h.id}`)).status).toBe(404);
    expect((await request(app).get(`/api/v1/homestays/${h.id}`).set(auth(host.token))).status).toBe(200); // owner sees it

    const ar = await prisma.approvalRequest.findFirstOrThrow({ where: { homestayId: h.id } });
    expect((await request(app).post(`/api/v1/approvals/${ar.id}/approve`).set(auth(host.token))).status).toBe(403);
    expect((await request(app).post(`/api/v1/approvals/${ar.id}/approve`).set(auth(admin.token))).status).toBe(200);

    const after = await request(app).get('/api/v1/homestays').query({ province: 'Mộc Châu' });
    expect(after.body.data.map((x: { id: number }) => x.id)).toContain(h.id);
    expect(notifier.calls).toEqual([{ method: 'syncHomestay', homestayId: h.id }]);
  });

  it('a rejected request leaves the homestay unpublished', async () => {
    const h = await createAsHost();
    const ar = await prisma.approvalRequest.findFirstOrThrow({ where: { homestayId: h.id } });
    const r = await request(app).post(`/api/v1/approvals/${ar.id}/reject`).set(auth(admin.token)).send({ reason: 'Thiếu ảnh' });
    expect(r.status).toBe(200);
    expect((await prisma.homestay.findUniqueOrThrow({ where: { id: h.id } })).status).toBe('pending_review');
    expect(notifier.calls).toEqual([]);
  });
});

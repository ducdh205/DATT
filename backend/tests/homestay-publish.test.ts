import request from 'supertest';
import { createApp } from '../src/app';
import { prisma } from '../src/config/prisma';
import { FakeNotifier } from './fakes';
import { addImages, makeRoom, makeUser, resetDb } from './helpers';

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

/** Admin duyệt hoặc từ chối yêu cầu đang chờ của homestay. */
async function decide(homestayId: number, action: 'approve' | 'reject', body: object = {}) {
  const waiting = await prisma.approvalRequest.findFirstOrThrow({ where: { homestayId, status: 'pending' } });
  return request(app).post(`/api/v1/approvals/${waiting.id}/${action}`).set(auth(admin.token)).send(body);
}

const resubmit = (id: number, user: U = host) => request(app).post(`/api/v1/homestays/${id}/resubmit`).set(auth(user.token));

/** Homestay như chủ nhà thấy ở trang quản lý. */
async function hostView(id: number) {
  const r = await request(app).get('/api/v1/host/homestays').set(auth(host.token));
  return r.body.data.find((homestay: { id: number }) => homestay.id === id);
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
    expect((await hostView(h.id)).approvedAt).toEqual(expect.any(String)); // để báo chủ nhà biết đã được duyệt
    expect(notifier.calls).toEqual([{ method: 'syncHomestay', homestayId: h.id }]);
  });

  it('a rejected homestay leaves the review queue, and the host sees why', async () => {
    const h = await createAsHost();
    const ar = await prisma.approvalRequest.findFirstOrThrow({ where: { homestayId: h.id } });
    const r = await request(app).post(`/api/v1/approvals/${ar.id}/reject`).set(auth(admin.token)).send({ reason: 'Thiếu ảnh' });
    expect(r.status).toBe(200);
    expect((await prisma.homestay.findUniqueOrThrow({ where: { id: h.id } })).status).toBe('rejected');
    expect(notifier.calls).toEqual([]);
    expect(await hostView(h.id)).toMatchObject({ status: 'rejected', rejectReason: 'Thiếu ảnh', approvedAt: null });
    expect((await request(app).get(`/api/v1/homestays/${h.id}`)).status).toBe(404);
    const admins = await request(app).get('/api/v1/admin/homestays?state=rejected').set(auth(admin.token));
    expect(admins.body.data).toEqual([expect.objectContaining({ id: h.id, state: 'rejected' })]);
  });

  it('rejecting a homestay without a reason → 400, it keeps waiting', async () => {
    const h = await createAsHost();
    expect((await decide(h.id, 'reject')).status).toBe(400);
    expect((await prisma.homestay.findUniqueOrThrow({ where: { id: h.id } })).status).toBe('pending_review');
  });

  it('the host fixes a rejected homestay and sends it again; the admin can then publish it', async () => {
    const h = await createAsHost();
    expect((await resubmit(h.id)).status).toBe(409); // chưa bị từ chối thì không có gì để gửi lại
    await decide(h.id, 'reject', { reason: 'Thiếu ảnh' });

    const stranger = await makeUser('host');
    expect((await resubmit(h.id, stranger)).status).toBe(403);
    const again = await resubmit(h.id);
    expect(again.status).toBe(200);
    expect(again.body.data.status).toBe('pending_review');
    expect((await hostView(h.id)).rejectReason).toBeNull();
    expect((await resubmit(h.id)).status).toBe(409);

    expect((await decide(h.id, 'approve')).status).toBe(200);
    expect((await prisma.homestay.findUniqueOrThrow({ where: { id: h.id } })).status).toBe('published');
  });

  it('a homestay its host deleted while waiting is not brought back by the decision', async () => {
    for (const action of ['approve', 'reject'] as const) {
      const h = await createAsHost();
      expect((await request(app).delete(`/api/v1/homestays/${h.id}`).set(auth(host.token))).status).toBe(200);
      await decide(h.id, action, { reason: 'x' });
      expect((await prisma.homestay.findUniqueOrThrow({ where: { id: h.id } })).status).toBe('hidden');
    }
  });

  it('the admin sees what the homestay looks like before deciding', async () => {
    const h = await createAsHost();
    const room = await makeRoom(h.id, { name: 'Phòng Chè' });
    await addImages(room.id, ['/uploads/a.jpg', '/uploads/b.jpg']);
    await makeRoom(h.id, { deletedAt: new Date() });
    const r = await request(app).get('/api/v1/approvals?type=homestay_publish').set(auth(admin.token));
    expect(r.body.data[0].homestay).toMatchObject({
      id: h.id,
      province: 'Mộc Châu',
      address: 'Bản Áng, tiểu khu 1',
      description: 'Nhà gỗ giữa đồi chè.',
      status: 'pending_review',
      rooms: [{ id: room.id, name: 'Phòng Chè', pricePerNight: 500_000, capacity: 2, coverImage: '/uploads/a.jpg' }],
    });
  });
});

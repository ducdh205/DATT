import request from 'supertest';
import { createApp } from '../src/app';
import { prisma } from '../src/config/prisma';
import { FakeNotifier } from './fakes';
import { daysFromNow as D, makeBooking, makeHomestay, makeRoom, makeUser, resetDb } from './helpers';

const notifier = new FakeNotifier();
const app = createApp({ notifier });
const auth = (t: string) => ({ Authorization: `Bearer ${t}` });
const KEY = { 'X-Service-Key': process.env.SERVICE_KEY as string };

beforeEach(async () => {
  await resetDb();
  notifier.reset();
});
afterAll(() => prisma.$disconnect());

describe('GET /internal/docs', () => {
  it('without service key → 401', async () => {
    expect((await request(app).get('/internal/docs')).status).toBe(401);
  });

  it('by homestayId, by docIds, and full feed (published homestays + all knowledge docs)', async () => {
    const host = await makeUser('host');
    const guest = await makeUser('guest');
    const hs = await makeHomestay(host.user.id, { cancellationPolicy: 'strict' });
    const room = await makeRoom(hs.id);
    await makeRoom(hs.id, { deletedAt: new Date() });
    const b = await makeBooking(room.id, guest.user.id, D(-10), D(-8), { status: 'completed' });
    await prisma.review.create({ data: { bookingId: b.id, rating: 4, comment: 'Sạch sẽ' } });
    const hidden = await makeHomestay(host.user.id, { status: 'hidden' });
    await makeRoom(hidden.id);
    const kb = await prisma.knowledgeDoc.create({
      data: { title: 'FAQ thanh toán', docType: 'faq', source: 'datagen', content: 'Thanh toán khi nhận phòng.' },
    });

    const one = await request(app).get('/internal/docs').query({ homestayId: hs.id }).set(KEY);
    expect(one.status).toBe(200);
    expect(one.body.data.map((d: { docId: string }) => d.docId)).toEqual([
      `homestay:${hs.id}:overview`,
      `homestay:${hs.id}:rules`,
      `homestay:${hs.id}:policy`,
      `homestay:${hs.id}:reviews`,
      `room:${room.id}`,
    ]);
    expect(one.body.data.find((d: { docType: string }) => d.docType === 'cancellation_policy').content).toContain('14 ngày');

    const picked = await request(app).get('/internal/docs').query({ docIds: `kb:${kb.id},room:${room.id},kb:9999` }).set(KEY);
    expect(picked.body.data.map((d: { docId: string }) => d.docId).sort()).toEqual([`kb:${kb.id}`, `room:${room.id}`].sort());

    // a hidden homestay yields no docs, so a re-index removes it from the knowledge base
    const gone = await request(app).get('/internal/docs').query({ homestayId: hidden.id }).set(KEY);
    expect(gone.body.data).toEqual([]);

    const all = await request(app).get('/internal/docs').set(KEY);
    const ids = all.body.data.map((d: { docId: string }) => d.docId);
    expect(ids).toContain(`kb:${kb.id}`);
    expect(ids).toContain(`room:${room.id}`);
    expect(ids.some((id: string) => id.startsWith(`homestay:${hidden.id}:`))).toBe(false);
  });
});

describe('knowledge docs CRUD (admin)', () => {
  it('admin creates/updates/deletes and each change notifies syncDocs; others → 403', async () => {
    const admin = await makeUser('admin');
    const host = await makeUser('host');
    const body = { title: 'Chính sách hoàn tiền', docType: 'platform_policy', content: 'Hoàn tiền trong 7 ngày làm việc.', source: 'policy-v1' };

    expect((await request(app).post('/api/v1/knowledge-docs').set(auth(host.token)).send(body)).status).toBe(403);

    const c = await request(app).post('/api/v1/knowledge-docs').set(auth(admin.token)).send(body);
    expect(c.status).toBe(201);
    const id = c.body.data.id;
    expect(notifier.calls).toEqual([{ method: 'syncDocs', docIds: [`kb:${id}`], deleted: false }]);

    const u = await request(app).patch(`/api/v1/knowledge-docs/${id}`).set(auth(admin.token)).send({ content: 'Hoàn tiền trong 5 ngày.' });
    expect(u.status).toBe(200);
    expect(u.body.data.content).toBe('Hoàn tiền trong 5 ngày.');

    const list = await request(app).get('/api/v1/knowledge-docs').query({ docType: 'platform_policy' }).set(auth(admin.token));
    expect(list.body.data).toHaveLength(1);
    expect(list.body.meta.total).toBe(1);

    expect((await request(app).delete(`/api/v1/knowledge-docs/${id}`).set(auth(admin.token))).status).toBe(200);
    expect(notifier.calls.at(-1)).toEqual({ method: 'syncDocs', docIds: [`kb:${id}`], deleted: true });
    expect((await request(app).get(`/api/v1/knowledge-docs/${id}`).set(auth(admin.token))).status).toBe(404);
  });

  it('invalid docType → 400', async () => {
    const admin = await makeUser('admin');
    const r = await request(app)
      .post('/api/v1/knowledge-docs')
      .set(auth(admin.token))
      .send({ title: 'x', docType: 'room', content: 'y', source: 'z' });
    expect(r.status).toBe(400);
  });
});

describe('chat logs', () => {
  const log = {
    threadId: 't-1',
    userId: null,
    role: 'guest',
    intent: 'knowledge',
    userMessage: 'Chính sách hủy?',
    answer: 'Hủy miễn phí trước 5 ngày.',
    toolsCalled: [],
    latencyMs: 1200,
    firstTokenMs: 400,
    tokensIn: 300,
    tokensOut: 80,
    cached: false,
  };

  it('lists the logs of one chat, oldest first, for the assistant only', async () => {
    const first = await request(app).post('/internal/chat-logs').set(KEY).send(log);
    await request(app).post('/internal/chat-logs').set(KEY).send({ ...log, threadId: 't-other' });
    await request(app).patch(`/internal/chat-logs/${first.body.data.id}/feedback`).set(KEY).send({ feedback: 1 });
    const listed = await request(app).get('/internal/chat-logs').query({ threadId: 't-1' }).set(KEY);
    expect(listed.body.data).toEqual([{ id: first.body.data.id, answer: log.answer, feedback: 1 }]);
    expect((await request(app).get('/internal/chat-logs').query({ threadId: 't-1' })).status).toBe(401);
  });

  it('internal create needs service key; feedback patch; admin lists with filters; guest → 403', async () => {
    expect((await request(app).post('/internal/chat-logs').send(log)).status).toBe(401);
    const a = await request(app).post('/internal/chat-logs').set(KEY).send(log);
    expect(a.status).toBe(201);
    expect(a.body.data).toEqual({ id: expect.any(Number) });
    const b = await request(app).post('/internal/chat-logs').set(KEY).send({ ...log, intent: 'action', toolsCalled: [{ name: 'search_rooms' }] });

    const fb = await request(app).patch(`/internal/chat-logs/${b.body.data.id}/feedback`).set(KEY).send({ feedback: -1 });
    expect(fb.status).toBe(200);
    expect((await request(app).patch(`/internal/chat-logs/${a.body.data.id}/feedback`).set(KEY).send({ feedback: 3 })).status).toBe(400);

    const admin = await makeUser('admin');
    const guest = await makeUser('guest');
    expect((await request(app).get('/api/v1/admin/chat-logs').set(auth(guest.token))).status).toBe(403);

    const down = await request(app).get('/api/v1/admin/chat-logs').query({ feedback: -1 }).set(auth(admin.token));
    expect(down.status).toBe(200);
    expect(down.body.data.map((l: { id: number }) => l.id)).toEqual([b.body.data.id]);
    expect(down.body.data[0].toolsCalled).toEqual([{ name: 'search_rooms' }]);

    const knowledge = await request(app).get('/api/v1/admin/chat-logs').query({ intent: 'knowledge' }).set(auth(admin.token));
    expect(knowledge.body.data.map((l: { id: number }) => l.id)).toEqual([a.body.data.id]);
    expect(knowledge.body.meta.total).toBe(1);
  });

  it('admin reads one whole conversation with ?threadId', async () => {
    await request(app).post('/internal/chat-logs').set(KEY).send({ ...log, userMessage: 'Câu một' });
    await request(app).post('/internal/chat-logs').set(KEY).send({ ...log, threadId: 't-other' });
    await request(app).post('/internal/chat-logs').set(KEY).send({ ...log, userMessage: 'Câu hai' });
    const admin = await makeUser('admin');
    const thread = await request(app).get('/api/v1/admin/chat-logs').query({ threadId: 't-1' }).set(auth(admin.token));
    expect(thread.body.data.map((row: { userMessage: string }) => row.userMessage)).toEqual(['Câu hai', 'Câu một']);
    expect(thread.body.meta.total).toBe(2);
  });
});

describe('POST /internal/docs/indexed', () => {
  it('marks only the given knowledge docs, leaves updatedAt alone; editing a doc resets the mark', async () => {
    const make = (title: string) => prisma.knowledgeDoc.create({ data: { title, docType: 'faq', source: 'x', content: 'Nội dung' } });
    const [a, b] = [await make('A'), await make('B')];
    const get = (id: number) => prisma.knowledgeDoc.findUniqueOrThrow({ where: { id } });

    expect((await request(app).post('/internal/docs/indexed').send({ docIds: [] })).status).toBe(401);
    const res = await request(app).post('/internal/docs/indexed').set(KEY).send({ docIds: [`kb:${a.id}`, 'homestay:1:rules'] });
    expect(res.body).toEqual({ data: { updated: 1 } });
    const marked = await get(a.id);
    expect(marked.indexedAt).not.toBeNull();
    expect(marked.updatedAt).toEqual(a.updatedAt);
    expect((await get(b.id)).indexedAt).toBeNull();

    const admin = await makeUser('admin');
    await request(app).patch(`/api/v1/knowledge-docs/${a.id}`).set(auth(admin.token)).send({ title: 'A2' }).expect(200);
    expect((await get(a.id)).indexedAt).toBeNull();
  });
});

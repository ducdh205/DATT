import request from 'supertest';
import { createApp } from '../src/app';
import { prisma } from '../src/config/prisma';
import { makeUser, resetDb } from './helpers';

const app = createApp();
const auth = (t: string) => ({ Authorization: `Bearer ${t}` });

beforeEach(async () => {
  await resetDb();
});
afterEach(() => jest.restoreAllMocks());
afterAll(() => prisma.$disconnect());

describe('POST /api/v1/admin/reindex', () => {
  it('guest → 403, anonymous → 401', async () => {
    const g = await makeUser('guest');
    expect((await request(app).post('/api/v1/admin/reindex').set(auth(g.token))).status).toBe(403);
    expect((await request(app).post('/api/v1/admin/reindex')).status).toBe(401);
  });

  it('admin: forwards to ai-service /ingest/full with the service key → 202', async () => {
    const a = await makeUser('admin');
    const spy = jest.spyOn(global, 'fetch').mockResolvedValue(new Response(JSON.stringify({ status: 'started' }), { status: 202 }));
    const r = await request(app).post('/api/v1/admin/reindex').set(auth(a.token));
    expect(r.status).toBe(202);
    const [url, init] = spy.mock.calls[0] as [string, RequestInit];
    expect(url).toMatch(/\/ingest\/full$/);
    expect(init.method).toBe('POST');
    expect(new Headers(init.headers).get('X-Service-Key')).toBe(process.env.SERVICE_KEY);
  });

  it('admin: ai-service down → 502 AI_UNAVAILABLE', async () => {
    const a = await makeUser('admin');
    jest.spyOn(global, 'fetch').mockRejectedValue(new TypeError('fetch failed'));
    const r = await request(app).post('/api/v1/admin/reindex').set(auth(a.token));
    expect(r.status).toBe(502);
    expect(r.body.error.code).toBe('AI_UNAVAILABLE');
  });

  it('admin: ai-service answers 5xx → 502 AI_UNAVAILABLE', async () => {
    const a = await makeUser('admin');
    jest.spyOn(global, 'fetch').mockResolvedValue(new Response('boom', { status: 500 }));
    const r = await request(app).post('/api/v1/admin/reindex').set(auth(a.token));
    expect(r.status).toBe(502);
    expect(r.body.error.code).toBe('AI_UNAVAILABLE');
  });
});

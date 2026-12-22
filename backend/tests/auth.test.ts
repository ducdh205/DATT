import express from 'express';
import request from 'supertest';
import { createApp } from '../src/app';
import { prisma } from '../src/config/prisma';
import { errorHandler } from '../src/middlewares/error.middleware';
import { requireAuth, requireRole, requireServiceKey, optionalAuth } from '../src/middlewares/auth.middleware';
import { makeUser, resetDb, tokenFor } from './helpers';

const app = createApp();
const reg = (body: Record<string, unknown>) => request(app).post('/api/v1/auth/register').send({ phone: '0912345678', ...body });

beforeEach(resetDb);
afterAll(() => prisma.$disconnect());

describe('auth', () => {
  it('register then login returns user and token, never passwordHash', async () => {
    const r = await reg({ name: 'An', email: 'an@x.vn', password: 'matkhau123', role: 'guest' });
    expect(r.status).toBe(201);
    expect(r.body.data.token).toEqual(expect.any(String));
    expect(r.body.data.user).toMatchObject({ email: 'an@x.vn', role: 'guest' });
    expect(JSON.stringify(r.body)).not.toMatch(/passwordHash|password_hash/);

    const l = await request(app).post('/api/v1/auth/login').send({ email: 'an@x.vn', password: 'matkhau123' });
    expect(l.status).toBe(200);
    expect(l.body.data.user.id).toBe(r.body.data.user.id);
    expect(JSON.stringify(l.body)).not.toMatch(/passwordHash/);

    const me = await request(app).get('/api/v1/auth/me').set('Authorization', `Bearer ${l.body.data.token}`);
    expect(me.status).toBe(200);
    expect(me.body.data.email).toBe('an@x.vn');
    expect(JSON.stringify(me.body)).not.toMatch(/passwordHash/);
  });

  it('host can self-register', async () => {
    const r = await reg({ name: 'Chủ', email: 'host@x.vn', password: 'matkhau123', role: 'host' });
    expect(r.status).toBe(201);
    expect(r.body.data.user.role).toBe('host');
  });

  it('phone is required, so guest and host can always call each other', async () => {
    const r = await request(app).post('/api/v1/auth/register').send({ name: 'An', email: 'kophone@x.vn', password: 'matkhau123', role: 'guest' });
    expect(r.status).toBe(400);
  });

  it('register as admin → 400', async () => {
    const r = await reg({ name: 'X', email: 'adm@x.vn', password: 'matkhau123', role: 'admin' });
    expect(r.status).toBe(400);
    expect(r.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('password shorter than 8 → 400', async () => {
    const r = await reg({ name: 'X', email: 'p@x.vn', password: '1234567', role: 'guest' });
    expect(r.status).toBe(400);
  });

  it('duplicate email → 409 EMAIL_TAKEN (case-insensitive)', async () => {
    await reg({ name: 'A', email: 'dup@x.vn', password: 'matkhau123', role: 'guest' });
    const r = await reg({ name: 'B', email: 'DUP@x.vn', password: 'matkhau123', role: 'guest' });
    expect(r.status).toBe(409);
    expect(r.body.error.code).toBe('EMAIL_TAKEN');
  });

  it('wrong password or unknown email → 401 INVALID_CREDENTIALS', async () => {
    await reg({ name: 'A', email: 'a@x.vn', password: 'matkhau123', role: 'guest' });
    const bad = await request(app).post('/api/v1/auth/login').send({ email: 'a@x.vn', password: 'sai-mat-khau' });
    expect(bad.status).toBe(401);
    expect(bad.body.error.code).toBe('INVALID_CREDENTIALS');
    const none = await request(app).post('/api/v1/auth/login').send({ email: 'no@x.vn', password: 'matkhau123' });
    expect(none.status).toBe(401);
    expect(none.body.error.code).toBe('INVALID_CREDENTIALS');
  });

  it('/me without token → 401 UNAUTHORIZED', async () => {
    const r = await request(app).get('/api/v1/auth/me');
    expect(r.status).toBe(401);
    expect(r.body.error.code).toBe('UNAUTHORIZED');
  });

  it('/me with expired token → 401', async () => {
    const { user } = await makeUser('guest');
    const expired = tokenFor(user, { expiresIn: -1 });
    const r = await request(app).get('/api/v1/auth/me').set('Authorization', `Bearer ${expired}`);
    expect(r.status).toBe(401);
  });

  it('/me with token signed by another secret → 401', async () => {
    const r = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', 'Bearer eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOjEsInJvbGUiOiJhZG1pbiJ9.x');
    expect(r.status).toBe(401);
  });

  it('/me for a user deleted after the token was issued → 401', async () => {
    const { user, token } = await makeUser('guest');
    await prisma.user.delete({ where: { id: user.id } });
    const r = await request(app).get('/api/v1/auth/me').set('Authorization', `Bearer ${token}`);
    expect(r.status).toBe(401);
  });
});

describe('role and service-key middleware', () => {
  const probe = express();
  probe.get('/host-only', requireAuth, requireRole('host', 'admin'), (req, res) => res.json({ user: req.user }));
  probe.get('/opt', optionalAuth, (req, res) => res.json({ user: req.user ?? null }));
  probe.get('/internal', requireServiceKey, (_req, res) => res.json({ ok: true }));
  probe.use(errorHandler);

  it('requireRole: guest → 403 FORBIDDEN, host → 200 with req.user', async () => {
    const g = await makeUser('guest');
    const h = await makeUser('host');
    const r1 = await request(probe).get('/host-only').set('Authorization', `Bearer ${g.token}`);
    expect(r1.status).toBe(403);
    expect(r1.body.error.code).toBe('FORBIDDEN');
    const r2 = await request(probe).get('/host-only').set('Authorization', `Bearer ${h.token}`);
    expect(r2.status).toBe(200);
    expect(r2.body.user).toEqual({ id: h.user.id, role: 'host' });
  });

  it('optionalAuth: no token → anonymous; bad token → 401', async () => {
    const r1 = await request(probe).get('/opt');
    expect(r1.body.user).toBeNull();
    const r2 = await request(probe).get('/opt').set('Authorization', 'Bearer garbage');
    expect(r2.status).toBe(401);
  });

  it('requireServiceKey: missing/wrong → 401, correct → 200', async () => {
    expect((await request(probe).get('/internal')).status).toBe(401);
    expect((await request(probe).get('/internal').set('X-Service-Key', 'wrong')).status).toBe(401);
    const ok = await request(probe).get('/internal').set('X-Service-Key', process.env.SERVICE_KEY as string);
    expect(ok.status).toBe(200);
  });
});

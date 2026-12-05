import request from 'supertest';
import { createApp } from '../src/app';
import { prisma } from '../src/config/prisma';
import { makeUser, resetDb } from './helpers';

const app = createApp();
const auth = (t: string) => ({ Authorization: `Bearer ${t}` });

beforeEach(resetDb);
afterAll(() => prisma.$disconnect());

const lockedGuest = () => makeUser('guest', { status: 'locked', lockedReason: 'Spam', lockedAt: new Date() });

describe('account lock', () => {
  it('login with the right password on a locked account → 403 ACCOUNT_LOCKED with the reason', async () => {
    const { user } = await lockedGuest();
    const r = await request(app).post('/api/v1/auth/login').send({ email: user.email, password: 'Password123' });
    expect(r.status).toBe(403);
    expect(r.body.error).toEqual({ code: 'ACCOUNT_LOCKED', message: 'Tài khoản đã bị khóa: Spam' });
  });

  it('login with a wrong password on a locked account → 401, the lock is not disclosed', async () => {
    const { user } = await lockedGuest();
    const r = await request(app).post('/api/v1/auth/login').send({ email: user.email, password: 'wrong-pass' });
    expect(r.status).toBe(401);
  });

  it("a locked user's token on GET /auth/me → 403 ACCOUNT_LOCKED", async () => {
    const { token } = await lockedGuest();
    const r = await request(app).get('/api/v1/auth/me').set(auth(token));
    expect(r.status).toBe(403);
    expect(r.body.error.code).toBe('ACCOUNT_LOCKED');
  });

  it("a locked user's token on an optionalAuth endpoint (homestay detail) → 403, not anonymous", async () => {
    const { token } = await lockedGuest();
    const r = await request(app).get('/api/v1/homestays/1').set(auth(token));
    expect(r.status).toBe(403);
    expect(r.body.error.code).toBe('ACCOUNT_LOCKED');
  });

  it('an active user is unaffected', async () => {
    const { token } = await makeUser('guest');
    expect((await request(app).get('/api/v1/auth/me').set(auth(token))).status).toBe(200);
  });
});

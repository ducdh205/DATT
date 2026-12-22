import request from 'supertest';
import { createApp } from '../src/app';
import { prisma } from '../src/config/prisma';
import { makeUser, resetDb } from './helpers';

const app = createApp();
const auth = (t: string) => ({ Authorization: `Bearer ${t}` });
const login = (email: string, password: string) => request(app).post('/api/v1/auth/login').send({ email, password });

beforeEach(resetDb);
afterAll(() => prisma.$disconnect());

describe('own account', () => {
  it('changes name and phone, and nothing else', async () => {
    const { user, token } = await makeUser('guest');
    const r = await request(app).patch('/api/v1/auth/me').set(auth(token)).send({ name: 'Lan Mới', phone: '0912 345 678', role: 'admin' });
    expect(r.status).toBe(200);
    expect(r.body.data).toMatchObject({ id: user.id, name: 'Lan Mới', phone: '0912 345 678', role: 'guest' });
    expect(JSON.stringify(r.body)).not.toMatch(/passwordHash/);
  });

  it('refuses a phone number that cannot be called', async () => {
    const { token } = await makeUser('guest');
    const r = await request(app).patch('/api/v1/auth/me').set(auth(token)).send({ phone: 'abc' });
    expect(r.status).toBe(400);
  });

  it('changes the password only with the current one', async () => {
    const { user, token } = await makeUser('guest'); // mật khẩu của makeUser: Password123
    const change = (currentPassword: string) =>
      request(app).post('/api/v1/auth/change-password').set(auth(token)).send({ currentPassword, newPassword: 'MatKhauMoi1' });

    const wrong = await change('sai-mat-khau');
    expect(wrong.status).toBe(400); // không phải 401: web hiểu 401 là hết phiên và đăng xuất
    expect(wrong.body.error.code).toBe('WRONG_PASSWORD');

    expect((await change('Password123')).status).toBe(200);
    expect((await login(user.email, 'Password123')).status).toBe(401);
    expect((await login(user.email, 'MatKhauMoi1')).status).toBe(200);
  });
});

describe('forgotten password', () => {
  const forgot = (email: string) => request(app).post('/api/v1/auth/forgot-password').send({ email });

  it('answers the same for a known and an unknown email', async () => {
    const { user } = await makeUser('guest');
    const known = await forgot(user.email);
    const unknown = await forgot('khong-co@x.vn');
    expect(known.status).toBe(200);
    expect(unknown.status).toBe(200);
    expect(known.body).toEqual(unknown.body);
  });

  it('admin sees who asked, gives a temporary password, and the request is closed', async () => {
    const { user } = await makeUser('guest');
    await makeUser('guest');
    const admin = await makeUser('admin');
    await forgot(user.email);

    const list = await request(app).get('/api/v1/admin/users?resetRequested=true').set(auth(admin.token));
    expect(list.body.data.map((u: { id: number }) => u.id)).toEqual([user.id]);

    const reset = await request(app).post(`/api/v1/admin/users/${user.id}/reset-password`).set(auth(admin.token));
    expect(reset.status).toBe(200);
    expect((await login(user.email, 'Password123')).status).toBe(401);
    expect((await login(user.email, reset.body.data.temporaryPassword)).status).toBe(200);
    const after = await request(app).get('/api/v1/admin/users?resetRequested=true').set(auth(admin.token));
    expect(after.body.data).toEqual([]);
  });

  it('only an admin may reset, and never another admin', async () => {
    const { user } = await makeUser('guest');
    const host = await makeUser('host');
    const admin = await makeUser('admin');
    const otherAdmin = await makeUser('admin');
    const reset = (id: number, token: string) => request(app).post(`/api/v1/admin/users/${id}/reset-password`).set(auth(token));
    expect((await reset(user.id, host.token)).status).toBe(403);
    expect((await reset(otherAdmin.user.id, admin.token)).status).toBe(403);
  });
});

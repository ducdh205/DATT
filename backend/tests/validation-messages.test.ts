import request from 'supertest';
import { createApp } from '../src/app';
import { prisma } from '../src/config/prisma';
import { makeHomestay, makeUser, resetDb } from './helpers';

const app = createApp();

type U = Awaited<ReturnType<typeof makeUser>>;
let host: U, admin: U;
let homestayId: number;

beforeAll(async () => {
  await resetDb();
  host = await makeUser('host');
  admin = await makeUser('admin');
  homestayId = (await makeHomestay(host.user.id)).id;
});
afterAll(() => prisma.$disconnect());

const room = { name: 'Phòng Mây', roomType: 'double', capacity: 2, pricePerNight: 500_000, description: 'Phòng có ban công.' };

async function errorFor(path: string, user: U, body: object): Promise<string> {
  const r = await request(app).post(`/api/v1${path}`).set({ Authorization: `Bearer ${user.token}` }).send(body);
  expect(r.status).toBe(400);
  expect(r.body.error.code).toBe('VALIDATION_ERROR');
  return r.body.error.message;
}
const roomError = (change: object) => errorFor(`/homestays/${homestayId}/rooms`, host, { ...room, ...change });

describe('validation errors are plain Vietnamese', () => {
  it.each([
    [{ name: '  ' }, 'Tên: không được để trống'],
    [{ name: 'a'.repeat(192) }, 'Tên: tối đa 191 ký tự'],
    [{ name: undefined }, 'Tên: chưa nhập'],
    [{ capacity: 0 }, 'Số khách: phải từ 1 trở lên'],
    [{ capacity: 'hai' }, 'Số khách: phải là số'],
    [{ pricePerNight: 2_000_000_000 }, 'Giá mỗi đêm: tối đa 1.000.000.000'],
    [{ areaM2: 0 }, 'Diện tích: phải lớn hơn 0'],
  ])('room form %j → %s', async (change, message) => {
    expect(await roomError(change)).toBe(message);
  });

  it('knowledge document form', async () => {
    const doc = { title: 'x', docType: 'faq', source: 'admin', content: ' ' };
    expect(await errorFor('/knowledge-docs', admin, doc)).toBe('Nội dung: không được để trống');
    expect(await errorFor('/knowledge-docs', admin, { ...doc, content: 'x', docType: 'tin' })).toBe('Loại tài liệu: không hợp lệ');
  });

  it('two problems are joined, each once', async () => {
    expect(await roomError({ name: '', description: '' })).toBe('Tên: không được để trống; Mô tả: không được để trống');
  });
});

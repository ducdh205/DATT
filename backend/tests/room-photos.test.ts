import fs from 'fs';
import path from 'path';
import request from 'supertest';
import { createApp } from '../src/app';
import { config } from '../src/config';
import { prisma } from '../src/config/prisma';
import { sniffImageType } from '../src/utils/image-type';
import { addImages, makeHomestay, makeRoom, makeUser, resetDb } from './helpers';

const app = createApp();
const auth = (t: string) => ({ Authorization: `Bearer ${t}` });

const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=',
  'base64',
);
const JPG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(60, 1)]);
const WEBP = Buffer.concat([Buffer.from('RIFF'), Buffer.alloc(4), Buffer.from('WEBPVP8 '), Buffer.alloc(40)]);
const PHP = Buffer.from('<?php system($_GET["c"]); ?>');
const SVG = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>');

type U = Awaited<ReturnType<typeof makeUser>>;
let host: U, otherHost: U;
let roomId: number, otherRoomId: number;

beforeEach(async () => {
  await resetDb();
  fs.rmSync(path.join(config.uploadDir, 'rooms'), { recursive: true, force: true }); // ids restart after resetDb
  host = await makeUser('host');
  otherHost = await makeUser('host');
  roomId = (await makeRoom((await makeHomestay(host.user.id)).id)).id;
  otherRoomId = (await makeRoom((await makeHomestay(otherHost.user.id)).id)).id;
});
afterAll(() => prisma.$disconnect());

const roomDir = (id: number) => path.join(config.uploadDir, 'rooms', String(id));
const filesIn = (id: number) => (fs.existsSync(roomDir(id)) ? fs.readdirSync(roomDir(id)) : []);
const upload = (u: U, id: number, files: [Buffer, string][]) => {
  const req = request(app).post(`/api/v1/rooms/${id}/images`).set(auth(u.token));
  for (const [buf, name] of files) req.attach('files', buf, name);
  return req;
};
const imagesOf = async (id: number) =>
  (await prisma.roomImage.findMany({ where: { roomId: id }, orderBy: { sortOrder: 'asc' } })).map((i) => i.id);

describe('sniffImageType', () => {
  it('recognises jpg, png and webp by their bytes', () => {
    expect(sniffImageType(JPG)).toBe('jpg');
    expect(sniffImageType(PNG)).toBe('png');
    expect(sniffImageType(WEBP)).toBe('webp');
  });
  it('rejects svg and php text', () => {
    expect(sniffImageType(SVG)).toBeNull();
    expect(sniffImageType(PHP)).toBeNull();
  });
});

describe('POST /rooms/:id/images', () => {
  it('stores uploads and serves them from /uploads', async () => {
    const r = await upload(host, roomId, [[PNG, 'a.png'], [JPG, 'b.jpg']]);
    expect(r.status).toBe(201);
    expect(r.body.data).toHaveLength(2);
    expect(r.body.data.map((i: { sortOrder: number }) => i.sortOrder)).toEqual([0, 1]);
    expect(r.body.data[0].url).toMatch(new RegExp(`^/uploads/rooms/${roomId}/[0-9a-f-]+\\.png$`));
    const got = await request(app).get(r.body.data[0].url);
    expect(got.status).toBe(200);
    expect(Buffer.compare(got.body, PNG)).toBe(0);
  });

  it('appends after existing photos', async () => {
    await addImages(roomId, ['https://img/1.jpg', 'https://img/2.jpg']);
    const r = await upload(host, roomId, [[WEBP, 'c.webp']]);
    expect(r.status).toBe(201);
    expect(r.body.data.map((i: { sortOrder: number }) => i.sortOrder)).toEqual([0, 1, 2]);
  });

  it('a renamed non-image → 400 INVALID_IMAGE and nothing is written', async () => {
    const r = await upload(host, roomId, [[PNG, 'ok.png'], [PHP, 'evil.jpg']]);
    expect(r.status).toBe(400);
    expect(r.body.error.code).toBe('INVALID_IMAGE');
    expect(filesIn(roomId)).toEqual([]);
    expect(await imagesOf(roomId)).toEqual([]);
  });

  it('a file over 5 MB → 400 IMAGE_TOO_LARGE', async () => {
    const big = Buffer.concat([PNG, Buffer.alloc(5 * 1024 * 1024)]);
    const r = await upload(host, roomId, [[big, 'big.png']]);
    expect(r.status).toBe(400);
    expect(r.body.error.code).toBe('IMAGE_TOO_LARGE');
  });

  it('more than 20 photos per room → 400 TOO_MANY_IMAGES', async () => {
    await addImages(roomId, Array.from({ length: 19 }, (_, i) => `https://img/${i}.jpg`));
    const r = await upload(host, roomId, [[PNG, 'a.png'], [PNG, 'b.png']]);
    expect(r.status).toBe(400);
    expect(r.body.error.code).toBe('TOO_MANY_IMAGES');
  });

  it('more than 10 files in one request → 400 TOO_MANY_FILES', async () => {
    const r = await upload(host, roomId, Array.from({ length: 11 }, (_, i) => [PNG, `${i}.png`] as [Buffer, string]));
    expect(r.status).toBe(400);
    expect(r.body.error.code).toBe('TOO_MANY_FILES');
  });
});

describe('PUT /rooms/:id/images/order', () => {
  it('reorders; the first becomes the cover', async () => {
    await addImages(roomId, ['https://img/a.jpg', 'https://img/b.jpg', 'https://img/c.jpg']);
    const ids = await imagesOf(roomId);
    const r = await request(app)
      .put(`/api/v1/rooms/${roomId}/images/order`)
      .set(auth(host.token))
      .send({ imageIds: [...ids].reverse() });
    expect(r.status).toBe(200);
    expect(await imagesOf(roomId)).toEqual([...ids].reverse());
    const room = await request(app).get(`/api/v1/rooms/${roomId}`);
    expect(room.body.data.images[0].url).toBe('https://img/c.jpg');
  });

  it('ids from another room or a missing id → 400 INVALID_ORDER, order unchanged', async () => {
    await addImages(roomId, ['https://img/a.jpg', 'https://img/b.jpg']);
    await addImages(otherRoomId, ['https://img/x.jpg']);
    const ids = await imagesOf(roomId);
    const [foreign] = await imagesOf(otherRoomId);
    for (const imageIds of [[ids[1], foreign], [ids[1]], [ids[0], ids[0]]]) {
      const r = await request(app).put(`/api/v1/rooms/${roomId}/images/order`).set(auth(host.token)).send({ imageIds });
      expect(r.status).toBe(400);
      expect(r.body.error.code).toBe('INVALID_ORDER');
    }
    expect(await imagesOf(roomId)).toEqual(ids);
  });
});

describe('DELETE /rooms/:id/images/:imageId', () => {
  it('removes an uploaded photo and its file', async () => {
    const up = await upload(host, roomId, [[PNG, 'a.png']]);
    const img = up.body.data[0];
    expect(filesIn(roomId)).toHaveLength(1);
    const r = await request(app).delete(`/api/v1/rooms/${roomId}/images/${img.id}`).set(auth(host.token));
    expect(r.status).toBe(200);
    expect(r.body.data).toEqual([]);
    expect(filesIn(roomId)).toEqual([]);
  });

  it('removes an external photo row without touching disk', async () => {
    await addImages(roomId, ['https://img/a.jpg']);
    const [id] = await imagesOf(roomId);
    expect((await request(app).delete(`/api/v1/rooms/${roomId}/images/${id}`).set(auth(host.token))).status).toBe(200);
    expect(await imagesOf(roomId)).toEqual([]);
  });

  it('an image of another room → 404', async () => {
    await addImages(otherRoomId, ['https://img/x.jpg']);
    const [id] = await imagesOf(otherRoomId);
    expect((await request(app).delete(`/api/v1/rooms/${roomId}/images/${id}`).set(auth(host.token))).status).toBe(404);
  });
});

describe('photo endpoints ownership and static safety', () => {
  it("another host gets 403 on upload, reorder and delete", async () => {
    await addImages(roomId, ['https://img/a.jpg']);
    const [id] = await imagesOf(roomId);
    expect((await upload(otherHost, roomId, [[PNG, 'a.png']])).status).toBe(403);
    expect(
      (await request(app).put(`/api/v1/rooms/${roomId}/images/order`).set(auth(otherHost.token)).send({ imageIds: [id] })).status,
    ).toBe(403);
    expect((await request(app).delete(`/api/v1/rooms/${roomId}/images/${id}`).set(auth(otherHost.token))).status).toBe(403);
  });

  it('dotfiles under /uploads are not served', async () => {
    fs.mkdirSync(roomDir(roomId), { recursive: true });
    fs.writeFileSync(path.join(roomDir(roomId), '.env'), 'SECRET=1');
    const r = await request(app).get(`/uploads/rooms/${roomId}/.env`);
    expect([403, 404]).toContain(r.status);
    expect(r.text).not.toContain('SECRET');
  });
});

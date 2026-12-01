import express from 'express';
import request from 'supertest';
import { Prisma } from '@prisma/client';
import { createApp } from '../src/app';
import { HttpError } from '../src/utils/http-error';
import { errorHandler } from '../src/middlewares/error.middleware';
import { validate } from '../src/middlewares/validate.middleware';
import { prisma } from '../src/config/prisma';
import { z } from 'zod';
import { makeUser, resetDb } from './helpers';

afterAll(async () => {
  await prisma.$disconnect();
});

describe('app skeleton', () => {
  it('GET /health → 200', async () => {
    const res = await request(createApp()).get('/health');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: 'ok' });
  });

  it('unknown route → 404 NOT_FOUND', async () => {
    const res = await request(createApp()).get('/api/v1/nope');
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('NOT_FOUND');
  });

  it('thrown HttpError is serialized', async () => {
    const app = express();
    app.get('/boom', () => {
      throw new HttpError(409, 'X', 'm');
    });
    app.use(errorHandler);
    const res = await request(app).get('/boom');
    expect(res.status).toBe(409);
    expect(res.body).toEqual({ error: { code: 'X', message: 'm' } });
  });

  it('Prisma foreign-key violation (P2003) → 409 CONFLICT, not 500', async () => {
    const app = express();
    app.delete('/thing', () => {
      throw new Prisma.PrismaClientKnownRequestError('Foreign key constraint failed', {
        code: 'P2003',
        clientVersion: 'test',
      });
    });
    app.use(errorHandler);
    const res = await request(app).delete('/thing');
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('CONFLICT');
  });

  it('validate(): invalid body → 400 VALIDATION_ERROR; valid body is replaced by parsed value', async () => {
    const app = express();
    app.use(express.json());
    app.post('/v', validate({ body: z.object({ n: z.coerce.number().int() }) }), (req, res) => {
      res.json({ n: req.body.n, type: typeof req.body.n });
    });
    app.use(errorHandler);
    const bad = await request(app).post('/v').send({ n: 'abc' });
    expect(bad.status).toBe(400);
    expect(bad.body.error.code).toBe('VALIDATION_ERROR');
    const ok = await request(app).post('/v').send({ n: '5' });
    expect(ok.body).toEqual({ n: 5, type: 'number' });
  });

  it('resetDb() empties tables (helpers talk to the test DB)', async () => {
    const { user } = await makeUser('guest');
    expect(await prisma.user.count({ where: { id: user.id } })).toBe(1);
    await resetDb();
    expect(await prisma.user.count()).toBe(0);
  });

  it('unexpected error → 500 INTERNAL_ERROR without leaking the message', async () => {
    const app = express();
    app.get('/boom', () => {
      throw new Error('secret db detail');
    });
    app.use(errorHandler);
    const spy = jest.spyOn(console, 'error').mockImplementation(() => {});
    const res = await request(app).get('/boom');
    spy.mockRestore();
    expect(res.status).toBe(500);
    expect(res.body.error.code).toBe('INTERNAL_ERROR');
    expect(JSON.stringify(res.body)).not.toContain('secret');
  });
});

import { Router } from 'express';
import { validate } from '../../middleware/validate';
import { requireAuth } from '../../middleware/auth';
import { loginSchema, registerSchema } from './auth.schemas';
import * as service from './auth.service';
import { ah } from '../../lib/async-handler';

export function authRoutes(): Router {
  const r = Router();

  r.post('/register', validate({ body: registerSchema }), ah(async (req, res) => {
    res.status(201).json({ data: await service.register(req.body) });
  }));

  r.post('/login', validate({ body: loginSchema }), ah(async (req, res) => {
    res.json({ data: await service.login(req.body) });
  }));

  r.get('/me', requireAuth, ah(async (req, res) => {
    res.json({ data: await service.me(req.user!.id) });
  }));

  return r;
}

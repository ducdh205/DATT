import { Router } from 'express';
import { ah } from '../../lib/async-handler';
import { idParams } from '../../lib/pagination';
import type { Notifier } from '../../lib/notifier';
import { optionalAuth, requireAuth, requireRole } from '../../middleware/auth';
import { validate } from '../../middleware/validate';
import { createRoomSchema } from '../rooms/rooms.schemas';
import * as rooms from '../rooms/rooms.service';
import { createHomestaySchema, listHomestaysQuery, updateHomestaySchema } from './homestays.schemas';
import * as service from './homestays.service';

/** Mounted at /api/v1/homestays. */
export function homestaysRoutes(notifier: Notifier): Router {
  const r = Router();

  r.get('/', validate({ query: listHomestaysQuery }), ah(async (req, res) => {
    res.json(await service.listHomestays(req.query as never));
  }));

  r.get('/:id', optionalAuth, validate({ params: idParams }), ah(async (req, res) => {
    res.json({ data: await service.getHomestay(Number(req.params.id), req.user) });
  }));

  r.post('/', requireAuth, requireRole('host'), validate({ body: createHomestaySchema }), ah(async (req, res) => {
    res.status(201).json({ data: await service.createHomestay(req.user!, req.body, notifier) });
  }));

  r.patch('/:id', requireAuth, requireRole('host', 'admin'), validate({ params: idParams, body: updateHomestaySchema }),
    ah(async (req, res) => {
      res.json({ data: await service.updateHomestay(req.user!, Number(req.params.id), req.body, notifier) });
    }));

  r.delete('/:id', requireAuth, requireRole('host', 'admin'), validate({ params: idParams }), ah(async (req, res) => {
    res.json({ data: await service.deleteHomestay(req.user!, Number(req.params.id), notifier) });
  }));

  r.post('/:id/rooms', requireAuth, requireRole('host', 'admin'), validate({ params: idParams, body: createRoomSchema }),
    ah(async (req, res) => {
      res.status(201).json({ data: await rooms.createRoom(req.user!, Number(req.params.id), req.body, notifier) });
    }));

  return r;
}

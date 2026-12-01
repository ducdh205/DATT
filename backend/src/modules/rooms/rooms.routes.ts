import { Router } from 'express';
import { ah } from '../../lib/async-handler';
import { idParams } from '../../lib/pagination';
import type { Notifier } from '../../lib/notifier';
import { requireAuth, requireRole } from '../../middleware/auth';
import { validate } from '../../middleware/validate';
import { updateRoomSchema } from './rooms.schemas';
import * as service from './rooms.service';

/** Mounted at /api/v1/rooms. */
export function roomsRoutes(notifier: Notifier): Router {
  const r = Router();
  const hostOrAdmin = [requireAuth, requireRole('host', 'admin')];

  r.patch('/:id', ...hostOrAdmin, validate({ params: idParams, body: updateRoomSchema }), ah(async (req, res) => {
    res.json({ data: await service.updateRoom(req.user!, Number(req.params.id), req.body, notifier) });
  }));

  r.delete('/:id', ...hostOrAdmin, validate({ params: idParams }), ah(async (req, res) => {
    res.json({ data: await service.deleteRoom(req.user!, Number(req.params.id), notifier) });
  }));

  return r;
}

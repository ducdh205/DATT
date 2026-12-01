import { Router } from 'express';
import { roomController } from '../controllers/room.controller';
import { optionalAuth, requireAuth, requireRole } from '../middlewares/auth.middleware';
import { validate } from '../middlewares/validate.middleware';
import type { Notifier } from '../services/notifier.service';
import { idParams } from '../utils/pagination';
import { searchRoomsQuery, stayQuery, updateRoomSchema } from '../validators/room.validator';

/** /api/v1/rooms */
export function roomRoutes(notifier: Notifier): Router {
  const r = Router();
  const c = roomController(notifier);
  const hostOrAdmin = [requireAuth, requireRole('host', 'admin')];

  r.get('/search', validate({ query: searchRoomsQuery }), c.search); // must precede /:id
  r.get('/:id', optionalAuth, validate({ params: idParams }), c.get);
  r.get('/:id/availability', optionalAuth, validate({ params: idParams, query: stayQuery }), c.availability);
  r.patch('/:id', ...hostOrAdmin, validate({ params: idParams, body: updateRoomSchema }), c.update);
  r.delete('/:id', ...hostOrAdmin, validate({ params: idParams }), c.remove);
  return r;
}

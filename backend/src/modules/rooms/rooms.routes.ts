import { Router } from 'express';
import { ah } from '../../lib/async-handler';
import { idParams } from '../../lib/pagination';
import type { Notifier } from '../../lib/notifier';
import { optionalAuth, requireAuth, requireRole } from '../../middleware/auth';
import { validate } from '../../middleware/validate';
import { searchRoomsQuery, stayQuery, updateRoomSchema } from './rooms.schemas';
import * as search from './rooms.search';
import * as service from './rooms.service';

/** Mounted at /api/v1/rooms. */
export function roomsRoutes(notifier: Notifier): Router {
  const r = Router();
  const hostOrAdmin = [requireAuth, requireRole('host', 'admin')];

  // must precede /:id
  r.get('/search', validate({ query: searchRoomsQuery }), ah(async (req, res) => {
    res.json(await search.searchRooms(req.query as never));
  }));

  r.get('/:id', optionalAuth, validate({ params: idParams }), ah(async (req, res) => {
    res.json({ data: await search.getRoom(Number(req.params.id), req.user) });
  }));

  r.get('/:id/availability', optionalAuth, validate({ params: idParams, query: stayQuery }), ah(async (req, res) => {
    const { checkIn, checkOut } = req.query as unknown as { checkIn: string; checkOut: string };
    res.json({ data: await search.availability(Number(req.params.id), checkIn, checkOut, req.user) });
  }));

  r.patch('/:id', ...hostOrAdmin, validate({ params: idParams, body: updateRoomSchema }), ah(async (req, res) => {
    res.json({ data: await service.updateRoom(req.user!, Number(req.params.id), req.body, notifier) });
  }));

  r.delete('/:id', ...hostOrAdmin, validate({ params: idParams }), ah(async (req, res) => {
    res.json({ data: await service.deleteRoom(req.user!, Number(req.params.id), notifier) });
  }));

  return r;
}

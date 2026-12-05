import { Router } from 'express';
import { roomController } from '../controllers/room.controller';
import * as roomImages from '../controllers/room-image.controller';
import { hostOrAdmin, optionalAuth } from '../middlewares/auth.middleware';
import { imageUpload } from '../middlewares/upload.middleware';
import { validate } from '../middlewares/validate.middleware';
import type { Notifier } from '../services/notifier.service';
import { idParams } from '../utils/pagination';
import {
  reorderImagesSchema,
  roomImageParams,
  searchRoomsQuery,
  stayQuery,
  updateRoomSchema,
} from '../validators/room.validator';

/** /api/v1/rooms */
export function roomRoutes(notifier: Notifier): Router {
  const r = Router();
  const c = roomController(notifier);

  r.get('/search', validate({ query: searchRoomsQuery }), c.search); // must precede /:id
  r.get('/:id', optionalAuth, validate({ params: idParams }), c.get);
  r.get('/:id/availability', optionalAuth, validate({ params: idParams, query: stayQuery }), c.availability);
  r.patch('/:id', ...hostOrAdmin, validate({ params: idParams, body: updateRoomSchema }), c.update);
  r.delete('/:id', ...hostOrAdmin, validate({ params: idParams }), c.remove);
  r.post('/:id/images', ...hostOrAdmin, validate({ params: idParams }), imageUpload, roomImages.upload);
  r.put('/:id/images/order', ...hostOrAdmin, validate({ params: idParams, body: reorderImagesSchema }), roomImages.reorder);
  r.delete('/:id/images/:imageId', ...hostOrAdmin, validate({ params: roomImageParams }), roomImages.remove);
  return r;
}

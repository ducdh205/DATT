import { Router } from 'express';
import * as room from '../controllers/room.controller';
import * as roomBlocks from '../controllers/room-block.controller';
import * as roomImages from '../controllers/room-image.controller';
import { hostOrAdmin, optionalAuth } from '../middlewares/auth.middleware';
import { imageUpload } from '../middlewares/upload.middleware';
import { validate } from '../middlewares/validate.middleware';
import { idParams } from '../utils/pagination';
import {
  blockRoomSchema,
  reorderImagesSchema,
  roomBlockParams,
  roomImageParams,
  searchRoomsQuery,
  availabilityQuery,
  updateRoomSchema,
} from '../validators/room.validator';

/** /api/v1/rooms */
export function roomRoutes(): Router {
  const router = Router();
  router.get('/search', validate({ query: searchRoomsQuery }), room.search); // must precede /:id
  router.get('/:id', optionalAuth, validate({ params: idParams }), room.get);
  router.get('/:id/availability', optionalAuth, validate({ params: idParams, query: availabilityQuery }), room.availability);
  router.patch('/:id', ...hostOrAdmin, validate({ params: idParams, body: updateRoomSchema }), room.update);
  router.delete('/:id', ...hostOrAdmin, validate({ params: idParams }), room.remove);
  router.post('/:id/blocks', ...hostOrAdmin, validate({ params: idParams, body: blockRoomSchema }), roomBlocks.create);
  router.delete('/:id/blocks/:blockId', ...hostOrAdmin, validate({ params: roomBlockParams }), roomBlocks.remove);
  router.post('/:id/images', ...hostOrAdmin, validate({ params: idParams }), imageUpload, roomImages.upload);
  router.put('/:id/images/order', ...hostOrAdmin, validate({ params: idParams, body: reorderImagesSchema }), roomImages.reorder);
  router.delete('/:id/images/:imageId', ...hostOrAdmin, validate({ params: roomImageParams }), roomImages.remove);
  return router;
}

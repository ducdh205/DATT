import { ah } from '../utils/async-handler';
import * as roomImages from '../services/room-image.service';

export const upload = ah(async (req, res) => {
  const files = (req.files as Express.Multer.File[] | undefined) ?? [];
  res.status(201).json({ data: await roomImages.addRoomImages(req.user!, Number(req.params.id), files) });
});

export const remove = ah(async (req, res) => {
  res.json({ data: await roomImages.deleteRoomImage(req.user!, Number(req.params.id), Number(req.params.imageId)) });
});

export const reorder = ah(async (req, res) => {
  res.json({ data: await roomImages.reorderRoomImages(req.user!, Number(req.params.id), req.body.imageIds) });
});

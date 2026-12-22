import * as roomImages from '../services/room-image.service';
import { asyncHandler, getId } from '../utils/request';

export const upload = asyncHandler(async (req, res) => {
  const files = (req.files as Express.Multer.File[] | undefined) ?? [];
  res.status(201).json({ data: await roomImages.addRoomImages(req.user!, getId(req), files) });
});

export const remove = asyncHandler(async (req, res) => {
  res.json({ data: await roomImages.deleteRoomImage(req.user!, getId(req), Number(req.params.imageId)) });
});

export const reorder = asyncHandler(async (req, res) => {
  res.json({ data: await roomImages.reorderRoomImages(req.user!, getId(req), req.body.imageIds) });
});

import * as roomBlocks from '../services/room-block.service';
import { asyncHandler, getId } from '../utils/request';

export const create = asyncHandler(async (req, res) => {
  res.status(201).json({ data: await roomBlocks.blockRoom(req.user!, getId(req), req.body) });
});

export const remove = asyncHandler(async (req, res) => {
  res.json({ data: await roomBlocks.unblockRoom(req.user!, getId(req), Number(req.params.blockId)) });
});

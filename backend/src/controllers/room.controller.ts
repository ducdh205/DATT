import * as roomSearchService from '../services/room-search.service';
import * as roomService from '../services/room.service';
import { asyncHandler, getId, getQuery } from '../utils/request';
import type { SearchRoomsQuery, StayQuery } from '../validators/room.validator';

export const search = asyncHandler(async (req, res) => {
  res.json(await roomSearchService.searchRooms(getQuery<SearchRoomsQuery>(req)));
});

export const get = asyncHandler(async (req, res) => {
  res.json({ data: await roomSearchService.getRoom(getId(req), req.user) });
});

export const availability = asyncHandler(async (req, res) => {
  const { checkIn, checkOut } = getQuery<StayQuery>(req);
  res.json({ data: await roomSearchService.availability(getId(req), checkIn, checkOut, req.user) });
});

export const update = asyncHandler(async (req, res) => {
  res.json({ data: await roomService.updateRoom(req.user!, getId(req), req.body) });
});

export const remove = asyncHandler(async (req, res) => {
  res.json({ data: await roomService.deleteRoom(req.user!, getId(req)) });
});

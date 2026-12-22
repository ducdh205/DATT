import * as homestayService from '../services/homestay.service';
import * as reviewService from '../services/review.service';
import * as roomService from '../services/room.service';
import { asyncHandler, getId, getQuery } from '../utils/request';
import type { ListHomestaysQuery } from '../validators/homestay.validator';
import type { ListReviewsQuery } from '../validators/review.validator';

export const list = asyncHandler(async (req, res) => {
  res.json(await homestayService.listHomestays(getQuery<ListHomestaysQuery>(req)));
});

/** GET /host/homestays */
export const listForHost = asyncHandler(async (req, res) => {
  res.json({ data: await homestayService.listForHost(req.user!) });
});

export const get = asyncHandler(async (req, res) => {
  res.json({ data: await homestayService.getHomestay(getId(req), req.user) });
});

export const similar = asyncHandler(async (req, res) => {
  res.json({ data: await homestayService.similarHomestays(getId(req), req.user) });
});

export const reviews = asyncHandler(async (req, res) => {
  const id = getId(req);
  await homestayService.findVisibleHomestay(id, req.user); // 404 nếu người xem không được thấy homestay này
  res.json(await reviewService.listHomestayReviews(id, getQuery<ListReviewsQuery>(req)));
});

export const create = asyncHandler(async (req, res) => {
  res.status(201).json({ data: await homestayService.createHomestay(req.user!, req.body) });
});

export const update = asyncHandler(async (req, res) => {
  res.json({ data: await homestayService.updateHomestay(req.user!, getId(req), req.body) });
});

export const resubmit = asyncHandler(async (req, res) => {
  res.json({ data: await homestayService.resubmitHomestay(req.user!, getId(req)) });
});

export const remove = asyncHandler(async (req, res) => {
  res.json({ data: await homestayService.deleteHomestay(req.user!, getId(req)) });
});

export const createRoom = asyncHandler(async (req, res) => {
  res.status(201).json({ data: await roomService.createRoom(req.user!, getId(req), req.body) });
});

import * as reviewService from '../services/review.service';
import * as statsService from '../services/stats.service';
import { asyncHandler, getId, getQuery } from '../utils/request';
import type { HostReviewsQuery, HostStatsQuery } from '../validators/review.validator';

export const create = asyncHandler(async (req, res) => {
  res.status(201).json({ data: await reviewService.createReview(req.user!, req.body) });
});

export const update = asyncHandler(async (req, res) => {
  res.json({ data: await reviewService.updateReview(req.user!, getId(req), req.body) });
});

/** GET /host/reviews */
export const listForHost = asyncHandler(async (req, res) => {
  res.json(await reviewService.listForHost(req.user!, getQuery<HostReviewsQuery>(req)));
});

export const reply = asyncHandler(async (req, res) => {
  res.json({ data: await reviewService.replyToReview(req.user!, getId(req), req.body.reply) });
});

/** GET /stats/host */
export const hostStats = asyncHandler(async (req, res) => {
  res.json({ data: await statsService.hostStats(req.user!, getQuery<HostStatsQuery>(req)) });
});

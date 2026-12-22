import * as reviewService from '../services/review.service';
import * as statsService from '../services/stats.service';
import { asyncHandler, getQuery } from '../utils/request';
import type { HostStatsQuery } from '../validators/review.validator';

export const create = asyncHandler(async (req, res) => {
  res.status(201).json({ data: await reviewService.createReview(req.user!, req.body) });
});

/** GET /stats/host */
export const hostStats = asyncHandler(async (req, res) => {
  res.json({ data: await statsService.hostStats(req.user!, getQuery<HostStatsQuery>(req)) });
});

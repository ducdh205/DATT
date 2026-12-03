import type { Notifier } from '../services/notifier.service';
import * as reviewService from '../services/review.service';
import * as statsService from '../services/stats.service';
import { ah } from '../utils/async-handler';

export function reviewController(notifier: Notifier) {
  return {
    create: ah(async (req, res) => {
      res.status(201).json({ data: await reviewService.createReview(req.user!, req.body, notifier) });
    }),
  };
}

/** GET /stats/host */
export const hostStats = ah(async (req, res) => {
  res.json({ data: await statsService.hostStats(req.user!, req.query as never) });
});

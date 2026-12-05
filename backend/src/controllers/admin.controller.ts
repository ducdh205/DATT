import { ah } from '../utils/async-handler';
import type { Notifier } from '../services/notifier.service';
import * as homestays from '../services/admin-homestay.service';
import * as users from '../services/admin-user.service';

/** /api/v1/admin handlers; the notifier re-indexes what the public can see after a moderation action. */
export function adminController(notifier: Notifier) {
  const id = (req: { params: Record<string, string> }) => Number(req.params.id);
  return {
    listUsers: ah(async (req, res) => {
      res.json(await users.listUsers(req.query as never));
    }),
    lockUser: ah(async (req, res) => {
      res.json({ data: await users.lockUser(req.user!, id(req), req.body.reason, notifier) });
    }),
    unlockUser: ah(async (req, res) => {
      res.json({ data: await users.unlockUser(id(req), notifier) });
    }),
    listHomestays: ah(async (req, res) => {
      res.json(await homestays.listHomestays(req.query as never));
    }),
    hideHomestay: ah(async (req, res) => {
      res.json({ data: await homestays.hideHomestay(id(req), req.body.reason, notifier) });
    }),
    unhideHomestay: ah(async (req, res) => {
      res.json({ data: await homestays.unhideHomestay(id(req), notifier) });
    }),
  };
}

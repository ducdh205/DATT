import { ah } from '../utils/async-handler';
import * as hostDesk from '../services/host-desk.service';

export const overview = ah(async (req, res) => {
  res.json({ data: await hostDesk.hostOverview(req.user!, req.query as never) });
});

export const calendar = ah(async (req, res) => {
  res.json({ data: await hostDesk.hostCalendar(req.user!, req.query as never) });
});

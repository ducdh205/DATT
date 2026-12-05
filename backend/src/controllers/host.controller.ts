import { ah } from '../utils/async-handler';
import * as hostDesk from '../services/host-desk.service';
import * as roomService from '../services/room.service';

export const overview = ah(async (req, res) => {
  res.json({ data: await hostDesk.hostOverview(req.user!, req.query as never) });
});

export const calendar = ah(async (req, res) => {
  res.json({ data: await hostDesk.hostCalendar(req.user!, req.query as never) });
});

export const rooms = ah(async (req, res) => {
  res.json(await roomService.listHostRooms(req.user!, req.query as never));
});

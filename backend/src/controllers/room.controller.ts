import { ah } from '../utils/async-handler';
import type { Notifier } from '../services/notifier.service';
import * as roomSearchService from '../services/room-search.service';
import * as roomService from '../services/room.service';

export function roomController(notifier: Notifier) {
  return {
    search: ah(async (req, res) => {
      res.json(await roomSearchService.searchRooms(req.query as never));
    }),

    get: ah(async (req, res) => {
      res.json({ data: await roomSearchService.getRoom(Number(req.params.id), req.user) });
    }),

    availability: ah(async (req, res) => {
      const { checkIn, checkOut } = req.query as unknown as { checkIn: string; checkOut: string };
      res.json({ data: await roomSearchService.availability(Number(req.params.id), checkIn, checkOut, req.user) });
    }),

    update: ah(async (req, res) => {
      res.json({ data: await roomService.updateRoom(req.user!, Number(req.params.id), req.body, notifier) });
    }),

    remove: ah(async (req, res) => {
      res.json({ data: await roomService.deleteRoom(req.user!, Number(req.params.id), notifier) });
    }),
  };
}

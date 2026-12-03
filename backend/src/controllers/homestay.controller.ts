import { ah } from '../utils/async-handler';
import type { Notifier } from '../services/notifier.service';
import * as homestayService from '../services/homestay.service';
import * as roomService from '../services/room.service';

/** GET /host/homestays — read-only, no notifier needed. */
export const listHostHomestays = ah(async (req, res) => {
  res.json({ data: await homestayService.listForHost(req.user!) });
});

/** Write handlers need the re-index notifier, so the controller is built per app instance. */
export function homestayController(notifier: Notifier) {
  return {
    list: ah(async (req, res) => {
      res.json(await homestayService.listHomestays(req.query as never));
    }),

    get: ah(async (req, res) => {
      res.json({ data: await homestayService.getHomestay(Number(req.params.id), req.user) });
    }),

    create: ah(async (req, res) => {
      res.status(201).json({ data: await homestayService.createHomestay(req.user!, req.body, notifier) });
    }),

    update: ah(async (req, res) => {
      res.json({ data: await homestayService.updateHomestay(req.user!, Number(req.params.id), req.body, notifier) });
    }),

    remove: ah(async (req, res) => {
      res.json({ data: await homestayService.deleteHomestay(req.user!, Number(req.params.id), notifier) });
    }),

    createRoom: ah(async (req, res) => {
      res.status(201).json({ data: await roomService.createRoom(req.user!, Number(req.params.id), req.body, notifier) });
    }),
  };
}

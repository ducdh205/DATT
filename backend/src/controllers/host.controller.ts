import * as hostDesk from '../services/host-desk.service';
import * as roomService from '../services/room.service';
import { asyncHandler, getQuery } from '../utils/request';
import type { CalendarQuery, HostRoomsQuery, OverviewQuery } from '../validators/host.validator';

export const overview = asyncHandler(async (req, res) => {
  res.json({ data: await hostDesk.hostOverview(req.user!, getQuery<OverviewQuery>(req)) });
});

export const calendar = asyncHandler(async (req, res) => {
  res.json({ data: await hostDesk.hostCalendar(req.user!, getQuery<CalendarQuery>(req)) });
});

export const rooms = asyncHandler(async (req, res) => {
  res.json(await roomService.listHostRooms(req.user!, getQuery<HostRoomsQuery>(req)));
});

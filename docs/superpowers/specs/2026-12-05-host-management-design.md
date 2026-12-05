# Host management — rooms, photos, check-in/out, availability

Date: 2026-12-05 · Status: approved approach (Hướng 1), design awaiting approval

## Intent

The host area today is a flat room list grouped by homestay (add/edit/delete inline) plus a bookings list with
confirm/reject. A homestay owner cannot run day-to-day operations from it: no search/sort, no photo management,
no way to record that a guest arrived or left, no view of which rooms are free. The owner wants a simple system
that works for real use without being elaborate.

## Goals

1. **Overview page** (`/host`, host's landing page): "Hôm nay" board + read-only 14-day room × day calendar.
2. **Rooms page** (`/host/rooms`): summary counts, a table with search/filter/sort, room editing on its own page with
   photo management, homestay check-in/out times editable.
3. **Check-in / check-out flow**: host presses "Đã nhận phòng" / "Đã trả phòng" / "Khách không đến" on bookings.

## Non-goals

- Room types with quantity ("Phòng đôi × 5"). One `Room` row stays one physical bookable room.
- Drag-and-drop booking on the calendar, editing from the calendar, price-per-day calendar.
- Automatic late fees, automatic status transitions (cron), housekeeping/cleaning status.
- Cloud image storage, image resizing/thumbnails.
- Changes to the AI assistant's tools beyond keeping them working with the new status.

## Anti-goals

- Anything a small homestay owner needs training to use. Every screen should answer one question at a glance.
- Rewriting working pages wholesale (that was Hướng 2, rejected).

## Approaches considered

- **Hướng 1 — upgrade existing pages + one new Overview page (chosen).** Changes land on pages the host already knows;
  each part is usable as soon as it ships; least rewriting.
- Hướng 2 — single tabbed management console (Hôm nay | Lịch | Phòng | Đơn | Cài đặt). Feels like hotel PMS software but
  rewrites the rooms and bookings pages and changes nav/routes, with no extra capability for the host. Rejected.
- Availability alternatives: "Hôm nay" only, or "Hôm nay" + a "free from…to" filter. User chose "Hôm nay" + 14-day calendar.

## Design

### Data model (Prisma migration)

- `BookingStatus` gains `checked_in` (label *Đang ở*).
- `Booking` gains `checkedInAt DateTime?` (`checked_in_at`) and `checkedOutAt DateTime?` (`checked_out_at`) — real
  timestamps of the host's button presses.
- `ACTIVE_STATUSES` today means two things: "blocks overlaps" and "guest can edit/cancel". Split it:
  - `BLOCKING_STATUSES = ['pending','confirmed','checked_in']` — used by `overlapWhere`, availability, delete guards.
  - `ACTIVE_STATUSES = ['pending','confirmed']` — unchanged meaning for guest edit/cancel. A `checked_in` booking cannot
    be edited or cancelled by the guest.
- `stats.service` earning statuses add `checked_in`.
- "Khách không đến" is stored as `cancelled` with `statusReason = 'Khách không đến'` (no new status).
- No schema change for photos: `RoomImage(url, sortOrder)` already exists; cover = lowest `sortOrder`.

### Booking state transitions (host or admin of the homestay, via `assertOwnership`)

| Action | From | To | Allowed when (Vietnam date, `todayVN()`) | Sets |
|---|---|---|---|---|
| `POST /bookings/:id/check-in` | confirmed | checked_in | today ≥ checkIn and today < checkOut | `checkedInAt = now` |
| `POST /bookings/:id/check-out` | checked_in, or confirmed with today ≥ checkIn | completed | any time | `checkedOutAt = now` (and `checkedInAt` stays null if skipped) |
| `POST /bookings/:id/no-show` | confirmed | cancelled | today ≥ checkIn | reason "Khách không đến" |

Wrong state → 409 `INVALID_STATUS` (existing pattern). Early check-out (before the checkOut date) is allowed; the
remaining nights simply become free in availability because the booking is no longer blocking. `completed` unlocks
guest reviews (already implemented). Guest notification uses the existing notifier like confirm/reject does.

**Late flags (display only):** on the Overview and bookings list —
- *Đến muộn / chưa đến*: confirmed, checkIn = today, current time past homestay `checkInTime` + 4h, not checked in. **(builder's call on threshold — see below)**
- *Quá giờ trả*: checked_in, today ≥ checkOut and current time past homestay `checkOutTime`.

### Backend API additions

- `GET /host/overview?date=YYYY-MM-DD` (default today VN) → for the host's homestays (optional `homestayId`):
  `arrivals` (confirmed, checkIn ≤ date < checkOut — includes not-yet-arrived late guests), `inHouse` (checked_in with
  checkOut > date), `departures` (checked_in with checkOut ≤ date — includes overdue); the three lists are disjoint,
  plus `staleConfirmed` count (confirmed with checkOut ≤ date: host forgot to check in — shown as a warning linking to
  bookings, where "Đã trả phòng" completes them),
  `pending` count, `freeTonight` (active rooms with no blocking booking covering the night of `date`), each booking
  with room, guest, flags.
- `GET /host/calendar?from=YYYY-MM-DD&days=14&homestayId=` → `{ days: string[], rooms: [{ id, name, homestayId,
  status, bookings: [{ id, code, status, checkIn, checkOut, guestName }] }] }` — blocking bookings intersecting the window
  only. `days` max 31.
- `GET /host/rooms?q=&homestayId=&status=&roomType=&sort=name|price|capacity|createdAt&order=asc|desc` → flat room
  list with homestay name and cover image, plus `summary: { total, active, inactive }`. Server-side filter/sort
  (host room counts are small, but this keeps one source of truth).
- `GET /rooms/:id` already exists; the edit page uses it.
- Homestay check-in/out times: `PATCH /homestays/:id` already exists — verify `updateHomestaySchema` accepts
  `checkInTime`/`checkOutTime` with `HH:mm` validation; add if missing.
- **Photos:**
  - `POST /rooms/:id/images` — `multipart/form-data`, field `files` (up to 10 per request), jpg/png/webp only (check
    magic bytes, not just mimetype), ≤ 5 MB each, ≤ 20 images per room. Saved to `backend/uploads/rooms/<roomId>/<uuid>.<ext>`;
    `url` stored as `/uploads/rooms/<roomId>/<file>`. Appended at the end of sort order.
  - `DELETE /rooms/:id/images/:imageId` — removes the row and the file (file errors logged, not fatal; external
    Unsplash URLs just lose the row).
  - `PUT /rooms/:id/images/order` — body `{ imageIds: number[] }` (must be exactly the room's image ids) → rewrites
    `sortOrder` 0..n. First = cover.
  - Express serves `uploads/` statically at `/uploads` (read-only, `dotfiles: 'deny'`). `uploads/` is git-ignored.
    The upload directory comes from an env var (`UPLOAD_DIR`, default `./uploads`) so it can move to a volume or
    cloud later in one place.
  - New dependency: `multer` (memory storage, then validate and write) — builder's call on exact library.
- All new endpoints: ownership enforced like existing room/booking routes, registered in `openapi.ts`, covered by
  Vitest tests in `backend/tests/` following existing style.

### Frontend

- **Nav** ([Layout.tsx](../../../frontend/src/components/Layout.tsx)): host items become Tổng quan (`/host`), Phòng,
  Đơn đặt, Yêu cầu duyệt. After login a host lands on `/host`.
- **Overview `/host`** (`HostOverviewPage`):
  - Homestay selector (all / one) and a date shown as "Hôm nay dd/MM".
  - Four columns/cards: *Sắp đến* (with [Đã nhận phòng] [Khách không đến]), *Đang ở* (with [Đã trả phòng]),
    *Trả phòng hôm nay*, *Chờ duyệt* (count + link to bookings filtered pending). Line: "Trống tối nay: N phòng".
  - Below: 14-day calendar, rows = rooms (grouped by homestay), columns = days starting today, prev/next 14-day
    buttons. Cells: filled = confirmed/checked_in, hatched/light = pending, empty = free; inactive rooms greyed.
    Hover/tap on a bar shows booking code + guest + dates; click opens the bookings page filtered to that code.
    Horizontal scroll on mobile with the room-name column sticky.
- **Rooms `/host/rooms`** (rewrite of `HostRoomsPage`):
  - Summary tiles: Tổng số phòng · Đang mở · Tạm ngưng.
  - Toolbar: search box (room name, debounced), homestay select, status select, room type select, sort select.
  - Table: cover thumbnail, name, homestay, type, capacity, price/night, status badge, actions (Sửa → edit page, Xóa
    with confirm; existing delete guard on future bookings still applies and its error is shown).
  - Homestay section (above table or collapsible list): each homestay name, status badge, check-in/check-out time
    inputs (`type="time"`) with Save, and "Thêm phòng" → `/host/rooms/new?homestayId=`.
- **Room edit `/host/rooms/:id`** and **new `/host/rooms/new`**: existing `RoomForm` fields, plus a *Ảnh* section
  (edit only — on create, save first then land on the edit page): grid of thumbnails, upload button (multi-select),
  drag to reorder (or ←/→ buttons as the accessible fallback), "Ảnh bìa" badge on the first, delete per image.
- **Bookings `/host/bookings`**: filter gains *Đang ở*; cards show action buttons per the transition table and
  late flags; show checkedInAt/checkedOutAt times when present. `STATUS_LABELS`/`STATUS_TONES` gain `checked_in`.
- Guest-side: `MyBookingsPage` shows *Đang ở* label; no actions for it.
- Style: existing UI kit (`components/ui`), "Biển sâu" palette, Be Vietnam Pro. Vietnamese labels throughout.

### AI service

- `ai-service/app/agent/tools/guest.py` `BookingStatus` literal gains `"checked_in"`; any host tool listing bookings
  accepts it. No new tools.

## Constraints

- Stack as-is: Express + Prisma (MySQL) backend, React + TanStack Query frontend, Vitest tests; runs in WSL.
- Dates are Vietnam calendar dates (`todayVN()`, DATE columns); check-in/out times are homestay-local `HH:mm` strings.
- Keep existing endpoints' behaviour for guests and the AI assistant unchanged except the new status.

## Left to the builder

- Upload library choice and exact magic-byte check; file naming.
- Drag-and-drop implementation (native HTML5 DnD is enough; no heavy library).
- Exact layout/spacing of the Overview columns and calendar cell size.
- Seed data: optionally mark some current bookings `checked_in` so the Overview isn't empty in demos.

## Settled after builder review

- Forgotten check-in: a confirmed booking whose check-in date has come can go straight to `completed` via
  "Đã trả phòng" (so reviews and stats still work). Overview warns about confirmed bookings past their checkOut.
- Overview lists are disjoint (see API). 
- Host-only pages: the Overview/Rooms/Bookings host pages are for the `host` role (nav + route guard as today);
  endpoints still accept admin via `hostOrAdmin`, no extra admin UI or pagination.
- **Photos must work in production in this round (user decision).** Add: Vite dev proxy for `/uploads`; frontend
  nginx forwards `/uploads` to the backend (Caddy already fronts nginx); a named volume in
  `infra/docker-compose.prod.yml` mounted at the backend's `UPLOAD_DIR` so photos survive redeploys; same for the
  native local stack (`infra/local/start.sh`) if it needs a path. Verify with `infra/smoke.sh` or an equivalent upload
  → fetch check.
- Photo endpoints do not call `notifier.syncHomestay` — the AI service does not index or use image URLs.

## Calls I made (for review)

- One room = one physical room (no quantity model).
- No-show = `cancelled` + reason, not a new status.
- Late-arrival flag threshold (+4h after standard check-in) and overdue check-out flag are display-only.
- Check-in allowed only from the check-in date until the day before check-out; check-out allowed anytime.
- Photos only on the edit page (create first, then add photos).

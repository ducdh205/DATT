# Host Management Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Give homestay hosts an Overview page (today board + 14-day calendar), a searchable/sortable rooms page with photo management and editable check-in/out times, and a check-in → check-out booking flow — working in production.

**Architecture:** Backend (Express + Prisma/MySQL) gains a `checked_in` booking status with timestamps, three transition endpoints, three host read endpoints (`/host/overview`, `/host/calendar`, `/host/rooms`) and room photo endpoints writing to `UPLOAD_DIR`, served at `/uploads`. Frontend (React + TanStack Query) adds `/host` and `/host/rooms/:id|new` pages and upgrades the rooms and bookings pages. Infra forwards `/uploads` (Vite proxy, nginx) and persists it in a Docker volume.

**Tech Stack:** Express 4, Prisma 6 (MySQL 8.4), zod, jest + supertest (backend); React 19, TanStack Query 5, react-router, Tailwind, vitest + Testing Library (frontend); multer (new); Docker Compose + nginx + Caddy.

**Spec:** [docs/superpowers/specs/2026-12-05-host-management-design.md](../specs/2026-12-05-host-management-design.md)

## Global Constraints

- All commands run in WSL at `/mnt/e/DATT` (git too — Windows git has no identity). Backend tests: `cd backend && npm test -- <file>`; frontend: `cd frontend && npx vitest run <file>`; typecheck `npm run typecheck` (backend) / `npm run build` (frontend).
- Work on branch `feat/host-management` cut from `main` (main already holds the spec commit `dc7e234`).
- Dates are Vietnam calendar dates: use `todayVN(now)` and `dateOnly('YYYY-MM-DD')` from `backend/src/utils/dates.ts`; homestay times are `HH:mm` strings in Asia/Ho_Chi_Minh.
- Errors use `HttpError(status, CODE, vietnameseMessage)`; wrong state → 409 `INVALID_STATUS` via the existing `invalidStatus()` in `booking.service.ts`; not owner → 404 for bookings (existing `bookingNotFound()` pattern), 403 `forbidden()` for rooms/homestays.
- Ownership: `canManage` / `assertCanManage` / `managedHomestaysWhere` from `backend/src/utils/ownership.ts`. Endpoints use `...hostOrAdmin`.
- Every new endpoint is registered in `backend/src/openapi.ts` (the existing `openapi.test.ts` checks routes are documented).
- All UI copy in Vietnamese; use components from `frontend/src/components/ui.tsx` (`Button`, `Card`, `Badge`, `Select`, `Input`, `Field`, `PageTitle`, `PageAlert`, `QueryStatus`).
- Status label `checked_in` → **"Đang ở"**, tone `sky`; `completed` changes from `sky` to `slate` (closed, like cancelled; the label distinguishes them). Other tones unchanged.
- No-show reason string exactly: `Khách không đến`.
- Upload limits: jpg/png/webp only (magic bytes), ≤ 5 MB each, ≤ 10 files per request, ≤ 20 images per room.
- Late-arrival flag: confirmed, `checkIn ≤ today`, not checked in, and now (VN) ≥ `checkInTime` + 4 h on the check-in date (or any later day). Overdue flag: `checked_in`, and today > checkOut, or today = checkOut and now ≥ `checkOutTime`.

## Review Focus

1. **Booking that already blocks a room becomes `checked_in`** — it must keep blocking new bookings (search, availability, create, update) and still block room/homestay deletion. Test in Task 1.
2. **Guest tries to cancel or edit a `checked_in` booking** (chat assistant or UI) → 409 `INVALID_STATUS`, not a silent cancel. Test in Task 1.
3. **Upload of a renamed non-image** (`evil.php` renamed `.jpg`, or an SVG) → 400, nothing written to disk. Test in Task 6.
4. **Reorder with ids from another room or a missing id** → 400, order unchanged. Test in Task 6.
5. **Host of homestay A calls any new endpoint with ids of homestay B** → 404/403, and `/host/*` lists never leak B's rooms/bookings. Tests in Tasks 2–6.

---

### Task 1: `checked_in` status, timestamps, blocking-status split

**Files:**
- Modify: `backend/src/models/schema.prisma` (enum `BookingStatus`, model `Booking`)
- Create: `backend/src/migrations/20261205090000_booking_checked_in/migration.sql` (via `npx prisma migrate dev --name booking_checked_in --create-only`, keep generated SQL)
- Modify: `backend/src/models/booking.model.ts`, `backend/src/utils/overlap.ts`, `backend/src/services/stats.service.ts:8`, `backend/src/validators/booking.validator.ts:5`, `backend/src/models/seed.ts:48` (type only)
- Modify: `ai-service/app/agent/tools/guest.py:12` (add `"checked_in"` to `BookingStatus` literal)
- Test: `backend/tests/stays.test.ts` (new)

**Interfaces:**
- Produces: `BookingStatus` value `checked_in`; `Booking.checkedInAt: Date | null`, `Booking.checkedOutAt: Date | null` (columns `checked_in_at`, `checked_out_at`, `DATETIME(3)` nullable); `BLOCKING_STATUSES: BookingStatus[] = ['pending','confirmed','checked_in']` exported from `booking.model.ts`; `ACTIVE_STATUSES` unchanged (`['pending','confirmed']`) and documented as "guest may edit/cancel".

- [ ] **Step 1: Write failing tests** in `backend/tests/stays.test.ts` (same setup as `bookings.test.ts`: `resetDb`, `makeUser`, `makeHomestay`, `makeRoom`, `makeBooking`, `daysFromNow as D`):
  - `checked_in booking blocks a new booking on its dates` — `makeBooking(roomId, guestB, D(0), D(3), { status: 'checked_in' })`; POST `/bookings` for `D(1)→D(2)` → 409 `BOOKING_OVERLAP`.
  - `checked_in booking makes the room unavailable` — GET `/rooms/:id/availability?checkIn=D(1)&checkOut=D(2)` → `data.available === false`.
  - `guest cannot cancel or edit a checked_in booking` — POST `/bookings/:id/cancel` → 409 `INVALID_STATUS`; PATCH `/bookings/:id` `{ numGuests: 1 }` → 409.
  - `host stats count checked_in revenue` — one `checked_in` booking `totalPrice 1_000_000` this month; GET `/stats/host?from=…&to=…` revenue includes 1_000_000.

- [ ] **Step 2: Run** `cd backend && npm test -- tests/stays.test.ts` → FAIL (Prisma rejects unknown enum value `checked_in`).

- [ ] **Step 3: Schema + migration.** Add enum value and the two nullable columns; generate the migration with `--create-only`, check the SQL is an `ALTER TABLE bookings MODIFY status ENUM(...)` + `ADD COLUMN` pair, then `npx prisma migrate dev`.

- [ ] **Step 4: Split statuses.** Add `BLOCKING_STATUSES` to `booking.model.ts`; `overlapWhere` and `activeFutureBookingsWhere` in `utils/overlap.ts` use `BLOCKING_STATUSES`; leave `booking.service.ts` guest paths on `ACTIVE_STATUSES`; `stats.service.ts` `EARNING` becomes `{ in: ['confirmed','checked_in','completed'] }`; zod `bookingStatus` enum and the seed type include `checked_in`; AI literal too.

- [ ] **Step 5: Run** `npm test -- tests/stays.test.ts` → PASS; then full `npm test` and `npm run typecheck` → green. AI: `cd ai-service && uv run pytest tests/agent -q` → green.

- [ ] **Step 6: Commit** `feat(be): checked_in booking status with check-in/out timestamps`.

---

### Task 2: Check-in / check-out / no-show transitions

**Files:**
- Modify: `backend/src/services/booking.service.ts` (new functions next to `confirmBooking`)
- Modify: `backend/src/controllers/booking.controller.ts`, `backend/src/routes/booking.routes.ts`, `backend/src/openapi.ts`
- Test: `backend/tests/stays.test.ts`

**Interfaces:**
- Consumes: Task 1 status/columns.
- Produces: `checkInBooking(user: AuthUser, id: number, now?: Date)`, `checkOutBooking(user, id, now?)`, `markNoShow(user, id, now?)` — each returns `serializeBooking(...)` (the booking API shape, now also carrying `checkedInAt`/`checkedOutAt` as ISO strings or null). Routes: `POST /bookings/:id/check-in`, `/check-out`, `/no-show` (`...hostOrAdmin`, `idParams`, no body).

Rules (today = `todayVN(now)`):

| fn | from | to | guard (else 409 `INVALID_STATUS`, or 409 `TOO_EARLY` with message "Chưa đến ngày nhận phòng") | data |
|---|---|---|---|---|
| checkIn | confirmed | checked_in | checkIn ≤ today < checkOut; today ≥ checkOut → 409 `INVALID_STATUS` | `checkedInAt: now` |
| checkOut | checked_in, or confirmed with checkIn ≤ today | completed | — | `checkedOutAt: now` |
| noShow | confirmed | cancelled | checkIn ≤ today | `statusReason: 'Khách không đến'` |

Use the same conditional `updateMany({ where: { id, status: <from> } })` pattern as `decide()` so concurrent presses cannot double-transition.

- [ ] **Step 1: Failing tests** (append to `stays.test.ts`):
  - `host checks a guest in on the check-in day` → 200, `status 'checked_in'`, `checkedInAt` not null.
  - `check-in before the check-in date → 409 TOO_EARLY`.
  - `check-in of a pending booking → 409 INVALID_STATUS`.
  - `check-out moves checked_in to completed and the guest can then review` → 200 `completed`, `checkedOutAt` set; POST `/reviews` by the guest → 201.
  - `check-out straight from confirmed after the check-in date (forgotten check-in)` → 200 `completed`, `checkedInAt` null.
  - `early check-out frees the remaining nights` — checked_in `D(0)→D(3)`, check-out, then a new booking `D(1)→D(2)` → 201.
  - `no-show cancels with reason "Khách không đến"`; before check-in date → 409 `TOO_EARLY`.
  - `another host gets 404 on check-in/check-out/no-show` (Review Focus 5); `admin can check in` → 200.
  - `guest calling check-in → 403`.

- [ ] **Step 2: Run** → FAIL (404 route).
- [ ] **Step 3: Implement** the three service functions, controllers (`ah` wrappers like `confirm`), routes, openapi entries.
- [ ] **Step 4: Run** `npm test -- tests/stays.test.ts tests/openapi.test.ts` → PASS.
- [ ] **Step 5: Commit** `feat(be): host check-in, check-out and no-show`.

---

### Task 3: Stay flags + `GET /host/overview`

**Files:**
- Create: `backend/src/utils/stay-flags.ts`
- Create: `backend/src/services/host-desk.service.ts` (overview + calendar; Task 4 adds calendar)
- Create: `backend/src/validators/host.validator.ts`
- Modify: `backend/src/routes/booking.routes.ts` (`hostRoutes`), create `backend/src/controllers/host.controller.ts`, `backend/src/openapi.ts`
- Test: `backend/tests/stay-flags.test.ts` (unit), `backend/tests/host-overview.test.ts`

**Interfaces:**
- Produces:
  - `stayFlags(b: { status: BookingStatus; checkIn: string; checkOut: string }, h: { checkInTime: string; checkOutTime: string }, now: Date): { lateArrival: boolean; overdueCheckout: boolean }` — rules in Global Constraints.
  - `overviewQuery = z.object({ date: dateString.optional(), homestayId: z.coerce.number().int().positive().optional() })`.
  - `hostOverview(user: AuthUser, q, now = new Date())` → `{ date: string, arrivals: OverviewBooking[], inHouse: OverviewBooking[], departures: OverviewBooking[], pendingCount: number, staleConfirmedCount: number, freeTonight: number, totalActiveRooms: number }` where `OverviewBooking = serializeBooking(b) & { guest: { id, name, phone }, flags: { lateArrival, overdueCheckout } }`.
  - Lists (all limited to `managedHomestaysWhere(user)` and optional `homestayId`, non-deleted rooms): `arrivals` = confirmed, `checkIn ≤ date < checkOut`; `inHouse` = checked_in, `checkOut > date`; `departures` = checked_in, `checkOut ≤ date`; `staleConfirmedCount` = confirmed, `checkOut ≤ date`; `freeTonight` = active rooms with no `BLOCKING_STATUSES` booking where `checkIn ≤ date < checkOut`. Each list sorted by room name.
  - Route `GET /host/overview` (`...hostOrAdmin`, `validate({ query: overviewQuery })`). `date` defaults to `todayVN(now)`.

- [ ] **Step 1: Unit tests** `stay-flags.test.ts` with fixed `now` values (build them with `new Date('2026-12-05T10:00:00+07:00')` etc.):
  - confirmed, checkIn today, checkInTime 14:00: at 17:59 → `lateArrival false`; at 18:00 → `true`.
  - confirmed, checkIn yesterday, not checked in → `lateArrival true` at 08:00.
  - checked_in, checkOut today, checkOutTime 12:00: 11:59 → `overdueCheckout false`; 12:00 → `true`; checkOut yesterday → `true` at 00:30.
  - pending/completed → both false.
- [ ] **Step 2: Run** `npm test -- tests/stay-flags.test.ts` → FAIL; implement `stayFlags`; → PASS.
- [ ] **Step 3: Endpoint tests** `host-overview.test.ts`: one homestay, rooms R1–R4 (R4 `status: 'inactive'`):
  - R1 confirmed `D(0)→D(2)` → in `arrivals`; R2 checked_in `D(-2)→D(1)` → `inHouse`; R3 checked_in `D(-1)→D(0)` → `departures` (not in `inHouse`); a confirmed `D(-3)→D(-1)` on R3 → `staleConfirmedCount 1`; a pending on R1 future → `pendingCount 1`.
  - `freeTonight === 1` (R3 departs today → free; R1 and R2 occupied; R4 inactive excluded), `totalActiveRooms === 3`.
  - `homestayId` of another host's homestay → empty lists, zeros (no leak); other host sees none of these bookings.
  - guest → 403.
- [ ] **Step 4: Implement** validator, service, controller, route, openapi → `npm test -- tests/host-overview.test.ts tests/openapi.test.ts` PASS.
- [ ] **Step 5: Commit** `feat(be): host overview with arrivals, in-house, departures and stay flags`.

---

### Task 4: `GET /host/calendar`

**Files:**
- Modify: `backend/src/services/host-desk.service.ts`, `backend/src/validators/host.validator.ts`, `backend/src/controllers/host.controller.ts`, `backend/src/routes/booking.routes.ts`, `backend/src/openapi.ts`
- Test: `backend/tests/host-calendar.test.ts`

**Interfaces:**
- Produces: `calendarQuery = z.object({ from: dateString.optional(), days: z.coerce.number().int().min(1).max(31).default(14), homestayId: z.coerce.number().int().positive().optional() })`; `hostCalendar(user, q)` → `{ days: string[]; rooms: { id: number; name: string; status: 'active'|'inactive'; homestay: { id: number; name: string }; bookings: { id: number; code: string; status: BookingStatus; checkIn: string; checkOut: string; guestName: string }[] }[] }`. `from` defaults to today VN; `days` = `from … from+days-1`; bookings = `BLOCKING_STATUSES` intersecting `[from, from+days)` (use `overlapWhere`). Rooms: non-deleted, ordered by homestay name then room name.

- [ ] **Step 1: Failing tests**: `days` has 14 strings starting today; a booking `D(-2)→D(1)` and one `D(13)→D(16)` are included, `D(14)→D(15)` and a cancelled one are not; `days=40` → 400; another host's rooms absent.
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement.** **Step 4: Run** → PASS (+ openapi test).
- [ ] **Step 5: Commit** `feat(be): 14-day host room calendar`.

---

### Task 5: `GET /host/rooms` with search, filters, sort, summary

**Files:**
- Modify: `backend/src/services/room.service.ts` (add `listHostRooms`), `backend/src/validators/host.validator.ts`, `backend/src/controllers/host.controller.ts`, `backend/src/routes/booking.routes.ts`, `backend/src/openapi.ts`
- Test: `backend/tests/host-rooms.test.ts`

**Interfaces:**
- Produces: `hostRoomsQuery = z.object({ q: z.string().trim().max(100).optional(), homestayId: id.optional(), status: z.enum(['active','inactive']).optional(), roomType: z.string().trim().max(50).optional(), sort: z.enum(['name','price','capacity','createdAt']).default('name'), order: z.enum(['asc','desc']).default('asc') })`. `listHostRooms(user, q)` → `{ data: (serializeRoom(room) & { homestay: { id, name }, coverImage: string | null })[], meta: { summary: { total, active, inactive } } }`. `q` matches room name (`contains`; MySQL collation is case/accent-insensitive). `summary` counts ignore `q`/`status`/`roomType` filters but respect `homestayId` (tiles describe the property, not the search). `price` sorts by `pricePerNight`. Response sent as `res.json(result)` so the frontend reads `meta.summary`.

- [ ] **Step 1: Failing tests**: 3 rooms (A "Phòng Đôi Ban Công" 1.0M active, B "Phòng Đơn" 0.5M inactive, C "Tập Thể" 1.9M active) + a deleted room + another host's room:
  - default → names sorted asc, 3 rows, `summary { total: 3, active: 2, inactive: 1 }`.
  - `q=phong doi` (no accents, lower case) → only A. MySQL `utf8mb4_unicode_ci` (prod, local and test DB) is case- and accent-insensitive, so plain `contains` satisfies this; no normalisation code.
  - `sort=price&order=desc` → C, A, B; `status=inactive` → B, summary unchanged.
  - other host's / deleted rooms never appear.
- [ ] **Step 2–4:** run → FAIL, implement, run → PASS.
- [ ] **Step 5: Commit** `feat(be): host room list with search, filters, sort and summary`.

---

### Task 6: Room photo upload, delete, reorder + static `/uploads`

**Files:**
- Modify: `backend/package.json` (add `multer`, `@types/multer`)
- Modify: `backend/src/config/index.ts` (add `get uploadDir(): string` → `path.resolve(process.env.UPLOAD_DIR || path.resolve(__dirname, '../../uploads'))`)
- Create: `backend/src/services/room-image.service.ts`, `backend/src/utils/image-type.ts`
- Modify: `backend/src/app.ts` (static), `backend/src/routes/room.routes.ts`, `backend/src/controllers/room.controller.ts`, `backend/src/validators/room.validator.ts`, `backend/src/openapi.ts`
- Modify: `.gitignore` (add `backend/uploads/`)
- Test: `backend/tests/room-photos.test.ts`, `backend/tests/env.ts` (set `UPLOAD_DIR` to a temp dir under `os.tmpdir()` per run)

**Interfaces:**
- Produces:
  - `sniffImageType(buf: Buffer): 'jpg' | 'png' | 'webp' | null` — JPEG `FF D8 FF`, PNG `89 50 4E 47 0D 0A 1A 0A`, WebP `RIFF????WEBP`.
  - `addRoomImages(user, roomId, files: { buffer: Buffer }[])` → room images list `{ id, url, sortOrder }[]` (whole list after insert). Writes `<uploadDir>/rooms/<roomId>/<randomUUID>.<ext>`, url `/uploads/rooms/<roomId>/<file>`, sortOrder continues after current max. Validates all files before writing any. Errors: 400 `INVALID_IMAGE` "Chỉ nhận ảnh JPG, PNG hoặc WebP"; 400 `TOO_MANY_IMAGES` "Mỗi phòng tối đa 20 ảnh"; multer `LIMIT_FILE_SIZE` → 400 `IMAGE_TOO_LARGE` "Ảnh tối đa 5 MB"; `LIMIT_FILE_COUNT` → 400 `TOO_MANY_FILES`.
  - `deleteRoomImage(user, roomId, imageId)` → remaining list; unlinks the file only when `url` starts with `/uploads/` (log + ignore unlink errors).
  - `reorderRoomImages(user, roomId, imageIds: number[])` → list in new order; 400 `INVALID_ORDER` unless `imageIds` is a permutation of the room's image ids. Transaction rewriting `sortOrder` 0..n-1.
  - Routes on `/rooms`: `POST /:id/images` (multer memory storage, `files` field, `limits: { fileSize: 5 * 1024 * 1024, files: 10 }`), `DELETE /:id/images/:imageId`, `PUT /:id/images/order` (body `{ imageIds: number[] }`, `min(1).max(20)`). All `...hostOrAdmin` + `assertCanManage` on the room's homestay (403).
  - `app.use('/uploads', express.static(config.uploadDir, { dotfiles: 'deny', index: false, maxAge: '7d' }))` before `/api/v1`.

- [ ] **Step 1: Unit test** `sniffImageType` for the three signatures, a `<svg` buffer, a `<?php` buffer → null.
- [ ] **Step 2: Endpoint tests** (supertest `.attach('files', buffer, 'a.jpg')`, tiny valid PNG/JPEG buffers from base64 constants in the test):
  - upload 2 files → 201, list of 2 with urls `/uploads/rooms/<id>/…`, sortOrder 0,1; GET the url via supertest → 200 with image bytes.
  - room with 2 Unsplash images (`addImages`) + upload 1 → new image sortOrder 2.
  - PHP text renamed `x.jpg` → 400 `INVALID_IMAGE`, **no file** in the room folder (Review Focus 3); 6 MB buffer → 400 `IMAGE_TOO_LARGE`; 19 existing + 2 → 400 `TOO_MANY_IMAGES`.
  - reorder reversed → 200, GET `/rooms/:id` `images` in new order; ids from another room or missing one → 400 `INVALID_ORDER`, order unchanged (Review Focus 4).
  - delete uploaded image → file gone from disk; delete Unsplash image → row gone, no error.
  - other host → 403 on all three; GET `/uploads/rooms/1/.env` → 403/404.
- [ ] **Step 3: Run** → FAIL. **Step 4: Implement.** **Step 5: Run** `npm test` (all) + `npm run typecheck` → PASS.
- [ ] **Step 6: Commit** `feat(be): room photo upload, delete and reorder served from /uploads`.

---

### Task 7: Uploads through dev proxy, nginx and the production volume

**Files:**
- Modify: `frontend/vite.config.ts` (proxy `'/uploads': { target: 'http://localhost:4000' }`, update the comment)
- Modify: `frontend/nginx.conf` — add `location /uploads/ { proxy_pass http://backend:4000/uploads/; expires 7d; }` and `location ~ ^/api/rooms/\d+/images$ { client_max_body_size 55m; proxy_pass http://backend:4000; rewrite ^/api/(.*)$ /api/v1/$1 break; …same headers as /api/ }` (body limit for 10 × 5 MB; other `/api/` keeps 2m)
- Modify: `backend/Dockerfile` — before `USER node`: `RUN mkdir -p /app/uploads && chown node:node /app/uploads`; `ENV UPLOAD_DIR=/app/uploads`
- Modify: `infra/docker-compose.prod.yml` — backend `volumes: - uploads:/app/uploads`; top-level `volumes:` add `uploads:`. Same in `infra/docker-compose.yml` if it runs the backend.
- Modify: `infra/smoke.sh` — after chat: log in as `SMOKE_HOST_EMAIL` (default `chunha@gmail.com`, same password), find a room via `/api/host/rooms`, upload a 1×1 PNG, `curl -sf $BASE<url>`, then delete it; print `ok   : photo upload`.
- Modify: `.env.example` (if present) — `UPLOAD_DIR=` documented as optional.

- [ ] **Step 1:** `docker compose -f infra/docker-compose.prod.yml --env-file .env config >/dev/null` → exit 0.
- [ ] **Step 2:** `docker run --rm -v "$PWD/frontend/nginx.conf:/etc/nginx/conf.d/default.conf:ro" --add-host backend:127.0.0.1 --add-host ai-service:127.0.0.1 nginx:alpine nginx -t` → "syntax is ok" (skip with a note if Docker is unavailable in WSL; the CI image build will catch it).
- [ ] **Step 3:** Native run (`bash infra/local/start.sh`, backend `npm run dev`, frontend `npm run dev`) then `bash infra/smoke.sh http://127.0.0.1:5173` → `ok   : photo upload` and `SMOKE OK`.
- [ ] **Step 4: Commit** `chore(infra): serve /uploads via proxy and nginx, persist in a volume`.

---

### Task 8: Frontend plumbing — types, labels, upload helper, nav, landing route

**Files:**
- Modify: `frontend/src/lib/types.ts` (`BookingStatus` + `'checked_in'`; `Booking` + `checkedInAt?: string | null; checkedOutAt?: string | null; flags?: { lateArrival: boolean; overdueCheckout: boolean }`; new types `HostOverview`, `HostCalendar`, `HostRoom`, `RoomImage` mirroring Tasks 3–6 shapes)
- Modify: `frontend/src/lib/format.ts` (labels/tones per Global Constraints; add `formatTime(iso: string): string` → `HH:mm dd/MM` in VN time)
- Modify: `frontend/src/lib/api.ts` — `apiFetch` sends `FormData` bodies untouched (don't set Content-Type when `rest.body instanceof FormData`) — add test
- Modify: `frontend/src/lib/routes.ts` (`host` → `'/host'`), `frontend/src/components/Layout.tsx` (host nav: `{ to: '/host', label: 'Tổng quan', icon: LayoutDashboard, end: true }` first), `frontend/src/App.tsx` (routes `/host`, `/host/rooms/new`, `/host/rooms/:id` — placeholder components until Tasks 10/12)
- Test: `frontend/src/lib/api.test.ts` (create or extend), `frontend/src/pages/MyBookingsPage.test.tsx` (a `checked_in` booking shows "Đang ở" and no cancel button)

- [ ] **Step 1:** Failing tests: FormData upload keeps the browser-set multipart header (assert `init.headers.get('Content-Type') === null` and body is the FormData); MyBookings "Đang ở" case.
- [ ] **Step 2:** Run `npx vitest run src/lib/api.test.ts src/pages/MyBookingsPage.test.tsx` → FAIL; implement; → PASS. `npm run build` → green (Record<BookingStatus,…> forces every map to include `checked_in`).
- [ ] **Step 3: Commit** `feat(fe): checked_in status, multipart uploads, host landing route`.

---

### Task 9: Bookings page — check-in/out actions and flags

**Files:**
- Create: `frontend/src/components/host/StayActions.tsx` — `StayActions({ booking, today }: { booking: Booking; today: string })` renders buttons per status and dates (rules of Task 2; hides buttons the backend would reject), owns its mutations (`POST /bookings/:id/check-in|check-out|no-show`, confirm dialog for no-show "Đánh dấu khách không đến? Đơn sẽ bị hủy."), invalidates `['host']` queries.
- Create: `frontend/src/components/host/StayFlags.tsx` — badges "Chưa đến" (amber) / "Quá giờ trả" (rose) from `booking.flags`.
- Modify: `frontend/src/pages/host/HostBookingsPage.tsx` — add `checked_in` to `FILTERS`; render `StayActions` + `StayFlags`; show "Nhận lúc …"/"Trả lúc …" via `formatTime`; read `?code=` from the URL to prefill a code filter (used by the calendar link) — filter client-side on `b.code`.
- Test: `frontend/src/pages/host/HostBookingsPage.test.tsx`

- [ ] **Step 1:** Failing tests (add `todayVN(now = new Date()): string` to `frontend/src/lib/format.ts`, same Intl `en-CA` + `Asia/Ho_Chi_Minh` approach as the backend; pages pass `today={todayVN()}` to `StayActions`; tests pin the clock with `vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(new Date('2026-12-05T10:00:00+07:00'))`): confirmed booking with checkIn = today shows "Đã nhận phòng" and "Khách không đến"; checkIn tomorrow shows neither; checked_in shows "Đã trả phòng"; confirmed with checkOut < today shows "Đã trả phòng"; clicking "Đã nhận phòng" POSTs `/api/bookings/31/check-in` and refetches.
- [ ] **Step 2:** Run → FAIL; implement; → PASS.
- [ ] **Step 3: Commit** `feat(fe): host check-in, check-out and no-show on bookings`.

---

### Task 10: Overview page — today board + 14-day calendar

**Files:**
- Create: `frontend/src/pages/host/HostOverviewPage.tsx`
- Create: `frontend/src/components/host/RoomCalendar.tsx` — `RoomCalendar({ data }: { data: HostCalendar })`; CSS grid: sticky first column (room name, grouped under homestay headings), one column per day (header `dd/MM` + weekday `T2…CN`, today highlighted). Each booking is one bar spanning `max(checkIn, from)` → `min(checkOut, to)` columns (checkOut day not filled). Bar style: `confirmed`/`checked_in` solid navy, `pending` striped/light; inactive room rows greyed with "Tạm ngưng". Bar is a `Link` to `/host/bookings?code=<code>` with `title="<code> · <guestName> · dd/MM–dd/MM"`. Wrapper `overflow-x-auto`.
- Test: `frontend/src/pages/host/HostOverviewPage.test.tsx`, `frontend/src/components/host/RoomCalendar.test.tsx`

**Interfaces:**
- Consumes: `GET /api/host/overview?homestayId=`, `GET /api/host/calendar?from=&days=14&homestayId=`, `GET /api/host/homestays` (selector), `StayActions`, `StayFlags` (Task 9).
- Page layout: `PageTitle` "Tổng quan" with homestay `Select` (Tất cả / each); line "Hôm nay dd/MM · Trống tối nay: N/M phòng"; warning `PageAlert tone="info"` when `staleConfirmedCount > 0`: "Có N đơn đã qua ngày trả phòng nhưng chưa được đánh dấu — xem Đơn đặt"; grid of four `Card`s: Sắp đến (arrivals + StayActions), Đang ở (inHouse + StayActions), Trả phòng hôm nay (departures + StayActions), Chờ duyệt (count + link `/host/bookings`). Empty card text "Không có". Below: "Lịch phòng" heading, ‹ / Hôm nay / › buttons moving `from` by 14 days, `RoomCalendar`.

- [ ] **Step 1:** Failing tests: overview renders the four sections with guest names and counts from a mocked payload; free-tonight line text; stale warning appears only when count > 0; calendar: a booking `checkIn = from-2, checkOut = from+1` renders a bar spanning 1 column, linked to `/host/bookings?code=HS…`; "›" requests `from` + 14 days.
- [ ] **Step 2:** Run → FAIL; implement; → PASS; `npm run build` green.
- [ ] **Step 3: Commit** `feat(fe): host overview with today board and 14-day room calendar`.

---

### Task 11: Rooms page — summary, toolbar, table, homestay times

**Files:**
- Modify (rewrite): `frontend/src/pages/host/HostRoomsPage.tsx`
- Create: `frontend/src/components/host/HomestayTimes.tsx` — `HomestayTimes({ homestay }: { homestay: Homestay })`: two `<Input type="time">` (Giờ nhận phòng / Giờ trả phòng) + "Lưu" → `PATCH /api/homestays/:id { checkInTime, checkOutTime }`; success text "Đã lưu".
- Test: `frontend/src/pages/host/HostRoomsPage.test.tsx`

**Interfaces:**
- Consumes: `GET /api/host/rooms?…` (Task 5; filters in URL search params so back/forward keeps them), `GET /api/host/homestays`, `DELETE /api/rooms/:id`.
- Layout top → bottom: `PageTitle` "Phòng" + "Thêm phòng" button (→ `/host/rooms/new`, with `?homestayId=` when one is selected); three tiles Tổng số phòng / Đang mở / Tạm ngưng from `meta.summary`; toolbar (search `Input` debounced 300 ms, homestay `Select`, status `Select` Tất cả/Đang mở/Tạm ngưng, room type `Select` from distinct `roomType` of current results plus "Tất cả", sort `Select`: Tên A→Z, Giá thấp→cao, Giá cao→thấp, Sức chứa, Mới thêm); table columns Ảnh (48px cover or placeholder) · Tên phòng · Homestay · Loại · Sức chứa · Giá/đêm · Trạng thái · actions (Sửa → `/host/rooms/:id`, Xóa with `window.confirm`, show backend error e.g. future bookings in `PageAlert`); on < md screens rows render as stacked cards. Below the table, "Homestay của tôi": one row per homestay — name link, status badge, `HomestayTimes`.

- [ ] **Step 1:** Failing tests: tiles show 3 / 2 / 1; typing "Đôi" requests `/api/host/rooms?q=%C4%90%C3%B4i…` after debounce; choosing "Giá cao→thấp" requests `sort=price&order=desc`; delete error message is shown; saving times PATCHes `{ checkInTime: '13:00', checkOutTime: '11:00' }`.
- [ ] **Step 2:** Run → FAIL; implement; → PASS.
- [ ] **Step 3: Commit** `feat(fe): host rooms table with search, filters, sort and check-in/out times`.

---

### Task 12: Room edit/new page with photo manager

**Files:**
- Create: `frontend/src/pages/host/HostRoomEditPage.tsx` — routes `/host/rooms/new?homestayId=` and `/host/rooms/:id`. New: `RoomForm` (existing component) + homestay `Select` when `homestayId` missing; on save `POST /api/homestays/:hid/rooms` then `navigate('/host/rooms/<id>', { replace: true })` with info alert "Đã tạo phòng — giờ bạn có thể thêm ảnh". Edit: loads `GET /api/rooms/:id`, `RoomForm` → `PATCH`, back link "← Danh sách phòng".
- Create: `frontend/src/components/host/RoomPhotos.tsx` — `RoomPhotos({ roomId, images }: { roomId: number; images: RoomImage[] })`: thumbnail grid; first has `Badge` "Ảnh bìa"; per image: ← / → buttons and native HTML5 drag-and-drop (both call `PUT /api/rooms/:id/images/order` with the full new id order), "Xóa" (confirm); "Tải ảnh lên" button → hidden `<input type="file" multiple accept="image/jpeg,image/png,image/webp">` → `FormData` with each file under `files` → `POST /api/rooms/:id/images`; client pre-check > 5 MB → error "Ảnh … lớn hơn 5 MB" without uploading; shows "x/20 ảnh"; disables upload at 20; invalidates `['room', id]` and `['host','rooms']`.
- Test: `frontend/src/pages/host/HostRoomEditPage.test.tsx`, `frontend/src/components/host/RoomPhotos.test.tsx`

- [ ] **Step 1:** Failing tests: edit page loads room and shows photos with "Ảnh bìa" on the first; "→" on the first image PUTs `{ imageIds: [b, a, c] }`; upload sends FormData with 2 `files` entries; a 6 MB file is refused client-side with no request; create flow POSTs and navigates to `/host/rooms/<newId>`.
- [ ] **Step 2:** Run → FAIL; implement; → PASS. Remove the old inline-edit code paths from `HostRoomsPage` if any remain.
- [ ] **Step 3: Commit** `feat(fe): room edit page with photo upload, reorder, cover and delete`.

---

### Task 13: Seed demo data, docs, full verification

**Files:**
- Modify: `backend/src/models/seed.ts` — after inserting bookings, for host `chunha@gmail.com`: set up to 2 confirmed bookings covering today to `checked_in` with `checkedInAt` = today 14:30 VN, so the Overview is not empty in demos (deterministic; keep existing seed tests green).
- Modify: `README.md` — host section: Tổng quan, check-in/out flow, photo uploads (`UPLOAD_DIR`, prod volume `uploads`).

- [ ] **Step 1:** `cd backend && npm test && npm run typecheck`; `cd frontend && npm test && npm run build && npm run lint`; `cd ai-service && uv run pytest -q` → all green.
- [ ] **Step 2:** Browser check (native stack, seeded): log in `chunha@gmail.com` → lands on `/host`; check one guest in and out; calendar bars correct; rooms search/sort; upload 2 photos, reorder, set cover, delete; detail page `/homestays/:id` shows the new cover. Note anything off.
- [ ] **Step 3:** `bash infra/smoke.sh http://127.0.0.1:5173` → `SMOKE OK`.
- [ ] **Step 4: Commit** `chore: seed in-house stays, document host management`.

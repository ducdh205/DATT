# Admin Management Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Give the admin a dedicated `/admin` area: overview stats, user lock/unlock, homestay hide/unhide, booking lookup + admin cancel, review hide/unhide, plus the existing approvals / chat logs / knowledge pages inside the same sidebar layout.

**Architecture:** Backend adds `User.status`, `Homestay.adminHidden*`, `Review.hidden*` columns, one shared "publicly visible" filter used by every public read path, and admin endpoints under `/api/v1/admin` (services `admin-*.service.ts`, one `admin.controller.ts`). Frontend adds an `AdminLayout` (left sidebar) wrapping five new pages and the three existing admin pages; a locked account is logged out on the first `ACCOUNT_LOCKED` error.

**Tech Stack:** Express 4, Prisma 6 (MySQL 8.4), zod, jest + supertest; React 19, TanStack Query 5, react-router 7, Tailwind 4, vitest + Testing Library, lucide-react.

**Spec:** [docs/superpowers/specs/2026-12-05-admin-management-design.md](../specs/2026-12-05-admin-management-design.md)

## Global Constraints

- All commands run in WSL at `/mnt/e/DATT` (git too — Windows git has no identity). Backend tests: `cd backend && npm test -- <file>`; frontend: `cd frontend && npx vitest run <file>`; typecheck `npm run typecheck` (backend) / `npm run build` (frontend).
- Branch `feat/admin-management`, cut from `feat/host-management` (it holds the spec commit `8a65e4c` and the host pages this plan extends). Do not commit the user's unrelated working-tree changes (`README.md`, `knowledge-doc.validator.ts`, the stray file `" "`).
- Errors: `HttpError(status, CODE, vietnameseMessage)` from `utils/http-error.ts`. Wrong state → 409 `INVALID_STATUS` (reuse `invalidStatus()` from `booking.service.ts`, export it if needed). Missing id → 404.
- Lists: zod query with `...paginationShape`; respond `{ data, meta: pageMeta(q, total) }`. Admin lists may use `limit` up to 50 (the existing cap).
- Every "strong" admin action takes a **required** `reason`: `z.string().trim().min(1).max(500)`.
- Every new endpoint is registered in `backend/src/openapi.ts` (`openapi.test.ts` checks routes are documented).
- Any change to what the public sees of a homestay (hide/unhide, lock/unlock its host, hide/unhide one of its reviews) calls `notifier.syncHomestay(homestayId)` after the write commits.
- Admin never edits homestay/room content, never deletes users or reviews.
- Locked-account error: HTTP 403, code `ACCOUNT_LOCKED`, message exactly `Tài khoản đã bị khóa: <lockedReason>`.
- Admin-cancel reason stored as exactly `Admin hủy: <reason>`; a pending `late_cancellation` for that booking becomes `rejected` with `decisionReason` exactly `Đơn đã được admin hủy`.
- "This month" / "last 30 days" are Vietnam calendar dates via `todayVN()` / `dateOnly()` in `utils/dates.ts`.
- UI copy in Vietnamese; components from `frontend/src/components/ui.tsx`; "Biển sâu" palette classes already used by host pages (`text-navy-900`, `bg-mist-100`, `text-muted`, `border-line`).
- Required-reason prompts use a new `askRequiredReason(label)` in `frontend/src/lib/ask.ts` (same `window.prompt` style as `askRejectReason`).

## Review Focus

1. **A locked user's still-valid JWT on a public endpoint that uses `optionalAuth`** (search, homestay detail, chat) → 403 `ACCOUNT_LOCKED`, not silently treated as anonymous. Test in Task 1.
2. **Owner host and admin opening an admin-hidden homestay's detail page** → still 200 (they must see it to manage it); a guest/anonymous → 404. Test in Task 2.
3. **Admin cancels a booking that the host confirmed a second earlier / the guest cancelled concurrently** → exactly one wins; the loser gets 409, status never flips from `cancelled` back. Test in Task 5 (conditional update on old status).
4. **Admin tries to hide a homestay the host deleted, or unhide one that isn't admin-hidden** → 409, nothing changes (otherwise a deleted homestay with no rooms reappears). Test in Task 4.
5. **Locking a host with upcoming confirmed bookings** → bookings unchanged, appear under the "chủ nhà bị khóa" filter, and the admin can cancel them. Test in Task 5.

---

### Task 1: Account lock (schema, login, auth middleware)

**Files:**
- Modify: `backend/src/models/schema.prisma` (new enum `UserStatus { active locked }`; `User.status UserStatus @default(active)`, `lockedReason String? @map("locked_reason") @db.Text`, `lockedAt DateTime? @map("locked_at")`)
- Create: `backend/src/migrations/<timestamp>_admin_moderation/migration.sql` — this one migration also carries the Task 2 columns (generate after editing schema for both, `npx prisma migrate dev --name admin_moderation --create-only`, inspect, then apply)
- Modify: `backend/src/middlewares/auth.middleware.ts` (`resolveUser`), `backend/src/services/auth.service.ts` (`login`)
- Create: `backend/src/utils/account.ts`
- Test: `backend/tests/account-lock.test.ts`

**Interfaces:**
- Produces: `accountLocked(reason: string | null): HttpError` in `utils/account.ts` (403 `ACCOUNT_LOCKED`, message `Tài khoản đã bị khóa: ${reason ?? ''}`); `User.status`, `User.lockedReason`, `User.lockedAt`.

- [ ] **Step 1: Write failing tests** (`resetDb`, `makeUser('guest', { status: 'locked', lockedReason: 'Spam' })`):
  - `login with the right password on a locked account → 403 ACCOUNT_LOCKED "Tài khoản đã bị khóa: Spam"`
  - `login with a wrong password on a locked account → 401 (no lock disclosure)`
  - `locked user's token on GET /auth/me → 403 ACCOUNT_LOCKED`
  - `locked user's token on GET /rooms/search (optionalAuth) → 403 ACCOUNT_LOCKED`
  - `active user unaffected → GET /auth/me 200`
- [ ] **Step 2: Run** `cd backend && npm test -- tests/account-lock.test.ts` → FAIL (unknown field `status`).
- [ ] **Step 3: Schema + migration** (edit schema for Task 1 **and** Task 2 columns now; one migration).
- [ ] **Step 4: Implement.** `resolveUser` selects `status, lockedReason` and throws `accountLocked` when locked (both `requireAuth` and `optionalAuth` go through it). `login` checks the lock only after `bcrypt.compare` succeeds.
- [ ] **Step 5: Run** the test file, then `npm test` (whole suite) and `npm run typecheck` → PASS.
- [ ] **Step 6: Commit** `feat(be): account lock blocks login and every authenticated request`.

### Task 2: Public visibility (admin-hidden homestays, locked hosts, hidden reviews)

**Files:**
- Modify: `backend/src/models/schema.prisma` (already done in Task 1: `Homestay.adminHiddenAt DateTime? @map("admin_hidden_at")`, `adminHiddenReason String? @map("admin_hidden_reason") @db.Text`; `Review.hiddenAt DateTime? @map("hidden_at")`, `hiddenReason String? @map("hidden_reason") @db.Text`)
- Create: `backend/src/utils/visibility.ts`
- Modify (every public read path found by `grep "'published'"`): `services/homestay.service.ts:15,43,61`, `services/room-search.service.ts:34,72`, `services/booking.service.ts:45`, `services/doc-builder.service.ts:120,125`, `services/rating.service.ts` (3 raw queries: add `AND r.hidden_at IS NULL`), `services/review.service.ts:19` (`listHomestayReviews` where)
- Modify: the homestay serializer used by `listForHost` so `adminHiddenAt` / `adminHiddenReason` are in the `/host/homestays` response
- Test: `backend/tests/visibility.test.ts`

**Interfaces:**
- Produces in `utils/visibility.ts`:
  - `PUBLIC_HOMESTAY_WHERE: Prisma.HomestayWhereInput` = `{ status: 'published', adminHiddenAt: null, host: { status: 'active' } }`
  - `isPublicHomestay(h: { status: HomestayStatus; adminHiddenAt: Date | null; host: { status: UserStatus } }): boolean`
  - `VISIBLE_REVIEW_WHERE: Prisma.ReviewWhereInput` = `{ hiddenAt: null }`
- Callers that check a single homestay must `include`/`select` `host: { select: { status: true } }`.

- [ ] **Step 1: Write failing tests.** Setup: host H with homestay A (published, one room, one completed booking with a 5★ review and a 1★ review). For each case assert guest/anon vs owner/admin:
  - `admin-hidden homestay (adminHiddenAt set): not in GET /rooms/search; GET /homestays/:id → 404 for anon and guest, 200 for owner host and admin; POST /bookings on its room → 404`
  - `homestay of a locked host: same three assertions; its status column stays 'published'`
  - `unhiding / unlocking restores search visibility` (set the column back to null / active)
  - `hidden review: absent from GET /homestays/:id/reviews (total and distribution), and the homestay rating becomes 5.0 from 1 review`
  - `buildDocs (doc-builder) skips admin-hidden homestays and hidden reviews` (call the exported builder the same way `doc-builder.test.ts` does)
- [ ] **Step 2: Run** `npm test -- tests/visibility.test.ts` → FAIL.
- [ ] **Step 3: Implement** `utils/visibility.ts` and swap every listed `status: 'published'` / `=== 'published'` for it. `isVisible` in `homestay.service.ts` becomes `isPublicHomestay(h) || canManage(user, h)`.
- [ ] **Step 4: Run** the file, then the whole suite + typecheck → PASS (existing search/detail/review tests must stay green).
- [ ] **Step 5: Commit** `feat(be): hide admin-hidden homestays, locked hosts and hidden reviews from public views`.

### Task 3: Admin users API

**Files:**
- Create: `backend/src/services/admin-user.service.ts`, `backend/src/controllers/admin.controller.ts`, `backend/src/validators/admin.validator.ts`
- Modify: `backend/src/routes/admin.routes.ts` (signature becomes `adminRoutes(notifier: Notifier)`), `backend/src/routes/index.ts:24`, `backend/src/openapi.ts`
- Test: `backend/tests/admin-users.test.ts`

**Interfaces:**
- Produces:
  - `listUsersQuery` = `{ q?: string (trim, max 100; matches name or email contains), role?: Role, status?: UserStatus, ...paginationShape }`; `reasonSchema = z.object({ reason: z.string().trim().min(1).max(500) })` (exported from `admin.validator.ts`, reused by Tasks 4–6)
  - `listUsers(q) → { data: PublicUser[], meta }` (newest first)
  - `lockUser(admin: AuthUser, id: number, reason: string, notifier: Notifier) → PublicUser`
  - `unlockUser(id: number, notifier: Notifier) → PublicUser`
  - `adminController(notifier)` object, extended by Tasks 4–7
  - Routes: `GET /admin/users`, `POST /admin/users/:id/lock` `{reason}`, `POST /admin/users/:id/unlock`

- [ ] **Step 1: Write failing tests:**
  - `GET /admin/users?role=host&q=<part of email>` returns only matching hosts, no `passwordHash` field
  - `lock → 200, status 'locked', lockedReason, lockedAt set; that user's token now gets 403 ACCOUNT_LOCKED`
  - `lock without reason / blank reason → 400`
  - `admin locks self → 403`; `admin locks another admin → 403`
  - `lock a host → notifier.syncHomestay called for each of their homestays` (use the fake notifier from `tests/fakes.ts` as other tests do)
  - `unlock → status active, lockedReason and lockedAt null, syncHomestay called again`
  - `guest or host calling /admin/users → 403`
- [ ] **Step 2: Run** `npm test -- tests/admin-users.test.ts` → FAIL.
- [ ] **Step 3: Implement** service, validator, controller, routes, OpenAPI entries. Locking an already-locked user just updates the reason (idempotent, no 409).
- [ ] **Step 4: Run** the file + `tests/openapi.test.ts` + typecheck → PASS.
- [ ] **Step 5: Commit** `feat(be): admin user list with lock and unlock`.

### Task 4: Admin homestays API

**Files:**
- Create: `backend/src/services/admin-homestay.service.ts`
- Modify: `admin.controller.ts`, `admin.validator.ts`, `admin.routes.ts`, `openapi.ts`
- Test: `backend/tests/admin-homestays.test.ts`

**Interfaces:**
- Produces:
  - `AdminHomestayState = 'published' | 'pending_review' | 'admin_hidden' | 'deleted'`. Derivation, in this order: `status === 'hidden'` → `deleted` (only host deletion sets `hidden`); `adminHiddenAt` set → `admin_hidden`; else `status`.
  - `listHomestaysQuery` = `{ q?: string (name contains), state?: AdminHomestayState, province?: string, ...paginationShape }`
  - `listHomestays(q)` → items `{ id, name, province, host: { id, name, email, status }, roomCount (rooms with deletedAt null), state, adminHiddenReason, rating, reviewCount, createdAt }` — rating from `rating.service`'s homestay summary function
  - `hideHomestay(id, reason, notifier)`, `unhideHomestay(id, notifier)` → the same item shape
  - Routes: `GET /admin/homestays`, `POST /admin/homestays/:id/hide` `{reason}`, `POST /admin/homestays/:id/unhide`

- [ ] **Step 1: Write failing tests:**
  - `list filters by state=admin_hidden and by province; a host-deleted homestay shows state 'deleted'`
  - `hide → state admin_hidden, adminHiddenReason stored, status column unchanged, syncHomestay called`
  - `hide a pending_review homestay → 200` (approval still decides publishing)
  - `hide a deleted homestay → 409 INVALID_STATUS`; `unhide one that is not admin-hidden → 409`
  - `unhide → state back to published, reason cleared, syncHomestay called`
  - `GET /host/homestays as the owner includes adminHiddenReason` (host badge data)
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement.** **Step 4: Run** file + openapi test + typecheck → PASS.
- [ ] **Step 5: Commit** `feat(be): admin homestay list with hide and unhide`.

### Task 5: Admin bookings API (lookup + cancel)

**Files:**
- Create: `backend/src/services/admin-booking.service.ts`
- Modify: `admin.controller.ts`, `admin.validator.ts`, `admin.routes.ts`, `openapi.ts`; `booking.service.ts` only to export `invalidStatus` / `serializeBooking` / `bookingInclude` if not already exported
- Test: `backend/tests/admin-bookings.test.ts`

**Interfaces:**
- Produces:
  - `listBookingsQuery` = `{ q?: string (exact booking code, case-insensitive, or guest email contains), status?: BookingStatus, from?: dateString, to?: dateString (checkIn range, inclusive), lockedHost?: 'true' (only pending/confirmed bookings with checkIn ≥ today whose homestay host is locked), ...paginationShape }`
  - `listBookings(q)` → serialized bookings plus `guest: { id, name, email }` and `room.homestay: { id, name, host: { id, name, status } }`, newest checkIn first
  - `getBooking(id)` → same shape plus `note`, `statusReason`, `checkedInAt`, `checkedOutAt`
  - `adminCancelBooking(admin: AuthUser, id: number, reason: string)` → booking
  - Routes: `GET /admin/bookings`, `GET /admin/bookings/:id`, `POST /admin/bookings/:id/cancel` `{reason}`

- [ ] **Step 1: Write failing tests:**
  - `q=<code> finds that booking; q=<guest email part> finds the guest's bookings; status and from/to filter`
  - `cancel pending → cancelled, statusReason "Admin hủy: Lừa đảo"`; `cancel confirmed → cancelled`
  - `cancel checked_in / completed / cancelled / rejected → 409 INVALID_STATUS, unchanged`
  - `cancel with a pending late_cancellation request for it → request rejected, decisionReason "Đơn đã được admin hủy", decidedBy = admin`
  - `cancel races: the booking is moved to cancelled between read and write (update it directly before calling) → 409`
  - `lockedHost=true lists the upcoming confirmed booking of a locked host's homestay and not one of an active host; locking leaves that booking confirmed`
- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Implement.** Cancel is one transaction: `updateMany({ where: { id, status: { in: ['pending','confirmed'] } } })`, `count === 0` → 404 if missing else `invalidStatus(current)`; then `approvalRequest.updateMany` on `type: 'late_cancellation', status: 'pending', payload path $.bookingId = id` (same JSON filter `cancelBooking` uses).
- [ ] **Step 4: Run** file + openapi + typecheck → PASS.
- [ ] **Step 5: Commit** `feat(be): admin booking lookup and cancel with reason`.

### Task 6: Admin reviews API

**Files:**
- Create: `backend/src/services/admin-review.service.ts`
- Modify: `admin.controller.ts`, `admin.validator.ts`, `admin.routes.ts`, `openapi.ts`
- Test: `backend/tests/admin-reviews.test.ts`

**Interfaces:**
- Produces:
  - `listReviewsQuery` = `{ rating?: 1..5, visibility?: 'visible' | 'hidden', ...paginationShape }`
  - item `{ id, rating, comment, createdAt, hiddenAt, hiddenReason, guest: { id, name, email }, homestay: { id, name }, room: { id, name } }`, newest first
  - `hideReview(id, reason, notifier)`, `unhideReview(id, notifier)` → item
  - Routes: `GET /admin/reviews`, `POST /admin/reviews/:id/hide` `{reason}`, `POST /admin/reviews/:id/unhide`

- [ ] **Step 1: Write failing tests:** `filter rating=1 and visibility=hidden`; `hide → hiddenAt/hiddenReason set, syncHomestay(homestayId) called, public reviews list no longer shows it`; `unhide → cleared, synced`; `hide an already hidden review → 409`; `unhide a visible one → 409`.
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement.** **Step 4: Run** → PASS.
- [ ] **Step 5: Commit** `feat(be): admin review list with hide and unhide`.

### Task 7: Admin stats API

**Files:**
- Create: `backend/src/services/admin-stats.service.ts`
- Modify: `admin.controller.ts`, `admin.routes.ts`, `openapi.ts`
- Test: `backend/tests/admin-stats.test.ts`

**Interfaces:**
- Produces `GET /admin/stats` → `AdminStats`:
  ```ts
  type AdminStats = {
    users: { guests: number; hosts: number; locked: number };
    publishedHomestays: number;          // count of PUBLIC_HOMESTAY_WHERE
    bookingsThisMonth: number;           // createdAt in current VN month, any status
    revenueThisMonth: number;            // sum totalPrice, status in confirmed|checked_in|completed, checkIn in current VN month
    bookingsByDay: { date: string; count: number }[]; // exactly 30 entries, oldest first, ending today (VN), by createdAt, zero-filled
    pendingApprovals: number;            // ApprovalRequest status pending, any type
  };
  ```

- [ ] **Step 1: Write failing tests** with fixed data: 2 guests (1 locked), 1 host, admin excluded from counts; one published + one admin-hidden homestay → `publishedHomestays 1`; bookings this month: confirmed 1_000_000 + cancelled 2_000_000 + completed 500_000 → `bookingsThisMonth 3`, `revenueThisMonth 1_500_000`; a booking created 40 days ago (set `createdAt`) not in `bookingsByDay`; `bookingsByDay.length === 30` and last `date === todayVN()`; one pending approval → `pendingApprovals 1`.
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement** (group by day in JS after one `findMany` of `createdAt` over the window; convert each to VN date with `todayVN(createdAt)`). **Step 4: Run** → PASS.
- [ ] **Step 5: Commit** `feat(be): admin overview stats`.

### Task 8: Frontend admin shell and locked-account logout

**Files:**
- Create: `frontend/src/components/admin/AdminLayout.tsx`, `frontend/src/components/admin/AdminLayout.test.tsx`
- Modify: `frontend/src/App.tsx` (admin route group renders `<AdminLayout>` with `<Outlet />`; add routes `/admin`, `/admin/users`, `/admin/homestays`, `/admin/bookings`, `/admin/reviews` — temporarily `ComingSoon` until Tasks 9–13 replace them), `frontend/src/components/Layout.tsx` (replace the three admin NAV entries with one `{ to: '/admin', label: 'Quản trị', icon: ShieldCheck, roles: ['admin'] }`), `frontend/src/lib/routes.ts` (`homeFor('admin')` → `/admin`), `frontend/src/lib/api.ts`, `frontend/src/auth/AuthContext.tsx`, `frontend/src/lib/ask.ts`, `frontend/src/lib/types.ts`
- Test: `AdminLayout.test.tsx`, `frontend/src/lib/api.test.ts`, `frontend/src/lib/routes.test.ts`

**Interfaces:**
- Produces:
  - `AdminLayout`: sidebar items in this order with these labels: `Tổng quan` (/admin, end), `Người dùng`, `Homestay`, `Đơn đặt`, `Đánh giá`, `Duyệt` (badge = `pendingApprovals` from `GET /admin/stats`, hidden when 0), `Chat AI` (/admin/chat-logs), `Tài liệu AI` (/admin/knowledge). Content renders in `<Outlet />`. On narrow screens the sidebar becomes a horizontal scrollable row.
  - `ACCOUNT_LOCKED_EVENT = 'hst:account-locked'` exported from `api.ts`: `apiFetch` clears the token and dispatches it on any `ApiError` with code `ACCOUNT_LOCKED`; `AuthProvider` listens and calls `apply(null)`. The login page already shows the error message.
  - `askRequiredReason(label: string): string | null` — `null` when cancelled or blank.
  - Types in `types.ts`: `UserStatus`, `AdminUser`, `AdminHomestay`, `AdminHomestayState`, `AdminBooking`, `AdminReview`, `AdminStats` matching Tasks 3–7; `Homestay` gains `adminHiddenAt?: string | null; adminHiddenReason?: string | null`.

- [ ] **Step 1: Write failing tests:** `AdminLayout shows the 8 sidebar links and a "3" badge on Duyệt when stats.pendingApprovals = 3`; `apiFetch on a 403 ACCOUNT_LOCKED clears the stored token and dispatches hst:account-locked`; `homeFor('admin') === '/admin'`.
- [ ] **Step 2: Run** `cd frontend && npx vitest run src/components/admin src/lib` → FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** the full frontend suite `npx vitest run` and `npm run build` → PASS (update existing tests that assert the old admin nav links or `/admin/approvals` landing).
- [ ] **Step 5: Commit** `feat(fe): admin sidebar layout, locked-account logout`.

### Task 9: Overview page

**Files:** Create `frontend/src/pages/admin/AdminOverviewPage.tsx` + `.test.tsx`; modify `App.tsx` route `/admin`.

**Interfaces:** Consumes `GET /admin/stats` (`AdminStats`).

- [ ] **Step 1: Failing test:** renders `Người dùng`, `Homestay đang đăng`, `Đơn tháng này`, `Doanh thu tháng này` tiles with the mocked values (revenue via `formatVnd`); the chart has 30 bars (`data-testid="day-bar"`); `Yêu cầu chờ duyệt` links to `/admin/approvals`.
- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Implement.** Read the `dataviz` skill before writing the chart; no chart library (none in the project) — plain flex/SVG bars, one accent color, each bar's `title` = `dd/mm: n đơn`.
- [ ] **Step 4: Run** → PASS. **Step 5: Commit** `feat(fe): admin overview page`.

### Task 10: Users page

**Files:** Create `frontend/src/pages/admin/AdminUsersPage.tsx` + `.test.tsx`; route `/admin/users`.

**Interfaces:** Consumes `GET /admin/users`, `POST /admin/users/:id/lock|unlock`; `askRequiredReason`.

- [ ] **Step 1: Failing tests:** filters (search box `Tìm tên hoặc email`, selects labelled `Vai trò`, `Trạng thái`) put `q`, `role`, `status` in the request; `Khóa` asks for a reason and POSTs `{ reason }`, then the list refetches; cancelling the prompt sends nothing; a locked row shows badge `Đã khóa` (rose) with the reason as `title` and a `Mở khóa` button; the admin's own row has no `Khóa` button.
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement** (table like `HostRoomsPage`, page controls with `meta`). **Step 4: Run** → PASS.
- [ ] **Step 5: Commit** `feat(fe): admin users page`.

### Task 11: Homestays page + host badge

**Files:** Create `frontend/src/pages/admin/AdminHomestaysPage.tsx` + `.test.tsx`; route `/admin/homestays`; modify `frontend/src/pages/host/HostRoomsPage.tsx` ("Homestay của tôi" list) and its test.

**Interfaces:** Consumes `GET /admin/homestays`, `POST /admin/homestays/:id/hide|unhide`.

- [ ] **Step 1: Failing tests:** state labels `Đang đăng` (emerald) / `Chờ duyệt` (amber) / `Admin đã ẩn` (rose) / `Chủ nhà đã xóa` (slate); `deleted` rows have no action button; `Ẩn` prompts and POSTs the reason; `Bỏ ẩn` on admin-hidden rows; name links to `/homestays/:id`; host page shows `Bị admin ẩn: <lý do>` for a homestay with `adminHiddenReason`.
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement.** **Step 4: Run** → PASS.
- [ ] **Step 5: Commit** `feat(fe): admin homestays page, hidden badge for hosts`.

### Task 12: Bookings page

**Files:** Create `frontend/src/pages/admin/AdminBookingsPage.tsx` + `.test.tsx`; route `/admin/bookings`.

**Interfaces:** Consumes `GET /admin/bookings`, `GET /admin/bookings/:id`, `POST /admin/bookings/:id/cancel`; `STATUS_LABELS` / `STATUS_TONES` from `lib/format.ts`.

- [ ] **Step 1: Failing tests:** search `Mã đơn hoặc email khách`, `Trạng thái`, date inputs `Nhận phòng từ` / `đến`, checkbox `Đơn sắp tới của chủ nhà bị khóa` → `lockedHost=true`; clicking a row expands details (note, statusReason, check-in/out times); `Hủy đơn` shown only for `pending`/`confirmed`, prompts, POSTs `{ reason }`; a 409 shows the backend message in a `PageAlert`.
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement.** **Step 4: Run** → PASS.
- [ ] **Step 5: Commit** `feat(fe): admin bookings page with cancel`.

### Task 13: Reviews page, final check

**Files:** Create `frontend/src/pages/admin/AdminReviewsPage.tsx` + `.test.tsx`; route `/admin/reviews`; modify `README.md` only by appending an "Admin" line to the demo-account section describing the new area (do not stage the user's other README edits — use `git add -p`).

**Interfaces:** Consumes `GET /admin/reviews`, `POST /admin/reviews/:id/hide|unhide`.

- [ ] **Step 1: Failing tests:** selects `Số sao`, `Hiển thị` → `rating`, `visibility`; hidden rows show `Đã ẩn` + reason and `Hiện lại`; `Ẩn` prompts and POSTs.
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement.** **Step 4: Run** → PASS.
- [ ] **Step 5: Full verification:** `cd backend && npm test && npm run typecheck`; `cd frontend && npx vitest run && npm run build` → all PASS. Then run the app (`/run` patterns or `infra/local/start.sh`) and, logged in as `admin@gmail.com`, lock `khach@gmail.com`, confirm that account's open session is logged out, unlock it; hide and unhide one homestay and one review. Report anything not checked.
- [ ] **Step 6: Commit** `feat(fe): admin reviews page`.

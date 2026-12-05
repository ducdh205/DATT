# Homestay detail page — Go2Joy-style layout Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Rebuild `/homestays/:id` as one long page (gallery + lightbox, header, sticky section nav, rooms, reviews, amenities, intro, check-in/out, rules, ask box, similar homestays) while keeping the sticky booking panel on the right.

**Architecture:** Two new public backend endpoints (`GET /homestays/:id/reviews`, `GET /homestays/:id/similar`) in the layered backend; the frontend page is split into focused components under `frontend/src/components/detail/`, composed by `HomestayDetailPage.tsx`, which keeps owning room selection and dates for `BookingPanel`.

**Tech Stack:** Express + Prisma 6 (MySQL) + zod + jest/supertest; React 19 + React Query 5 + Tailwind 4 + lucide-react + Vitest/Testing Library.

**Spec:** `docs/superpowers/specs/2026-12-05-homestay-detail-go2joy-layout-design.md`

## Global Constraints

- Every command (npm, jest, vitest, git) runs in WSL: `wsl -d Ubuntu --cd /mnt/e/DATT -- bash -lc "..."`. Windows git has no identity.
- Keep HST identity: "Biển sâu" Tailwind tokens (`navy-*`, `ocean-500`, `mist-*`, `ink`, `muted`, `faint`, `line`), `font-display` for section titles, components from `components/ui.tsx`. No orange, no Go2Joy wording/logo.
- All visible copy in Vietnamese. Numbers via `formatVnd` / `formatRating` (comma decimal: `4,9`).
- No new npm dependency.
- Respect `prefers-reduced-motion` (no smooth scroll when set).
- Backend files go in the layered folders (validators/ routes/ controllers/ services/ utils/); every new route documented in `src/openapi.ts` (the openapi test fails otherwise).
- Public review payloads never include guest email or id; `guestName` uses the short form "H. P. Thảo".
- Not in scope: hourly prices, flash sale, "còn N phòng", favourite button, sub-scores, host chat, embedded map, booking-flow changes.

## Review Focus

1. Unpublished homestay → both new endpoints 404 for anonymous visitors, 200 for the owner (same rule as `getHomestay`) — Tasks 1, 2.
2. One-word or extra-spaced guest names ("An", "  Lê   Văn  Tám ") → "An", "L. V. Tám" — Task 1.
3. Homestay whose rooms have no photos → gallery placeholder, no count badge, no lightbox crash; similar card with `coverImage: null` → `SafeImage` placeholder — Tasks 4, 7.
4. Closing the lightbox (✕, Esc, backdrop) returns focus and page scroll; ← at first photo wraps to last — Task 3.
5. Zero reviews → section still shows the empty message and no "Hiển thị thêm"; last page → button disappears — Task 6.

---

## File Structure

Backend
- Create `backend/src/utils/short-name.ts` — `shortName(full)`.
- Modify `backend/src/services/review.service.ts` — `listHomestayReviews`.
- Modify `backend/src/services/homestay.service.ts` — `similarHomestays`; export a `findVisibleHomestay(id, user)` guard reused by both.
- Modify `backend/src/validators/review.validator.ts` — `listReviewsQuery`.
- Modify `backend/src/controllers/homestay.controller.ts`, `backend/src/routes/homestay.routes.ts`, `backend/src/openapi.ts`.
- Test: `backend/tests/homestay-reviews.test.ts`, `backend/tests/homestay-similar.test.ts`, `backend/tests/short-name.test.ts`.

Frontend
- Modify `frontend/src/lib/types.ts` — `HomestayReview`, `ReviewsPage`, `SimilarHomestay`.
- Modify `frontend/src/lib/gallery.ts` — no default cap.
- Modify `frontend/src/lib/format.ts` — `ratingLabel`.
- Create `frontend/src/components/Lightbox.tsx`.
- Modify `frontend/src/components/Gallery.tsx`.
- Create `frontend/src/components/detail/SectionNav.tsx`, `ReviewsSection.tsx`, `AmenityGrid.tsx`, `SimilarHomestays.tsx`.
- Modify `frontend/src/pages/HomestayDetailPage.tsx` (+ its test).
- Modify `frontend/src/test/setup.ts` — jsdom shims for `HTMLDialogElement.showModal/close`, `IntersectionObserver`, `Element.scrollIntoView`.

---

### Task 1: Backend — `GET /homestays/:id/reviews`

**Files:**
- Create: `backend/src/utils/short-name.ts`, `backend/tests/short-name.test.ts`, `backend/tests/homestay-reviews.test.ts`
- Modify: `backend/src/services/review.service.ts`, `backend/src/services/homestay.service.ts:37-41`, `backend/src/validators/review.validator.ts`, `backend/src/controllers/homestay.controller.ts`, `backend/src/routes/homestay.routes.ts`, `backend/src/openapi.ts:49`

**Interfaces:**
- Produces: `shortName(full: string): string`; `findVisibleHomestay(id: number, user?: AuthUser): Promise<Homestay>` (404 'Không tìm thấy homestay' unless published or `canManage`); `listHomestayReviews(homestayId: number, q: { page: number; limit: number }): Promise<{ data: ReviewItem[]; meta: { page; limit; total; distribution: Record<'1'|'2'|'3'|'4'|'5', number> } }>` (distribution sits in `meta` because the frontend `apiFetch` keeps only `data` and `meta`) where `ReviewItem = { id: number; rating: number; comment: string; createdAt: Date; roomName: string; guestName: string }`.
- HTTP: `GET /api/v1/homestays/:id/reviews?page=&limit=` (`optionalAuth`, `limit` default **6**, max 50), body is exactly the service result (not wrapped in another `data`).

- [ ] **Step 1: Write failing tests**

`short-name.test.ts`:
```ts
expect(shortName('Hoàng Phương Thảo')).toBe('H. P. Thảo');
expect(shortName('An')).toBe('An');
expect(shortName('  Lê   Văn  Tám ')).toBe('L. V. Tám');
expect(shortName('')).toBe('Khách');
```

`homestay-reviews.test.ts` (use `makeUser/makeHomestay/makeRoom/makeBooking({status:'completed'})/makeReview` from `tests/helpers.ts`; guest created with `makeUser('guest', { name: 'Hoàng Phương Thảo' })`):
- `returns newest first with room name and short guest name, no email` — 2 reviews on two rooms; `r.body.data[0]` is the later one; `toMatchObject({ rating, comment, roomName: room.name, guestName: 'H. P. Thảo' })`; `JSON.stringify(r.body)` does not contain the guest's email.
- `paginates 6 per page by default` — 7 reviews → page 1 has 6, `meta` = `{ page: 1, limit: 6, total: 7 }`; `?page=2` has 1.
- `distribution counts every review of the homestay, not just the page` — ratings [5,5,4,1,5,5,3] → `meta.distribution` = `{ '5': 4, '4': 1, '3': 1, '2': 0, '1': 1 }`.
- `homestay without reviews → empty data and all-zero distribution`.
- `excludes reviews of other homestays`.
- `unpublished homestay → 404 for anonymous, 200 for its host` (`makeHomestay(host.id, { status: 'hidden' })`, owner token header).

- [ ] **Step 2: Run, expect FAIL** — `npx jest tests/short-name.test.ts tests/homestay-reviews.test.ts` → module not found / 404.

- [ ] **Step 3: Implement**
- `shortName`: split on whitespace, drop empties; empty → `'Khách'`; last word whole, earlier words → first letter uppercased + `.`, joined by spaces.
- Extract `findVisibleHomestay` from `getHomestay` (keep `getHomestay` behaviour, it may call it then re-query with include, or include via a param — implementer's choice).
- `listHomestayReviews`: Prisma `review.findMany({ where: { booking: { room: { homestayId } } }, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], include: { booking: { select: { room: { select: { name: true } }, guest: { select: { name: true } } } } }, ...pageArgs(q) })`, `review.count` with the same where, and `review.groupBy({ by: ['rating'], where, _count: true })` folded into the 5-key object.
- `listReviewsQuery = z.object(paginationShape-with-limit-default-6)`.
- Controller `reviews` handler: `findVisibleHomestay(id, req.user)` then `res.json(await listHomestayReviews(id, req.query))`.
- Route: `r.get('/:id/reviews', optionalAuth, validate({ params: idParams, query: listReviewsQuery }), c.reviews)`.
- openapi: `{ method: 'get', path: \`${V1}/homestays/{id}/reviews\`, tag: 'reviews', summary: 'Đánh giá của một homestay (mới nhất trước, tên khách rút gọn) kèm phân bố số sao', auth: 'optional', params: idParams, query: listReviewsQuery }`.

- [ ] **Step 4: Run, expect PASS** — the two new files plus `tests/openapi.test.ts tests/homestays.test.ts tests/reviews.test.ts`.

- [ ] **Step 5: Commit** — `feat(be): public homestay reviews with star distribution`

---

### Task 2: Backend — `GET /homestays/:id/similar`

**Files:**
- Create: `backend/tests/homestay-similar.test.ts`
- Modify: `backend/src/services/homestay.service.ts`, `backend/src/controllers/homestay.controller.ts`, `backend/src/routes/homestay.routes.ts`, `backend/src/openapi.ts`

**Interfaces:**
- Consumes: `findVisibleHomestay` (Task 1).
- Produces: `similarHomestays(id: number, user?: AuthUser): Promise<SimilarHomestay[]>`, `SimilarHomestay = { id; name; province; district: string | null; coverImage: string | null; minPrice: number; rating: number | null; reviewCount: number }`. HTTP: `GET /api/v1/homestays/:id/similar` (`optionalAuth`) → `{ data: SimilarHomestay[] }`.

- [ ] **Step 1: Write failing tests** (`homestay-similar.test.ts`, all homestays in 'Đà Lạt' unless stated)
- `lists published homestays of the same province, excluding itself` — base + A (same province) + B (`province: 'Huế'`) + C (`status: 'hidden'`) → ids `[A]`.
- `skips homestays without an active room` — D with only `makeRoom(D, { status: 'inactive' })` → not listed.
- `minPrice is the cheapest active room; cover is that room's first photo` — rooms 700k (photos x) and 400k (photos `['p2','p1']` via `addImages`, so sortOrder 0 = 'p2'), plus inactive 100k → `minPrice: 400000, coverImage: 'p2'`.
- `rating is homestay-wide; rated first, then by id` — E rated 5 on one room, F unrated, G rated 4 → order `[E, G, F]`, E `{ rating: 5, reviewCount: 1 }`, F `{ rating: null, reviewCount: 0 }`.
- `returns at most 8` — 10 candidates → length 8.
- `unknown or hidden base homestay → 404 for anonymous`.

- [ ] **Step 2: Run, expect FAIL**

- [ ] **Step 3: Implement** — one `findMany` for candidates (published, same province, `id ≠`, `rooms: { some: { status: 'active' } }`) including active rooms ordered by `pricePerNight asc` with their first image; ratings in one raw query grouped by `homestay_id` (same SQL shape as `homestayRating`, `WHERE m.homestay_id IN (...)`, `round1`); sort in JS (`rating desc nulls last`, then `id asc`), slice 8. Route `r.get('/:id/similar', optionalAuth, validate({ params: idParams }), c.similar)`; openapi entry tag 'homestays', summary 'Homestay cùng tỉnh để gợi ý (giá thấp nhất, ảnh bìa, điểm), tối đa 8', auth 'optional'.

- [ ] **Step 4: Run, expect PASS** — new test + `tests/openapi.test.ts`; then the whole backend suite `npm test` (expect all green, previously 126).

- [ ] **Step 5: Commit** — `feat(be): similar homestays in the same province`

---

### Task 3: Frontend — `Lightbox`

**Files:**
- Create: `frontend/src/components/Lightbox.tsx`, `frontend/src/components/Lightbox.test.tsx`
- Modify: `frontend/src/test/setup.ts`

**Interfaces:**
- Produces: `export default function Lightbox(props: { images: string[]; name: string; index: number | null; onClose: () => void }): JSX.Element` — open while `index !== null`, starting at `index`.

- [ ] **Step 1: jsdom shims in `test/setup.ts`** — if missing: `HTMLDialogElement.prototype.showModal` sets `open = true`, `close` sets `open = false` and dispatches `close`; `window.IntersectionObserver` = no-op class (`observe/unobserve/disconnect`); `Element.prototype.scrollIntoView = () => {}`.

- [ ] **Step 2: Write failing tests** (`Lightbox.test.tsx`, images `['a','b','c']`, name `'Mây'`)
- `opens at the given photo and shows "2 / 3"` — `index={1}` → `getByRole('dialog')` shows img with `src` 'b', text `2 / 3`.
- `next/prev buttons and arrow keys move, wrapping at both ends` — buttons named `Ảnh sau` / `Ảnh trước`; ← at index 0 → `3 / 3`; → at last → `1 / 3`.
- `clicking a thumbnail jumps to it; the current one has aria-current="true"` — thumbnails are buttons named `Xem ảnh 3`.
- `✕ calls onClose` — button `Đóng`. `Esc` (keydown on dialog → `cancel`) calls onClose. Clicking the dialog element itself (backdrop) calls onClose; clicking the image does not.
- `locks body scroll while open and restores it on close` — `document.body.style.overflow` is `'hidden'` while open, previous value after rerender with `index={null}`.

- [ ] **Step 3: Run, expect FAIL** — `npx vitest run src/components/Lightbox.test.tsx`.

- [ ] **Step 4: Implement** — native `<dialog>` (`showModal()` in an effect when `index` becomes non-null, `close()` when null), `onCancel` → prevent default + `onClose`; layout per spec (big `object-contain` image on `bg-navy-950/…` backdrop, ‹ › round white buttons, ✕ top-right, horizontal thumbnail strip with `ring-2 ring-ocean-500` on current, current thumb `scrollIntoView({ inline: 'center', block: 'nearest' })`), counter in an `aria-live="polite"` element. Keep internal `current` state reset from `index` when it opens.

- [ ] **Step 5: Run, expect PASS** · **Step 6: Commit** — `feat(fe): photo lightbox on a native dialog`

---

### Task 4: Frontend — Gallery with photo count and lightbox

**Files:**
- Modify: `frontend/src/lib/gallery.ts`, `frontend/src/lib/gallery.test.ts`, `frontend/src/components/Gallery.tsx`
- Create: `frontend/src/components/Gallery.test.tsx`

**Interfaces:**
- Consumes: `Lightbox` (Task 3).
- Produces: `galleryImages(rooms: Room[], max = Infinity): string[]`; `Gallery({ images, name })` unchanged props, now draws ≤5 tiles as buttons and owns its `Lightbox`.

- [ ] **Step 1: Failing tests**
- `gallery.test.ts`: new case `has no cap by default` — 3 rooms × 3 photos → length 9. Existing `stops at max` stays.
- `Gallery.test.tsx`: 7 images → 5 buttons named `Xem ảnh 1`…`Xem ảnh 5`; the 5th shows badge text `7` (with an image icon, `aria-label="7 ảnh"`); clicking `Xem ảnh 3` opens the dialog at `3 / 7`. 4 images → no badge. 0 images → placeholder, no button.

- [ ] **Step 2: Run, expect FAIL** · **Step 3: Implement** (badge only when `images.length > 5`; on phones the first tile carries the badge instead — both rendered with responsive `hidden`/`sm:` classes is fine) · **Step 4: PASS** · **Step 5: Commit** — `feat(fe): gallery tiles open the lightbox, photo count badge`

---

### Task 5: Frontend — `SectionNav`

**Files:**
- Create: `frontend/src/components/detail/SectionNav.tsx`, `frontend/src/components/detail/SectionNav.test.tsx`

**Interfaces:**
- Produces: `export type NavSection = { id: string; label: string }`; `export default function SectionNav(props: { sections: NavSection[]; onAsk: () => void }): JSX.Element`.

- [ ] **Step 1: Failing tests**
- renders `<nav aria-label="Mục trên trang">` with one link per section, `href="#<id>"`, and a button `Hỏi về chỗ này` that calls `onAsk`.
- the first link has `aria-current="true"` initially; after the captured `IntersectionObserver` callback reports section 3 intersecting, link 3 has it (test replaces `window.IntersectionObserver` with a class that stores its callback).

- [ ] **Step 2: FAIL** · **Step 3: Implement** — `sticky` with `top-[var(--header-h,64px)]` and `z-20 bg-white/95 backdrop-blur border-b border-line`; links horizontally scrollable on phones; active underline `border-b-2 border-ocean-500 text-navy-900`; observer `rootMargin: '-40% 0px -55% 0px'`; clicking a link scrolls with `behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth'`. Sections get `scroll-mt-32` in the page (Task 8). Measure the real header height once (`document.querySelector('header')?.offsetHeight`) into `--header-h` on the nav, or hardcode if equal — builder's choice. · **Step 4: PASS** · **Step 5: Commit** — `feat(fe): sticky section nav with scroll spy`

---

### Task 6: Frontend — `ReviewsSection`

**Files:**
- Modify: `frontend/src/lib/types.ts`, `frontend/src/lib/format.ts`, `frontend/src/lib/format.test.ts`
- Create: `frontend/src/components/detail/ReviewsSection.tsx`, `frontend/src/components/detail/ReviewsSection.test.tsx`

**Interfaces:**
- Consumes: HTTP from Task 1.
- Produces: types `HomestayReview = { id: number; rating: number; comment: string; createdAt: string; roomName: string; guestName: string }`, `ReviewsMeta = { page: number; limit: number; total: number; distribution: Record<'1'|'2'|'3'|'4'|'5', number> }`; `ratingLabel(r: number): string`; `export default function ReviewsSection(props: { homestayId: number; rating: number | null; reviewCount: number }): JSX.Element`.

- [ ] **Step 1: Failing tests**
- `format.test.ts`: `ratingLabel(4.5)` 'Tuyệt vời', `4.49` 'Rất tốt', `4` 'Rất tốt', `3.5` 'Tốt', `3.4` 'Khá'.
- `ReviewsSection.test.tsx` (mock `GET /api/homestays/3/reviews` with a handler returning `json(200, { data, meta })`, since a plain `mockApi` value would be wrapped whole in `data`):
  - shows `4,9`, `Tuyệt vời`, `12 đánh giá từ khách đã ở`, five rows `5 sao`…`1 sao` with counts, and 6 cards with guest name, room name, date (`formatDate`), comment.
  - `Hiển thị thêm` fetches `page=2` and appends; hidden when loaded count = `meta.total`.
  - `reviewCount 0` → text `Chưa có đánh giá — hãy là người đầu tiên sau khi ở.`, no fetch of reviews, no button.

- [ ] **Step 2: FAIL** · **Step 3: Implement** — `useInfiniteQuery` keyed `['homestay-reviews', id]`, `getNextPageParam` from `meta`; `apiFetch<HomestayReview[]>(…, { auth: false })`, casting `meta` to `ReviewsMeta`. Score tile `bg-mist-100 rounded-2xl` with `text-5xl font-bold text-navy-900`; bars `bg-ocean-500` on `bg-mist-100`, width = count/total; cards in `grid sm:grid-cols-2 lg:grid-cols-3`, comment `line-clamp-4`, stars as lucide `Star` filled `ocean-500`. · **Step 4: PASS** · **Step 5: Commit** — `feat(fe): reviews section with score, star bars and paged cards`

---

### Task 7: Frontend — `AmenityGrid` and `SimilarHomestays`

**Files:**
- Modify: `frontend/src/lib/types.ts`
- Create: `frontend/src/components/detail/AmenityGrid.tsx`, `frontend/src/components/detail/SimilarHomestays.tsx`, `frontend/src/components/detail/detail.test.tsx`

**Interfaces:**
- Consumes: HTTP from Task 2.
- Produces: type `SimilarHomestay` (same fields as Task 2); `AmenityGrid(props: { codes: AmenityCode[] }): JSX.Element | null` (null when empty); `SimilarHomestays(props: { homestayId: number }): JSX.Element | null`.

- [ ] **Step 1: Failing tests** (`detail.test.tsx`)
- AmenityGrid with 14 codes → 12 `listitem`s in `list` named `Tiện ích`, button `Hiển thị thêm` → 14, then button reads `Thu gọn`. With 5 codes → no button.
- SimilarHomestays with mocked `GET /api/homestays/3/similar` returning 2 items → heading `Mọi người cũng xem`, each card is a link to `/homestays/<id>` showing name, `4,8 (24)` or `Mới`, district/province, `Chỉ từ 450.000 ₫` (whatever `formatVnd` yields) and `/ đêm`. Empty list → renders nothing (no heading).

- [ ] **Step 2: FAIL** · **Step 3: Implement** — grid `grid-cols-2 sm:grid-cols-3 lg:grid-cols-4` with `AMENITY_ICONS`/`AMENITY_LABELS`; similar row `flex snap-x overflow-x-auto` cards `w-64 shrink-0` on phones, `lg:grid lg:grid-cols-4` on desktop (max 8 → two rows is acceptable, or horizontal scroll with a › button — builder's choice), cover via `SafeImage aspect-[4/3] rounded-2xl`. · **Step 4: PASS** · **Step 5: Commit** — `feat(fe): amenity grid and similar homestays`

---

### Task 8: Frontend — compose `HomestayDetailPage`

**Files:**
- Modify: `frontend/src/pages/HomestayDetailPage.tsx`, `frontend/src/pages/HomestayDetailPage.test.tsx`

**Interfaces:**
- Consumes: `Gallery`, `Lightbox`, `SectionNav`, `ReviewsSection`, `AmenityGrid`, `SimilarHomestays`, `useDuc().ask`.

Page order (spec "Bố cục trang"): Gallery (full width) → header (h1, address line + `Xem bản đồ` link, rating on the right) → `SectionNav` (full width) → grid `lg:grid-cols-3`: left `lg:col-span-2` sections with ids `rooms` "Phòng", `reviews` "Đánh giá", `amenities` "Tiện ích", `intro` "Giới thiệu", `checkin` "Nhận–trả phòng", `rules` "Chính sách" (each `scroll-mt-32`, `AmenityGrid` section omitted from nav when no codes), then the ask box; right: the existing sticky `BookingPanel` card unchanged → `SimilarHomestays` full width below the grid. Remove: key-amenities row, `<details>` rules block, "Vị trí" section.

Ask text for both buttons: `` `Cho mình hỏi về homestay ${h.name}` ``. Map link: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(fullAddress)}`, `target="_blank" rel="noreferrer"`.

`RoomOption`: the photo becomes a button `Xem ảnh phòng <name>` opening a `Lightbox` with that room's sorted image urls (only when it has ≥1 image); badge with the count when > 1. Everything else in `RoomOption` unchanged.

- [ ] **Step 1: Update tests** — keep tests 1 and 3 as they are. Replace test 2 with:
  - `shows the address with a map link and the sections in order` — text `1 Hồ Tuyền Lâm, Phường 3, Đà Lạt`; link `Xem bản đồ` href contains `query=1%20H%E1%BB%93`; nav links text equals `['Phòng','Đánh giá','Tiện ích','Giới thiệu','Nhận–trả phòng','Chính sách']`; `Nhận phòng từ 14:00` and `Không hút thuốc trong phòng` visible without clicking (no `details`).
  - `the ask buttons open Đức with a question about this homestay` — click `Hỏi về chỗ này` → `POST /ai/chat` is called with a body containing `Mây Homestay` (or the chat drawer's input/message shows it; use whichever the existing `ChatWidget` tests use).
  - `a room photo opens the lightbox with that room's photos` — give room 7 images `['r7a','r7b']`; click `Xem ảnh phòng Phòng 7` → dialog shows `1 / 2`.
  - `renderDetail` mocks additionally `GET /api/homestays/3/reviews` (empty page, `reviewCount` 32 → use a handler with 1 review) and `GET /api/homestays/3/similar` (`[]`).

- [ ] **Step 2: FAIL** · **Step 3: Implement** · **Step 4: PASS** — `npx vitest run src/pages/HomestayDetailPage.test.tsx`

- [ ] **Step 5: Full checks** — in `frontend/`: `npm test` (all green, previously 68 + new), `npm run lint`, `npm run build` (tsc). In `backend/`: `npm test`.

- [ ] **Step 6: Browser pass** — with the native stack running (`bash infra/local/start.sh`, backend + `npm run dev`), open a seeded homestay at 1280px and 390px: nav sticks under the header and highlights while scrolling, lightbox keyboard/✕/backdrop work, booking panel still keeps dates when switching rooms, similar cards link correctly. Fix anything found, re-run Step 5.

- [ ] **Step 7: Commit** — `feat(fe): homestay detail page in long-page layout with section nav`

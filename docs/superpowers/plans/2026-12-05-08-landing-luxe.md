# Landing "sang" + HST Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Restyle the landing page to the approved magazine-style mockup and rename the brand to HST.

**Architecture:** Frontend only. Two small shared pieces (`Eyebrow`, `WaveDivider`) plus a few CSS utilities in `index.css`; each landing section is restyled in place; two new sections (`TrustStrip`, `QuoteBand`); `Layout` gets the brand rename, a transparent-over-hero header on `/` only, and a richer footer.

**Tech Stack:** React 19, Tailwind v4 (`@theme` tokens in `src/index.css`), lucide-react, Vitest + Testing Library. Run everything in WSL at `/mnt/e/DATT/frontend`.

**Spec:** `docs/superpowers/specs/2026-12-05-landing-luxe-design.md` · mockup `docs/superpowers/specs/2026-12-05-landing-luxe-mockup.html` (open it; it is the visual source of truth for spacing and sizes).

## Global Constraints

- Palette only from existing `@theme` tokens (navy-900, navy-700, ocean-500, mist-300, mist-100, silver-200, line, canvas, ink, muted, faint). No brown/orange/green.
- Font: Be Vietnam Pro only; add weight 300 (`@fontsource/be-vietnam-pro/300.css`) for the quote band. No new npm packages.
- Every new animation/transition is off under `prefers-reduced-motion` (existing global rule covers CSS; JS scroll logic must not animate).
- Brand text is exactly `HST`; `<title>` is `HST — đặt phòng với trợ lý AI`.
- Existing heading names stay (tests rely on them): `Bạn muốn đi đâu?`, `Gặp Đức, hướng dẫn viên AI`, `Đặt phòng trong 3 bước`, `Được yêu thích`, `Hành trình tiếp theo của bạn`; form `Tìm homestay`; group `Điểm đến`.
- Commits run in WSL; multi-line messages via `-F` file; end with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Review Focus

- Header over hero on `/`: white text must stay readable on the photo, and turn solid once scrolled; on every other route header is unchanged (sticky, white). Test in Task 2.
- Navigating from `/` to another page after scrolling: header must be solid there regardless of scroll state. Test in Task 2.
- Mobile width (≤640px): mosaic must not leave holes; glass search bar stacks vertically and stays usable. Checked in Task 6 browser pass.
- Hero error message (`role="alert"`) must stay readable on the photo after the glass restyle. Existing HeroSearch tests + Task 6 visual check.
- Footer "Hỗ trợ" links only to existing routes / opening Đức — no dead links. Test in Task 2.

---

### Task 1: Shared decoration pieces

**Files:**
- Create: `frontend/src/components/landing/Eyebrow.tsx`, `frontend/src/components/landing/WaveDivider.tsx`
- Modify: `frontend/src/index.css` (utilities), `frontend/src/main.tsx` (font 300)
- Test: `frontend/src/components/landing/Eyebrow.test.tsx`

**Interfaces:**
- Produces: `Eyebrow({ children, light?: boolean, align?: 'center' | 'left' }): JSX` — `<p>` with uppercase text, `tracking-[0.3em]`, 12px semibold; colour `text-ocean-500` (light: `text-mist-300`); 36px × 1px rule before (and after when `align='center'`, the default) in `bg-silver-200` (light: `bg-white/50`); rules are `aria-hidden` spans.
- Produces: `WaveDivider(): JSX` — `aria-hidden` SVG, full width, 28px tall, single thin wave path stroke `#c9d3e0` width 1.2 (copy path from mockup `.wave`).
- Produces CSS classes in `index.css`: `.frame-inset` (pseudo-element `inset: 10px` 1px border `rgb(255 255 255 / .35)`, pointer-events none — for photo tiles), `.wave-pattern` (the mockup `.pattern` background at opacity .08), `.parallax` (`background-attachment: fixed` only `@media (min-width: 1024px)`).

- [ ] **Step 1: Write failing test** `Eyebrow.test.tsx`: renders `<Eyebrow>Điểm đến</Eyebrow>`; `expect(screen.getByText('Điểm đến')).toBeInTheDocument()`; container has 2 `[aria-hidden]` rules; with `align="left"` has 1.
- [ ] **Step 2: Run** `npx vitest run src/components/landing/Eyebrow.test.tsx` → FAIL (module missing).
- [ ] **Step 3: Implement** both components, the CSS utilities, and add `import '@fontsource/be-vietnam-pro/300.css'` in `main.tsx`.
- [ ] **Step 4: Run** the test → PASS.
- [ ] **Step 5: Commit** `feat(fe): eyebrow label, wave divider and decoration utilities`.

### Task 2: Layout — HST, header over hero, footer

**Files:**
- Modify: `frontend/src/components/Layout.tsx`, `frontend/index.html` (title)
- Create: `frontend/src/lib/useScrolledPast.ts`
- Test: `frontend/src/components/Layout.test.tsx` (create)

**Interfaces:**
- Produces: `useScrolledPast(px: number, enabled: boolean): boolean` — true when `window.scrollY > px`; listens to `scroll` (passive) only while `enabled`; returns true when not enabled.
- `Logo({ light })` renders `HS` + `<span>T</span>` (T in `text-ocean-500`, light: `text-mist-300`), weight 800.
- Header: on `/` it is `fixed inset-x-0 top-0`; `overlay = !useScrolledPast(window.innerHeight * 0.6, isLanding)`. Overlay state: `bg-transparent border-white/20`, logo light, nav links and auth buttons white. Solid state = today's classes. Expose `data-overlay="true|false"` on `<header>` for tests. Other routes: unchanged sticky header.
- Hero must leave room for the fixed header (Task 3 adds top padding).
- Footer: background `#071d40` (add token `--color-navy-950: #071d40`), three columns: brand+blurb / `Điểm đến` (existing province links) / `Hỗ trợ` with links `Tìm phòng` → `SEARCH_PATH`, `Đơn của tôi` → `/bookings`, and a button `Hỏi Đức` that calls `useDuc().setOpen(true)` (footer must render inside `DucProvider` — it already does). Column titles uppercase `tracking-[0.24em]` white 11px. Bottom row centred, top border `white/10`: `Ảnh minh họa: Unsplash · © {YEAR} HST`.
- NavLink aria-label `Trang chủ HST`.

- [ ] **Step 1: Write failing tests** in `Layout.test.tsx` (render `<AppRoutes />` via `renderWithProviders`, mock `GET /api/rooms/search` → `[]`):
  - `/`: `getByRole('link', { name: 'Trang chủ HST' })` exists; `<header>` has `data-overlay="true"`; after `window.scrollY = 2000; fireEvent.scroll(window)` it is `"false"`.
  - `/tim-phong`: header `data-overlay="false"` with `scrollY = 0`.
  - Footer: `getByText(/© \d{4} HST/)`; links `Tìm phòng` (in footer, use `within(screen.getByRole('contentinfo'))`) href `/tim-phong`, `Đơn của tôi` href `/bookings`; clicking `Hỏi Đức` opens `dialog` named `Trợ lý Đức`.
  - Reset `window.scrollY = 0` in `afterEach`.
- [ ] **Step 2: Run** `npx vitest run src/components/Layout.test.tsx` → FAIL.
- [ ] **Step 3: Implement** hook, Layout changes, token, title in `index.html`.
- [ ] **Step 4: Run** `npx vitest run` → all PASS (ChatWidget/App tests also render Layout).
- [ ] **Step 5: Commit** `feat(fe): rename brand to HST; header over hero on landing; richer footer`.

### Task 3: Hero + trust strip

**Files:**
- Modify: `frontend/src/components/landing/HeroSearch.tsx`, `frontend/src/pages/HomePage.tsx`
- Create: `frontend/src/components/landing/TrustStrip.tsx`
- Test: `frontend/src/components/landing/HeroSearch.test.tsx`, `frontend/src/pages/HomePage.test.tsx`

**Interfaces:**
- Consumes: `Eyebrow` (Task 1).
- Hero (match mockup): section `min-h-[92vh]`, top padding ≥ 96px for the fixed header; `aria-hidden` inner frame `absolute inset-x-6 bottom-6 top-24 border border-white/30`; `<Eyebrow light align="left">Homestay chọn lọc · Việt Nam</Eyebrow>` above h1 (h1 text unchanged); subtitle `Tám điểm đến, từ cao nguyên đá Hà Giang đến đảo ngọc Phú Quốc.`; form becomes glass: `bg-white/15 backdrop-blur-md border border-white/35 rounded-2xl`, slot labels `text-mist-300 tracking-[0.2em]`, inputs white text (`[color-scheme:dark]` on date inputs; select options keep dark text), dividers `white/25`; submit button `bg-white text-navy-900` label `Tìm phòng`. Error `<p role="alert">` gets `rounded-lg bg-navy-900/70 px-3 py-1.5 inline-block`. `aria-hidden` "Cuộn xuống" hint bottom-centre, uppercase `tracking-[0.3em]` 11px.
- `TrustStrip()`: white band, 4 equal cells with `border-line` dividers (2×2 on mobile); values/labels exactly: `8`/`điểm đến`, `100%`/`chủ nhà xác thực`, `0đ`/`phí đặt phòng`, `24/7`/`trợ lý Đức`. Rendered as `<dl>` (value `dd` 26px extra-bold navy, label `dt` uppercase faint).
- HomePage order: HeroSearch, TrustStrip, Destinations, WaveDivider, MeetDuc, QuoteBand, Steps, Featured, FinalCta (QuoteBand/WaveDivider placement wired here; QuoteBand created in Task 4 — add it to HomePage in Task 4).

- [ ] **Step 1: Write failing test** in `HomePage.test.tsx`: `it('shows the trust strip under the hero')` — `getByText('chủ nhà xác thực')` and `getByText('100%')` present.
- [ ] **Step 2: Run** `npx vitest run src/pages/HomePage.test.tsx` → FAIL.
- [ ] **Step 3: Implement** TrustStrip and hero restyle; wire TrustStrip + WaveDivider into HomePage.
- [ ] **Step 4: Run** `npx vitest run src/pages/HomePage.test.tsx src/components/landing/HeroSearch.test.tsx` → PASS (button still matches `/Tìm/`).
- [ ] **Step 5: Commit** `feat(fe): glass hero search with frame and trust strip`.

### Task 4: Destinations mosaic, Meet Đức, quote band

**Files:**
- Modify: `frontend/src/components/landing/Destinations.tsx`, `frontend/src/components/landing/MeetDuc.tsx`, `frontend/src/pages/HomePage.tsx`
- Create: `frontend/src/components/landing/QuoteBand.tsx`
- Test: `frontend/src/pages/HomePage.test.tsx`

**Interfaces:**
- Consumes: `Eyebrow`, `.frame-inset`, `.parallax` (Task 1).
- Destinations: centred head — `<Eyebrow>Điểm đến</Eyebrow>`, h2 unchanged, sub `Tám vùng đất, mỗi nơi một nhịp sống riêng.`. Grid `grid-cols-2 sm:grid-cols-4 auto-rows-[180px] sm:auto-rows-[220px] grid-flow-dense gap-3 sm:gap-4`. Spans: `Đà Lạt` → `col-span-2 row-span-2`, `Phú Quốc` → `col-span-2`; others 1×1 (8 tiles fill 12 cells, no holes). Tile `rounded` (4px), image fills (`h-full`), `.frame-inset` over the image, name bigger on the big tile (text-3xl vs text-xl). Keep `role="group" aria-label="Điểm đến"` and links.
- MeetDuc: two columns `sm:grid-cols-[1fr_1.2fr]`; left = photo (`DESTINATIONS` Hội An image via `SafeImage`, h-[360px]) with `aria-hidden` offset frame behind (`border-mist-300`, translated −16px/+16px) and `DucAvatar size={96}` in a white circle pinned bottom-right; right = `<Eyebrow align="left">Trợ lý riêng</Eyebrow>`, h2/text/sample buttons unchanged.
- `QuoteBand()`: full-width `h-[420px]` section, bg image = Đà Lạt from `DESTINATIONS` with `.parallax`, overlay `bg-navy-900/55`; `<blockquote>` text exactly `Một căn nhà ấm, một chủ nhà hiếu khách, và cả một vùng đất để khám phá.` `font-light text-2xl sm:text-4xl`, caption `HST` in eyebrow style (light). Add after MeetDuc in HomePage.

- [ ] **Step 1: Write failing test** in `HomePage.test.tsx`: `getByText('Một căn nhà ấm, một chủ nhà hiếu khách, và cả một vùng đất để khám phá.')` inside a `blockquote`; and the `Điểm đến` group still has 8 links.
- [ ] **Step 2: Run** → FAIL on the quote.
- [ ] **Step 3: Implement** the three components.
- [ ] **Step 4: Run** `npx vitest run src/pages/HomePage.test.tsx` → PASS.
- [ ] **Step 5: Commit** `feat(fe): destination mosaic, framed Meet Đức and quote band`.

### Task 5: Steps, Featured, final CTA

**Files:**
- Modify: `frontend/src/components/landing/Steps.tsx`, `Featured.tsx`, `FinalCta.tsx`
- Test: `frontend/src/pages/HomePage.test.tsx`

**Interfaces:**
- Consumes: `Eyebrow`, `.wave-pattern`.
- Steps: centred head `<Eyebrow>Đơn giản</Eyebrow>` + existing h2; `<ol>` becomes 3 columns with `border-t border-line` and vertical `border-line` dividers (no cards); each item has an `aria-hidden` number `01`/`02`/`03` at top-right, `text-8xl font-extrabold text-mist-100`, behind content; icon in 44px circle `border border-ocean-500 text-ocean-500`.
- Featured: section on `bg-white border-t border-line`, full-width; centred head `<Eyebrow>Gợi ý cho bạn</Eyebrow>` + h2 `Được yêu thích` (unchanged); "Xem tất cả" link moves under the grid, centred, uppercase `tracking-[0.2em]`. Still `RoomTile`, still hides when empty/error.
- FinalCta: `relative` navy section with `aria-hidden` `.wave-pattern` layer; `<Eyebrow light>Sẵn sàng?</Eyebrow>`; h2 unchanged; text `Chọn một điểm đến, phần còn lại để Đức lo.`; link `Bắt đầu tìm` becomes outline: `border border-white px-8 py-3.5 text-sm uppercase tracking-[0.2em] text-white hover:bg-white hover:text-navy-900`.

- [ ] **Step 1: Write failing test**: `getByText('Gợi ý cho bạn')` after featured loads, and `getByText('Chọn một điểm đến, phần còn lại để Đức lo.')`.
- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Implement** the three restyles.
- [ ] **Step 4: Run** `npx vitest run` → all PASS.
- [ ] **Step 5: Commit** `feat(fe): editorial steps, featured head and patterned CTA`.

### Task 6: Verify in the browser and build

- [ ] **Step 1:** `npm run lint && npm run build` → no errors.
- [ ] **Step 2:** Run the app (`npm run dev`, backend via `infra/local/start.sh` if featured needs data) and compare `/` against the mockup at 1280px and 390px widths: header overlay→solid on scroll, mosaic without holes, glass bar stacks on mobile, alert readable, reduced-motion OK. Check `/tim-phong` header unchanged.
- [ ] **Step 3:** Fix anything found, re-run `npx vitest run`, commit `fix(fe): landing polish from browser pass` if needed.

# Hero Video Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A short, silent, seamlessly looping film behind the landing hero, opened by a 1.5 s HST logo reveal.

**Architecture:** A Python script renders the film once from the project's Unsplash photos; the files are committed under `frontend/public/media/`. `HeroVideo` owns poster, film and pause button; `IntroCurtain` owns the opening. `HeroSearch` composes both and keeps its form logic.

**Tech Stack:** React 19, Tailwind 4, plain CSS animation; uv + numpy/opencv/onnxruntime + ffmpeg for the film only.

**Spec:** docs/superpowers/specs/2026-12-22-hero-video-design.md

## Global Constraints

- No new frontend dependency. "Biển sâu" palette and Be Vietnam Pro only.
- All motion off under `prefers-reduced-motion`. Film ≤ 5 MB (desktop), ≤ 2 MB (phone).
- Commits run in WSL. Leave the untracked `" "` file alone.

## Review Focus

- Autoplay refused (iOS low-power mode): poster stays, button offers "Chạy video nền".
- Film file missing or broken: poster stays, no dead pause button.
- Browser without `navigator.connection` (Safari, Firefox): film still plays.
- sessionStorage blocked: the intro shows, nothing crashes.
- Leaving `/` during the intro: timer and listeners are removed.

---

### Task 1: The film

**Files:** Create `frontend/scripts/hero-film/make_film.py`, `frontend/public/media/{hero.mp4,hero-mobile.mp4,hero-poster.jpg}`

**Interfaces:** Produces `/media/hero.mp4` (1920x1080), `/media/hero-mobile.mp4` (720x1080, middle crop), `/media/hero-poster.jpg` (frame 0).

- [x] Script: 5 scenes, 3.6 s each, 0.7 s crossfades, time wraps so the last scene fades into the first; frame 0 is Hạ Long alone.
- [x] Render a 540p preview, look at frames of every scene and fade, fix tearing.
- [x] Render final; check size limits, no audio stream, first/last frame continuity. Commit.

### Task 2: HeroVideo

**Files:** Create `frontend/src/components/landing/HeroVideo.tsx`, `HeroVideo.test.tsx`

**Interfaces:** Produces `default function HeroVideo()`: fills its positioned parent, with the pause button bottom left.

- [x] Failing tests: poster always rendered; `<video>` muted, loop, playsInline, `src` by viewport; no video with reduced motion, `saveData`, or `effectiveType` 2g/3g; renders without `navigator.connection`; `error` removes video and button; button toggles "Tạm dừng video nền" / "Chạy video nền" following the `play`/`pause` events; refused autoplay leaves "Chạy video nền".
- [x] Implement, run tests, commit.

### Task 3: IntroCurtain and headline

**Files:** Create `frontend/src/components/landing/IntroCurtain.tsx`, `IntroCurtain.test.tsx`; modify `HeroSearch.tsx`, `index.css`

**Interfaces:** Consumes `HeroVideo()`. Produces `default function IntroCurtain()`; sessionStorage key `hst.intro`.

- [x] Failing tests: shows once, not on a second mount; gone after its time; click, key and scroll each dismiss it; absent with reduced motion; shows when sessionStorage throws; h1 accessible name stays "Ở như người bản địa".
- [x] Implement, run tests, commit.

### Task 4: Verify

- [x] Full frontend tests, lint, build.
- [x] Real browser (Edge): desktop and phone screenshots during the intro, on the film and after the loop; text contrast; pause; reduced motion.

# Main Content Element & LRCLIB Synced Lyrics Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Generalize the `#typing` overlay into a configurable Main Content element supporting `quotes`, `lyrics` (via Wallpaper Engine Media Integration + `lrclib.net`), and `none`.

**Architecture:** Isolate Wallpaper Engine media listeners, LRCLIB fetching/caching, LRC parsing, and playback timeline interpolation inside `services/lyrics-service.js`. Keep `script.js` as the mode coordinator so wallpaper rotation remains independent of `#typing` mode, and keep `#typing` DOM ID and `quotefont` property key for backward compatibility with saved drag positions and user presets.

**Tech Stack:** Vanilla ES6+ JavaScript, CSS, Wallpaper Engine CEF Media Integration API, LRCLIB REST API (`https://lrclib.net/api/get`, `https://lrclib.net/api/search`), Node `vm` test verification, `esbuild` bundler (`build.js`).

**Spec:** [2026-12-22-main-content-lyrics-design.md](file:///d:/Sources/wallpaper-engine-4k-wallpapers/docs/superpowers/specs/2026-12-22-main-content-lyrics-design.md)

## Global Constraints
- Offline-first: never block page `load`; use `fetchJsonWithTimeout` (`AbortController`) and bounded `localStorage` (`we4kw.lyricsCache`).
- Top-level registration: all `window.wallpaperRegisterMedia*` listeners must register once at top level during script load.
- Preserve `project.json` locked keys (`tags: ["Nature"]`, `workshopid`, `workshopurl`, `version`, `type`, `file`, `preview`, `quotefont` key).
- Zero-CPU when idle/paused: stop sync `setInterval` when paused, stopped, or outside `lyrics` mode, and only update DOM when rendered line/state changes.

---

### Task 1: Create `services/lyrics-service.js`
**Files:**
- Create: `services/lyrics-service.js`

**Produces:**
- Top-level registration of `wallpaperRegisterMediaStatusListener`, `wallpaperRegisterMediaPropertiesListener`, `wallpaperRegisterMediaPlaybackListener`, `wallpaperRegisterMediaTimelineListener`.
- Exports (in global/bundle scope): `parseLrc(lrcText)`, `findActiveLyricIndex(lines, currentSec)`, `cleanTrackQuery(artist, title)`, `setLyricsModeActive(active)`, `setLyricsPaused(paused)`, `refreshLyricsDisplay()`.

- [ ] **Step 1:** Implement LRC parser (`parseLrc`), binary search (`findActiveLyricIndex`), query cleaning (`cleanTrackQuery`), LRCLIB `/api/get` + `/api/search` lookup with generation guard and bounded memory + `localStorage` cache (`we4kw.lyricsCache`).
- [ ] **Step 2:** Implement media state tracking, timeline interpolation (`basePositionSec + (performance.now() - baseTimestampMs) / 1000`), 250ms sync interval gated by active mode / playing state / timeline / pause, and safe DOM rendering into `#typing` with `clampElementPosition('typing')`.
- [ ] **Step 3:** Verify LRC parsing, sorting, lookup, query cleaning, timeline interpolation, and fallback states in Node `vm`.

### Task 2: Update `project.json` and `style.css`
**Files:**
- Modify: `project.json:53-146`
- Modify: `style.css:250-266`

- [ ] **Step 1:** Add `maincontentmode` (`order: 125`, `combo`, default `"quotes"`, options `quotes`, `lyrics`, `none`) in `project.json`, rename `quotefont` label to `"Main Content Font Style"`, and add `"condition": "maincontentmode.value != 'none'"`.
- [ ] **Step 2:** Add `.lyrics-header`, `.lyrics-lines`, `.lyrics-line`, `.lyrics-line.prev`, `.lyrics-line.current`, `.lyrics-line.next`, `.lyrics-status`, and `.lyrics-plain` styles to `style.css`.

### Task 3: Wire Mode Coordination in `script.js`, `index.html`, and `build.js`
**Files:**
- Modify: `index.html:19-29`
- Modify: `build.js:6-17`
- Modify: `script.js`

- [ ] **Step 1:** Include `./services/lyrics-service.js` in `index.html` and `build.js`.
- [ ] **Step 2:** Add `mainContentMode = 'quotes'` state in `script.js`, update `generateText()` so `quotes` runs TypeIt while `lyrics`/`none` still rotate wallpapers on schedule, handle `properties.maincontentmode` in `applyUserProperties`, and call `setLyricsPaused(isWallpaperPaused)` in `setPaused`.

### Task 4: Build & End-to-End Verification
**Files:**
- Output: `dist/`

- [ ] **Step 1:** Run `node build.js` and verify `dist/bundle.js`, `dist/style.css`, `dist/project.json`, `dist/index.html`.
- [ ] **Step 2:** Run comprehensive Node `vm` test suite exercising `services/lyrics-service.js`, `script.js` mode switching, `project.json` schema, and `dist/bundle.js` syntax.

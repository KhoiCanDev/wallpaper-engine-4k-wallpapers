# Agent Guidelines — Wallpaper Engine 4K Wallpapers

Instructions for AI coding assistants working on this repository. Distilled from the official Wallpaper Engine Web Wallpaper AI Reference ([docs/wallpaper-engine-ai-reference.md](docs/wallpaper-engine-ai-reference.md) / `https://docs.wallpaperengine.io/web/ai-reference.md`) and tailored to this project's architecture.

---

## 1. Project Structure & Build Workflow

- **Source files (edit these)**:
  - `index.html`, `style.css`, `script.ts`, `project.json`, `preview.jpg`, `STEAM-DESC.md`
  - `tsconfig.json`, `tsconfig.scrapers.json`, `tsconfig.tests.json`, `types/wallpaper-engine.d.ts` — strict TypeScript configs and Wallpaper Engine global ambient declarations
  - `fonts/*.woff2` — locally bundled Latin fonts (no external Google Fonts `@import` or CDNs)
  - `scrapers/` — TypeScript Node.js scrapers (`enrich.ts`, `goodreads-scraper.ts`, `goodreads-parser.ts`, `enrich-history.ts`, `on-this-day-scraper.ts`, `utils.ts`, `types.ts`), compiled and run on demand via `npm run enrich` (`scripts/run-enrich.js`) and `npm run enrich:history` (`scripts/run-enrich-history.js`) to populate `catalogs/`, and never included in `dist/`
  - `catalogs/quotes-catalog.json` & `catalogs/on-this-day-catalog.json` — persistent offline Goodreads quotes catalog (<= 50 words) and 366-day Wikipedia On This Day historical catalog (<= 45 words), gzip-compressed and injected by `build.js` directly into `dist/bundle.js`
  - `services/` — modular TypeScript runtime services (`property-handler.ts`, `wallpaper-service.ts`, `wallpaper-rotation.ts`, `quote-service.ts`, `photo-story-service.ts`, `on-this-day-service.ts`, `quote-renderer.ts`, `text-utils.ts`, `clock-service.ts`, `weather-service.ts`, `style-config.ts`, `drag-service.ts`, `drag/position-store.ts`), plus:
    - `services/lyrics-service.ts` & `services/lyrics/*.ts` — Wallpaper Engine media integration, lyrics API/cache, LRC/YAML parsing, and synced rendering
    - `services/audio-visualizer.ts`, `services/audio/*.ts`, & `services/audio/dancer/*.ts` — FPS-limited `<canvas>` visualizer (`orb`, `bars`, `wave`, `glow`, `radial`, `particles`, `dancer`, `off`)
  - **Typecheck, Build & Catalog Enrichment**:
    - Run `npm run typecheck` (`tsc -p tsconfig.json && tsc -p tsconfig.scrapers.json`) to verify strict TypeScript compilation before or alongside builds.
    - Run `npm run enrich` whenever you want to scrape new entries into `catalogs/quotes-catalog.json`.
    - Run `npm run build` (`node build.js`) after any change. It reads `catalogs/quotes-catalog.json` offline from disk, bundles and minifies `script.ts` via `esbuild` into `dist/bundle.js` with `{ quote, author }` injected, minifies CSS (`dist/style.css`), `dist/project.json`, and `dist/index.html`, and copies `fonts/*.woff2` and `preview.jpg`.
  - **Never edit `dist/` directly.** Always import/copy `dist/` (never root with `node_modules/` or `.git/`) into Wallpaper Engine's project folder (`wallpaper_engine\projects\myprojects\...`, via **Edit > Open in Explorer**).

---

## 2. Wallpaper Engine Runtime Rules (CEF on Windows)

- **Work offline**:
  - Every asset required to render the wallpaper (scripts, styles, fonts, fallback image) must live in the project folder and load via relative paths (`./...`, never leading `/`).
  - Never add `<script src="https://...">`, `<link href="https://...">`, or CSS `@import url("https://...")`—external page resources block `load` and delay Wallpaper Engine's initial property events.
  - Web APIs (`fetch()`) are optional extras: always apply an `AbortController` timeout and provide a `localStorage` or bundled fallback.
- **CORS from `file:///` (`Origin: null`)**:
  - Modern Wallpaper Engine CEF enforces CORS on `fetch()`. Only endpoints that send `Access-Control-Allow-Origin: *` or `null` work directly from JS (e.g., `bing.biturl.top`, `peapix.com`, `dummyjson.com`, `api.open-meteo.com`, `api.bigdatacloud.net`).
  - Endpoints without CORS headers (e.g., `goodreads.com`) fail in `fetch()`. Keep `catalogs/quotes-catalog.json` (injected at build time) for Goodreads and use live CORS-open feeds (`bing.biturl.top`, `peapix.com`) for 4K wallpapers.
- **Browser restrictions**:
  - No `<iframe>` embeds, `window.open()`, links (`<a>`), `alert()`, downloads, printing, or URL mutations (`location.hash`, `history.pushState`/`replaceState`).
  - No keyboard input, right/middle click, mouse wheel, touch, `dblclick`, or modifier keys.
  - Timer callbacks (`setTimeout`/`setInterval`) do not receive extra arguments after the delay—use closures.
  - Prefix all `localStorage` keys uniquely for this wallpaper (`we4kw.*`); never call `localStorage.clear()`.
  - Never set `transform` or `filter` on `document.documentElement` (`<html>`).

---

## 3. Listeners, Performance & Audio Visualizer

- **Top-level registration**:
  - Initialize `window.wallpaperPropertyListener` and `window.wallpaperRegisterAudioListener` **once at top level** while the page loads (`bundle.js` at the end of `<body>`), never inside `DOMContentLoaded`, `window.onload`, timeouts, or promises.
  - Always check each property key (`if (properties.mykey)`) before reading `.value`. Combo values are strings; color values are `"r g b"` strings in `0..1` range.
- **Performance**:
  - **Idle zero-CPU**: Only update DOM text (`#clock`, `#countdown`) once per second when the string changes; skip canvas clears/draws when audio is silent and bars/orb have settled.
  - **FPS limit**: Apply `properties.fps` from `applyGeneralProperties` (default `30` FPS until received) in every `requestAnimationFrame` loop.
  - **Pause handling**: Stop animations, timers, and background fetches in `setPaused(isPaused)`.
  - **Canvas sizing & rendering**: Size `#audio-canvas` directly to `window.innerWidth` × `window.innerHeight` (do not multiply by `devicePixelRatio`) on `resize`; avoid `ctx.shadowBlur`, `ctx.filter: blur()`, and per-frame object/gradient/array allocations.
  - **CSS**: Animate only `transform` and `opacity`; support any aspect ratio including ultrawide (21:9) and portrait.

---

## 4. `project.json` & Workshop Publishing Rules

- **Workshop metadata sync (`STEAM-DESC.md` & `project.json`)**:
  - Whenever user-facing features, modes, visualizers, widgets, or settings are added, changed, or removed, **always update `STEAM-DESC.md`** (both the Steam BBCode listing description and the plain-text mirror) **and keep `title` / `description` in `project.json` in sync** (`title` `<= 128` chars, `description` `<= 8,000` UTF-8 bytes; never copied as a markdown file into `dist/`).
- **Editor sync**: Close the Wallpaper Engine editor (**File > Quit**) before editing `project.json` on disk, then reopen (**File > Open Recent**); otherwise the editor overwrites the file with its in-memory copy.
- **Locked/validated keys**:
  - Never alter `type`, `file`, `preview`, `version`, `workshopid`, or `workshopurl`.
  - `tags` must hold **exactly one** official Wallpaper Engine genre (currently `["Nature"]`); extra or custom tags risk an account ban.
  - Keep `contentrating`, `ratingsex`, and `ratingviolence` consistent (`"Everyone"`, `"none"`, `"none"`).
  - Never use reserved property keys (`volume`, `rate`, `alignment*`, `schemecolor`, `audioprocessing`, `wec_*`, `wcc_*`).
  - Slider decimals require `"fraction": true` with `precision` (decimals + 1) and `step` in `{1, 0.1, 0.01, 0.001}`; whole-number sliders use `"fraction": false` without `precision`/`step`.
- **Publishing**: Never automate Steam Workshop uploads via `steamcmd`, Steamworks SDK, or web scripts. Publishing/updating is only done manually in the Wallpaper Engine app (**Workshop > Share Wallpaper on Workshop**).

---

## 5. Full Reference

For media integration, directory/file properties, localization, RGB/iCUE LEDs, or WebGL shader templates, read [docs/wallpaper-engine-ai-reference.md](docs/wallpaper-engine-ai-reference.md).

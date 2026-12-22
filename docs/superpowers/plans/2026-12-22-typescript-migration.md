# TypeScript Migration & Modular Refactoring Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Migrate all runtime (`script.js`, `services/`) and CLI scraper (`scrapers/`) JavaScript sources to strict TypeScript ES modules while refactoring every source file over 200 lines into cohesive `<= 200`-line modules.

**Architecture:** Replace implicit global scope and `window.AudioVisualizerRegistry` concatenation with explicit ES module imports/exports type-checked via `tsc --noEmit` (`tsconfig.json` for browser DOM, `tsconfig.scrapers.json` for Node) and bundled by `esbuild.build` in `build.js` into a single offline IIFE (`dist/bundle.js`). Keep `scrapers/*.ts` executable via a lightweight `esbuild` runner (`scripts/run-enrich.js`), and remove the unused `jquery` dependency.

**Tech Stack:** TypeScript (`strict: true`), `esbuild` `^0.28.1`, `typeit` `^8.8.7` (with native `dist/TypeIt.d.ts`), `@types/node`, Node `v22.15.0`, Wallpaper Engine CEF runtime.

**Spec:** [2026-12-22-typescript-migration-design.md](file:///d:/Sources/wallpaper-engine-4k-wallpapers/docs/superpowers/specs/2026-12-22-typescript-migration-design.md)

## Global Constraints
- Every migrated `.ts` file MUST be `<= 200` lines.
- Strict TypeScript: `"strict": true`, `"noEmit": true`, `"isolatedModules": true` across both `tsconfig.json` and `tsconfig.scrapers.json`.
- Browser files (`script.ts`, `services/**/*.ts`) MUST NOT reference Node globals (`fs`, `path`, `process`, `__dirname`).
- Wallpaper Engine runtime invariants: register `window.wallpaperPropertyListener`, `window.wallpaperRegisterAudioListener`, and all `window.wallpaperRegisterMedia*Listener` callbacks once at top level during initial bundle evaluation; keep `dist/` offline with `./` relative paths, zero `shadowBlur` or per-frame canvas allocations, and `project.json` locked keys intact.
- Preserve runtime behavior identically across quotes, wallpapers, clock, weather, drag positioning, LRCLIB karaoke effects, and the 50-move 2.5D procedural dancer.

---

### Task 1: Toolchain, Configs, Ambient Types & Enrich Runner

**Files:**
- Modify: `package.json`
- Create: `tsconfig.json`
- Create: `tsconfig.scrapers.json`
- Create: `types/wallpaper-engine.d.ts`
- Create: `scripts/run-enrich.js`

**Interfaces:**
- Produces: Ambient global types (`QuoteEntry`, `WallpaperUserProperties`, `WallpaperGeneralProperties`, `WallpaperPropertyListener`, `WallpaperMediaIntegrationConstants`, `WallpaperMediaStatusEvent`, `WallpaperMediaPropertiesEvent`, `WallpaperMediaPlaybackEvent`, `WallpaperMediaTimelineEvent`, `AudioVisualizerApi`, `GOODREADS_QUOTES_POOL`) available across all browser `.ts` files.

- [ ] **Step 1: Update `package.json` and install `typescript` and `@types/node` (removing unused `jquery`)**

Update `package.json`:
```json
{
  "name": "wallpaper-engine-4k-wallpapers",
  "version": "1.0.0",
  "description": "4K Bing & Windows Spotlight wallpaper with curated quotes, clock, weather/countdown, and audio visualizer for Wallpaper Engine",
  "main": "script.ts",
  "scripts": {
    "typecheck": "tsc -p tsconfig.json && tsc -p tsconfig.scrapers.json",
    "build": "node build.js",
    "enrich": "node scripts/run-enrich.js"
  },
  "devDependencies": {
    "@types/node": "^22.15.0",
    "esbuild": "^0.28.1",
    "typescript": "^7.1.2"
  },
  "dependencies": {
    "typeit": "^8.8.7"
  }
}
```
Run `npm install` to update `node_modules/` and `package-lock.json` cleanly.

- [ ] **Step 2: Create `tsconfig.json` and `tsconfig.scrapers.json`**

`tsconfig.json`:
```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "ESNext",
    "moduleResolution": "Bundler",
    "lib": ["ES2022", "DOM", "DOM.Iterable"],
    "types": [],
    "strict": true,
    "noEmit": true,
    "isolatedModules": true,
    "skipLibCheck": true,
    "resolveJsonModule": true
  },
  "include": ["script.ts", "services/**/*.ts", "types/**/*.d.ts"]
}
```

`tsconfig.scrapers.json`:
```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "ESNext",
    "moduleResolution": "Bundler",
    "lib": ["ES2022"],
    "types": ["node"],
    "strict": true,
    "noEmit": true,
    "isolatedModules": true,
    "skipLibCheck": true
  },
  "include": ["scrapers/**/*.ts"]
}
```

- [ ] **Step 3: Create `types/wallpaper-engine.d.ts` (`<= 120` lines)**

Declare:
- `interface QuoteEntry { quote: string; author: string; }`
- `declare const GOODREADS_QUOTES_POOL: ReadonlyArray<QuoteEntry>;`
- `interface WallpaperPropertyValue<T> { value: T; }`
- `interface WallpaperUserProperties` with every exact key from `project.json`:
  `schemecolor`, `wallpapersource`, `rotationtime`, `maincontentmode`, `lyricseffect`, `lyricsoffset`, `audiomode`, `clockfont`, `bottomleftmode`, `weatherlocation`, `countdownfont`, `bgtype`, `panelcolor`, `quotefont`, `audiocolormode`, `audiocolor`, `audiosensitivity`, `audioopacity`, `audioheight`, `audiobottomoffsetmode`, `audiobottomoffset`, `audioglow`, `lockpositions`, `resetpositions`.
- `interface WallpaperGeneralProperties { fps?: number; }`
- `interface WallpaperPropertyListener { applyUserProperties?(properties: WallpaperUserProperties): void; applyGeneralProperties?(properties: WallpaperGeneralProperties): void; setPaused?(isPaused: boolean): void; }`
- Media types (`WallpaperMediaIntegrationConstants`, `WallpaperMediaStatusEvent`, `WallpaperMediaPropertiesEvent`, `WallpaperMediaPlaybackEvent`, `WallpaperMediaTimelineEvent`)
- `interface AudioVisualizerConfig` and `interface AudioVisualizerApi`
- `interface Window` augmentations for all `wallpaper*` listener/utility hooks and optional `AudioVisualizer?: AudioVisualizerApi`.

- [ ] **Step 4: Create `scripts/run-enrich.js` (`<= 30` lines)**

```js
const path = require('path');
const vm = require('vm');
const esbuild = require('esbuild');

async function run() {
  const entry = path.join(__dirname, '..', 'scrapers', 'enrich.ts');
  const result = await esbuild.build({
    entryPoints: [entry],
    bundle: true,
    write: false,
    platform: 'node',
    format: 'cjs',
    target: 'node22',
  });
  const code = result.outputFiles[0].text;
  const wrapped = `(function(exports, require, module, __filename, __dirname) {\n${code}\n})`;
  const fn = vm.runInThisContext(wrapped, { filename: entry });
  const mod = { exports: {} };
  fn(mod.exports, require, mod, entry, path.dirname(entry));
}

run().catch((err) => {
  console.error('Failed to launch enrich script:', err);
  process.exit(1);
});
```

- [ ] **Step 5: Verify `npx tsc --version` and empty-source check**

Run: `npx tsc --version` -> prints TypeScript 7.1.x version.

---

### Task 2: Migrate & Split `scrapers/`

**Files:**
- Create: `scrapers/types.ts`
- Create: `scrapers/utils.ts`
- Create: `scrapers/goodreads-parser.ts`
- Create: `scrapers/goodreads-scraper.ts`
- Create: `scrapers/enrich.ts`
- Delete: `scrapers/utils.js`, `scrapers/goodreads-scraper.js`, `scrapers/enrich.js`

**Interfaces:**
- Produces (`scrapers/types.ts`): `QuoteCatalogEntry`, `RefreshQuotesOptions`, `HttpStatusError`
- Produces (`scrapers/utils.ts`): `fetchTextNode(url: string, headers?: Record<string, string>, timeoutMs?: number): Promise<string>`
- Produces (`scrapers/goodreads-parser.ts`): `decodeHtmlEntities(str: string): string`, `parseGoodreadsQuotes(html: string): QuoteCatalogEntry[]`
- Produces (`scrapers/goodreads-scraper.ts`): `loadExistingQuotesJson(catalogPath: string): QuoteCatalogEntry[]`, `mergeQuoteEntries(prev: QuoteCatalogEntry, next: QuoteCatalogEntry): QuoteCatalogEntry`, `refreshQuotesCatalog(options?: RefreshQuotesOptions): Promise<QuoteCatalogEntry[]>`

- [ ] **Step 1: Read remaining lines of `scrapers/goodreads-scraper.js` (lines 100-228) before splitting**
- [ ] **Step 2: Create `scrapers/types.ts`, `scrapers/utils.ts`, `scrapers/goodreads-parser.ts`, `scrapers/goodreads-scraper.ts`, and `scrapers/enrich.ts` (all `<= 160` lines each)**
- [ ] **Step 3: Delete `scrapers/utils.js`, `scrapers/goodreads-scraper.js`, `scrapers/enrich.js`**
- [ ] **Step 4: Run `npx tsc -p tsconfig.scrapers.json` and unit-verify `goodreads-parser` + `scripts/run-enrich.js` compilation**

Verify `parseGoodreadsQuotes` via an inline `esbuild`-evaluated Node test against sample HTML and confirm `npx tsc -p tsconfig.scrapers.json` exits with `0`.

---

### Task 3: Migrate Core Services (`clock`, `wallpaper`, `quote`, `drag`)

**Files:**
- Create: `services/clock-service.ts`
- Create: `services/wallpaper-service.ts`
- Create: `services/quote-service.ts`
- Create: `services/drag/position-store.ts`
- Create: `services/drag-service.ts`

**Interfaces:**
- `services/clock-service.ts`: `getFormattedTime(): string`
- `services/wallpaper-service.ts`: `WallpaperSource` (`'bing' | 'spotlight'`), `WallpaperData` (`{ url: string; color: string }`), `DeckState<T>`, `drawFromShuffledDeck<T, K extends keyof T>(pool: ReadonlyArray<T>, deckState: DeckState<T>, keyProp: K): T | null`, `fetchJsonWithTimeout<T = unknown>(url: string, timeoutMs?: number): Promise<T>`, `getCachedWallpaper(): WallpaperData | null`, `saveCachedWallpaper(wallpaperData: WallpaperData): void`, `setWallpaperSource(source: WallpaperSource): void`, `getWallpaperSource(): WallpaperSource`, `fetchRandomWallpaper(): Promise<WallpaperData>`
- `services/quote-service.ts`: `QuoteEntry` (re-export / type), `fetchRandomQuote(): Promise<QuoteEntry>`
- `services/drag/position-store.ts`: `ElementPosition` (`{ leftPct: number; topPct: number }`), `SavedPositionsMap`, `DRAGGABLE_IDS`, `loadSavedPositions(): SavedPositionsMap`, `persistSavedPositions(positions: SavedPositionsMap): void`, `clearPersistedPositions(): void`, `clampNumber(val: number, min: number, max: number): number`, `applySavedPositionToElement(el: HTMLElement | null, savedPositions: SavedPositionsMap): void`, `clampElementPosition(id: string): void`
- `services/drag-service.ts`: `initDraggableElements(): void`, `setPositionsLocked(locked: boolean): void`, `resetElementPositions(): void`, `finishActiveDrag(): void`, `clampElementPosition` (re-exported for callers)

- [ ] **Step 1: Implement `services/clock-service.ts`, `services/wallpaper-service.ts`, `services/quote-service.ts`**
- [ ] **Step 2: Implement `services/drag/position-store.ts` and `services/drag-service.ts` (splitting storage/geometry from DOM pointer listeners)**
- [ ] **Step 3: Type-check all 5 files (`npx tsc -p tsconfig.json`) and verify line counts (`<= 165` lines each)**

Note: Keep old `.js` files until Task 8/9 cleanup only if needed, OR rely on `tsconfig.json` `include: ["script.ts", "services/**/*.ts", "types/**/*.d.ts"]` while building Tasks 3–7 cleanly so TS never collides with `.js`!

---

### Task 4: Migrate & Refactor `services/lyrics-service.js` (1,317 lines -> `services/lyrics/*`)

**Files:**
- Create: `services/lyrics/types.ts`
- Create: `services/lyrics/media-state.ts`
- Create: `services/lyrics/yaml-lyrics-parser.ts`
- Create: `services/lyrics/lrc-parser.ts`
- Create: `services/lyrics/lyrics-cache.ts`
- Create: `services/lyrics/lyrics-api.ts`
- Create: `services/lyrics/lyrics-layout.ts`
- Create: `services/lyrics/lyrics-renderer.ts`
- Create: `services/lyrics/sync-loop.ts`
- Create: `services/lyrics-service.ts`

**Interfaces:**
- Consumes: `fetchJsonWithTimeout` (`../wallpaper-service`), `clampElementPosition` (`../drag-service`)
- Produces (`services/lyrics/types.ts`): `LyricsEffect` (`'sweep' | 'bounce' | 'glow' | 'wave' | 'pop' | 'fade'`), `LyricWord`, `LyricLine`, `LyricsData`, `MediaTimelineSnapshot`, `VALID_LYRICS_EFFECTS`, `MEDIA_STOPPED`, `MEDIA_PLAYING`, `MEDIA_PAUSED`, `LYRICS_LOOKAHEAD_SEC`
- Produces (`services/lyrics/media-state.ts`): `mediaState`, `setMediaStateCallbacks(...)`, `getActiveTrackKey()`, `setActiveTrackKey(key: string)`, `getCurrentPlaybackPositionSec(): number`, `getMediaTimelineSnapshot(): MediaTimelineSnapshot` (registers `wallpaperRegisterMedia*` listeners at top level when evaluated)
- Produces (`services/lyrics/yaml-lyrics-parser.ts`): `parseYamlScalar(raw: string): string`, `parseLyricsFile(lyricsfileText: string): LyricLine[]`
- Produces (`services/lyrics/lrc-parser.ts`): `cleanTrackQuery(rawArtist: string, rawTitle: string): { artist: string; title: string }`, `parseLrc(lrcText: string): LyricLine[]`, `findActiveLyricIndex(lines: ReadonlyArray<LyricLine>, currentSec: number): number`
- Produces (`services/lyrics/lyrics-cache.ts`): `buildTrackKey`, `getCachedLyrics`, `setMemoryLyricsCache`, `saveStorageLyricsCache`, `normalizeLyricsPayload`, `loadPanelOffset`, `persistPanelOffset`
- Produces (`services/lyrics/lyrics-api.ts`): `fetchTrackLyrics(artist: string, title: string, durationSec: number): Promise<LyricsData | null>`
- Produces (`services/lyrics/lyrics-layout.ts`): `buildHeaderText`, `updateHeaderTimeDisplay`, `updateHeaderOffsetDisplay`, `createHeaderElement`, `updateLyricsBoxWidth`, `createDiv`, `formatTrackTime`
- Produces (`services/lyrics/lyrics-renderer.ts`): `WordNodeRef`, `updateKaraokeWordProgress`, `refreshLyricsDisplay`, `invalidateRenderedSignature`
- Produces (`services/lyrics/sync-loop.ts`): `createSyncLoopController(...)` handling `250ms` line sync, `1s` header clock, and FPS-capped `requestAnimationFrame` karaoke progress loop
- Produces (`services/lyrics-service.ts`): `setLyricsModeActive(active: boolean)`, `setLyricsPaused(paused: boolean)`, `setLyricsFps(fps: number)`, `setLyricsEffect(effect: string)`, `setLyricsOffset(offsetSec: number)`, `refreshLyricsDisplay()`, `updateLyricsBoxWidth()`, `getMediaTimelineSnapshot()`

- [ ] **Step 1: Read `services/lyrics-service.js` slices in order (lines 1-600, 635-1275) so every edge case (YAML word timings, Happy Ending word sorting/clamping, LRCLIB scoring, 6 karaoke effects, header `+`/`-`/`0.0s` controls, LRU cache, WE timeline jitter filter) is preserved verbatim**
- [ ] **Step 2: Implement `services/lyrics/types.ts`, `media-state.ts`, `yaml-lyrics-parser.ts`, `lrc-parser.ts`**
- [ ] **Step 3: Implement `services/lyrics/lyrics-cache.ts`, `lyrics-api.ts`, `lyrics-layout.ts`, `lyrics-renderer.ts`, `sync-loop.ts`, and `services/lyrics-service.ts`**
- [ ] **Step 4: Run `npx tsc -p tsconfig.json` and check line counts (`<= 195` lines per file)**

---

### Task 5: Migrate Audio Types, Theme & Non-Dancer Visualizer Modes

**Files:**
- Create: `services/audio/visualizer-types.ts`
- Create: `services/audio/theme-color.ts`
- Create: `services/audio/theme-gradients.ts`
- Create: `services/audio/visualizer-theme.ts`
- Create: `services/audio/modes-bars.ts`
- Create: `services/audio/modes-wave.ts`
- Create: `services/audio/modes-orb.ts`
- Create: `services/audio/modes-radial.ts`
- Create: `services/audio/modes-glow.ts`
- Create: `services/audio/modes-particles.ts`

**Interfaces:**
- Produces (`services/audio/visualizer-types.ts`): `AudioColorMode` (`'scheme' | 'custom' | 'random'`), `BottomOffsetMode` (`'auto' | 'manual'`), `AudioVisualizerState`, `AudioVisualizerRuntime` (`canvas`, `ctx`, `levels`, `monoLevels`, `bassLevel`, `maxHeight`, `bottomOffset`, `dt`, `elapsed`, `receiving`, `state`, `theme`, `trackPlaying`, `trackHasTimeline`, `trackPosSec`, `trackDurSec`, `trackKey`), `AudioVisualizerModeRenderer` (`{ update?(rt: AudioVisualizerRuntime): boolean; draw(rt: AudioVisualizerRuntime): void; reset?(): void }`), `AudioVisualizerTheme`.
- Produces (`services/audio/visualizer-theme.ts`): `visualizerTheme: AudioVisualizerTheme` combining color palette/fade transitions (`theme-color.ts`) and gradient cache/taskbar offset (`theme-gradients.ts`).
- Produces:
  - `bottomBarModes` (`bars`, `segments`) in `modes-bars.ts`
  - `bottomWaveModes` (`mirrorbars`, `wave`, `line`) in `modes-wave.ts`
  - `orbMode` (`orb`) in `modes-orb.ts`
  - `radialModes` (`radial`, `rings`) in `modes-radial.ts`
  - `glowModes` (`glow`, `vignette`) in `modes-glow.ts`
  - `particleModes` (`particles`) in `modes-particles.ts`

- [ ] **Step 1: Read `services/audio/visualizer-theme.js` (lines 31-281), `modes-bottom.js`, `modes-radial.js`, `modes-ambient.js`**
- [ ] **Step 2: Create `visualizer-types.ts`, `theme-color.ts`, `theme-gradients.ts`, `visualizer-theme.ts`**
- [ ] **Step 3: Create `modes-bars.ts`, `modes-wave.ts`, `modes-orb.ts`, `modes-radial.ts`, `modes-glow.ts`, `modes-particles.ts`**
- [ ] **Step 4: Run `npx tsc -p tsconfig.json` and check line counts (`<= 185` lines each)**

---

### Task 6: Refactor & Migrate 2.5D Dancer (`services/audio/modes-dancer.js` -> `services/audio/dancer/*`)

**Files:**
- Create: `services/audio/dancer/types.ts`
- Create: `services/audio/dancer/catalog.ts`
- Create: `services/audio/dancer/pose.ts`
- Create: `services/audio/dancer/moves-groove.ts`
- Create: `services/audio/dancer/moves-disco.ts`
- Create: `services/audio/dancer/moves-travel.ts`
- Create: `services/audio/dancer/moves-poplock.ts`
- Create: `services/audio/dancer/moves-hiphop.ts`
- Create: `services/audio/dancer/moves-toprock.ts`
- Create: `services/audio/dancer/moves-floorbreak.ts`
- Create: `services/audio/dancer/moves-party.ts`
- Create: `services/audio/dancer/pose-solver.ts`
- Create: `services/audio/dancer/dancer-state.ts`
- Create: `services/audio/dancer/dancer-geometry.ts`
- Create: `services/audio/dancer/dancer-renderer.ts`
- Create: `services/audio/modes-dancer.ts`

**Interfaces:**
- Consumes: `AudioVisualizerRuntime`, `AudioVisualizerModeRenderer` (`../visualizer-types`)
- Produces (`services/audio/dancer/pose.ts`): `POSE_FIELDS`, `poseCurrent`, `poseTargetBuf`, `posePrevBuf`, `ikOut`, `writePose(...)`, `solveTwoBone3D(...)`, `wrapAngle`, `clamp`
- Produces (`services/audio/dancer/types.ts`): `MoveCategory` (`'groove' | 'disco' | 'travel' | 'poplock' | 'hiphop' | 'toprock' | 'floorbreak' | 'party'`), `PaceTier` (`'slow' | 'mid' | 'fast'`), `SongPace`, `SongSection` (`'intro' | 'verse' | 'chorus' | 'outro'`), `MoveDef`, `DancerMotionParams` (`groovePhase`, `beatPulse`, `activeEnergy`, `midEnergy`, `highEnergy`, `bounce`, `hop`, `armAmp`, `currentMove`)
- Produces (`services/audio/dancer/catalog.ts`): `MOVES` (50 moves), `MOVE_COUNT`, `shuffleMoveDeck`, `getSongPace`, `drawNextMove`, `getSongSection`
- Produces (`services/audio/dancer/pose-solver.ts`): `computeTargetPose(state: DancerPoseInputs, rt: AudioVisualizerRuntime): void`
- Produces (`services/audio/dancer/dancer-state.ts`): `dancerStageState`, `updateDancer(rt: AudioVisualizerRuntime): boolean`, `resetDancer(): void`
- Produces (`services/audio/dancer/dancer-renderer.ts`): `drawDancer(rt: AudioVisualizerRuntime): void`
- Produces (`services/audio/modes-dancer.ts`): `dancerModes: Record<'dancer', AudioVisualizerModeRenderer>`

- [ ] **Step 1: Read `services/audio/modes-dancer.js` completely in chunks so all 50 moves, BPM predictor, transition lerp, opening/closing choreography, and 3D depth-sorted capsule/torso geometry are preserved accurately**
- [ ] **Step 2: Create `types.ts`, `catalog.ts`, `pose.ts`**
- [ ] **Step 3: Create the 8 per-family move files (`moves-groove.ts` .. `moves-party.ts`), keeping `moves-hiphop.ts` <= 195 lines via clean helper extraction**
- [ ] **Step 4: Create `pose-solver.ts`, `dancer-state.ts`, `dancer-geometry.ts`, `dancer-renderer.ts`, and `modes-dancer.ts`**
- [ ] **Step 5: Run `npx tsc -p tsconfig.json` and check line counts (`<= 200` lines each)**

---

### Task 7: Migrate Visualizer Engine & Public Facade

**Files:**
- Create: `services/audio/visualizer-engine.ts`
- Create: `services/audio-visualizer.ts`

**Interfaces:**
- Consumes: `visualizerTheme` (`./audio/visualizer-theme`), all mode objects (`modes-bars`, `modes-wave`, `modes-orb`, `modes-radial`, `modes-glow`, `modes-particles`, `modes-dancer`), `getMediaTimelineSnapshot` (`./lyrics-service`)
- Produces (`services/audio/visualizer-engine.ts`): `createVisualizerEngine(modes: Record<string, AudioVisualizerModeRenderer>)` managing `state`, canvas lifecycle, FPS-capped RAF loop, top-level `window.wallpaperRegisterAudioListener`, and exposing `startLoop`, `stopLoop`, `clearCanvas`, `getCanvas`, `getState`
- Produces (`services/audio-visualizer.ts`): `AudioVisualizer: AudioVisualizerApi` (also assigned to `window.AudioVisualizer`) exporting `updateConfig`, `setPaused`, `randomizeColor`, `_pushTestAudio`

- [ ] **Step 1: Read `services/audio-visualizer.js` lines 30-165 and 255-345**
- [ ] **Step 2: Implement `services/audio/visualizer-engine.ts` (`<= 195` lines) and `services/audio-visualizer.ts` (`<= 150` lines)**
- [ ] **Step 3: Run `npx tsc -p tsconfig.json`**

---

### Task 8: Split `script.js`, Migrate to `script.ts`, Update `build.js` & `index.html`

**Files:**
- Create: `services/weather-service.ts`
- Create: `services/wallpaper-rotation.ts`
- Create: `services/quote-renderer.ts`
- Create: `services/style-config.ts`
- Create: `services/property-handler.ts`
- Create: `script.ts`
- Modify: `build.js`
- Modify: `index.html`

**Interfaces:**
- `services/weather-service.ts`: `setWeatherLocation(location: string): void`, `getWeatherLocation(): string`, `fetchWeather(): Promise<void>`, `startWeatherLoop(): void`, `stopWeatherLoop(): void`
- `services/wallpaper-rotation.ts`: `setRotationTimeMs(ms: number): void`, `getRotationTimeMs(): number`, `getNextChangeTime(): number`, `getPausedRemainingMs(): number | null`, `setPausedRemainingMs(ms: number | null): void`, `setBottomLeftMode(mode: string): void`, `getBottomLeftMode(): string`, `clearRotationTimer(): void`, `scheduleNextRotation(durationMs: number, onTrigger: () => void): void`, `updateCountdownDisplay(): void`, `stopCountdown(): void`, `startCountdown(durationMs: number): void`, `clearCountdownDisplay(): void`, `updateWallpaper(generation: number, isCurrentGen: () => boolean): Promise<void>`
- `services/quote-renderer.ts`: `setMainContentMode(mode: string): void`, `getMainContentMode(): string`, `isInitialLoadActive(): boolean`, `finishInitialLoad(): void`, `hasInitialRenderStarted(): boolean`, `getStartedWithSource(): string | null`, `setWallpaperPausedFlag(paused: boolean): void`, `unfreezeTypedInstance(): void`, `freezeTypedInstance(): void`, `cleanupTypedInstance(): void`, `renderQuoteContent(): Promise<void>`, `generateText(): Promise<void>`, `triggerRandomize(): Promise<void>`, `initRandomizeButton(): void`, `bumpRenderGeneration(): number`, `bumpQuoteGeneration(): number`
- `services/style-config.ts`: `fontMapping`, `applyFontSetting(elId: string, fontKey: string)`, `setBgType(bgType: string)`, `setPanelColor(rgba: string)`, `applyStyleConfiguration(): void`, `parseColorRgb(value: string): [number, number, number]`, `startClockLoop(): void`, `stopClockLoop(): void`, `updateClockOnce(): void`
- `services/property-handler.ts`: `createWallpaperPropertyListener(onCancelInitialTimer: () => void): WallpaperPropertyListener`
- `script.ts`: imports `./services/lyrics-service` and `./services/audio-visualizer` at top level, assigns `window.wallpaperPropertyListener = createWallpaperPropertyListener()`, initializes draggable elements & fallback initial-load timer (`<= 60` lines)

- [ ] **Step 1: Read `script.js` lines 1-60, 105-566 carefully so every timer, `TypeIt` workaround (`unfreezeTypedInstance`), initial load fallback (`initialStartTimer`), weather geolocation fallback, and button handler is preserved accurately**
- [ ] **Step 2: Create `weather-service.ts`, `wallpaper-rotation.ts`, `quote-renderer.ts`, `style-config.ts`, `property-handler.ts`, and `script.ts`**
- [ ] **Step 3: Update `build.js` to bundle `script.ts` via `esbuild.build` (IIFE, `GOODREADS_QUOTES_POOL` banner, remove `jsFiles` concatenation list)**
- [ ] **Step 4: Update `index.html` script block cleanly to `<script src="bundle.js"></script>`**
- [ ] **Step 5: Run `npm run typecheck` and `npm run build`**

---

### Task 9: Remove Legacy `.js` Files, Run Full Verification & Update `AGENTS.md`

**Files:**
- Delete: `script.js`, `services/*.js`, `services/audio/*.js`
- Modify: `AGENTS.md`

- [ ] **Step 1: Delete all migrated `.js` runtime files (`script.js`, `services/audio-visualizer.js`, `services/clock-service.js`, `services/drag-service.js`, `services/lyrics-service.js`, `services/quote-service.js`, `services/wallpaper-service.js`, `services/audio/modes-ambient.js`, `services/audio/modes-bottom.js`, `services/audio/modes-dancer.js`, `services/audio/modes-radial.js`, `services/audio/visualizer-theme.js`)**
- [ ] **Step 2: Verify `npm run typecheck` passes with zero errors (`tsc -p tsconfig.json && tsc -p tsconfig.scrapers.json`)**
- [ ] **Step 3: Verify every `.ts` file is `<= 200` lines**

Run PowerShell check across `script.ts`, `services/**/*.ts`, `scrapers/**/*.ts`, `types/**/*.d.ts` confirming zero files exceed 200 lines.

- [ ] **Step 4: Run `npm run build` and inspect `dist/` output**

Confirm `dist/bundle.js`, `dist/index.html`, `dist/style.css`, `dist/project.json`, `dist/preview.jpg`, and `dist/fonts/*.woff2` exist and zero references to `jquery` or missing local assets appear.

- [ ] **Step 5: Run runtime smoke tests against `dist/bundle.js` and `scrapers/enrich.ts`**
  - Execute a Node `vm` smoke test simulating Wallpaper Engine globals (`window.wallpaperRegisterAudioListener`, `window.wallpaperRegisterMedia*`, `#bg`, `#audio-canvas`, `#typing`, `#clock`, `#countdown`, `#randomize-btn`), verifying `window.wallpaperPropertyListener.applyUserProperties`, `applyGeneralProperties`, `setPaused`, lyrics mode switch, and `AudioVisualizer._pushTestAudio` + all modes (including `dancer`) execute cleanly without throwing.
  - Verify `scripts/run-enrich.js` compiles `scrapers/enrich.ts` cleanly and `parseGoodreadsQuotes` parses sample HTML as expected.

- [ ] **Step 6: Update `AGENTS.md` source file & workflow section to reflect `.ts` files, `npm run typecheck`, `tsconfig*.json`, and modular `services/lyrics/` + `services/audio/dancer/` structure**

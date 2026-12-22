# TypeScript Migration & Modular Refactoring Design

**Date:** 2026-12-22
**Status:** Draft for Review

## 1. Goal & Scope

Migrate the project's runtime and scraper scripts from plain JavaScript (currently relying on implicit global/concatenated scope and several large monolithic files) to strict TypeScript with explicit ES modules, while refactoring every source file over 200 lines into focused single-responsibility modules (`<= 200` lines each).

### Included
- Runtime entry (`script.ts`) and all `services/` + `services/audio/` modules converted to `.ts` using ES `import`/`export`.
- Standalone Node CLI scripts under `scrapers/` converted to `.ts`.
- `types/wallpaper-engine.d.ts` ambient declarations for Wallpaper Engine runtime globals and build-time injected constants.
- `tsconfig.json` (browser strict type-check) and `tsconfig.scrapers.json` (Node strict type-check).
- Updated `build.js` (`esbuild.build` IIFE bundler) and `scripts/run-enrich.js` (in-memory `esbuild` runner for `scrapers/enrich.ts`).
- Removal of the unused `jquery` dependency from `package.json`, replaced with `typescript` and `@types/node` in `devDependencies`.
- Documentation sync in `AGENTS.md` (and `index.html` script note if needed) so build/source guidance reflects `.ts` sources cleanly.

### Excluded
- No functional or visual changes to wallpaper rendering, quotes, lyrics/karaoke effects, drag-and-drop behavior, or the 50-move 2.5D dancer choreography.
- `project.json` runtime settings, keys, `tags`, and locked Workshop fields remain unchanged.
- `catalogs/quotes-catalog.json`, `fonts/*.woff2`, `style.css`, and `preview.jpg` remain unchanged.

---

## 2. Toolchain & Build Architecture

### 2.1 `package.json`
- Remove unused `"jquery": "^4.0.0"` from `dependencies`; retain `"typeit": "^8.8.7"` (already includes `dist/TypeIt.d.ts` and `dist/index.es.js`).
- Update `"main"` from `"script.js"` to `"script.ts"`.
- Retain `"esbuild": "^0.28.1"` in `devDependencies` and add `"typescript"` and `"@types/node"`.
- Scripts:
  - `"typecheck": "tsc -p tsconfig.json && tsc -p tsconfig.scrapers.json"`
  - `"build": "node build.js"` (fast bundling to `dist/`; run `npm run typecheck && npm run build` for full type-checked builds)
  - `"enrich": "node scripts/run-enrich.js"`

### 2.2 TypeScript Configurations (`tsconfig.json` & `tsconfig.scrapers.json`)
Splitting browser and Node configs prevents Node globals (`fs`, `path`, `process`, `__dirname`) from leaking into browser `services/` files:
- **`tsconfig.json`** (Browser runtime):
  - `compilerOptions`: `target: "ES2022"`, `module: "ESNext"`, `moduleResolution: "Bundler"`, `lib: ["ES2022", "DOM", "DOM.Iterable"]`, `types: []`, `strict: true`, `noEmit: true`, `isolatedModules: true`, `skipLibCheck: true`, `resolveJsonModule: true`.
  - `include`: `["script.ts", "services/**/*.ts", "types/**/*.d.ts"]`.
- **`tsconfig.scrapers.json`** (Node scrapers):
  - `compilerOptions`: `target: "ES2022"`, `module: "ESNext"`, `moduleResolution: "Bundler"`, `lib: ["ES2022"]`, `types: ["node"]`, `strict: true`, `noEmit: true`, `isolatedModules: true`, `skipLibCheck: true`.
  - `include`: `["scrapers/**/*.ts"]`.

### 2.3 Bundling (`build.js`)
- Keep `build.js` as a Node JS build orchestrator (`node build.js`).
- Load `catalogs/quotes-catalog.json` synchronously as before and produce `quotesPool: Array<{ quote: string; author: string }>`.
- Replace manual UMD/file concatenation + `esbuild.transform` with:
  ```js
  await esbuild.build({
    entryPoints: [path.join(__dirname, 'script.ts')],
    bundle: true,
    format: 'iife',
    target: 'es2020',
    minify: true,
    legalComments: 'none',
    outfile: path.join(distDir, 'bundle.js'),
    banner: {
      js: `const GOODREADS_QUOTES_POOL = ${JSON.stringify(quotesPool)};`,
    },
  });
  ```
- Preserve all remaining steps in `build.js`: CSS minification (`style.css` -> `dist/style.css`), font copy (`fonts/*.woff2`), `project.json` minification, `preview.jpg` copy, and `dist/index.html` minification.
- Update root `index.html` script tags from the deleted 13 `.js` files to `<script src="bundle.js"></script>` (removing broken references to deleted `.js` sources), and simplify `build.js` HTML rewriting to ensure `<script src="bundle.js"></script>` is present cleanly without fallback warnings. Run `npm run build` and open `dist/index.html` for browser/Wallpaper Engine preview.

### 2.4 Scraper Runner (`scripts/run-enrich.js`)
- Small (~15-line) CommonJS Node script using the existing `esbuild` package:
  - Bundles `scrapers/enrich.ts` in memory (`bundle: true`, `write: false`, `platform: 'node'`, `format: 'cjs'`, `define` or `--` passthrough untouched) and evaluates it with proper `__filename`/`__dirname` resolved to `scrapers/` so `../catalogs/quotes-catalog.json` stays exact.

---

## 3. Wallpaper Engine Ambient Declarations (`types/wallpaper-engine.d.ts`)

Declare strict interfaces without affecting runtime output:
- `QuoteEntry`: `{ quote: string; author: string }`
- `declare const GOODREADS_QUOTES_POOL: ReadonlyArray<QuoteEntry>;`
- `WallpaperPropertyValue<T>` & `WallpaperUserProperties`: typed keys matching `project.json` (`schemecolor`, `wallpapersource`, `rotationtime`, `maincontentmode`, `lyricseffect`, `lyricsoffset`, `audiomode`, `clockfont`, `bottomleftmode`, `weatherlocation`, `countdownfont`, `bgtype`, `panelcolor`, `quotefont`, `audiocolormode`, `audiocolor`, `audiosensitivity`, `audioopacity`, `audioheight`, `audiobottomoffsetmode`, `audiobottomoffset`, `audioglow`, `lockpositions`, `resetpositions`).
- `WallpaperGeneralProperties`: `{ fps?: number }`.
- Media integration types:
  - `WallpaperMediaIntegrationConstants` (`PLAYBACK_STOPPED`, `PLAYBACK_PLAYING`, `PLAYBACK_PAUSED`)
  - `WallpaperMediaStatusEvent`, `WallpaperMediaPropertiesEvent`, `WallpaperMediaPlaybackEvent`, `WallpaperMediaTimelineEvent`
- `Window` interface extensions:
  - `wallpaperPropertyListener?: WallpaperPropertyListener`
  - `wallpaperRegisterAudioListener?: (cb: (audioArray: ArrayLike<number>) => void) => void`
  - `wallpaperRegisterMediaStatusListener?: (cb: (event: WallpaperMediaStatusEvent) => void) => void`
  - `wallpaperRegisterMediaPropertiesListener?: (cb: (event: WallpaperMediaPropertiesEvent) => void) => void`
  - `wallpaperRegisterMediaPlaybackListener?: (cb: (event: WallpaperMediaPlaybackEvent) => void) => void`
  - `wallpaperRegisterMediaTimelineListener?: (cb: (event: WallpaperMediaTimelineEvent) => void) => void`
  - `wallpaperMediaIntegration?: WallpaperMediaIntegrationConstants`
  - `wallpaperGetUtilities?: () => { isScreensaver?: () => boolean }`
  - Optional debug hook: `AudioVisualizer?: AudioVisualizerApi`

---

## 4. Module Architecture & Refactoring Map (`<= 200` Lines Per File)

Every `.ts` source file targets **<= 200 lines** with one clear responsibility and unidirectional ES module imports (no mutable `window.AudioVisualizerRegistry` or implicit global variables).

### 4.1 Core & Wallpaper / Quote / Drag / UI Services
| Source (`.js`) | Lines | Refactored `.ts` Modules (each `<= 200` lines) |
| --- | --- | --- |
| `services/clock-service.js` | 6 | `services/clock-service.ts` (~10) |
| `services/quote-service.js` | 72 | `services/quote-service.ts` (~80) — imports `drawFromShuffledDeck`, `fetchJsonWithTimeout` |
| `services/wallpaper-service.js` | 144 | `services/wallpaper-service.ts` (~155) — exports `DeckState`, `WallpaperData`, `fetchJsonWithTimeout`, `drawFromShuffledDeck`, cache & feed fetchers |
| `services/drag-service.js` | 241 | `services/drag/position-store.ts` (~95: `localStorage` load/save/clear & viewport clamp) + `services/drag-service.ts` (~155: mouse drag handlers & public `initDraggableElements`, `setPositionsLocked`, `resetElementPositions`) |
| `script.js` | 837 | Split into 5 focused services + thin `script.ts` entry: |
| | | - `services/weather-service.ts` (~135): weather cache, Open-Meteo / BigDataCloud fetch, WMO emoji map, polling loop |
| | | - `services/wallpaper-rotation.ts` (~170): `preloadImage`, `updateWallpaper`, rotation timer & countdown display |
| | | - `services/quote-renderer.ts` (~165): `TypeIt` lifecycle (`import TypeIt from 'typeit'`), pause unfreeze/cleanup, `renderQuoteContent`, `generateText`, `triggerRandomize`, `escapeHtml` |
| | | - `services/style-config.ts` (~145): `fontMapping`, CSS variable/style applicator, `parseColorRgb`, clock loop start/stop |
| | | - `services/property-handler.ts` (~190): `createWallpaperPropertyListener` implementing `applyUserProperties`, `applyGeneralProperties`, `setPaused` |
| | | - `script.ts` (~45): top-level import of `lyrics-service` and `audio-visualizer` (preserving top-level WE listener registration) + assigning `window.wallpaperPropertyListener = createWallpaperPropertyListener()` |

### 4.2 Lyrics Service (`services/lyrics-service.js`, 1,317 lines)
Refactored into `services/lyrics/` + thin public facade `services/lyrics-service.ts`:
- `services/lyrics/types.ts` (~65): `LyricWord`, `LyricLine`, `LyricsData`, `LyricsEffect`, `MediaTimelineSnapshot`, playback constants.
- `services/lyrics/media-state.ts` (~175): `mediaState`, playback timestamp interpolation, `getMediaTimelineSnapshot`, top-level `registerMediaListeners(callbacks)` wired when imported.
- `services/lyrics/yaml-lyrics-parser.ts` (~150): `parseYamlScalar`, `parseLyricsFile` (word-level `.lyricsfile` YAML parser).
- `services/lyrics/lrc-parser.ts` (~130): `cleanTrackQuery`, `parseLrc`, `findActiveLyricIndex`.
- `services/lyrics/lyrics-cache.ts` (~135): `buildTrackKey`, in-memory LRU cache, `localStorage` persistence, `normalizeLyricsPayload`, legacy cache cleanup.
- `services/lyrics/lyrics-api.ts` (~145): LRCLIB `/api/get` + `/api/search` queries with `AbortController` timeouts, `hasUsableLyricsFile`, `pickBestSearchMatch`.
- `services/lyrics/lyrics-layout.ts` (~165): offscreen `<canvas>` text width measurer (`updateLyricsBoxWidth`), panel offset storage/nudge/reset controls, header UI builders.
- `services/lyrics/lyrics-renderer.ts` (~180): karaoke word progress DOM updates (`updateKaraokeWordProgress`), `buildKaraokeCurrentLine`, `refreshLyricsDisplay` across all 6 effects (`sweep`, `bounce`, `glow`, `wave`, `pop`, `fade`).
- `services/lyrics/sync-loop.ts` (~135): 250ms sync interval, 1s header clock timer, FPS-capped `requestAnimationFrame` word-karaoke loop.
- `services/lyrics-service.ts` (~105): orchestrates state getters/setters (`setLyricsModeActive`, `setLyricsPaused`, `setLyricsFps`, `setLyricsEffect`, `setLyricsOffset`), track fetch flow, and re-exports `refreshLyricsDisplay` + `getMediaTimelineSnapshot`.

### 4.3 Audio Visualizer (`services/audio-visualizer.js` + `services/audio/*`)
Eliminates `window.AudioVisualizerRegistry` via explicit ES imports/exports:
- `services/audio/visualizer-types.ts` (~60): `AudioVisualizerConfig`, `AudioVisualizerRuntime`, `AudioVisualizerMode`, `AudioVisualizerModeId`, `AudioVisualizerApi`.
- `services/audio/theme-color.ts` (~145): vibrant random palette generation, hold/fade color transitions, `resolveColor`, `parseRgbComponents`, `rgbToHsl`.
- `services/audio/theme-gradients.ts` (~150): gradient caches (`getBarGradient`, `getOrbGradient`, `getSymmetricGradient`, `getVignetteGradients`) and `detectTaskbarBottomOffset`.
- `services/audio/visualizer-theme.ts` (~25): barrel re-exporting `AudioVisualizerTheme` helpers.
- `services/audio/modes-bars.ts` (~165): `updateBarPeaks`, `resetBarPeaks`, `bars`, `segments`.
- `services/audio/modes-wave.ts` (~175): `mirrorbars`, `wave`, `line` + shared mirrored wave path helper.
- `services/audio/modes-orb.ts` (~160): `orb` radial waveform blob.
- `services/audio/modes-radial.ts` (~165): `radial`, `rings`.
- `services/audio/modes-glow.ts` (~135): `glow`, `vignette`.
- `services/audio/modes-particles.ts` (~150): `particles` emitter pool & reset.
- **2.5D Dancer (`services/audio/modes-dancer.js`, 2,120 lines)** → `services/audio/dancer/` + thin `services/audio/modes-dancer.ts`:
  - `services/audio/dancer/types.ts` (~65): `MoveCategory`, `PaceTier`, `MoveDefinition`, `SongPace`, `SongSection`, `PoseBuffer`, joint/part buffer constants.
  - `services/audio/dancer/catalog.ts` (~155): 50-move `MOVES` table, deck shuffle, `getSongPace`, `isMoveAllowedForPace`, `drawNextMove`, `getSongSection`.
  - `services/audio/dancer/pose.ts` (~130): preallocated typed pose/IK buffers (`poseCurrent`, `poseTargetBuf`, `posePrevBuf`, `ikOut`), `writePose`, `solveTwoBone3D`, `wrapAngle`, `clamp`.
  - `services/audio/dancer/moves-groove.ts` (~120): `applyGrooveMove`.
  - `services/audio/dancer/moves-disco.ts` (~155): `applyDiscoMove`.
  - `services/audio/dancer/moves-travel.ts` (~100): `applyTravelMove`.
  - `services/audio/dancer/moves-poplock.ts` (~155): `applyPopLockMove`.
  - `services/audio/dancer/moves-hiphop.ts` (`<= 195` lines): `applyHipHopMove` (extracting any shared stomp/pose helper if needed to stay under 200 lines).
  - `services/audio/dancer/moves-toprock.ts` (~145): `applyToprockSpinMove`.
  - `services/audio/dancer/moves-floorbreak.ts` (~145): `applyFloorBreakMove`.
  - `services/audio/dancer/moves-party.ts` (~125): `applyPartyMove`.
  - `services/audio/dancer/pose-solver.ts` (~170): `computeTargetPose` dispatching opening/grooving/choreo categories & idle stillness.
  - `services/audio/dancer/dancer-state.ts` (~195): beat predictor (`updateBeatPredictor`), smooth move transitions, stage travel physics, `updateDancer`, `resetDancer`.
  - `services/audio/dancer/dancer-geometry.ts` (~155): preallocated joint/depth buffers, `setJoint`, `sortPartsByDepth`, 3D skeleton projection helpers.
  - `services/audio/dancer/dancer-renderer.ts` (~165): `drawTaperedCapsule`, `drawTorsoVolumetric`, `drawPart`, floor shadow/spotlight, `drawDancer`.
  - `services/audio/modes-dancer.ts` (~15): exports `{ dancer: { update: updateDancer, draw: drawDancer, reset: resetDancer } }`.
- `services/audio/visualizer-engine.ts` (~190): `state`, `audioData`/`levels`/`monoLevels`, FPS-capped RAF loop, `initAudioCanvas`, top-level `wallpaperRegisterAudioListener`, `startLoop`/`stopLoop`.
- `services/audio-visualizer.ts` (~145): combines all mode dictionaries cleanly, exports `AudioVisualizer` (`updateConfig`, `setPaused`, `randomizeColor`, `_pushTestAudio`) and assigns `window.AudioVisualizer` for parity.

### 4.4 Scrapers (`scrapers/`)
- `scrapers/types.ts` (~30): `QuoteCatalogEntry`, `ScrapeOptions`, `HttpStatusError`.
- `scrapers/utils.ts` (~25): `fetchTextNode`.
- `scrapers/goodreads-parser.ts` (~110): `decodeHtmlEntities`, `parseGoodreadsQuotes`.
- `scrapers/goodreads-scraper.ts` (~140): `loadExistingQuotesJson`, `mergeQuoteEntries`, `refreshQuotesCatalog`.
- `scrapers/enrich.ts` (~25): CLI entry calling `refreshQuotesCatalog`.

---

## 5. Wallpaper Engine Runtime Invariants

Preserved strictly from `AGENTS.md` and `docs/wallpaper-engine-ai-reference.md`:
1. **Top-level listener registration**: `script.ts` runs at top level inside the bundled IIFE loaded by `dist/index.html`, importing `services/lyrics-service.ts` and `services/audio-visualizer.ts` synchronously so `window.wallpaperPropertyListener`, `window.wallpaperRegisterAudioListener`, and all `window.wallpaperRegisterMedia*Listener` callbacks register during initial script evaluation (never deferred to `DOMContentLoaded` or `setTimeout`).
2. **Offline / `file:///` compatibility**: `dist/bundle.js` bundles `typeit` and all quotes from `catalogs/quotes-catalog.json` offline with zero external runtime script imports and relative `./` paths.
3. **Canvas zero-allocation & FPS cap**: All dancer/visualizer typed buffers (`Float64Array`/`Int32Array`) remain preallocated at module scope, canvas dimensions remain unscaled (`innerWidth x innerHeight`), `shadowBlur` stays unused, and `properties.fps` caps RAF execution.
4. **Module ordering / circular dependency check**: `lyrics-service` does not import `audio-visualizer` (`audio-visualizer` imports `getMediaTimelineSnapshot` from `lyrics-service` only), and no cyclic imports trigger temporal-dead-zone errors at startup.

---

## 6. Cleanup & Verification Plan

1. **Delete legacy `.js` files** replaced by `.ts` equivalents once migrated (`script.js`, all `services/**/*.js`, `scrapers/*.js`), plus remove `jquery` (`node_modules/` updated via `npm install`).
2. **Type-Check**: Run `npm run typecheck` (`tsc -p tsconfig.json && tsc -p tsconfig.scrapers.json`) — must pass with 0 errors under `strict: true`.
3. **File Size Check**: Verify all non-generated `.ts` source files are `<= 200` lines.
4. **Build Verification**: Run `npm run build` — verify `dist/index.html`, `dist/bundle.js`, `dist/style.css`, `dist/project.json`, `dist/preview.jpg`, and `dist/fonts/*.woff2` generate cleanly.
5. **Runtime Smoke Tests**:
   - Load `dist/bundle.js` in a simulated DOM/Wallpaper Engine harness verifying `window.wallpaperPropertyListener`, `wallpaperRegisterAudioListener`, media listeners, LRCLIB parser/karaoke logic, quote/wallpaper fallbacks, drag persistence, and all audio visualizer modes (including 50-move `dancer`) execute cleanly.
   - Verify `scripts/run-enrich.js` compiles and loads `scrapers/enrich.ts` cleanly without module/runtime errors.
6. **Docs Update**: Update `AGENTS.md` to reference `.ts` sources, `tsconfig.json`, `npm run typecheck`, and refactored folders.

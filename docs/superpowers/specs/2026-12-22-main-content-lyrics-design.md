# Main Content Element & LRCLIB Synced Lyrics Design

Date: 2026-12-22
Status: Approved

## Overview
Generalize the quotes overlay (`#typing`, now called the **Main Content** element in settings) to support three display modes: `quotes` (default), `lyrics` (live synced lyrics from `lrclib.net` via Wallpaper Engine Media Integration), and `none` (hidden), while keeping background wallpaper rotation, styling, and drag-and-drop positioning independent.

## Settings (`project.json`)
- Add `maincontentmode` (`combo`, default `"quotes"`) in `wallpaper_group` at `order: 125`:
  - `"Quotes"` (`"quotes"`)
  - `"Synced Lyrics (LRCLIB)"` (`"lyrics"`)
  - `"None (Hidden)"` (`"none"`)
- Update `quotefont`:
  - Keep the existing `quotefont` property key for preset backwards compatibility.
  - Rename its `text` label to `"Main Content Font Style"`.
  - Add `"condition": "maincontentmode.value != 'none'"`.
- Keep DOM element ID `#typing` so saved drag positions (`we4kw.elementPositions.typing`), font styles, and panel/text-shadow configuration carry over seamlessly.

## Architecture & Responsibilities

### 1. `services/lyrics-service.js`
Dedicated service owning Wallpaper Engine media integration, LRCLIB lookup/caching, LRC parsing, and playback synchronization:
- **Top-level Media Listeners** (registered once at script load):
  - `window.wallpaperRegisterMediaStatusListener`: tracks `mediaEnabled` (`event.enabled`).
  - `window.wallpaperRegisterMediaPropertiesListener`: tracks `title`, `artist`, `albumTitle`, `contentType`.
  - `window.wallpaperRegisterMediaPlaybackListener`: tracks `playbackState` against `window.wallpaperMediaIntegration` (`PLAYBACK_PLAYING = 1`, `PLAYBACK_PAUSED = 2`, `PLAYBACK_STOPPED = 0`).
  - `window.wallpaperRegisterMediaTimelineListener`: tracks `basePositionSec`, `durationSec`, `baseTimestampMs = performance.now()`, and `hasTimeline`.
- **LRCLIB Query & Caching**:
  - Primary fetch: `https://lrclib.net/api/get?artist_name=...&track_name=...` (with `AbortController` 6s timeout).
  - Fallback fetch (on HTTP 404 or missing `syncedLyrics`): `https://lrclib.net/api/search?q=...` using cleaned artist/title strings (stripping parenthetical/bracketed tags like `(Official Video)`, `[Lyrics]`, `- Topic`), picking the best candidate preferring `syncedLyrics` and matching duration when available.
  - Generation counter (`trackFetchGeneration`) discards stale responses after rapid skips.
  - In-memory `Map` cache (max 30 tracks) + `localStorage` cache under `we4kw.lyricsCache` (max 10 tracks) for offline resilience and instant replay.
- **LRC Parsing & Timeline Sync**:
  - Parse `[mm:ss.xx]` / `[mm:ss.xxx]` timestamps into `{ timeSec, text }[]`, expanding multi-timestamp lines and sorting ascending by `timeSec`.
  - Compute elapsed seconds as `basePositionSec + (performance.now() - baseTimestampMs) / 1000` while `PLAYBACK_PLAYING`. Freeze `basePositionSec` on `PLAYBACK_PAUSED`.
  - Run a 250ms `setInterval` sync tick only when `activeMode === 'lyrics'`, `playbackState === PLAYBACK_PLAYING`, parsed synced lines exist, `hasTimeline === true`, and `!isWallpaperPaused`.
  - Only touch DOM (`#typing`) when track metadata, fallback state, or active lyric line index changes.
- **Display & Fallback States (in `lyrics` mode)**:
  - **Stopped / empty title / media integration disabled**: hide `#typing` (`display: none`).
  - **Synced lyrics + timeline**: render compact track header (`♪ Artist — Title`) and 3-line window (previous dimmed, current highlighted, next dimmed).
  - **No synced lyrics or no timeline from player**:
    - Track header (`♪ Artist — Title`) + `"Instrumental"` if `instrumental === true`,
    - Or track header + compact `plainLyrics` snippet if available,
    - Or track header only while loading / when no lyrics exist.
  - Re-clamp `#typing` via `clampElementPosition('typing')` when content renders so dragged positions remain inside the viewport.

### 2. `script.js` Mode Coordination
- Maintain `mainContentMode = 'quotes'` (`'quotes' | 'lyrics' | 'none'`).
- `generateText()` continues handling `updateWallpaper(generation)` and `scheduleNextRotation(imageRotationTime)` in all modes, and only runs `fetchRandomQuote()` + `TypeIt` when `mainContentMode === 'quotes'`.
- Switching `maincontentmode` in `applyUserProperties`:
  - `'quotes'`: stops lyrics sync loop, ensures `#typing` is visible, and starts/renders a quote if none is currently displayed (or triggers quote render without interrupting an already-fresh wallpaper unless needed).
  - `'lyrics'`: cleans up TypeIt (`cleanupTypedInstance()`), enables lyrics mode (`setLyricsModeActive(true)`).
  - `'none'`: cleans up TypeIt, disables lyrics mode, and hides `#typing` (`display: none`).
- `setPaused(isPaused)` pauses/resumes lyrics sync ticks alongside clock, weather, countdown, and TypeIt.

### 3. `style.css`
- Add compact, theme-compatible styles for `.lyrics-header`, `.lyrics-lines`, `.lyrics-line`, `.lyrics-line.prev`, `.lyrics-line.current`, `.lyrics-line.next`, and `.lyrics-status` inside `#typing`, inheriting the user's `schemecolor` and `quotefont` while ensuring legible contrast in both `panel` and `shadow` modes.

### 4. Build & Verification
- Add `./services/lyrics-service.js` to `index.html` and `build.js`.
- Run `node build.js` to verify `dist/` generation.
- Verify via Node `vm` tests covering:
  - LRC parsing (single/multi timestamps, fractional seconds, sorting, empty lines).
  - Active lyric line binary/linear lookup and 3-line window rendering.
  - Timeline interpolation during playing, pause freeze, and stop/clear.
  - LRCLIB `/api/get` -> cleaned `/api/search` fallback, generation guard, and cache hits.
  - Mode switching (`quotes` / `lyrics` / `none`) and `project.json` validation.

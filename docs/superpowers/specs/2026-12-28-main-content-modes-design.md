# Main Content Modes: About This Wallpaper & On This Day in History

Date: 2026-12-28
Status: Approved

## Overview

Expand the **Main Content** (`maincontentmode` / `#typing`) overlay with two new typewriter-driven modes alongside the existing `quotes`, `lyrics`, and `none` options:

1. **About This Wallpaper (`photostory`)** — Displays the title/location and photographer credit of the active Bing Daily or Windows Spotlight 4K wallpaper, enriched with a concise 1–2 sentence Wikipedia backstory (cached in `localStorage`) and degrading cleanly offline to title/location + credit.
2. **On This Day in History (`onthisday`)** — Displays curated historical events for the user's current calendar date (`MM/DD`) from Wikipedia's CORS-open On This Day feed (cached once per calendar day in `localStorage`), backed by a build-injected 366-day gzipped offline catalog (`ON_THIS_DAY_POOL_GZ`) so cold offline boots always render date-accurate history.

Both modes reuse `#typing`, a unified `TypewriterCard` TypeIt pipeline, and existing font, overlay panel/shadow, scheme color, pause, and desktop drag-and-drop systems.

---

## Settings (`project.json`)

Update `general.properties.maincontentmode.options` (`order: 30`, default `"quotes"`):

- `"Quotes"` (`"quotes"`)
- `"About This Wallpaper"` (`"photostory"`)
- `"On This Day in History"` (`"onthisday"`)
- `"Synced Lyrics (LRCLIB)"` (`"lyrics"`)
- `"None (Hidden)"` (`"none"`)

No new `project.json` keys are required:
- `quotefont` already uses `"condition": "maincontentmode.value != 'none'"` and styles `#typing` across all four visible modes.
- `lyricseffect`, `lyricsoffset`, and `lyrics_tip` retain `"condition": "maincontentmode.value == 'lyrics'"`.
- Locked Workshop keys (`type`, `file`, `preview`, `version`, `workshopid`, `workshopurl`, `tags`, `contentrating`, `ratingsex`, `ratingviolence`) remain untouched.

---

## Architecture & Components

### 1. Unified `TypewriterCard` Renderer (`services/quote-renderer.ts`)

Generalize `quote-renderer.ts` to render any typewriter-based Main Content mode (`'quotes' | 'photostory' | 'onthisday'`) through a single TypeIt lifecycle:

```ts
export type TypewriterContentMode = 'quotes' | 'photostory' | 'onthisday';
export type MainContentMode = TypewriterContentMode | 'lyrics' | 'none';

export interface TypewriterCard {
  headline?: string;
  body?: string;
  footer?: string;
}
```

- **Rendering rules (`renderMainContent(wallpaperHint?: WallpaperData)`):**
  - Increment `quoteGeneration` and call `cleanupTypedInstance()` before fetching or typing so rapid `🎲` clicks or mode switches cancel stale work.
  - Resolve a `TypewriterCard` for the active mode:
    - `'quotes'`: `{ body: quoteObj.quote, footer: '- ' + quoteObj.author }`
    - `'photostory'`: `await buildPhotoStoryCard(wallpaperHint ?? getActiveWallpaper())`
    - `'onthisday'`: `await fetchOnThisDayCard()`
  - Re-verify `myQuoteGen === quoteGeneration` and `mainContentMode === expectedMode` after async resolution.
  - Escape every present field with `escapeHtml()`.
  - Type non-empty fields in order (`<strong>headline</strong>`, `body`, `<strong>footer</strong>`) separated by `.break()`, at `speed: 40` after an initial `.pause(500)`.
  - Remove `.ti-cursor` and cancel its CSS animations on completion, honor `isWallpaperPausedState()` via `freezeTypedInstance()`, and call `clampElementPosition('typing')`.

### 2. Wallpaper Metadata & Active Wallpaper State (`services/wallpaper-service.ts`, `services/wallpaper-rotation.ts`)

Extend `WallpaperData` to carry feed metadata:

```ts
export interface WallpaperData {
  url: string;
  color: string;
  title?: string;
  copyright?: string;
  searchQuery?: string;
}
```

- **Feed extraction (`services/wallpaper-service.ts`):**
  - **`bing.biturl.top`:** Parse `data.copyright` (e.g. `"Sas Bahu Temple, Gwalior Fort, Madhya Pradesh, India (© ImagesofIndia/Shutterstock)"`) by splitting a trailing parenthetical `(© ...)` / `(Copyright ...)` into `title` and `copyright`. Extract the `q` query parameter from `data.copyright_link` (when present) into `searchQuery`.
  - **`peapix.com/bing/feed` & `peapix.com/spotlight/feed`:** Select a candidate item object (excluding `lastWallpaperUrl` when more than one valid item exists) and populate `url` (`imageUrl || fullUrl`), `title` (`item.title?.trim()`), and `copyright` (`item.copyright?.trim()`).
  - **`FALLBACK_WALLPAPER` (`./preview.jpg`):** `{ url: './preview.jpg', color: '#0a0a0a', title: 'Curated 4K Landscape', copyright: 'Bundled Offline Wallpaper' }`.
  - **`we4kw.lastWallpaper` (`localStorage`):** Persist and restore optional `title`, `copyright`, and `searchQuery` fields while remaining backward-compatible with previously stored `{ url, color }` records.
- **Resolved preload tracking (`services/wallpaper-rotation.ts`):**
  - Maintain `activeWallpaper: WallpaperData` (initialized from `getCachedWallpaper() || FALLBACK_WALLPAPER`) and export `getActiveWallpaper(): WallpaperData`.
  - Change `updateWallpaper()` to return `Promise<WallpaperData>` representing the image that **actually** succeeded preloading (primary candidate -> `getCachedWallpaper()` -> `FALLBACK_WALLPAPER`), updating `activeWallpaper` when applied to `#bg` so `photostory` never describes an image that failed to load.

### 3. Photo Story Provider (`services/photo-story-service.ts`)

Transforms the active `WallpaperData` into a `TypewriterCard`:

- **Headline & Footer:**
  - `headline`: `wallpaper.title?.trim() || 'Saved 4K Wallpaper'`.
  - `footer`: normalized `wallpaper.copyright?.trim()` prefixed with `'— '` (omitted if empty).
- **Wikipedia Backstory Enrichment:**
  - Skip network lookup when `wallpaper.url === FALLBACK_WALLPAPER.url` or when neither `wallpaper.searchQuery` nor `wallpaper.title` is present (legacy uncached offline upgrade).
  - Compute normalized cache key `(wallpaper.searchQuery || wallpaper.title).trim().toLowerCase()`.
  - Check `localStorage` key `we4kw.photoStories` (MRU array of `{ key: string; extract: string }`, max `25` entries).
  - On cache miss, query MediaWiki's CORS-open Action API (`Access-Control-Allow-Origin: *` from `Origin: null`) in a single request with a 5000ms `AbortController` timeout:
    `https://en.wikipedia.org/w/api.php?action=query&format=json&origin=*&prop=extracts&exintro=1&explaintext=1&exsentences=2&generator=search&gsrsearch=<encodedQuery>&gsrlimit=1`
  - **Extract validation & trimming:**
    - Pick the page result with `index === 1` (top search hit).
    - Reject empty extracts or disambiguation leads matching `/\bmay refer to\b/i`.
    - Trim whitespace and cap length at `<= 45` words, preferring complete sentence boundaries if the first sentence already fits within 45 words and truncating cleanly with `...` at a word boundary otherwise.
    - Cache confirmed empty/disambiguation results as `extract: ""` so the same photo does not re-query repeatedly; **do not** cache network timeouts or HTTP failures so offline sessions recover once connectivity returns.
  - Return `{ headline, body: extract || undefined, footer }`.

### 4. On This Day Provider & 366-Day Offline Catalog (`services/on-this-day-service.ts`, `catalogs/on-this-day-catalog.json`, `scrapers/enrich-on-this-day.ts`, `build.js`)

Provides date-matched historical cards for the local calendar date:

```ts
export interface OnThisDayEntry {
  year: number; // Negative integers represent BCE (e.g. -44 => "44 BCE")
  text: string; // Concise plain-text summary (<= 45 words)
}
```

- **Offline Catalog & Build Injection:**
  - `catalogs/on-this-day-catalog.json` stores `Record<string, OnThisDayEntry[]>` keyed by zero-padded `"MM-DD"` across all 366 dates (`"01-01"` through `"12-31"`, including `"02-29"`), with 2–4 landmark historical events per date (pre-trimmed to `<= 45` words).
  - `scrapers/enrich-on-this-day.ts` (executed offline via `npm run enrich:history` / `scripts/run-enrich-history.js` and typechecked by `tsconfig.scrapers.json`, never bundled into `dist/`) fetches and normalizes Wikipedia's `onthisday/selected/{MM}/{DD}` feed across all 366 dates to populate or refresh `catalogs/on-this-day-catalog.json`.
  - `build.js` validates `catalogs/on-this-day-catalog.json`, gzips it at level 9 into base64, and injects `const ON_THIS_DAY_POOL_GZ = "...";` in the `dist/bundle.js` banner alongside `GOODREADS_QUOTES_POOL_GZ` (declared in `types/wallpaper-engine.d.ts`).
- **Runtime Resolution & Daily Cache (`we4kw.onThisDay`):**
  - Read local `now = new Date()`, deriving `monthDay = "${MM}-${DD}"` (e.g. `"12-28"`) and display date `"${MON} ${D}"` (uppercase 3-letter English month, e.g. `"DEC 28"`).
  - Check `localStorage` key `we4kw.onThisDay` (`{ monthDay: string; events: OnThisDayEntry[] }`):
    - **Same-day cache hit:** when `cached.monthDay === monthDay && cached.events.length > 0`, reuse `cached.events` immediately with zero network requests.
    - **Cache miss or midnight date rollover:** fetch `https://en.wikipedia.org/api/rest_v1/feed/onthisday/selected/${MM}/${DD}` (verified `Access-Control-Allow-Origin: *` from `Origin: null`, 6000ms `AbortController` timeout). Normalize `data.selected` items with finite `year` and non-empty `text` (trimmed to `<= 45` words, capped at 30 items) and overwrite `we4kw.onThisDay`.
    - **Offline fallback:** if the live fetch fails or returns no valid events, lazily decompress `ON_THIS_DAY_POOL_GZ` via `DecompressionStream('gzip')` (memoized in memory once decoded) and look up `catalog[monthDay]`. If the catalog is also empty or unavailable, return `{ headline: "ON THIS DAY · ${MON} ${D}", body: "No historical events available offline." }`.
  - **Shuffled non-repeating selection:** maintain a module-level `DeckState<OnThisDayEntry>` tagged with `activeDeckMonthDay`. Reset the deck whenever `activeDeckMonthDay !== monthDay`, then pick via `drawFromShuffledDeck(pool, deckState, 'text')`.
  - **Formatting:** format `year` as `year < 0 ? "${Math.abs(year)} BCE" : String(year)` and return:
    `{ headline: "ON THIS DAY · ${MON} ${D}, ${formattedYear}", body: pick.text }`.

### 5. Mode Coordination & Lifecycle (`services/property-handler.ts`, `services/quote-renderer.ts`)

- **Rotation & `🎲` Randomize (`generateText()`):**
  - `'quotes'` and `'onthisday'`: run `updateWallpaper(...)` and `renderMainContent()` concurrently via `Promise.all`.
  - `'photostory'`: await `const resolvedWallpaper = await updateWallpaper(...)` first, then run `await renderMainContent(resolvedWallpaper)` if `generation === renderGeneration`.
  - `'lyrics'` and `'none'`: run `updateWallpaper(...)` only (unchanged).
- **Live Property Changes (`applyMainContentMode(nextMode)`):**
  - `'lyrics'`: cancel typewriter generation, clean up TypeIt, clear `#typing`, call `setLyricsModeActive(true)`.
  - `'none'`: cancel typewriter generation, call `setLyricsModeActive(false)`, clean up TypeIt, hide `#typing`.
  - `'quotes' | 'photostory' | 'onthisday'`: call `setLyricsModeActive(false)`, ensure `#typing` is visible, and when `!getIsInitialLoad() && modeChanged`, call `void renderMainContent(getActiveWallpaper())` so the new card types immediately without reloading the current wallpaper.
- **Pause & Performance Compliance:**
  - Zero background polling intervals are added; network calls happen strictly on rotation, `🎲` click, or manual mode switch.
  - `setPaused(true)` freezes active TypeIt typing across all three typewriter modes via `freezeTypedInstance()`, and `setPaused(false)` resumes via `unfreezeTypedInstance()`.
  - All `localStorage` keys use the `we4kw.*` namespace (`we4kw.lastWallpaper`, `we4kw.photoStories`, `we4kw.onThisDay`) with bounded sizes.

---

## Testing & Verification

1. **Unit Tests (`npm test` via `scripts/run-tests.js`):**
   - `wallpaper-service`: Bing `copyright` + `copyright_link` (`?q=`) parsing, Peapix `title`/`copyright` extraction, and backward-compatible `we4kw.lastWallpaper` persistence.
   - `photo-story-service`: single-call Wikipedia extract parsing, `<= 45`-word sentence trimming, disambiguation rejection, 25-entry MRU `we4kw.photoStories` caching, transient failure non-caching, and offline fallback to headline + credit.
   - `on-this-day-service`: live Wikipedia On This Day parsing, BCE/CE year formatting, same-day `we4kw.onThisDay` cache reuse (zero extra fetches), midnight date rollover deck/cache reset, and 366-day (`02-29` included) `ON_THIS_DAY_POOL_GZ` offline fallback.
   - `quote-renderer` & `property-handler`: `TypewriterCard` multi-line HTML escaping/rendering, `photostory` resolved-wallpaper ordering, and switching across all 5 `maincontentmode` values.
2. **Static & Build Verification:**
   - `npm run typecheck` passes across `tsconfig.json`, `tsconfig.scrapers.json`, and `tsconfig.tests.json`.
   - `npm run build` injects both `GOODREADS_QUOTES_POOL_GZ` and `ON_THIS_DAY_POOL_GZ` into `dist/bundle.js` and emits valid `dist/project.json`.

# Main Content Modes (About This Wallpaper & On This Day) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add two offline-resilient typewriter Main Content modes — **About This Wallpaper** (`photostory`) and **On This Day in History** (`onthisday`) — to `#typing` and `project.json`.

**Architecture:** Generalize `services/quote-renderer.ts` to render a unified `TypewriterCard` (`{ headline?, body?, footer? }`) across `quotes`, `photostory`, and `onthisday`. Extend `WallpaperData` and `updateWallpaper()` to preserve Bing/Peapix metadata for whichever image actually succeeds preloading, enrich `photostory` via a single CORS-open MediaWiki extract query with a 25-entry `localStorage` MRU cache, and power `onthisday` with Wikipedia's CORS-open daily feed cached once per calendar day plus a build-injected 366-day gzipped offline catalog (`ON_THIS_DAY_POOL_GZ`).

**Tech Stack:** TypeScript (`strict: true`), `esbuild` `^0.28.1`, `typeit` `^8.8.7`, Node.js `v22+` (`node:test`, `node:assert/strict`, `zlib`), Wallpaper Engine CEF runtime.

**Spec:** [2026-12-28-main-content-modes-design.md](file:///d:/Sources/wallpaper-engine-4k-wallpapers/docs/superpowers/specs/2026-12-28-main-content-modes-design.md)

## Global Constraints

- Every `.ts` file in `services/` and `scrapers/` MUST stay `<= 200` lines.
- Strict TypeScript compilation MUST pass across all three configs: `npm run typecheck` (`tsc -p tsconfig.json && tsc -p tsconfig.scrapers.json && tsc -p tsconfig.tests.json`).
- Browser runtime modules (`script.ts`, `services/**/*.ts`) MUST NOT import Node built-ins (`fs`, `path`, `process`, `__dirname`), and scraper modules (`scrapers/**/*.ts`) MUST NOT import browser DOM modules from `services/`.
- All `fetch()` calls in browser services MUST use `AbortController` timeouts (`fetchJsonWithTimeout`), CORS-open endpoints (`Access-Control-Allow-Origin: *` from `Origin: null`), bounded `we4kw.*` `localStorage` caches, and complete offline fallbacks.
- Never alter locked Workshop keys in `project.json` (`type`, `file`, `preview`, `version`, `workshopid`, `workshopurl`, `tags`, `contentrating`, `ratingsex`, `ratingviolence`) and never edit `dist/` directly.
- On Windows, run shell commands via Git Bash with Scoop/.NET prepended to `PATH` (`export PATH="$HOME/scoop/shims:/c/Program Files/dotnet:$PATH"`).

## Planned File Map

- Modify: `types/wallpaper-engine.d.ts` — declare `ON_THIS_DAY_POOL_GZ` and `OnThisDayEntry`.
- Create: `services/text-utils.ts` — `escapeHtml`, `cleanWikiPlainText`, `trimToWordLimit`, and `decodeGzipBase64Json`.
- Modify: `services/wallpaper-service.ts` — parse & cache `title`, `copyright`, and `searchQuery` from Bing and Peapix feeds.
- Modify: `services/wallpaper-rotation.ts` — track `activeWallpaper`, export `getActiveWallpaper()`, and return the resolved `WallpaperData` from `updateWallpaper()`.
- Create: `services/photo-story-service.ts` — `TypewriterCard` type, single-call MediaWiki extract fetcher, disambiguation filter, and `we4kw.photoStories` 25-entry MRU cache.
- Create: `scrapers/on-this-day-scraper.ts` — fetch and normalize 366 calendar dates (`01-01`..`12-31`, including `02-29`) from Wikipedia into `catalogs/on-this-day-catalog.json`.
- Create: `scrapers/enrich-history.ts` — CLI entry invoking `refreshOnThisDayCatalog`.
- Create: `scripts/run-enrich-history.js` — `esbuild` + `vm` runner mirroring `scripts/run-enrich.js`.
- Create: `catalogs/on-this-day-catalog.json` — generated 366-day offline historical events catalog.
- Modify: `package.json` — add `"enrich:history": "node scripts/run-enrich-history.js"`.
- Modify: `build.js` — compress `catalogs/on-this-day-catalog.json` and inject `ON_THIS_DAY_POOL_GZ` into `dist/bundle.js`.
- Create: `services/on-this-day-service.ts` — daily `we4kw.onThisDay` cache, live Wikipedia `onthisday/selected` fetch, midnight deck rollover, and `ON_THIS_DAY_POOL_GZ` offline fallback.
- Modify: `services/quote-renderer.ts` — render `TypewriterCard` across `quotes`, `photostory`, and `onthisday`, sequencing `photostory` after `updateWallpaper()` resolves.
- Modify: `services/property-handler.ts` — switch immediately across all 5 `maincontentmode` values without reloading the wallpaper.
- Modify: `project.json` — add `"photostory"` and `"onthisday"` options to `maincontentmode`.
- Create tests:
  - `tests/text-utils.test.ts`
  - `tests/wallpaper-metadata.test.ts`
  - `tests/photo-story-service.test.ts`
  - `tests/on-this-day-scraper.test.ts`
  - `tests/on-this-day-service.test.ts`
  - `tests/main-content-modes.test.ts`

---

### Task 1: Shared Text, Pronunciation & Gzip Helpers

**Files:**
- Modify: `types/wallpaper-engine.d.ts:1-10`
- Create: `services/text-utils.ts`
- Test: `tests/text-utils.test.ts`

**Interfaces:**
- Produces:
  - Ambient `OnThisDayEntry` (`{ year: number; text: string }`) and `declare const ON_THIS_DAY_POOL_GZ: string;` in `types/wallpaper-engine.d.ts`
  - `escapeHtml(str: string): string`
  - `cleanWikiPlainText(text: string): string`
  - `trimToWordLimit(text: string, maxWords?: number): string`
  - `decodeGzipBase64Json<T>(base64Gz: string): Promise<T | null>`

- [ ] **Step 1: Write the failing test in `tests/text-utils.test.ts`**

```ts
import assert from 'node:assert/strict';
import test from 'node:test';
import zlib from 'node:zlib';
import {
  cleanWikiPlainText,
  decodeGzipBase64Json,
  escapeHtml,
  trimToWordLimit
} from '../services/text-utils';

test('escapeHtml escapes &, <, >, ", and single quotes', () => {
  assert.equal(
    escapeHtml(`Tom & "Jerry" <script>'x'</script>`),
    'Tom &amp; &quot;Jerry&quot; &lt;script&gt;&#39;x&#39;&lt;/script&gt;'
  );
});

test('cleanWikiPlainText strips IPA pronunciation parentheticals and collapses whitespace', () => {
  const raw =
    'Gwalior (pronounced [ɡʋɑːlɪjəɾ] ) is a historic city (/ˈɡwɑːliɔːr/; Hindi: ग्वालियर) in Madhya Pradesh.';
  assert.equal(cleanWikiPlainText(raw), 'Gwalior is a historic city in Madhya Pradesh.');
});

test('trimToWordLimit keeps complete sentences when sentence 1 fits within maxWords', () => {
  const text =
    'Yellowstone was established in 1872 as the first national park. ' +
    'It spans Wyoming, Montana, and Idaho across volcanic plateaus and geothermal basins with hundreds of geysers.';
  const trimmed = trimToWordLimit(text, 20);
  assert.equal(trimmed, 'Yellowstone was established in 1872 as the first national park.');
});

test('trimToWordLimit truncates with ellipsis at word boundary when first sentence exceeds maxWords', () => {
  const longSentence =
    'One two three four five six seven eight nine ten eleven twelve.';
  assert.equal(trimToWordLimit(longSentence, 7), 'One two three four five six seven...');
});

test('decodeGzipBase64Json decompresses a base64 gzipped JSON payload', async () => {
  const sample = { '12-28': [{ year: 1895, text: 'Lumiere brothers screening.' }] };
  const gz = zlib.gzipSync(Buffer.from(JSON.stringify(sample), 'utf8')).toString('base64');
  const decoded = await decodeGzipBase64Json<typeof sample>(gz);
  assert.deepEqual(decoded, sample);
  assert.equal(await decodeGzipBase64Json('not-valid-base64!!!'), null);
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test -- tests/text-utils.test.ts`
Expected: FAIL with `Could not resolve "../services/text-utils"`.

- [ ] **Step 3: Add ambient types to `types/wallpaper-engine.d.ts` and implement `services/text-utils.ts`**

Update the top of `types/wallpaper-engine.d.ts` (lines 1–8):

```ts
interface QuoteEntry {
  quote: string;
  author: string;
}

interface OnThisDayEntry {
  year: number;
  text: string;
}

declare const GOODREADS_QUOTES_POOL_GZ: string;
declare const ON_THIS_DAY_POOL_GZ: string;
```

Create `services/text-utils.ts`:

```ts
export function escapeHtml(str: string): string {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Removes parenthetical pronunciation/non-Latin glosses that render poorly in
 * bundled Latin-only monospace fonts, and normalizes spaces.
 */
export function cleanWikiPlainText(text: string): string {
  return text
    .replace(/\s*\((?:[^()]*?(?:pronounced|\/[^/]+\/|\[[^\]]+\]|[^\u0000-\u024F\u1E00-\u1EFF\s.,;:'"?!-]))[^()]*\)/gi, '')
    .replace(/\s*\(\s*\)/g, '')
    .replace(/\s+/g, ' ')
    .replace(/\s+([.,;:?!])/g, '$1')
    .trim();
}

function countWords(text: string): number {
  const trimmed = text.trim();
  return trimmed.length === 0 ? 0 : trimmed.split(/\s+/).length;
}

/**
 * Caps text to `maxWords`, preferring complete sentence boundaries when at
 * least the first sentence fits within the budget.
 */
export function trimToWordLimit(text: string, maxWords = 45): string {
  const cleaned = text.replace(/\s+/g, ' ').trim();
  if (cleaned.length === 0 || countWords(cleaned) <= maxWords) {
    return cleaned;
  }

  const sentences = cleaned.match(/[^.!?]+[.!?]+(?=\s|$)|[^.!?]+$/g);
  if (sentences && sentences.length > 1) {
    let acc = '';
    for (const rawSentence of sentences) {
      const sentence = rawSentence.trim();
      if (!sentence) continue;
      const candidate = acc ? `${acc} ${sentence}` : sentence;
      if (countWords(candidate) <= maxWords) {
        acc = candidate;
      } else {
        break;
      }
    }
    if (acc.length > 0) {
      return acc;
    }
  }

  const words = cleaned.split(/\s+/).slice(0, maxWords);
  const joined = words.join(' ').replace(/[.,;:!?-]+$/, '');
  return `${joined}...`;
}

export async function decodeGzipBase64Json<T>(base64Gz: string): Promise<T | null> {
  if (
    !base64Gz ||
    typeof DecompressionStream !== 'function' ||
    typeof atob !== 'function'
  ) {
    return null;
  }
  try {
    const binary = atob(base64Gz);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    const stream = new Blob([bytes])
      .stream()
      .pipeThrough(
        new DecompressionStream('gzip') as unknown as TransformStream<Uint8Array, Uint8Array>
      );
    return (await new Response(stream).json()) as T;
  } catch {
    return null;
  }
}
```

- [ ] **Step 4: Run test and typecheck to verify they pass**

Run: `npm test -- tests/text-utils.test.ts && npm run typecheck`
Expected: PASS (5 tests passing, 0 TypeScript errors).

- [ ] **Step 5: Commit**

```bash
git add types/wallpaper-engine.d.ts services/text-utils.ts tests/text-utils.test.ts
git commit -m "feat(text): add wiki plain-text cleaner, word-limit trimmer, and gzip JSON helper"
```

---

### Task 2: Wallpaper Metadata Extraction & Resolved Active Wallpaper Tracking

**Files:**
- Modify: `services/wallpaper-service.ts`
- Modify: `services/wallpaper-rotation.ts`
- Test: `tests/wallpaper-metadata.test.ts`

**Interfaces:**
- Produces:
  - `WallpaperData` (`{ url: string; color: string; title?: string; copyright?: string; searchQuery?: string }`)
  - `parseBingCopyrightMetadata(rawCopyright?: unknown, rawCopyrightLink?: unknown): { title?: string; copyright?: string; searchQuery?: string }`
  - `getActiveWallpaper(): WallpaperData` in `services/wallpaper-rotation.ts`
  - `updateWallpaper(_generation: number, isCurrentGen: () => boolean): Promise<WallpaperData>` returning the resolved `WallpaperData` that actually preloaded.

- [ ] **Step 1: Write the failing test in `tests/wallpaper-metadata.test.ts`**

```ts
import assert from 'node:assert/strict';
import test from 'node:test';
import {
  FALLBACK_WALLPAPER,
  fetchRandomWallpaper,
  getCachedWallpaper,
  parseBingCopyrightMetadata,
  saveCachedWallpaper,
  setWallpaperSource
} from '../services/wallpaper-service';

function createFakeLocalStorage(): Storage {
  const store = new Map<string, string>();
  return {
    get length() { return store.size; },
    clear() { store.clear(); },
    getItem(key: string) { return store.get(key) ?? null; },
    key(index: number) { return Array.from(store.keys())[index] ?? null; },
    removeItem(key: string) { store.delete(key); },
    setItem(key: string, value: string) { store.set(key, value); }
  };
}

test('parseBingCopyrightMetadata splits title, copyright credit, and copyright_link ?q=', () => {
  const parsed = parseBingCopyrightMetadata(
    'Sas Bahu Temple, Gwalior Fort, Madhya Pradesh, India (© ImagesofIndia/Shutterstock)',
    'https://www.bing.com/search?q=Gwalior+fort%2c+Madhya+Pradesh&form=hpcapt'
  );
  assert.deepEqual(parsed, {
    title: 'Sas Bahu Temple, Gwalior Fort, Madhya Pradesh, India',
    copyright: '© ImagesofIndia/Shutterstock',
    searchQuery: 'Gwalior fort, Madhya Pradesh'
  });
});

test('saveCachedWallpaper and getCachedWallpaper preserve metadata and tolerate legacy {url,color}', () => {
  const prevStorage = globalThis.localStorage;
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: createFakeLocalStorage()
  });

  try {
    localStorage.setItem('we4kw.lastWallpaper', JSON.stringify({ url: 'https://x/legacy.jpg', color: '#123456' }));
    assert.deepEqual(getCachedWallpaper(), { url: 'https://x/legacy.jpg', color: '#123456' });

    saveCachedWallpaper({
      url: 'https://x/new.jpg',
      color: '#555555',
      title: 'Mount Rainier, Washington',
      copyright: '© Jane Doe',
      searchQuery: 'Mount Rainier'
    });
    assert.deepEqual(getCachedWallpaper(), {
      url: 'https://x/new.jpg',
      color: '#555555',
      title: 'Mount Rainier, Washington',
      copyright: '© Jane Doe',
      searchQuery: 'Mount Rainier'
    });
  } finally {
    Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: prevStorage });
  }
});

test('fetchRandomWallpaper extracts metadata from Bing and Peapix Spotlight feeds', async () => {
  const prevFetch = globalThis.fetch;
  try {
    setWallpaperSource('bing');
    globalThis.fetch = (async () => ({
      ok: true,
      json: async () => ({
        url: 'https://www.bing.com/th?id=OHR.Test_UHD.jpg',
        copyright: 'Moraine Lake, Banff National Park, Canada (© Test Author/Getty)',
        copyright_link: 'https://www.bing.com/search?q=Moraine+Lake&form=hpcapt'
      })
    })) as unknown as typeof fetch;

    const bingWp = await fetchRandomWallpaper();
    assert.equal(bingWp.url, 'https://www.bing.com/th?id=OHR.Test_UHD.jpg');
    assert.equal(bingWp.title, 'Moraine Lake, Banff National Park, Canada');
    assert.equal(bingWp.copyright, '© Test Author/Getty');
    assert.equal(bingWp.searchQuery, 'Moraine Lake');

    setWallpaperSource('spotlight');
    globalThis.fetch = (async () => ({
      ok: true,
      json: async () => [
        {
          title: 'Seattle skyline across Elliott Bay, Washington',
          copyright: '© Mike Reid Photography',
          imageUrl: 'https://img.peapix.com/seattle_uhd.jpg'
        }
      ]
    })) as unknown as typeof fetch;

    const spotWp = await fetchRandomWallpaper();
    assert.equal(spotWp.url, 'https://img.peapix.com/seattle_uhd.jpg');
    assert.equal(spotWp.title, 'Seattle skyline across Elliott Bay, Washington');
    assert.equal(spotWp.copyright, '© Mike Reid Photography');
    assert.ok(FALLBACK_WALLPAPER.title && FALLBACK_WALLPAPER.copyright);
  } finally {
    globalThis.fetch = prevFetch;
    setWallpaperSource('bing');
  }
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test -- tests/wallpaper-metadata.test.ts`
Expected: FAIL (`parseBingCopyrightMetadata` is not exported and metadata fields are undefined).

- [ ] **Step 3: Update `services/wallpaper-service.ts` and `services/wallpaper-rotation.ts`**

Replace `services/wallpaper-service.ts` with:

```ts
export type WallpaperSource = 'bing' | 'spotlight';
export interface WallpaperData {
  url: string;
  color: string;
  title?: string;
  copyright?: string;
  searchQuery?: string;
}
export interface DeckState<T> { deck: T[]; lastKey: string; }

let currentWallpaperSource: WallpaperSource = 'bing';
let lastWallpaperUrl = '';

const STORAGE_KEY_LAST_WALLPAPER = 'we4kw.lastWallpaper';
export const FALLBACK_WALLPAPER: WallpaperData = {
  url: './preview.jpg',
  color: '#0a0a0a',
  title: 'Curated 4K Landscape',
  copyright: 'Bundled Offline Wallpaper'
};
const PEAPIX_BING_COUNTRIES = ['us', 'gb', 'de', 'fr', 'jp', 'ca', 'au', 'in'] as const;

export function drawFromShuffledDeck<T, K extends keyof T>(
  pool: ReadonlyArray<T>,
  deckState: DeckState<T>,
  keyProp: K
): T | null {
  if (!Array.isArray(pool) || pool.length === 0) return null;
  if (deckState.deck.length === 0) {
    deckState.deck = pool.slice();
    for (let i = deckState.deck.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = deckState.deck[i];
      deckState.deck[i] = deckState.deck[j];
      deckState.deck[j] = tmp;
    }
    const lastIdx = deckState.deck.length - 1;
    if (deckState.deck.length > 1 && String(deckState.deck[lastIdx][keyProp]) === deckState.lastKey) {
      const swapIdx = Math.floor(Math.random() * lastIdx);
      const tmp = deckState.deck[lastIdx];
      deckState.deck[lastIdx] = deckState.deck[swapIdx];
      deckState.deck[swapIdx] = tmp;
    }
  }
  const pick = deckState.deck.pop();
  if (!pick) return null;
  deckState.lastKey = String(pick[keyProp]);
  return pick;
}

export async function fetchJsonWithTimeout<T = unknown>(url: string, timeoutMs = 8000): Promise<T> {
  const controller = new AbortController();
  const timerId = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, { signal: controller.signal });
    if (!response.ok) throw new Error(`HTTP ${response.status} from ${url}`);
    return (await response.json()) as T;
  } finally {
    clearTimeout(timerId);
  }
}

export function parseBingCopyrightMetadata(
  rawCopyright?: unknown,
  rawCopyrightLink?: unknown
): { title?: string; copyright?: string; searchQuery?: string } {
  const out: { title?: string; copyright?: string; searchQuery?: string } = {};
  if (typeof rawCopyright === 'string' && rawCopyright.trim().length > 0) {
    const trimmed = rawCopyright.trim();
    const match = trimmed.match(/^(.*?)\s*\(((?:©|Copyright\b)[^()]*)\)\s*$/i);
    if (match) {
      if (match[1].trim()) out.title = match[1].trim();
      if (match[2].trim()) out.copyright = match[2].trim();
    } else {
      out.title = trimmed;
    }
  }
  if (typeof rawCopyrightLink === 'string' && rawCopyrightLink.length > 0) {
    try {
      const q = new URL(rawCopyrightLink, 'https://www.bing.com').searchParams.get('q');
      if (q && q.trim().length > 0) out.searchQuery = q.trim();
    } catch {
      // Ignore malformed URLs
    }
  }
  return out;
}

export function getCachedWallpaper(): WallpaperData | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_LAST_WALLPAPER);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (parsed && typeof parsed === 'object' && 'url' in parsed) {
      const rec = parsed as Record<string, unknown>;
      if (typeof rec.url === 'string' && rec.url.length > 0) {
        const result: WallpaperData = {
          url: rec.url,
          color: typeof rec.color === 'string' ? rec.color : FALLBACK_WALLPAPER.color
        };
        if (typeof rec.title === 'string' && rec.title.trim()) result.title = rec.title.trim();
        if (typeof rec.copyright === 'string' && rec.copyright.trim()) result.copyright = rec.copyright.trim();
        if (typeof rec.searchQuery === 'string' && rec.searchQuery.trim()) result.searchQuery = rec.searchQuery.trim();
        return result;
      }
    }
  } catch {
    // Ignore malformed or unavailable localStorage
  }
  return null;
}

export function saveCachedWallpaper(wallpaperData: WallpaperData): void {
  try {
    if (wallpaperData && wallpaperData.url && wallpaperData.url !== FALLBACK_WALLPAPER.url) {
      localStorage.setItem(STORAGE_KEY_LAST_WALLPAPER, JSON.stringify(wallpaperData));
    }
  } catch {
    // Ignore storage quota errors
  }
}

export function setWallpaperSource(source: WallpaperSource | string): void {
  currentWallpaperSource = source === 'spotlight' ? 'spotlight' : 'bing';
}

export function getWallpaperSource(): WallpaperSource {
  return currentWallpaperSource;
}

function pickFromPeapixFeed(feed: unknown): WallpaperData | null {
  if (!Array.isArray(feed) || feed.length === 0) return null;
  const items: WallpaperData[] = [];
  for (const item of feed) {
    if (!item || typeof item !== 'object') continue;
    const rec = item as { imageUrl?: unknown; fullUrl?: unknown; title?: unknown; copyright?: unknown };
    const url = typeof rec.imageUrl === 'string' && rec.imageUrl ? rec.imageUrl
      : typeof rec.fullUrl === 'string' && rec.fullUrl ? rec.fullUrl : '';
    if (!url) continue;
    const entry: WallpaperData = { url, color: '#555555' };
    if (typeof rec.title === 'string' && rec.title.trim()) entry.title = rec.title.trim();
    if (typeof rec.copyright === 'string' && rec.copyright.trim()) entry.copyright = rec.copyright.trim();
    items.push(entry);
  }
  if (items.length === 0) return null;
  const candidates = items.length > 1 ? items.filter((it) => it.url !== lastWallpaperUrl) : items;
  const chosen = candidates[Math.floor(Math.random() * candidates.length)];
  lastWallpaperUrl = chosen.url;
  return chosen;
}

async function fetchBingWallpaper(): Promise<WallpaperData> {
  try {
    const data = await fetchJsonWithTimeout<{ url?: unknown; copyright?: unknown; copyright_link?: unknown }>(
      'https://bing.biturl.top/?resolution=UHD&format=json&index=0&mkt=random',
      8000
    );
    if (data && typeof data.url === 'string' && data.url.length > 0) {
      lastWallpaperUrl = data.url;
      return {
        url: data.url,
        color: '#555555',
        ...parseBingCopyrightMetadata(data.copyright, data.copyright_link)
      };
    }
  } catch (err) {
    console.warn('Primary Bing API failed, trying Peapix Bing feed:', err);
  }

  const country = PEAPIX_BING_COUNTRIES[Math.floor(Math.random() * PEAPIX_BING_COUNTRIES.length)];
  const feed = await fetchJsonWithTimeout<unknown>(`https://peapix.com/bing/feed?country=${country}`, 8000);
  const picked = pickFromPeapixFeed(feed);
  if (picked) return picked;
  throw new Error('No Bing wallpapers found');
}

async function fetchSpotlightWallpaper(): Promise<WallpaperData> {
  try {
    const feed = await fetchJsonWithTimeout<unknown>('https://peapix.com/spotlight/feed', 8000);
    const picked = pickFromPeapixFeed(feed);
    if (picked) return picked;
  } catch (err) {
    console.warn('Peapix Spotlight feed failed, falling back to Bing:', err);
  }
  return fetchBingWallpaper();
}

export async function fetchRandomWallpaper(): Promise<WallpaperData> {
  try {
    return currentWallpaperSource === 'spotlight'
      ? await fetchSpotlightWallpaper()
      : await fetchBingWallpaper();
  } catch (err) {
    console.error('All online wallpaper sources failed, using offline fallback:', err);
    return getCachedWallpaper() || FALLBACK_WALLPAPER;
  }
}
```

Update `services/wallpaper-rotation.ts` so `activeWallpaper` is tracked and returned from `updateWallpaper`:

```ts
import { clampElementPosition } from './drag-service';
import {
  FALLBACK_WALLPAPER, fetchRandomWallpaper, getCachedWallpaper, saveCachedWallpaper,
  type WallpaperData
} from './wallpaper-service';

let rotationTimeMs = 10 * 60 * 1000;
let nextChangeTime = 0;
let pausedRemainingMs: number | null = null;
let bottomLeftMode = 'off';
let isWallpaperPaused = false;
let lastCountdownText = '';
let rotationTimeout: ReturnType<typeof setTimeout> | null = null;
let countdownInterval: ReturnType<typeof setInterval> | null = null;
let activeWallpaper: WallpaperData | null = null;

export function getActiveWallpaper(): WallpaperData {
  if (!activeWallpaper) {
    activeWallpaper = getCachedWallpaper() || FALLBACK_WALLPAPER;
  }
  return activeWallpaper;
}
export function setRotationTimeMs(ms: number): void { rotationTimeMs = ms; }
export function getRotationTimeMs(): number { return rotationTimeMs; }
export function getNextChangeTime(): number { return nextChangeTime; }
export function getPausedRemainingMs(): number | null { return pausedRemainingMs; }
export function setPausedRemainingMs(ms: number | null): void { pausedRemainingMs = ms; }
export function setBottomLeftMode(mode: string): void { bottomLeftMode = mode; }
export function getBottomLeftMode(): string { return bottomLeftMode; }
export function setWallpaperPausedFlag(paused: boolean): void { isWallpaperPaused = paused; }
export function isWallpaperPausedState(): boolean { return isWallpaperPaused; }
export function hasRotationTimer(): boolean { return rotationTimeout !== null; }

export function clearCountdownDisplay(): void {
  const el = document.getElementById('countdown');
  if (el) el.style.display = 'none';
  lastCountdownText = '';
}

function preloadImage(url: string, timeoutMs = 15000): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    let settled = false;
    const settle = (ok: boolean, errMsg?: string): void => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (ok) resolve(url);
      else reject(new Error(errMsg));
    };
    const timer = setTimeout(() => {
      if (!settled) { img.src = ''; settle(false, `Image preload timed out: ${url}`); }
    }, timeoutMs);
    img.onload = () => settle(true);
    img.onerror = () => settle(false, `Image failed to load: ${url}`);
    img.referrerPolicy = 'no-referrer';
    img.src = url;
  });
}

export async function updateWallpaper(
  _generation: number,
  isCurrentGen: () => boolean
): Promise<WallpaperData> {
  const bgElement = document.getElementById('bg');
  if (!bgElement) return getActiveWallpaper();
  try {
    const candidate = await fetchRandomWallpaper();
    if (!isCurrentGen()) return getActiveWallpaper();
    document.body.style.backgroundColor = candidate.color || '#555555';
    bgElement.classList.add('fading');

    const fadeOutPromise = new Promise<void>((resolve) => setTimeout(resolve, 1000));
    let resolved: WallpaperData = candidate;
    try {
      await Promise.all([fadeOutPromise, preloadImage(candidate.url)]);
      saveCachedWallpaper(candidate);
    } catch (imgErr) {
      console.warn('Wallpaper image failed to load:', imgErr instanceof Error ? imgErr.message : String(imgErr));
      const cached = getCachedWallpaper();
      if (cached && cached.url && cached.url !== candidate.url) {
        try {
          await preloadImage(cached.url);
          resolved = cached;
        } catch {
          resolved = FALLBACK_WALLPAPER;
          await preloadImage(resolved.url).catch(() => {});
        }
      } else if (candidate.url !== FALLBACK_WALLPAPER.url) {
        resolved = FALLBACK_WALLPAPER;
        await preloadImage(resolved.url).catch(() => {});
      }
    }
    if (!isCurrentGen()) return getActiveWallpaper();
    activeWallpaper = resolved;
    bgElement.style.backgroundImage = `url("${resolved.url}")`;
    bgElement.classList.remove('fading');
    return resolved;
  } catch (error) {
    console.error('Error updating wallpaper:', error);
    bgElement.classList.remove('fading');
    return getActiveWallpaper();
  }
}

export function updateCountdownDisplay(): void {
  const el = document.getElementById('countdown');
  if (!el) return;
  if (bottomLeftMode !== 'countdown') {
    if (bottomLeftMode !== 'weather') { el.style.display = 'none'; lastCountdownText = ''; }
    return;
  }
  const timeLeft = nextChangeTime - Date.now();
  if (timeLeft <= 0) {
    el.style.display = 'none';
    lastCountdownText = '';
    return;
  }
  el.style.display = 'block';
  const totalSeconds = Math.ceil(timeLeft / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  const formatted = `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
  if (formatted !== lastCountdownText) {
    el.innerText = formatted;
    lastCountdownText = formatted;
    clampElementPosition('countdown');
  }
}

export function stopCountdown(): void {
  if (countdownInterval !== null) {
    clearInterval(countdownInterval);
    countdownInterval = null;
  }
}

export function startCountdown(duration: number): void {
  nextChangeTime = Date.now() + duration;
  stopCountdown();
  updateCountdownDisplay();
  countdownInterval = setInterval(updateCountdownDisplay, 1000);
}

export function clearRotationTimer(): void {
  if (rotationTimeout !== null) {
    clearTimeout(rotationTimeout);
    rotationTimeout = null;
  }
}

export function scheduleNextRotation(durationMs: number, onRotate: () => void): void {
  clearRotationTimer();
  pausedRemainingMs = null;
  if (bottomLeftMode === 'countdown') {
    startCountdown(durationMs);
  } else {
    nextChangeTime = Date.now() + durationMs;
  }
  if (isWallpaperPaused) {
    pausedRemainingMs = durationMs;
    return;
  }
  rotationTimeout = setTimeout(() => {
    rotationTimeout = null;
    if (!isWallpaperPaused) onRotate();
  }, durationMs);
}

export function scheduleRetryRotation(delayMs: number, onRetry: () => void): void {
  clearRotationTimer();
  rotationTimeout = setTimeout(() => {
    rotationTimeout = null;
    onRetry();
  }, delayMs);
}
```

- [ ] **Step 4: Run tests and typecheck**

Run: `npm test -- tests/wallpaper-metadata.test.ts && npm run typecheck`
Expected: PASS (all tests passing, 0 TypeScript errors).

- [ ] **Step 5: Commit**

```bash
git add services/wallpaper-service.ts services/wallpaper-rotation.ts tests/wallpaper-metadata.test.ts
git commit -m "feat(wallpaper): preserve Bing and Peapix photo metadata and track active wallpaper"
```

---

### Task 3: Photo Story Service (`services/photo-story-service.ts`)

**Files:**
- Create: `services/photo-story-service.ts`
- Test: `tests/photo-story-service.test.ts`

**Interfaces:**
- Consumes: `FALLBACK_WALLPAPER`, `fetchJsonWithTimeout`, `WallpaperData` from `services/wallpaper-service.ts`; `cleanWikiPlainText`, `trimToWordLimit` from `services/text-utils.ts`.
- Produces:
  - `export interface TypewriterCard { headline?: string; body?: string; footer?: string; }`
  - `export function buildPhotoStoryCard(wallpaper: WallpaperData): Promise<TypewriterCard>`

- [ ] **Step 1: Write the failing test in `tests/photo-story-service.test.ts`**

```ts
import assert from 'node:assert/strict';
import test from 'node:test';
import { buildPhotoStoryCard } from '../services/photo-story-service';
import { FALLBACK_WALLPAPER } from '../services/wallpaper-service';

function createFakeLocalStorage(): Storage {
  const store = new Map<string, string>();
  return {
    get length() { return store.size; },
    clear() { store.clear(); },
    getItem(key: string) { return store.get(key) ?? null; },
    key(index: number) { return Array.from(store.keys())[index] ?? null; },
    removeItem(key: string) { store.delete(key); },
    setItem(key: string, value: string) { store.set(key, value); }
  };
}

test('buildPhotoStoryCard fetches single-call Wikipedia summary, cleans IPA, trims <= 45 words, and caches MRU', async () => {
  const prevStorage = globalThis.localStorage;
  const prevFetch = globalThis.fetch;
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: createFakeLocalStorage() });

  let fetchCount = 0;
  globalThis.fetch = (async () => {
    fetchCount++;
    return {
      ok: true,
      json: async () => ({
        query: {
          pages: [
            {
              pageid: 184666,
              title: 'Gwalior Fort',
              index: 1,
              extract:
                'Gwalior Fort (pronounced [ɡʋɑːlɪjəɾ]) is a hill fort near Gwalior, Madhya Pradesh, India. ' +
                'The fort has existed at least since the 10th century and encloses ornate temples and palaces.'
            }
          ]
        }
      })
    };
  }) as unknown as typeof fetch;

  try {
    const wp = {
      url: 'https://www.bing.com/th?id=OHR.Gwalior.jpg',
      color: '#555555',
      title: 'Sas Bahu Temple, Gwalior Fort, Madhya Pradesh, India',
      copyright: '© ImagesofIndia/Shutterstock',
      searchQuery: 'Gwalior fort, Madhya Pradesh'
    };

    const card1 = await buildPhotoStoryCard(wp);
    assert.equal(card1.headline, 'Sas Bahu Temple, Gwalior Fort, Madhya Pradesh, India');
    assert.equal(card1.footer, '— © ImagesofIndia/Shutterstock');
    assert.ok(card1.body && !card1.body.includes('pronounced'));
    assert.ok(card1.body!.split(/\s+/).length <= 45);
    assert.equal(fetchCount, 1);

    // Second call uses localStorage cache without hitting fetch
    const card2 = await buildPhotoStoryCard(wp);
    assert.deepEqual(card2, card1);
    assert.equal(fetchCount, 1);
  } finally {
    globalThis.fetch = prevFetch;
    Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: prevStorage });
  }
});

test('buildPhotoStoryCard omits body on disambiguation or offline failure, and does not cache network errors', async () => {
  const prevStorage = globalThis.localStorage;
  const prevFetch = globalThis.fetch;
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: createFakeLocalStorage() });

  let shouldFail = true;
  globalThis.fetch = (async () => {
    if (shouldFail) throw new Error('Network offline');
    return {
      ok: true,
      json: async () => ({
        query: {
          pages: [{ pageid: 1, title: 'Mercury', index: 1, extract: 'Mercury may refer to: a planet or an element.' }]
        }
      })
    };
  }) as unknown as typeof fetch;

  try {
    const wp = {
      url: 'https://img.peapix.com/mercury.jpg',
      color: '#555555',
      title: 'Mercury Bay, New Zealand',
      copyright: '© Photographer'
    };

    const offlineCard = await buildPhotoStoryCard(wp);
    assert.deepEqual(offlineCard, {
      headline: 'Mercury Bay, New Zealand',
      footer: '— © Photographer'
    });

    // After coming back online, network failure wasn't cached; disambiguation omits body cleanly
    shouldFail = false;
    const disambigCard = await buildPhotoStoryCard(wp);
    assert.deepEqual(disambigCard, {
      headline: 'Mercury Bay, New Zealand',
      footer: '— © Photographer'
    });

    // Bundled preview wallpaper skips network completely
    const fallbackCard = await buildPhotoStoryCard(FALLBACK_WALLPAPER);
    assert.deepEqual(fallbackCard, {
      headline: 'Curated 4K Landscape',
      footer: '— Bundled Offline Wallpaper'
    });
  } finally {
    globalThis.fetch = prevFetch;
    Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: prevStorage });
  }
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test -- tests/photo-story-service.test.ts`
Expected: FAIL with `Could not resolve "../services/photo-story-service"`.

- [ ] **Step 3: Implement `services/photo-story-service.ts`**

Create `services/photo-story-service.ts`:

```ts
import { cleanWikiPlainText, trimToWordLimit } from './text-utils';
import { FALLBACK_WALLPAPER, fetchJsonWithTimeout, type WallpaperData } from './wallpaper-service';

export interface TypewriterCard {
  headline?: string;
  body?: string;
  footer?: string;
}

interface CachedPhotoStory {
  key: string;
  extract: string;
}

interface MediaWikiSearchPage {
  index?: number;
  extract?: string;
}

interface MediaWikiSearchResponse {
  query?: {
    pages?: MediaWikiSearchPage[] | Record<string, MediaWikiSearchPage>;
  };
}

const STORAGE_KEY_PHOTO_STORIES = 'we4kw.photoStories';
const MAX_CACHED_STORIES = 25;
const MAX_STORY_WORDS = 45;

function formatCreditFooter(copyright?: string): string | undefined {
  const trimmed = copyright?.trim().replace(/^[—–-]\s*/, '') ?? '';
  return trimmed.length > 0 ? `— ${trimmed}` : undefined;
}

function readStoryCache(): CachedPhotoStory[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_PHOTO_STORIES);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (it): it is CachedPhotoStory =>
        Boolean(it && typeof it === 'object' && typeof (it as CachedPhotoStory).key === 'string' && typeof (it as CachedPhotoStory).extract === 'string')
    );
  } catch {
    return [];
  }
}

function findCachedStory(key: string): string | null {
  const found = readStoryCache().find((entry) => entry.key === key);
  return found ? found.extract : null;
}

function saveCachedStory(key: string, extract: string): void {
  try {
    const next = readStoryCache().filter((entry) => entry.key !== key);
    next.unshift({ key, extract });
    localStorage.setItem(STORAGE_KEY_PHOTO_STORIES, JSON.stringify(next.slice(0, MAX_CACHED_STORIES)));
  } catch {
    // Ignore storage quota errors
  }
}

function extractTopWikiSummary(payload: MediaWikiSearchResponse): string {
  const rawPages = payload?.query?.pages;
  if (!rawPages) return '';
  const pages = Array.isArray(rawPages) ? rawPages : Object.values(rawPages);
  if (pages.length === 0) return '';
  const topPage = pages.slice().sort((a, b) => (a.index ?? 99) - (b.index ?? 99))[0];
  const rawExtract = typeof topPage?.extract === 'string' ? topPage.extract.trim() : '';
  if (!rawExtract || /\bmay refer to\b/i.test(rawExtract)) {
    return '';
  }
  const cleaned = cleanWikiPlainText(rawExtract);
  return trimToWordLimit(cleaned, MAX_STORY_WORDS);
}

async function resolveWikiBackstory(queryText: string): Promise<string> {
  const normalizedKey = queryText.trim().toLowerCase();
  if (!normalizedKey) return '';

  const cached = findCachedStory(normalizedKey);
  if (cached !== null) {
    return cached;
  }

  const url =
    'https://en.wikipedia.org/w/api.php?action=query&format=json&formatversion=2&origin=*' +
    '&prop=extracts&exintro=1&explaintext=1&exsentences=2' +
    `&generator=search&gsrsearch=${encodeURIComponent(queryText.trim())}&gsrlimit=1`;

  try {
    const data = await fetchJsonWithTimeout<MediaWikiSearchResponse>(url, 5000);
    const summary = extractTopWikiSummary(data);
    saveCachedStory(normalizedKey, summary);
    return summary;
  } catch {
    return '';
  }
}

export async function buildPhotoStoryCard(wallpaper: WallpaperData): Promise<TypewriterCard> {
  const headline = wallpaper.title?.trim() || 'Saved 4K Wallpaper';
  const footer = formatCreditFooter(wallpaper.copyright);
  const card: TypewriterCard = { headline };
  if (footer) card.footer = footer;

  if (wallpaper.url === FALLBACK_WALLPAPER.url) {
    return card;
  }

  const lookupQuery = wallpaper.searchQuery?.trim() || wallpaper.title?.trim() || '';
  if (!lookupQuery) {
    return card;
  }

  const backstory = await resolveWikiBackstory(lookupQuery);
  if (backstory) {
    card.body = backstory;
  }
  return card;
}
```

- [ ] **Step 4: Run test and typecheck**

Run: `npm test -- tests/photo-story-service.test.ts && npm run typecheck`
Expected: PASS (2 tests passing, 0 TypeScript errors).

- [ ] **Step 5: Commit**

```bash
git add services/photo-story-service.ts tests/photo-story-service.test.ts
git commit -m "feat(photo-story): add Wikipedia backstory lookup with MRU cache and offline fallback"
```

---

### Task 4: 366-Day "On This Day" Offline Catalog Scraper & Build Injection

**Files:**
- Create: `scrapers/on-this-day-scraper.ts`
- Create: `scrapers/enrich-history.ts`
- Create: `scripts/run-enrich-history.js`
- Modify: `package.json`
- Modify: `build.js`
- Create (generated): `catalogs/on-this-day-catalog.json`
- Test: `tests/on-this-day-scraper.test.ts`

**Interfaces:**
- Produces:
  - `catalogs/on-this-day-catalog.json` (`Record<string, Array<{ year: number; text: string }>>` covering all 366 `"MM-DD"` dates)
  - `const ON_THIS_DAY_POOL_GZ = "...";` banner constant injected by `build.js` into `dist/bundle.js`.

- [ ] **Step 1: Write the failing test in `tests/on-this-day-scraper.test.ts`**

```ts
import assert from 'node:assert/strict';
import test from 'node:test';
import {
  ALL_CALENDAR_MONTH_DAYS,
  normalizeOnThisDayFeed
} from '../scrapers/on-this-day-scraper';

test('ALL_CALENDAR_MONTH_DAYS enumerates all 366 MM-DD dates including 02-29', () => {
  assert.equal(ALL_CALENDAR_MONTH_DAYS.length, 366);
  assert.ok(ALL_CALENDAR_MONTH_DAYS.includes('01-01'));
  assert.ok(ALL_CALENDAR_MONTH_DAYS.includes('02-29'));
  assert.ok(ALL_CALENDAR_MONTH_DAYS.includes('12-31'));
});

test('normalizeOnThisDayFeed filters invalid rows, trims <= 45 words, deduplicates, and caps per-day count', () => {
  const payload = {
    selected: [
      { year: 1895, text: 'The Lumière brothers held their first commercial public screening in Paris.' },
      { year: 1895, text: 'The Lumière brothers held their first commercial public screening in Paris.' },
      { year: -49, text: 'Julius Caesar crossed the Rubicon river, sparking the Roman civil war.' },
      { year: 'invalid', text: 'Missing numeric year' },
      {
        year: 2020,
        text: Array.from({ length: 60 }, (_, i) => `word${i + 1}`).join(' ')
      }
    ]
  };

  const events = normalizeOnThisDayFeed(payload, 3);
  assert.equal(events.length, 3);
  assert.equal(events[0].year, 1895);
  assert.equal(events[1].year, -49);
  assert.ok(events[2].text.endsWith('...'));
  assert.ok(events[2].text.split(/\s+/).length <= 45);
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test -- tests/on-this-day-scraper.test.ts`
Expected: FAIL with `Could not resolve "../scrapers/on-this-day-scraper"`.

- [ ] **Step 3: Implement `scrapers/on-this-day-scraper.ts`, `scrapers/enrich-history.ts`, `scripts/run-enrich-history.js`, `package.json`, and `build.js`**

Create `scrapers/on-this-day-scraper.ts`:

```ts
import * as fs from 'fs';
import { fetchTextNode } from './utils';

export interface ScrapedOnThisDayEntry {
  year: number;
  text: string;
}

export type OnThisDayCatalogMap = Record<string, ScrapedOnThisDayEntry[]>;

const DAYS_PER_MONTH = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31] as const;
const USER_AGENT =
  'WallpaperEngine4KWallpapersCatalogBuilder/1.0 (https://docs.wallpaperengine.io/)';

export const ALL_CALENDAR_MONTH_DAYS: ReadonlyArray<string> = (() => {
  const keys: string[] = [];
  for (let m = 1; m <= 12; m++) {
    const mm = String(m).padStart(2, '0');
    for (let d = 1; d <= DAYS_PER_MONTH[m - 1]; d++) {
      keys.push(`${mm}-${String(d).padStart(2, '0')}`);
    }
  }
  return keys;
})();

function trimWords(raw: string, maxWords = 45): string {
  const cleaned = raw.replace(/\s+/g, ' ').trim();
  if (!cleaned) return '';
  const words = cleaned.split(/\s+/);
  if (words.length <= maxWords) return cleaned;
  return `${words.slice(0, maxWords).join(' ').replace(/[.,;:!?-]+$/, '')}...`;
}

export function normalizeOnThisDayFeed(
  payload: unknown,
  maxPerDay = 3
): ScrapedOnThisDayEntry[] {
  if (!payload || typeof payload !== 'object') return [];
  const rec = payload as { selected?: unknown; events?: unknown };
  const sourceList = [
    ...(Array.isArray(rec.selected) ? rec.selected : []),
    ...(Array.isArray(rec.events) ? rec.events : [])
  ];

  const seen = new Set<string>();
  const out: ScrapedOnThisDayEntry[] = [];

  for (const item of sourceList) {
    if (!item || typeof item !== 'object') continue;
    const entry = item as { year?: unknown; text?: unknown };
    if (typeof entry.year !== 'number' || !Number.isFinite(entry.year)) continue;
    if (typeof entry.text !== 'string') continue;
    const text = trimWords(entry.text, 45);
    if (!text || seen.has(text)) continue;
    seen.add(text);
    out.push({ year: Math.trunc(entry.year), text });
    if (out.length >= maxPerDay) break;
  }
  return out;
}

async function fetchDayEvents(monthDay: string, maxPerDay: number): Promise<ScrapedOnThisDayEntry[]> {
  const [mm, dd] = monthDay.split('-');
  const url = `https://en.wikipedia.org/api/rest_v1/feed/onthisday/selected/${mm}/${dd}`;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const jsonText = await fetchTextNode(url, { 'User-Agent': USER_AGENT, Accept: 'application/json' }, 12000);
      return normalizeOnThisDayFeed(JSON.parse(jsonText), maxPerDay);
    } catch (err) {
      if (attempt === 2) throw err;
      await new Promise((r) => setTimeout(r, 400 * (attempt + 1)));
    }
  }
  return [];
}

export async function refreshOnThisDayCatalog(options: {
  catalogPath: string;
  maxPerDay?: number;
  concurrency?: number;
}): Promise<void> {
  const maxPerDay = options.maxPerDay ?? 3;
  const concurrency = options.concurrency ?? 6;
  let existing: OnThisDayCatalogMap = {};
  if (fs.existsSync(options.catalogPath)) {
    try {
      existing = JSON.parse(fs.readFileSync(options.catalogPath, 'utf8')) as OnThisDayCatalogMap;
    } catch {
      existing = {};
    }
  }

  const missing = ALL_CALENDAR_MONTH_DAYS.filter(
    (key) => !Array.isArray(existing[key]) || existing[key].length === 0
  );
  console.log(`On This Day catalog: ${366 - missing.length}/366 dates present, fetching ${missing.length}...`);

  let cursor = 0;
  const workers = Array.from({ length: Math.min(concurrency, Math.max(1, missing.length)) }, async () => {
    while (cursor < missing.length) {
      const idx = cursor++;
      const key = missing[idx];
      const events = await fetchDayEvents(key, maxPerDay);
      if (events.length > 0) {
        existing[key] = events;
      }
    }
  });
  await Promise.all(workers);

  const sorted: OnThisDayCatalogMap = {};
  for (const key of ALL_CALENDAR_MONTH_DAYS) {
    sorted[key] = existing[key] ?? [];
  }
  fs.writeFileSync(options.catalogPath, `${JSON.stringify(sorted, null, 2)}\n`, 'utf8');
  const populated = ALL_CALENDAR_MONTH_DAYS.filter((k) => sorted[k].length > 0).length;
  console.log(`Saved On This Day catalog: ${populated}/366 dates populated.`);
}
```

Create `scrapers/enrich-history.ts`:

```ts
import * as path from 'path';
import { refreshOnThisDayCatalog } from './on-this-day-scraper';

const historyCatalogPath = path.join(__dirname, '../catalogs/on-this-day-catalog.json');

async function main(): Promise<void> {
  await refreshOnThisDayCatalog({ catalogPath: historyCatalogPath, maxPerDay: 3, concurrency: 6 });
  console.log('History catalog enrichment finished. Run "npm run build" to update dist/.');
}

main().catch((err: unknown) => {
  console.error('History enrichment failed:', err);
  process.exit(1);
});
```

Create `scripts/run-enrich-history.js`:

```js
const path = require('path');
const vm = require('vm');
const esbuild = require('esbuild');

async function run() {
  const entry = path.join(__dirname, '..', 'scrapers', 'enrich-history.ts');
  const result = await esbuild.build({
    entryPoints: [entry],
    bundle: true,
    write: false,
    platform: 'node',
    format: 'cjs',
    target: 'node22'
  });
  const code = result.outputFiles[0].text;
  const wrapped = `(function(exports, require, module, __filename, __dirname) {\n${code}\n})`;
  const fn = vm.runInThisContext(wrapped, { filename: entry });
  const mod = { exports: {} };
  fn(mod.exports, require, mod, entry, path.dirname(entry));
}

run().catch((err) => {
  console.error('Failed to launch history enrich script:', err);
  process.exit(1);
});
```

Update `package.json` `scripts` to add `"enrich:history"`:

```json
  "scripts": {
    "typecheck": "tsc -p tsconfig.json && tsc -p tsconfig.scrapers.json && tsc -p tsconfig.tests.json",
    "test": "node scripts/run-tests.js",
    "build": "node build.js",
    "enrich": "node scripts/run-enrich.js",
    "enrich:history": "node scripts/run-enrich-history.js"
  },
```

Update `build.js` to load `catalogs/on-this-day-catalog.json` and inject `ON_THIS_DAY_POOL_GZ` into the `esbuild` banner alongside `GOODREADS_QUOTES_POOL_GZ`:

```js
const onThisDayJsonPath = path.join(__dirname, 'catalogs/on-this-day-catalog.json');

function loadOnThisDayCatalog(filePath) {
  if (!fs.existsSync(filePath)) {
    return {};
  }
  const raw = JSON.parse(fs.readFileSync(filePath, 'utf8'));
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return {};
  }
  const out = {};
  for (const [key, list] of Object.entries(raw)) {
    if (!/^\d{2}-\d{2}$/.test(key) || !Array.isArray(list)) continue;
    const valid = list
      .filter((it) => it && typeof it.year === 'number' && Number.isFinite(it.year) && typeof it.text === 'string' && it.text.trim())
      .map((it) => ({ year: Math.trunc(it.year), text: it.text.trim() }));
    if (valid.length > 0) out[key] = valid;
  }
  return out;
}
```

And inside `build()` in `build.js`:

```js
  const onThisDayMap = loadOnThisDayCatalog(onThisDayJsonPath);
  const onThisDayCount = Object.keys(onThisDayMap).length;
  const onThisDayPoolGz =
    onThisDayCount > 0
      ? zlib.gzipSync(Buffer.from(JSON.stringify(onThisDayMap), 'utf8'), { level: 9 }).toString('base64')
      : '';
  console.log(
    `Loaded On This Day catalog: ${onThisDayCount} dates (${onThisDayPoolGz.length} base64 gzip bytes).`
  );
```

And update `banner.js` in `esbuild.build(...)`:

```js
    banner: {
      js:
        `const GOODREADS_QUOTES_POOL_GZ = ${JSON.stringify(quotesPoolGz)};` +
        `const ON_THIS_DAY_POOL_GZ = ${JSON.stringify(onThisDayPoolGz)};`
    }
```

- [ ] **Step 4: Populate `catalogs/on-this-day-catalog.json`, run tests, typecheck, and build**

Run:
```bash
npm run enrich:history && npm test -- tests/on-this-day-scraper.test.ts && npm run typecheck && npm run build
```
Expected:
- `Saved On This Day catalog: 366/366 dates populated.`
- `tests/on-this-day-scraper.test.ts` PASS
- `npm run typecheck` PASS
- `npm run build` logs `Loaded On This Day catalog: 366 dates (...)` and succeeds.

- [ ] **Step 5: Commit**

```bash
git add scrapers/on-this-day-scraper.ts scrapers/enrich-history.ts scripts/run-enrich-history.js catalogs/on-this-day-catalog.json package.json build.js tests/on-this-day-scraper.test.ts
git commit -m "feat(history-catalog): add 366-day On This Day catalog scraper and build injection"
```

---

### Task 5: On This Day Runtime Service (`services/on-this-day-service.ts`)

**Files:**
- Create: `services/on-this-day-service.ts`
- Test: `tests/on-this-day-service.test.ts`

**Interfaces:**
- Consumes: `TypewriterCard` from `services/photo-story-service.ts`; `cleanWikiPlainText`, `decodeGzipBase64Json`, `trimToWordLimit` from `services/text-utils.ts`; `DeckState`, `drawFromShuffledDeck`, `fetchJsonWithTimeout` from `services/wallpaper-service.ts`; ambient `ON_THIS_DAY_POOL_GZ` and `OnThisDayEntry`.
- Produces:
  - `export function formatHistoricalYear(year: number): string`
  - `export function fetchOnThisDayCard(now?: Date): Promise<TypewriterCard>`
  - `export function resetOnThisDayStateForTests(): void`

- [ ] **Step 1: Write the failing test in `tests/on-this-day-service.test.ts`**

```ts
import assert from 'node:assert/strict';
import test from 'node:test';
import zlib from 'node:zlib';
import {
  fetchOnThisDayCard,
  formatHistoricalYear,
  resetOnThisDayStateForTests
} from '../services/on-this-day-service';

function createFakeLocalStorage(): Storage {
  const store = new Map<string, string>();
  return {
    get length() { return store.size; },
    clear() { store.clear(); },
    getItem(key: string) { return store.get(key) ?? null; },
    key(index: number) { return Array.from(store.keys())[index] ?? null; },
    removeItem(key: string) { store.delete(key); },
    setItem(key: string, value: string) { store.set(key, value); }
  };
}

test('formatHistoricalYear formats negative BCE and positive CE years', () => {
  assert.equal(formatHistoricalYear(-44), '44 BCE');
  assert.equal(formatHistoricalYear(1969), '1969');
});

test('fetchOnThisDayCard caches live events for same day and refetches on midnight rollover', async () => {
  const prevStorage = globalThis.localStorage;
  const prevFetch = globalThis.fetch;
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: createFakeLocalStorage() });
  resetOnThisDayStateForTests();

  let fetchCalls = 0;
  globalThis.fetch = (async (input: RequestInfo | URL) => {
    fetchCalls++;
    const url = String(input);
    if (url.endsWith('/12/28')) {
      return {
        ok: true,
        json: async () => ({
          selected: [{ year: 1895, text: 'First commercial movie screening in Paris.' }]
        })
      };
    }
    return {
      ok: true,
      json: async () => ({
        selected: [{ year: -49, text: 'Caesar prepares to march south.' }]
      })
    };
  }) as unknown as typeof fetch;

  try {
    const dec28 = new Date(2026, 11, 28, 10, 0, 0);
    const card1 = await fetchOnThisDayCard(dec28);
    assert.equal(card1.headline, 'ON THIS DAY · DEC 28, 1895');
    assert.equal(card1.body, 'First commercial movie screening in Paris.');
    assert.equal(fetchCalls, 1);

    // Second call on same date uses we4kw.onThisDay cache (zero extra network calls)
    const card2 = await fetchOnThisDayCard(dec28);
    assert.equal(card2.headline, 'ON THIS DAY · DEC 28, 1895');
    assert.equal(fetchCalls, 1);

    // Next calendar day triggers fresh fetch & BCE formatting
    const dec29 = new Date(2026, 11, 29, 0, 5, 0);
    const card3 = await fetchOnThisDayCard(dec29);
    assert.equal(card3.headline, 'ON THIS DAY · DEC 29, 49 BCE');
    assert.equal(card3.body, 'Caesar prepares to march south.');
    assert.equal(fetchCalls, 2);
  } finally {
    globalThis.fetch = prevFetch;
    Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: prevStorage });
    resetOnThisDayStateForTests();
  }
});

test('fetchOnThisDayCard falls back to ON_THIS_DAY_POOL_GZ when offline, including leap day 02-29', async () => {
  const prevStorage = globalThis.localStorage;
  const prevFetch = globalThis.fetch;
  const prevGlobal = (globalThis as Record<string, unknown>).ON_THIS_DAY_POOL_GZ;
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: createFakeLocalStorage() });

  const sampleCatalog = {
    '02-29': [{ year: 1940, text: 'Hattie McDaniel became the first African American to win an Oscar.' }]
  };
  (globalThis as Record<string, unknown>).ON_THIS_DAY_POOL_GZ = zlib
    .gzipSync(Buffer.from(JSON.stringify(sampleCatalog), 'utf8'))
    .toString('base64');
  resetOnThisDayStateForTests();

  globalThis.fetch = (async () => {
    throw new Error('Offline');
  }) as unknown as typeof fetch;

  try {
    const leapDay = new Date(2028, 1, 29, 9, 0, 0);
    const card = await fetchOnThisDayCard(leapDay);
    assert.equal(card.headline, 'ON THIS DAY · FEB 29, 1940');
    assert.equal(card.body, 'Hattie McDaniel became the first African American to win an Oscar.');
  } finally {
    globalThis.fetch = prevFetch;
    (globalThis as Record<string, unknown>).ON_THIS_DAY_POOL_GZ = prevGlobal;
    Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: prevStorage });
    resetOnThisDayStateForTests();
  }
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test -- tests/on-this-day-service.test.ts`
Expected: FAIL with `Could not resolve "../services/on-this-day-service"`.

- [ ] **Step 3: Implement `services/on-this-day-service.ts`**

Create `services/on-this-day-service.ts`:

```ts
import type { TypewriterCard } from './photo-story-service';
import { cleanWikiPlainText, decodeGzipBase64Json, trimToWordLimit } from './text-utils';
import { type DeckState, drawFromShuffledDeck, fetchJsonWithTimeout } from './wallpaper-service';

interface CachedOnThisDayDay {
  monthDay: string;
  events: OnThisDayEntry[];
}

type OnThisDayCatalog = Record<string, ReadonlyArray<OnThisDayEntry>>;

const STORAGE_KEY_ON_THIS_DAY = 'we4kw.onThisDay';
const MAX_DAILY_CACHED_EVENTS = 30;
const MAX_EVENT_WORDS = 45;
const MONTH_ABBR = [
  'JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN',
  'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'
] as const;

let activeDeckMonthDay = '';
const eventDeckState: DeckState<OnThisDayEntry> = { deck: [], lastKey: '' };
let decodedOfflineCatalog: OnThisDayCatalog | null = null;
let offlineCatalogPromise: Promise<OnThisDayCatalog> | null = null;

export function resetOnThisDayStateForTests(): void {
  activeDeckMonthDay = '';
  eventDeckState.deck = [];
  eventDeckState.lastKey = '';
  decodedOfflineCatalog = null;
  offlineCatalogPromise = null;
}

export function formatHistoricalYear(year: number): string {
  const truncated = Math.trunc(year);
  return truncated < 0 ? `${Math.abs(truncated)} BCE` : String(truncated);
}

function getDateParts(now: Date): { mm: string; dd: string; monthDay: string; displayDate: string } {
  const monthIdx = now.getMonth();
  const day = now.getDate();
  const mm = String(monthIdx + 1).padStart(2, '0');
  const dd = String(day).padStart(2, '0');
  return {
    mm,
    dd,
    monthDay: `${mm}-${dd}`,
    displayDate: `${MONTH_ABBR[monthIdx]} ${day}`
  };
}

function isOnThisDayEntry(val: unknown): val is OnThisDayEntry {
  if (!val || typeof val !== 'object') return false;
  const rec = val as { year?: unknown; text?: unknown };
  return typeof rec.year === 'number' && Number.isFinite(rec.year) && typeof rec.text === 'string' && rec.text.length > 0;
}

function readDailyCache(expectedMonthDay: string): OnThisDayEntry[] | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_ON_THIS_DAY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<CachedOnThisDayDay>;
    if (parsed && parsed.monthDay === expectedMonthDay && Array.isArray(parsed.events)) {
      const valid = parsed.events.filter(isOnThisDayEntry);
      return valid.length > 0 ? valid : null;
    }
  } catch {
    // Ignore storage read errors
  }
  return null;
}

function writeDailyCache(monthDay: string, events: OnThisDayEntry[]): void {
  try {
    if (events.length > 0) {
      localStorage.setItem(STORAGE_KEY_ON_THIS_DAY, JSON.stringify({ monthDay, events }));
    }
  } catch {
    // Ignore storage quota errors
  }
}

async function loadOfflineCatalog(): Promise<OnThisDayCatalog> {
  if (decodedOfflineCatalog !== null) return decodedOfflineCatalog;
  const gz = typeof ON_THIS_DAY_POOL_GZ === 'string' ? ON_THIS_DAY_POOL_GZ : '';
  if (!gz) {
    decodedOfflineCatalog = {};
    return decodedOfflineCatalog;
  }
  if (!offlineCatalogPromise) {
    offlineCatalogPromise = decodeGzipBase64Json<OnThisDayCatalog>(gz).then((parsed) => {
      decodedOfflineCatalog = parsed && typeof parsed === 'object' ? parsed : {};
      offlineCatalogPromise = null;
      return decodedOfflineCatalog;
    });
  }
  return offlineCatalogPromise;
}

async function fetchLiveEvents(mm: string, dd: string): Promise<OnThisDayEntry[]> {
  const data = await fetchJsonWithTimeout<{ selected?: unknown }>(
    `https://en.wikipedia.org/api/rest_v1/feed/onthisday/selected/${mm}/${dd}`,
    6000
  );
  if (!data || !Array.isArray(data.selected)) return [];
  const seen = new Set<string>();
  const events: OnThisDayEntry[] = [];
  for (const raw of data.selected) {
    if (!raw || typeof raw !== 'object') continue;
    const rec = raw as { year?: unknown; text?: unknown };
    if (typeof rec.year !== 'number' || !Number.isFinite(rec.year) || typeof rec.text !== 'string') continue;
    const text = trimToWordLimit(cleanWikiPlainText(rec.text), MAX_EVENT_WORDS);
    if (!text || seen.has(text)) continue;
    seen.add(text);
    events.push({ year: Math.trunc(rec.year), text });
    if (events.length >= MAX_DAILY_CACHED_EVENTS) break;
  }
  return events;
}

async function resolveEventsForDay(mm: string, dd: string, monthDay: string): Promise<ReadonlyArray<OnThisDayEntry>> {
  const cached = readDailyCache(monthDay);
  if (cached) return cached;

  try {
    const live = await fetchLiveEvents(mm, dd);
    if (live.length > 0) {
      writeDailyCache(monthDay, live);
      return live;
    }
  } catch {
    // Fall through to bundled offline catalog
  }

  const catalog = await loadOfflineCatalog();
  const bundled = catalog[monthDay];
  return Array.isArray(bundled) ? bundled.filter(isOnThisDayEntry) : [];
}

export async function fetchOnThisDayCard(now: Date = new Date()): Promise<TypewriterCard> {
  const { mm, dd, monthDay, displayDate } = getDateParts(now);
  if (activeDeckMonthDay !== monthDay) {
    activeDeckMonthDay = monthDay;
    eventDeckState.deck = [];
    eventDeckState.lastKey = '';
  }

  const pool = await resolveEventsForDay(mm, dd, monthDay);
  const pick = drawFromShuffledDeck(pool, eventDeckState, 'text');
  if (!pick) {
    return {
      headline: `ON THIS DAY · ${displayDate}`,
      body: 'No historical events available offline.'
    };
  }

  return {
    headline: `ON THIS DAY · ${displayDate}, ${formatHistoricalYear(pick.year)}`,
    body: pick.text
  };
}
```

- [ ] **Step 4: Run test and typecheck**

Run: `npm test -- tests/on-this-day-service.test.ts && npm run typecheck`
Expected: PASS (3 tests passing, 0 TypeScript errors).

- [ ] **Step 5: Commit**

```bash
git add services/on-this-day-service.ts tests/on-this-day-service.test.ts
git commit -m "feat(on-this-day): add daily cached Wikipedia On This Day service with offline catalog fallback"
```

---

### Task 6: Unified `TypewriterCard` Renderer, Mode Switching & `project.json` Wiring

**Files:**
- Modify: `services/quote-renderer.ts`
- Modify: `services/property-handler.ts:26-49`
- Modify: `project.json:54-74`
- Test: `tests/main-content-modes.test.ts`

**Interfaces:**
- Consumes: `buildPhotoStoryCard`, `TypewriterCard` from `services/photo-story-service.ts`; `fetchOnThisDayCard` from `services/on-this-day-service.ts`; `getActiveWallpaper` from `services/wallpaper-rotation.ts`; `escapeHtml` from `services/text-utils.ts`.
- Produces:
  - `isTypewriterContentMode(mode: string): boolean`
  - `formatTypewriterLines(card: TypewriterCard): Array<{ html: string }>`
  - `renderMainContent(wallpaperHint?: WallpaperData): Promise<void>` (with `renderQuoteContent` preserved as an alias)
  - Updated `project.json` `maincontentmode` combo options (`quotes`, `photostory`, `onthisday`, `lyrics`, `none`).

- [ ] **Step 1: Write the failing test in `tests/main-content-modes.test.ts`**

```ts
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {
  formatTypewriterLines,
  isTypewriterContentMode
} from '../services/quote-renderer';

test('isTypewriterContentMode recognizes quotes, photostory, and onthisday only', () => {
  assert.equal(isTypewriterContentMode('quotes'), true);
  assert.equal(isTypewriterContentMode('photostory'), true);
  assert.equal(isTypewriterContentMode('onthisday'), true);
  assert.equal(isTypewriterContentMode('lyrics'), false);
  assert.equal(isTypewriterContentMode('none'), false);
});

test('formatTypewriterLines escapes HTML and wraps headline and footer in <strong> tags', () => {
  const lines = formatTypewriterLines({
    headline: 'A & B <Temple>',
    body: 'Built in 1093 "CE".',
    footer: '— © Jane & Co'
  });
  assert.deepEqual(lines, [
    { html: '<strong>A &amp; B &lt;Temple&gt;</strong>' },
    { html: 'Built in 1093 &quot;CE&quot;.' },
    { html: '<strong>— © Jane &amp; Co</strong>' }
  ]);

  // Omitted body (offline photo story fallback) emits only headline + footer
  const minimal = formatTypewriterLines({
    headline: 'Moraine Lake',
    footer: '— © Getty'
  });
  assert.deepEqual(minimal, [
    { html: '<strong>Moraine Lake</strong>' },
    { html: '<strong>— © Getty</strong>' }
  ]);
});

test('project.json maincontentmode defines all 5 options and preserves locked Workshop keys', () => {
  const raw = fs.readFileSync(path.join(__dirname, '..', 'project.json'), 'utf8');
  const project = JSON.parse(raw);
  const options = project.general.properties.maincontentmode.options;
  assert.deepEqual(
    options.map((o: { value: string }) => o.value),
    ['quotes', 'photostory', 'onthisday', 'lyrics', 'none']
  );
  assert.equal(project.type, 'Web');
  assert.equal(project.file, 'index.html');
  assert.deepEqual(project.tags, ['Nature']);
  assert.equal(project.contentrating, 'Everyone');
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test -- tests/main-content-modes.test.ts`
Expected: FAIL (`formatTypewriterLines` and `isTypewriterContentMode` are not exported, and `project.json` has 3 options).

- [ ] **Step 3: Update `services/quote-renderer.ts`, `services/property-handler.ts`, and `project.json`**

Replace `services/quote-renderer.ts` with (kept concise at < 195 lines):

```ts
import TypeIt from 'typeit';
import { AudioVisualizer } from './audio-visualizer';
import { clampElementPosition } from './drag-service';
import { fetchOnThisDayCard } from './on-this-day-service';
import { buildPhotoStoryCard, type TypewriterCard } from './photo-story-service';
import { fetchRandomQuote } from './quote-service';
import { escapeHtml } from './text-utils';
import {
  clearCountdownDisplay, clearRotationTimer, getActiveWallpaper, getBottomLeftMode,
  getRotationTimeMs, isWallpaperPausedState, scheduleNextRotation, scheduleRetryRotation,
  stopCountdown, updateWallpaper
} from './wallpaper-rotation';
import { getWallpaperSource, type WallpaperData, type WallpaperSource } from './wallpaper-service';

export { escapeHtml };

interface TypeItInternal {
  statuses?: { frozen?: boolean };
}

let renderGeneration = 0;
let quoteGeneration = 0;
let typedInstance: TypeIt | null = null;
let activeTypingResolve: (() => void) | null = null;
let mainContentMode = 'quotes';
let isRandomizing = false;
let isInitialLoad = true;
let hasStartedInitialRender = false;
let startedWithSource: WallpaperSource | null = null;

export function isTypewriterContentMode(mode: string): boolean {
  return mode === 'quotes' || mode === 'photostory' || mode === 'onthisday';
}

export function getMainContentMode(): string { return mainContentMode; }
export function setMainContentMode(mode: string): void { mainContentMode = mode; }
export function incrementQuoteGeneration(): number { return ++quoteGeneration; }
export function getIsInitialLoad(): boolean { return isInitialLoad; }
export function setIsInitialLoad(value: boolean): void { isInitialLoad = value; }
export function getHasStartedInitialRender(): boolean { return hasStartedInitialRender; }
export function setHasStartedInitialRender(value: boolean): void { hasStartedInitialRender = value; }
export function getStartedWithSource(): WallpaperSource | null { return startedWithSource; }

export function formatTypewriterLines(card: TypewriterCard): Array<{ html: string }> {
  const lines: Array<{ html: string }> = [];
  if (card.headline && card.headline.trim()) {
    lines.push({ html: `<strong>${escapeHtml(card.headline.trim())}</strong>` });
  }
  if (card.body && card.body.trim()) {
    lines.push({ html: escapeHtml(card.body.trim()) });
  }
  if (card.footer && card.footer.trim()) {
    lines.push({ html: `<strong>${escapeHtml(card.footer.trim())}</strong>` });
  }
  return lines;
}

export function freezeTypedInstance(): void {
  if (!typedInstance) return;
  try { typedInstance.freeze(); } catch { /* Ignore if already destroyed */ }
}

export function unfreezeTypedInstance(): void {
  if (!typedInstance) return;
  try {
    typedInstance.unfreeze();
    const inst = typedInstance as unknown as TypeItInternal;
    if (inst.statuses) inst.statuses.frozen = false;
  } catch { /* Ignore if already destroyed */ }
}

export function cleanupTypedInstance(): void {
  if (typedInstance) {
    try {
      typedInstance.freeze();
      typedInstance.destroy(false);
    } catch { /* Ignore destroy errors if interrupted mid-flight */ }
    typedInstance = null;
  }
  document.head.querySelectorAll('style').forEach((styleEl) => {
    if (styleEl.textContent?.includes('[data-typeit-id]')) styleEl.remove();
  });
  if (activeTypingResolve) {
    const resolve = activeTypingResolve;
    activeTypingResolve = null;
    resolve();
  }
}

async function resolveCardForMode(mode: string, wallpaperHint?: WallpaperData): Promise<TypewriterCard> {
  if (mode === 'photostory') {
    return buildPhotoStoryCard(wallpaperHint ?? getActiveWallpaper());
  }
  if (mode === 'onthisday') {
    return fetchOnThisDayCard();
  }
  const quoteObj = await fetchRandomQuote();
  return { body: quoteObj.quote, footer: `- ${quoteObj.author}` };
}

export async function renderMainContent(wallpaperHint?: WallpaperData): Promise<void> {
  const targetMode = mainContentMode;
  const myQuoteGen = ++quoteGeneration;
  cleanupTypedInstance();

  const typingEl = document.getElementById('typing');
  if (!typingEl || !isTypewriterContentMode(targetMode)) return;
  typingEl.style.display = '';
  typingEl.innerHTML = '';

  const card = await resolveCardForMode(targetMode, wallpaperHint);
  if (myQuoteGen !== quoteGeneration || mainContentMode !== targetMode) return;
  const lines = formatTypewriterLines(card);
  if (lines.length === 0) return;

  await new Promise<void>((resolve) => {
    activeTypingResolve = resolve;
    const targetSpan = document.createElement('span');
    typingEl.replaceChildren(targetSpan);
    typedInstance = new TypeIt(targetSpan, { speed: 40 });
    let chain = typedInstance.pause(500);
    lines.forEach((line, idx) => {
      if (idx > 0) chain = chain.break();
      chain = chain.type(line.html);
    });
    chain
      .exec(() => {
        const cursor = typingEl.querySelector('.ti-cursor');
        if (cursor) {
          if (typeof cursor.getAnimations === 'function') {
            cursor.getAnimations().forEach((anim) => anim.cancel());
          }
          cursor.remove();
        }
        if (activeTypingResolve === resolve) activeTypingResolve = null;
        resolve();
      })
      .go();
    if (isWallpaperPausedState()) freezeTypedInstance();
  });

  if (myQuoteGen === quoteGeneration && mainContentMode === targetMode) {
    clampElementPosition('typing');
  }
}

export const renderQuoteContent = renderMainContent;

export async function generateText(): Promise<void> {
  const generation = ++renderGeneration;
  startedWithSource = getWallpaperSource();
  clearRotationTimer();
  stopCountdown();

  try {
    if (getBottomLeftMode() === 'countdown') clearCountdownDisplay();
    AudioVisualizer.randomizeColor();
    const wallpaperPromise = updateWallpaper(generation, () => generation === renderGeneration);

    if (mainContentMode === 'photostory') {
      const resolvedWallpaper = await wallpaperPromise;
      if (generation !== renderGeneration) return;
      await renderMainContent(resolvedWallpaper);
    } else if (isTypewriterContentMode(mainContentMode)) {
      await Promise.all([wallpaperPromise, renderMainContent()]);
    } else {
      quoteGeneration++;
      cleanupTypedInstance();
      const typingEl = document.getElementById('typing');
      if (typingEl && mainContentMode === 'none') {
        typingEl.innerHTML = '';
        typingEl.style.display = 'none';
      }
      await wallpaperPromise;
    }

    if (generation !== renderGeneration) return;
    scheduleNextRotation(getRotationTimeMs(), generateText);
  } catch (error) {
    console.error('Error generating content:', error);
    if (generation === renderGeneration && !isWallpaperPausedState()) {
      scheduleRetryRotation(5000, generateText);
    }
  }
}

export async function triggerRandomize(): Promise<void> {
  if (isRandomizing) return;
  isRandomizing = true;
  const btn = document.getElementById('randomize-btn');
  if (btn) btn.classList.add('spinning');

  try {
    await generateText();
  } catch (error) {
    console.error('Error triggering randomize:', error);
  } finally {
    setTimeout(() => {
      if (btn) btn.classList.remove('spinning');
      isRandomizing = false;
    }, 1000);
  }
}

export function initRandomizeButton(): void {
  const randomizeBtn = document.getElementById('randomize-btn');
  if (!randomizeBtn) return;
  if (typeof window.wallpaperGetUtilities === 'function' && window.wallpaperGetUtilities().isScreensaver()) {
    randomizeBtn.style.display = 'none';
  } else {
    randomizeBtn.addEventListener('click', () => { void triggerRandomize(); });
  }
}
```

Update `services/property-handler.ts` imports and `applyMainContentMode` (lines 6–49):

```ts
import {
  cleanupTypedInstance, freezeTypedInstance, generateText, getHasStartedInitialRender,
  getIsInitialLoad, getMainContentMode, getStartedWithSource, incrementQuoteGeneration,
  renderMainContent, setHasStartedInitialRender, setIsInitialLoad, setMainContentMode,
  triggerRandomize, unfreezeTypedInstance
} from './quote-renderer';
import {
  applyFontSetting, applyStyleConfiguration, parseColorRgb, setBgType, setPanelColor,
  startClockLoop, stopClockLoop
} from './style-config';
import {
  clearCountdownDisplay, clearRotationTimer, getActiveWallpaper, getBottomLeftMode,
  getNextChangeTime, getPausedRemainingMs, getRotationTimeMs, hasRotationTimer,
  isWallpaperPausedState, scheduleNextRotation, setBottomLeftMode, setPausedRemainingMs,
  setRotationTimeMs, setWallpaperPausedFlag, startCountdown, stopCountdown
} from './wallpaper-rotation';
```

And inside `applyMainContentMode(nextMode: string)` in `services/property-handler.ts`:

```ts
function applyMainContentMode(nextMode: string): void {
  const modeChanged = getMainContentMode() !== nextMode;
  setMainContentMode(nextMode);
  const typingEl = document.getElementById('typing');

  if (nextMode === 'lyrics') {
    incrementQuoteGeneration();
    cleanupTypedInstance();
    if (typingEl) typingEl.innerHTML = '';
    setLyricsModeActive(true);
  } else if (nextMode === 'none') {
    incrementQuoteGeneration();
    setLyricsModeActive(false);
    cleanupTypedInstance();
    if (typingEl) {
      typingEl.innerHTML = '';
      typingEl.style.display = 'none';
    }
  } else {
    setLyricsModeActive(false);
    if (typingEl) typingEl.style.display = '';
    if (!getIsInitialLoad() && modeChanged) void renderMainContent(getActiveWallpaper());
  }
}
```

Update `maincontentmode` in `project.json` (lines 54–74):

```json
			"maincontentmode": {
				"order": 30,
				"text": "Main Content",
				"type": "combo",
				"value": "quotes",
				"options": [
					{
						"label": "Quotes",
						"value": "quotes"
					},
					{
						"label": "About This Wallpaper",
						"value": "photostory"
					},
					{
						"label": "On This Day in History",
						"value": "onthisday"
					},
					{
						"label": "Synced Lyrics (LRCLIB)",
						"value": "lyrics"
					},
					{
						"label": "None (Hidden)",
						"value": "none"
					}
				]
			},
```

- [ ] **Step 4: Run full test suite, strict typecheck, line-count check, and production build**

Run:
```bash
npm test && npm run typecheck && npm run build
```
Expected:
- All unit test suites (`tests/*.test.ts`) PASS
- `npm run typecheck` PASS with 0 errors across all 3 `tsconfig*.json` files
- `npm run build` outputs `dist/bundle.js`, `dist/style.css`, `dist/project.json`, `dist/index.html`, `dist/preview.jpg`, and `dist/fonts/*.woff2`.

- [ ] **Step 5: Commit**

```bash
git add services/quote-renderer.ts services/property-handler.ts project.json tests/main-content-modes.test.ts
git commit -m "feat(main-content): wire About This Wallpaper and On This Day typewriter modes"
```

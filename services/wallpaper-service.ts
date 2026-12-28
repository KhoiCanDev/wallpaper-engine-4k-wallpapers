export type WallpaperSource = 'bing' | 'spotlight';
export interface WallpaperData { url: string; color: string; title?: string; copyright?: string; searchQuery?: string; }
export interface DeckState<T> { deck: T[]; lastKey: string; }

let currentWallpaperSource: WallpaperSource = 'bing';
let lastWallpaperUrl = '';

const STORAGE_KEY_LAST_WALLPAPER = 'we4kw.lastWallpaper';
export const FALLBACK_WALLPAPER: WallpaperData = {
  url: './preview.jpg', color: '#0a0a0a', title: 'Curated 4K Landscape', copyright: 'Bundled Offline Wallpaper'
};
const PEAPIX_BING_COUNTRIES = ['us', 'gb', 'de', 'fr', 'jp', 'ca', 'au', 'in'] as const;

/** Draw an item from a Fisher-Yates shuffled deck without repeating the previous pick. */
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

/** Fetch JSON with an AbortController timeout so offline or hanging hosts fail fast. */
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

/** Split Bing copyright text and search link into structured photo metadata. */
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

function copyTrimmedFields(src: Record<string, unknown>, dst: WallpaperData, keys: ReadonlyArray<'title' | 'copyright' | 'searchQuery'>): void {
  for (const key of keys) {
    const val = src[key];
    if (typeof val === 'string' && val.trim()) dst[key] = val.trim();
  }
}

export function getCachedWallpaper(): WallpaperData | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_LAST_WALLPAPER);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (parsed && typeof parsed === 'object' && 'url' in parsed) {
      const rec = parsed as Record<string, unknown>;
      if (typeof rec.url === 'string' && rec.url.length > 0) {
        const result: WallpaperData = { url: rec.url, color: typeof rec.color === 'string' ? rec.color : FALLBACK_WALLPAPER.color };
        copyTrimmedFields(rec, result, ['title', 'copyright', 'searchQuery']);
        return result;
      }
    }
  } catch { /* Ignore malformed or unavailable localStorage */ }
  return null;
}

export function saveCachedWallpaper(wallpaperData: WallpaperData): void {
  try {
    if (wallpaperData && wallpaperData.url && wallpaperData.url !== FALLBACK_WALLPAPER.url) {
      localStorage.setItem(STORAGE_KEY_LAST_WALLPAPER, JSON.stringify(wallpaperData));
    }
  } catch { /* Ignore storage quota errors */ }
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
    const rec = item as Record<string, unknown>;
    const url = typeof rec.imageUrl === 'string' && rec.imageUrl ? rec.imageUrl
      : typeof rec.fullUrl === 'string' && rec.fullUrl ? rec.fullUrl : '';
    if (!url) continue;
    const entry: WallpaperData = { url, color: '#555555' };
    copyTrimmedFields(rec, entry, ['title', 'copyright']);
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

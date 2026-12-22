export type WallpaperSource = 'bing' | 'spotlight';
export interface WallpaperData { url: string; color: string; }
export interface DeckState<T> { deck: T[]; lastKey: string; }

let currentWallpaperSource: WallpaperSource = 'bing';
let lastWallpaperUrl = '';

const STORAGE_KEY_LAST_WALLPAPER = 'we4kw.lastWallpaper';
export const FALLBACK_WALLPAPER: WallpaperData = { url: './preview.jpg', color: '#0a0a0a' };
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

export function getCachedWallpaper(): WallpaperData | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_LAST_WALLPAPER);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (parsed && typeof parsed === 'object' && 'url' in parsed) {
      const record = parsed as { url?: unknown; color?: unknown };
      if (typeof record.url === 'string' && record.url.length > 0) {
        return {
          url: record.url,
          color: typeof record.color === 'string' ? record.color : FALLBACK_WALLPAPER.color
        };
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
  const urls = feed
    .map((item) => {
      if (!item || typeof item !== 'object') return null;
      const record = item as { imageUrl?: unknown; fullUrl?: unknown };
      return record.imageUrl || record.fullUrl;
    })
    .filter((u): u is string => typeof u === 'string' && u.length > 0);
  if (urls.length === 0) return null;
  const candidates = urls.length > 1 ? urls.filter((u) => u !== lastWallpaperUrl) : urls;
  const chosen = candidates[Math.floor(Math.random() * candidates.length)];
  lastWallpaperUrl = chosen;
  return { url: chosen, color: '#555555' };
}

async function fetchBingWallpaper(): Promise<WallpaperData> {
  try {
    const data = await fetchJsonWithTimeout<{ url?: unknown }>(
      'https://bing.biturl.top/?resolution=UHD&format=json&index=0&mkt=random',
      8000
    );
    if (data && typeof data.url === 'string' && data.url.length > 0) {
      lastWallpaperUrl = data.url;
      return { url: data.url, color: '#555555' };
    }
  } catch (err) {
    console.warn('Primary Bing API failed, trying Peapix Bing feed:', err);
  }

  const country = PEAPIX_BING_COUNTRIES[Math.floor(Math.random() * PEAPIX_BING_COUNTRIES.length)];
  const feed = await fetchJsonWithTimeout<unknown>(
    `https://peapix.com/bing/feed?country=${country}`,
    8000
  );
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

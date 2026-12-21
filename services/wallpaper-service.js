let currentWallpaperSource = 'bing'; // 'bing' or 'spotlight'
let lastWallpaperUrl = '';

const STORAGE_KEY_LAST_WALLPAPER = 'we4kw.lastWallpaper';
const FALLBACK_WALLPAPER = { url: './preview.jpg', color: '#0a0a0a' };
const PEAPIX_BING_COUNTRIES = ['us', 'gb', 'de', 'fr', 'jp', 'ca', 'au', 'in'];

/**
 * Draw an item from a Fisher-Yates shuffled deck without repeating the previous pick.
 */
function drawFromShuffledDeck(pool, deckState, keyProp) {
  if (!Array.isArray(pool) || pool.length === 0) {
    return null;
  }
  if (deckState.deck.length === 0) {
    deckState.deck = pool.slice();
    for (let i = deckState.deck.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = deckState.deck[i];
      deckState.deck[i] = deckState.deck[j];
      deckState.deck[j] = tmp;
    }
    if (
      deckState.deck.length > 1 &&
      deckState.deck[deckState.deck.length - 1][keyProp] === deckState.lastKey
    ) {
      const swapIdx = Math.floor(Math.random() * (deckState.deck.length - 1));
      const tmp = deckState.deck[deckState.deck.length - 1];
      deckState.deck[deckState.deck.length - 1] = deckState.deck[swapIdx];
      deckState.deck[swapIdx] = tmp;
    }
  }
  const pick = deckState.deck.pop();
  deckState.lastKey = pick[keyProp];
  return pick;
}

/**
 * Fetch JSON with an AbortController timeout so offline or hanging hosts fail fast.
 */
async function fetchJsonWithTimeout(url, timeoutMs = 8000) {
  const controller = new AbortController();
  const timerId = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, { signal: controller.signal });
    if (!response.ok) {
      throw new Error(`HTTP ${response.status} from ${url}`);
    }
    return await response.json();
  } finally {
    clearTimeout(timerId);
  }
}

function getCachedWallpaper() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_LAST_WALLPAPER);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed.url === 'string' && parsed.url.length > 0) {
      return parsed;
    }
  } catch (err) {
    // Ignore malformed or unavailable localStorage
  }
  return null;
}

function saveCachedWallpaper(wallpaperData) {
  try {
    if (wallpaperData && wallpaperData.url && wallpaperData.url !== FALLBACK_WALLPAPER.url) {
      localStorage.setItem(STORAGE_KEY_LAST_WALLPAPER, JSON.stringify(wallpaperData));
    }
  } catch (err) {
    // Ignore storage quota errors
  }
}

function pickFromPeapixFeed(feed) {
  if (!Array.isArray(feed) || feed.length === 0) {
    return null;
  }
  const urls = feed
    .map((item) => item && (item.imageUrl || item.fullUrl))
    .filter((u) => typeof u === 'string' && u.length > 0);
  if (urls.length === 0) {
    return null;
  }
  const candidates = urls.length > 1 ? urls.filter((u) => u !== lastWallpaperUrl) : urls;
  const chosen = candidates[Math.floor(Math.random() * candidates.length)];
  lastWallpaperUrl = chosen;
  return { url: chosen, color: '#555555' };
}

async function fetchBingWallpaper() {
  try {
    const data = await fetchJsonWithTimeout(
      'https://bing.biturl.top/?resolution=UHD&format=json&index=0&mkt=random',
      8000
    );
    if (data && data.url) {
      lastWallpaperUrl = data.url;
      return { url: data.url, color: '#555555' };
    }
  } catch (err) {
    console.warn('Primary Bing API failed, trying Peapix Bing feed:', err);
  }

  const country = PEAPIX_BING_COUNTRIES[Math.floor(Math.random() * PEAPIX_BING_COUNTRIES.length)];
  const feed = await fetchJsonWithTimeout(`https://peapix.com/bing/feed?country=${country}`, 8000);
  const picked = pickFromPeapixFeed(feed);
  if (picked) {
    return picked;
  }

  throw new Error('No Bing wallpapers found');
}

async function fetchSpotlightWallpaper() {
  try {
    const feed = await fetchJsonWithTimeout('https://peapix.com/spotlight/feed', 8000);
    const picked = pickFromPeapixFeed(feed);
    if (picked) {
      return picked;
    }
  } catch (err) {
    console.warn('Peapix Spotlight feed failed, falling back to Bing:', err);
  }

  return fetchBingWallpaper();
}

async function fetchRandomWallpaper() {
  try {
    const data =
      currentWallpaperSource === 'spotlight'
        ? await fetchSpotlightWallpaper()
        : await fetchBingWallpaper();
    return data;
  } catch (err) {
    console.error('All online wallpaper sources failed, using offline fallback:', err);
    return getCachedWallpaper() || FALLBACK_WALLPAPER;
  }
}

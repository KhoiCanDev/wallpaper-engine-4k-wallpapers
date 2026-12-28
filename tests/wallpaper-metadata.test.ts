import assert from 'node:assert/strict';
import test from 'node:test';
import { getActiveWallpaper, updateWallpaper } from '../services/wallpaper-rotation';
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

test('updateWallpaper returns resolved WallpaperData on preload success and fallback, and updates getActiveWallpaper', async () => {
  const prevStorage = globalThis.localStorage;
  const prevFetch = globalThis.fetch;
  const prevDocument = (globalThis as { document?: unknown }).document;
  const prevImage = (globalThis as { Image?: unknown }).Image;
  const prevSetTimeout = globalThis.setTimeout;

  const classes = new Set<string>();
  const bgEl = {
    style: { backgroundImage: '' },
    classList: {
      add: (c: string) => classes.add(c),
      remove: (c: string) => classes.delete(c)
    }
  };
  const fakeDocument = {
    body: { style: { backgroundColor: '' } },
    getElementById: (id: string) => (id === 'bg' ? bgEl : null)
  };
  const failingUrls = new Set<string>();

  class FakeImage {
    onload: (() => void) | null = null;
    onerror: (() => void) | null = null;
    referrerPolicy = '';
    set src(url: string) {
      if (!url) return;
      queueMicrotask(() => {
        if (failingUrls.has(url)) this.onerror?.();
        else this.onload?.();
      });
    }
  }

  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: createFakeLocalStorage() });
  Object.defineProperty(globalThis, 'document', { configurable: true, value: fakeDocument });
  Object.defineProperty(globalThis, 'Image', { configurable: true, value: FakeImage });
  globalThis.setTimeout = ((fn: (...args: unknown[]) => void, _ms?: number, ...args: unknown[]) =>
    prevSetTimeout(fn, 0, ...args)) as unknown as typeof setTimeout;

  try {
    setWallpaperSource('bing');
    assert.deepEqual(getActiveWallpaper(), FALLBACK_WALLPAPER);

    globalThis.fetch = (async () => ({
      ok: true,
      json: async () => ({
        url: 'https://www.bing.com/th?id=OHR.Primary_UHD.jpg',
        copyright: 'Alps Sunset, Austria (© Alpine Photographer)',
        copyright_link: 'https://www.bing.com/search?q=Austrian+Alps&form=hpcapt'
      })
    })) as unknown as typeof fetch;

    const first = await updateWallpaper(1, () => true);
    assert.equal(first.url, 'https://www.bing.com/th?id=OHR.Primary_UHD.jpg');
    assert.equal(first.title, 'Alps Sunset, Austria');
    assert.equal(first.copyright, '© Alpine Photographer');
    assert.equal(first.searchQuery, 'Austrian Alps');
    assert.deepEqual(getActiveWallpaper(), first);
    assert.equal(bgEl.style.backgroundImage, 'url("https://www.bing.com/th?id=OHR.Primary_UHD.jpg")');

    failingUrls.add('https://www.bing.com/th?id=OHR.Broken_UHD.jpg');
    globalThis.fetch = (async () => ({
      ok: true,
      json: async () => ({
        url: 'https://www.bing.com/th?id=OHR.Broken_UHD.jpg',
        copyright: 'Broken Photo (© Nobody)'
      })
    })) as unknown as typeof fetch;

    const fallbackResolved = await updateWallpaper(2, () => true);
    assert.deepEqual(fallbackResolved, first);
    assert.deepEqual(getActiveWallpaper(), first);
    assert.equal(classes.has('fading'), false);
  } finally {
    globalThis.setTimeout = prevSetTimeout;
    globalThis.fetch = prevFetch;
    Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: prevStorage });
    Object.defineProperty(globalThis, 'document', { configurable: true, value: prevDocument });
    Object.defineProperty(globalThis, 'Image', { configurable: true, value: prevImage });
    setWallpaperSource('bing');
  }
});

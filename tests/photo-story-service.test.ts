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

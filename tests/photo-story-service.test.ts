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

  let fetchCount = 0;
  let mode: 'fail' | 'maxlag' | 'disambig' | 'ok' = 'fail';
  globalThis.fetch = (async () => {
    fetchCount++;
    if (mode === 'fail') throw new Error('Network offline');
    if (mode === 'maxlag') {
      return { ok: true, json: async () => ({ error: { code: 'maxlag', info: 'Lag' } }) };
    }
    if (mode === 'disambig') {
      return {
        ok: true,
        json: async () => ({
          query: {
            pages: [{ pageid: 1, title: 'Mercury', index: 1, extract: 'Mercury may refer to: a planet or an element.' }]
          }
        })
      };
    }
    return {
      ok: true,
      json: async () => ({
        query: {
          pages: [{ pageid: 2, title: 'Mercury Bay', index: 1, extract: 'Mercury Bay is a large bay in New Zealand.' }]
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
    assert.equal(fetchCount, 1);

    // HTTP 200 MediaWiki API error payload (e.g. maxlag) omits body and must not be cached
    mode = 'maxlag';
    const maxlagCard = await buildPhotoStoryCard(wp);
    assert.deepEqual(maxlagCard, {
      headline: 'Mercury Bay, New Zealand',
      footer: '— © Photographer'
    });
    assert.equal(fetchCount, 2);

    // Next call retries because maxlag was not cached
    mode = 'ok';
    const recoveredCard = await buildPhotoStoryCard(wp);
    assert.deepEqual(recoveredCard, {
      headline: 'Mercury Bay, New Zealand',
      body: 'Mercury Bay is a large bay in New Zealand.',
      footer: '— © Photographer'
    });
    assert.equal(fetchCount, 3);

    // Disambiguation omits body cleanly on a separate key
    mode = 'disambig';
    const disambigCard = await buildPhotoStoryCard({ ...wp, title: 'Mercury' });
    assert.deepEqual(disambigCard, {
      headline: 'Mercury',
      footer: '— © Photographer'
    });
    assert.equal(fetchCount, 4);

    // Bundled preview wallpaper skips network completely (0 fetch calls)
    const fetchesBeforeFallback = fetchCount;
    const fallbackCard = await buildPhotoStoryCard(FALLBACK_WALLPAPER);
    assert.deepEqual(fallbackCard, {
      headline: 'Curated 4K Landscape',
      footer: '— Bundled Offline Wallpaper'
    });
    assert.equal(fetchCount, fetchesBeforeFallback);
  } finally {
    globalThis.fetch = prevFetch;
    Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: prevStorage });
  }
});

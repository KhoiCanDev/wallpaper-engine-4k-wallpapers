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

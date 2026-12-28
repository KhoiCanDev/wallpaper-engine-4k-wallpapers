import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

async function loadQuoteRenderer() {
  const prevDescriptor = Object.getOwnPropertyDescriptor(globalThis, 'document');
  if (!prevDescriptor) {
    Object.defineProperty(globalThis, 'document', {
      configurable: true,
      value: {
        readyState: 'complete',
        createElement: () => ({ width: 0, height: 0, getContext: () => null }),
        getElementById: () => null,
        addEventListener: () => {},
        head: { querySelectorAll: () => [] }
      }
    });
  }
  try {
    return await import('../services/quote-renderer');
  } finally {
    if (!prevDescriptor) {
      delete (globalThis as { document?: unknown }).document;
    }
  }
}

test('isTypewriterContentMode recognizes quotes, photostory, and onthisday only', async () => {
  const { isTypewriterContentMode } = await loadQuoteRenderer();
  assert.equal(isTypewriterContentMode('quotes'), true);
  assert.equal(isTypewriterContentMode('photostory'), true);
  assert.equal(isTypewriterContentMode('onthisday'), true);
  assert.equal(isTypewriterContentMode('lyrics'), false);
  assert.equal(isTypewriterContentMode('none'), false);
});

test('formatTypewriterLines escapes HTML and wraps headline and footer in <strong> tags', async () => {
  const { formatTypewriterLines } = await loadQuoteRenderer();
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
  const raw = fs.readFileSync(path.join(process.cwd(), 'project.json'), 'utf8');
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

interface FakeNode {
  nodeType: number;
  tagName: string;
  nodeValue: string | null;
  textContent: string;
  innerHTML: string;
  outerHTML: string;
  id: string;
  className: string;
  dataset: Record<string, string>;
  style: Record<string, string>;
  parentNode: FakeNode | null;
  parentElement: FakeNode | null;
  childNodes: FakeNode[];
  classList: { add: () => void; remove: () => void; contains: (c: string) => boolean };
  appendChild: (child: FakeNode) => FakeNode;
  insertBefore: (child: FakeNode, ref?: FakeNode | null) => FakeNode;
  replaceChildren: (...nodes: FakeNode[]) => void;
  remove: () => void;
  querySelector: () => FakeNode | null;
  querySelectorAll: () => FakeNode[];
  getAnimations: () => Array<{ cancel: () => void; id: string; effect: { getComputedTiming: () => { delay: number } } }>;
  animate: () => { pause: () => void; play: () => void; cancel: () => void; id: string; effect: { getComputedTiming: () => { delay: number } } };
  contains: () => boolean;
}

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

function createFakeEl(tagName: string, hooks?: { onInnerHtmlSet?: (html: string) => void; onReplace?: () => void }): FakeNode {
  let htmlVal = '';
  const styles: FakeNode[] = [];
  const el: FakeNode = {
    nodeType: 1,
    tagName: tagName.toUpperCase(),
    nodeValue: null,
    textContent: '',
    get innerHTML() { return htmlVal; },
    set innerHTML(val: string) {
      htmlVal = val;
      hooks?.onInnerHtmlSet?.(val);
      if (val === '') el.childNodes = [];
    },
    outerHTML: '',
    id: '',
    className: '',
    dataset: {},
    style: {},
    parentNode: null,
    parentElement: null,
    childNodes: [],
    classList: { add: () => {}, remove: () => {}, contains: (c: string) => el.className.split(/\s+/).includes(c) },
    appendChild(child: FakeNode) {
      child.parentNode = el;
      child.parentElement = el;
      el.childNodes.push(child);
      if (child.tagName === 'STYLE') styles.push(child);
      return child;
    },
    insertBefore(child: FakeNode) { return el.appendChild(child); },
    replaceChildren(...nodes: FakeNode[]) {
      hooks?.onReplace?.();
      el.childNodes = [];
      nodes.forEach((n) => el.appendChild(n));
    },
    remove() {
      if (el.parentNode) el.parentNode.childNodes = el.parentNode.childNodes.filter((n) => n !== el);
    },
    querySelector: () => null,
    querySelectorAll: () => styles.slice(),
    getAnimations: () => [],
    animate: () => ({ pause() {}, play() {}, cancel() {}, id: '', effect: { getComputedTiming: () => ({ delay: 0 }) } }),
    contains: () => false
  };
  return el;
}

function createDeferred<T>() {
  let resolve!: (v: T) => void;
  const promise = new Promise<T>((r) => { resolve = r; });
  return { promise, resolve };
}

async function flushMicrotasks(turns = 6): Promise<void> {
  for (let i = 0; i < turns; i++) await Promise.resolve();
}

async function withMidPreloadHarness(
  fn: (ctx: {
    typedHtmls: string[];
    wikiQueries: string[];
    quoteFetchCount: () => number;
    typingClearCount: () => number;
    resolveWallpaper: () => void;
    resolveQuotes: () => void;
    resolveWiki: () => void;
  }) => Promise<void>
): Promise<void> {
  const prev = {
    document: Object.getOwnPropertyDescriptor(globalThis, 'document'),
    localStorage: Object.getOwnPropertyDescriptor(globalThis, 'localStorage'),
    fetch: globalThis.fetch,
    Image: (globalThis as { Image?: unknown }).Image,
    Node: (globalThis as { Node?: unknown }).Node,
    NodeFilter: (globalThis as { NodeFilter?: unknown }).NodeFilter,
    getComputedStyle: (globalThis as { getComputedStyle?: unknown }).getComputedStyle,
    requestAnimationFrame: (globalThis as { requestAnimationFrame?: unknown }).requestAnimationFrame,
    setTimeout: globalThis.setTimeout
  };

  const typedHtmls: string[] = [];
  const wikiQueries: string[] = [];
  let quoteFetches = 0;
  let typingClears = 0;
  const wpDeferred = createDeferred<Response>();
  const quoteDeferred = createDeferred<Response>();
  const wikiDeferreds: Array<{ resolve: (r: Response) => void }> = [];
  const pendingImages: Array<{ onload: (() => void) | null }> = [];
  const rafTimers = new Set<ReturnType<typeof setTimeout>>();

  const typingEl = createFakeEl('div', {
    onInnerHtmlSet: (val) => { if (val === '') typingClears++; }
  });
  const bgEl = createFakeEl('div');
  const headEl = createFakeEl('head');
  const bodyEl = createFakeEl('body');

  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: createFakeLocalStorage() });
  localStorage.setItem('we4kw.lastWallpaper', JSON.stringify({
    url: 'https://www.bing.com/old.jpg',
    color: '#111111',
    title: 'Old Valley',
    copyright: '© Old Credit',
    searchQuery: 'Old Valley Query'
  }));

  Object.defineProperty(globalThis, 'document', {
    configurable: true,
    value: {
      readyState: 'complete',
      head: headEl,
      body: bodyEl,
      createElement: (tag: string) => createFakeEl(tag),
      createTextNode: (text: string): FakeNode => ({
        ...createFakeEl('#text'),
        nodeType: 3,
        nodeValue: text,
        textContent: text
      }),
      getElementById: (id: string) => (id === 'typing' ? typingEl : id === 'bg' ? bgEl : null),
      addEventListener: () => {},
      implementation: {
        createHTMLDocument: () => ({
          body: createFakeEl('body', { onInnerHtmlSet: (html) => typedHtmls.push(html) })
        })
      },
      createTreeWalker: (root: FakeNode) => {
        let idx = -1;
        return {
          nextNode() {
            idx++;
            return idx < root.childNodes.length ? root.childNodes[idx] : null;
          }
        };
      }
    }
  });

  (globalThis as { Node?: unknown }).Node = { TEXT_NODE: 3 };
  (globalThis as { NodeFilter?: unknown }).NodeFilter = { SHOW_ALL: -1, FILTER_ACCEPT: 1, FILTER_REJECT: 2 };
  (globalThis as { getComputedStyle?: unknown }).getComputedStyle = () => ({});
  const realSetTimeout = globalThis.setTimeout;
  (globalThis as { requestAnimationFrame?: unknown }).requestAnimationFrame = (cb: () => void) => {
    const id = realSetTimeout(() => { rafTimers.delete(id); cb(); }, 0);
    rafTimers.add(id);
    return id;
  };
  (globalThis as { Image?: unknown }).Image = class FakeImage {
    onload: (() => void) | null = null;
    onerror: (() => void) | null = null;
    referrerPolicy = '';
    set src(_url: string) { pendingImages.push(this); }
  };
  globalThis.setTimeout = ((cb: (...args: unknown[]) => void, ms?: number, ...args: unknown[]) =>
    realSetTimeout(cb, ms === 1000 ? 0 : ms, ...args)) as typeof setTimeout;

  globalThis.fetch = (async (input: string | URL | Request) => {
    const url = String(input);
    if (url.includes('bing.biturl.top')) return wpDeferred.promise;
    if (url.includes('dummyjson.com')) {
      quoteFetches++;
      return quoteDeferred.promise;
    }
    if (url.includes('wikipedia.org')) {
      const q = new URL(url).searchParams.get('gsrsearch') ?? '';
      wikiQueries.push(q);
      const d = createDeferred<Response>();
      wikiDeferreds.push(d);
      return d.promise;
    }
    throw new Error(`Unexpected fetch URL: ${url}`);
  }) as typeof fetch;

  const qr = await import('../services/quote-renderer');
  const wr = await import('../services/wallpaper-rotation');
  try {
    qr.setIsInitialLoad(false);
    await fn({
      typedHtmls,
      wikiQueries,
      quoteFetchCount: () => quoteFetches,
      typingClearCount: () => typingClears,
      resolveWallpaper: () => {
        wpDeferred.resolve({
          ok: true,
          json: async () => ({
            url: 'https://www.bing.com/new.jpg',
            copyright: 'New Temple (© New Credit)',
            copyright_link: 'https://www.bing.com/search?q=New+Temple+Query'
          })
        } as Response);
        realSetTimeout(() => pendingImages.forEach((img) => img.onload?.()), 5);
      },
      resolveQuotes: () => {
        quoteDeferred.resolve({
          ok: true,
          json: async () => ({ quote: 'Stay curious.', author: 'Tester' })
        } as Response);
      },
      resolveWiki: () => {
        while (wikiDeferreds.length > 0) {
          wikiDeferreds.shift()!.resolve({
            ok: true,
            json: async () => ({
              query: { pages: [{ index: 1, extract: 'New Temple backstory.' }] }
            })
          } as Response);
        }
      }
    });
  } finally {
    qr.cleanupTypedInstance();
    for (const id of rafTimers) clearTimeout(id);
    rafTimers.clear();
    wr.clearRotationTimer();
    wr.stopCountdown();
    qr.setIsInitialLoad(true);
    qr.setMainContentMode('quotes');
    globalThis.setTimeout = realSetTimeout;
    globalThis.fetch = prev.fetch;
    (globalThis as { Image?: unknown }).Image = prev.Image;
    (globalThis as { Node?: unknown }).Node = prev.Node;
    (globalThis as { NodeFilter?: unknown }).NodeFilter = prev.NodeFilter;
    (globalThis as { getComputedStyle?: unknown }).getComputedStyle = prev.getComputedStyle;
    (globalThis as { requestAnimationFrame?: unknown }).requestAnimationFrame = prev.requestAnimationFrame;
    if (prev.document) Object.defineProperty(globalThis, 'document', prev.document);
    else delete (globalThis as { document?: unknown }).document;
    if (prev.localStorage) Object.defineProperty(globalThis, 'localStorage', prev.localStorage);
    else delete (globalThis as { localStorage?: unknown }).localStorage;
  }
}

test('switching quotes -> photostory mid-preload re-renders the newly resolved wallpaper story', async () => {
  await withMidPreloadHarness(async (ctx) => {
    const { generateText, setMainContentMode } = await import('../services/quote-renderer');
    const { createWallpaperPropertyListener } = await import('../services/property-handler');
    const listener = createWallpaperPropertyListener(() => {});

    setMainContentMode('quotes');
    const genPromise = generateText();
    await flushMicrotasks();
    assert.equal(ctx.quoteFetchCount(), 1);
    assert.deepEqual(ctx.wikiQueries, []);

    listener.applyUserProperties?.({ maincontentmode: { value: 'photostory' } });
    await flushMicrotasks();
    assert.deepEqual(ctx.wikiQueries, ['Old Valley Query']);

    ctx.resolveQuotes();
    ctx.resolveWallpaper();
    await new Promise((r) => setTimeout(r, 25));
    await flushMicrotasks();
    assert.deepEqual(ctx.wikiQueries, ['Old Valley Query', 'New Temple Query']);

    ctx.resolveWiki();
    await flushMicrotasks(12);
    assert.ok(ctx.typedHtmls.some((h) => h.includes('New Temple')));
    assert.ok(ctx.typedHtmls.some((h) => h.includes('New Temple backstory.')));
    assert.ok(!ctx.typedHtmls.some((h) => h.includes('Old Valley')));

    const { cleanupTypedInstance } = await import('../services/quote-renderer');
    cleanupTypedInstance();
    await genPromise;
  });
});

test('switching photostory -> quotes mid-preload does not cancel or restart the quote render', async () => {
  await withMidPreloadHarness(async (ctx) => {
    const { generateText, setMainContentMode, cleanupTypedInstance } = await import('../services/quote-renderer');
    const { createWallpaperPropertyListener } = await import('../services/property-handler');
    const listener = createWallpaperPropertyListener(() => {});

    setMainContentMode('photostory');
    const genPromise = generateText();
    await flushMicrotasks();
    assert.deepEqual(ctx.wikiQueries, []);
    assert.equal(ctx.quoteFetchCount(), 0);

    listener.applyUserProperties?.({ maincontentmode: { value: 'quotes' } });
    await flushMicrotasks();
    assert.equal(ctx.quoteFetchCount(), 1);
    assert.equal(ctx.typingClearCount(), 1);

    ctx.resolveWallpaper();
    await new Promise((r) => setTimeout(r, 25));
    await genPromise;

    assert.deepEqual(ctx.wikiQueries, []);
    assert.equal(ctx.quoteFetchCount(), 1);
    assert.equal(ctx.typingClearCount(), 1);

    ctx.resolveQuotes();
    await flushMicrotasks(12);
    assert.ok(ctx.typedHtmls.some((h) => h.includes('Stay curious.')));
    cleanupTypedInstance();
  });
});

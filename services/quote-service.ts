import { DeckState, drawFromShuffledDeck, fetchJsonWithTimeout } from './wallpaper-service';

const STORAGE_KEY_QUOTES = 'we4kw.cachedQuotes';
const MAX_CACHED_QUOTES = 25;

interface DummyJsonQuoteResponse {
  quote?: unknown;
  author?: unknown;
}

const quoteDeckState: DeckState<QuoteEntry> = { deck: [], lastKey: '' };
let cachedCatalogPool: ReadonlyArray<QuoteEntry> | null = null;
let catalogPoolPromise: Promise<ReadonlyArray<QuoteEntry>> | null = null;

function isQuoteEntry(value: unknown): value is QuoteEntry {
  if (!value || typeof value !== 'object') return false;
  const record = value as { quote?: unknown; author?: unknown };
  return typeof record.quote === 'string' && typeof record.author === 'string';
}

async function decodeGzipBase64Catalog(base64Gz: string): Promise<ReadonlyArray<QuoteEntry>> {
  if (typeof DecompressionStream !== 'function' || typeof atob !== 'function') {
    return [];
  }
  try {
    const binary = atob(base64Gz);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    const stream = new Blob([bytes])
      .stream()
      .pipeThrough(new DecompressionStream('gzip') as unknown as TransformStream<Uint8Array, Uint8Array>);
    const parsed: unknown = await new Response(stream).json();
    return Array.isArray(parsed) ? parsed.filter(isQuoteEntry) : [];
  } catch (err) {
    console.warn('Failed to decompress quotes catalog:', err);
    return [];
  }
}

async function loadCatalogPool(): Promise<ReadonlyArray<QuoteEntry>> {
  if (cachedCatalogPool !== null) {
    return cachedCatalogPool;
  }
  if (typeof GOODREADS_QUOTES_POOL_GZ !== 'string' || GOODREADS_QUOTES_POOL_GZ.length === 0) {
    cachedCatalogPool = [];
    return cachedCatalogPool;
  }
  if (!catalogPoolPromise) {
    catalogPoolPromise = decodeGzipBase64Catalog(GOODREADS_QUOTES_POOL_GZ).then((pool) => {
      cachedCatalogPool = pool;
      catalogPoolPromise = null;
      return pool;
    });
  }
  return catalogPoolPromise;
}

async function getQuoteFromCatalog(): Promise<QuoteEntry | null> {
  const pool = await loadCatalogPool();
  const pick = drawFromShuffledDeck(pool, quoteDeckState, 'quote');
  return pick ? { quote: pick.quote, author: pick.author } : null;
}

function getCachedQuotes(): QuoteEntry[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_QUOTES);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter(isQuoteEntry) : [];
  } catch {
    return [];
  }
}

function saveCachedQuote(quoteObj: QuoteEntry): void {
  try {
    const existing = getCachedQuotes().filter((q) => q.quote !== quoteObj.quote);
    existing.unshift(quoteObj);
    localStorage.setItem(
      STORAGE_KEY_QUOTES,
      JSON.stringify(existing.slice(0, MAX_CACHED_QUOTES))
    );
  } catch {
    // Ignore storage quota errors
  }
}

function getFallbackQuote(): QuoteEntry {
  const cached = getCachedQuotes();
  if (cached.length > 0) {
    return cached[Math.floor(Math.random() * cached.length)];
  }
  return { quote: 'No quotes available', author: 'Computer' };
}

export async function fetchRandomQuote(): Promise<QuoteEntry> {
  const fromCatalog = await getQuoteFromCatalog();
  if (fromCatalog) {
    return fromCatalog;
  }

  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const data = await fetchJsonWithTimeout<DummyJsonQuoteResponse>(
        'https://dummyjson.com/quotes/random',
        5000
      );
      if (data && typeof data.quote === 'string' && typeof data.author === 'string') {
        const trimmedQuote = data.quote.trim();
        const trimmedAuthor = data.author.trim() || 'Unknown';
        const wordCount = trimmedQuote.split(/\s+/).length;
        if (trimmedQuote.length > 0 && wordCount <= 50) {
          const quoteObj: QuoteEntry = { quote: trimmedQuote, author: trimmedAuthor };
          saveCachedQuote(quoteObj);
          return quoteObj;
        }
      }
    } catch (error) {
      console.warn('Error fetching quote:', error);
    }
  }

  return getFallbackQuote();
}

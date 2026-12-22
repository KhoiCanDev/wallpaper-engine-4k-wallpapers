import { DeckState, drawFromShuffledDeck, fetchJsonWithTimeout } from './wallpaper-service';

const STORAGE_KEY_QUOTES = 'we4kw.cachedQuotes';
const MAX_CACHED_QUOTES = 25;

interface DummyJsonQuoteResponse {
  quote?: unknown;
  author?: unknown;
}

const quoteDeckState: DeckState<QuoteEntry> = { deck: [], lastKey: '' };

function isQuoteEntry(value: unknown): value is QuoteEntry {
  if (!value || typeof value !== 'object') return false;
  const record = value as { quote?: unknown; author?: unknown };
  return typeof record.quote === 'string' && typeof record.author === 'string';
}

function getQuoteFromCatalog(): QuoteEntry | null {
  const pool: ReadonlyArray<QuoteEntry> =
    typeof GOODREADS_QUOTES_POOL !== 'undefined' && Array.isArray(GOODREADS_QUOTES_POOL)
      ? GOODREADS_QUOTES_POOL
      : [];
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
  const fromCatalog = getQuoteFromCatalog();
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

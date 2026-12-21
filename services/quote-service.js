const STORAGE_KEY_QUOTES = 'we4kw.cachedQuotes';
const MAX_CACHED_QUOTES = 25;

const quoteDeckState = { deck: [], lastKey: '' };

function getQuoteFromCatalog() {
  const pool =
    typeof GOODREADS_QUOTES_POOL !== 'undefined' && Array.isArray(GOODREADS_QUOTES_POOL)
      ? GOODREADS_QUOTES_POOL
      : [];
  const pick = drawFromShuffledDeck(pool, quoteDeckState, 'quote');
  return pick ? { quote: pick.quote, author: pick.author } : null;
}

function getCachedQuotes() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_QUOTES);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch (err) {
    return [];
  }
}

function saveCachedQuote(quoteObj) {
  try {
    const existing = getCachedQuotes().filter((q) => q.quote !== quoteObj.quote);
    existing.unshift(quoteObj);
    localStorage.setItem(
      STORAGE_KEY_QUOTES,
      JSON.stringify(existing.slice(0, MAX_CACHED_QUOTES))
    );
  } catch (err) {
    // Ignore storage quota errors
  }
}

function getFallbackQuote() {
  const cached = getCachedQuotes();
  if (cached.length > 0) {
    return cached[Math.floor(Math.random() * cached.length)];
  }
  return { quote: 'No quotes available', author: 'Computer' };
}

async function fetchRandomQuote() {
  const fromCatalog = getQuoteFromCatalog();
  if (fromCatalog) {
    return fromCatalog;
  }

  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const data = await fetchJsonWithTimeout('https://dummyjson.com/quotes/random', 5000);
      if (data && typeof data.quote === 'string' && typeof data.author === 'string') {
        const trimmedQuote = data.quote.trim();
        const trimmedAuthor = data.author.trim() || 'Unknown';
        const wordCount = trimmedQuote.split(/\s+/).length;
        if (trimmedQuote.length > 0 && wordCount <= 50) {
          const quoteObj = { quote: trimmedQuote, author: trimmedAuthor };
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

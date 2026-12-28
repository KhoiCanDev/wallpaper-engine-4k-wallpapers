import { cleanWikiPlainText, trimToWordLimit } from './text-utils';
import { FALLBACK_WALLPAPER, fetchJsonWithTimeout, type WallpaperData } from './wallpaper-service';

/** Structured card content displayed by the typewriter overlay. */
export interface TypewriterCard {
  headline?: string;
  body?: string;
  footer?: string;
}

interface CachedPhotoStory {
  key: string;
  extract: string;
}

interface MediaWikiSearchPage {
  index?: number;
  extract?: string;
}

interface MediaWikiSearchResponse {
  error?: unknown;
  query?: {
    pages?: MediaWikiSearchPage[] | Record<string, MediaWikiSearchPage>;
  };
}

const STORAGE_KEY_PHOTO_STORIES = 'we4kw.photoStories';
const MAX_CACHED_STORIES = 25;
const MAX_STORY_WORDS = 45;

function formatCreditFooter(copyright?: string): string | undefined {
  const trimmed = copyright?.trim().replace(/^[—–-]\s*/, '') ?? '';
  return trimmed.length > 0 ? `— ${trimmed}` : undefined;
}

function readStoryCache(): CachedPhotoStory[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_PHOTO_STORIES);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (it): it is CachedPhotoStory =>
        Boolean(
          it &&
            typeof it === 'object' &&
            typeof (it as CachedPhotoStory).key === 'string' &&
            typeof (it as CachedPhotoStory).extract === 'string'
        )
    );
  } catch {
    return [];
  }
}

function findCachedStory(key: string): string | null {
  const found = readStoryCache().find((entry) => entry.key === key);
  return found ? found.extract : null;
}

function saveCachedStory(key: string, extract: string): void {
  try {
    const next = readStoryCache().filter((entry) => entry.key !== key);
    next.unshift({ key, extract });
    localStorage.setItem(STORAGE_KEY_PHOTO_STORIES, JSON.stringify(next.slice(0, MAX_CACHED_STORIES)));
  } catch {
    // Ignore storage quota errors
  }
}

function extractTopWikiSummary(payload: MediaWikiSearchResponse): string {
  const rawPages = payload?.query?.pages;
  if (!rawPages) return '';
  const pages = Array.isArray(rawPages) ? rawPages : Object.values(rawPages);
  if (pages.length === 0) return '';
  const topPage = pages.slice().sort((a, b) => (a.index ?? 99) - (b.index ?? 99))[0];
  const rawExtract = typeof topPage?.extract === 'string' ? topPage.extract.trim() : '';
  if (!rawExtract || /\bmay refer to\b/i.test(rawExtract)) {
    return '';
  }
  const cleaned = cleanWikiPlainText(rawExtract);
  return trimToWordLimit(cleaned, MAX_STORY_WORDS);
}

async function resolveWikiBackstory(queryText: string): Promise<string> {
  const normalizedKey = queryText.trim().toLowerCase();
  if (!normalizedKey) return '';

  const cached = findCachedStory(normalizedKey);
  if (cached !== null) {
    return cached;
  }

  const url =
    'https://en.wikipedia.org/w/api.php?action=query&format=json&formatversion=2&origin=*' +
    '&prop=extracts&exintro=1&explaintext=1&exsentences=2' +
    `&generator=search&gsrsearch=${encodeURIComponent(queryText.trim())}&gsrlimit=1`;

  try {
    const data = await fetchJsonWithTimeout<MediaWikiSearchResponse>(url, 5000);
    if (data && typeof data === 'object' && 'error' in data) {
      return '';
    }
    const summary = extractTopWikiSummary(data);
    saveCachedStory(normalizedKey, summary);
    return summary;
  } catch {
    return '';
  }
}

/** Build a typewriter story card for the active wallpaper, enriching with a cached Wikipedia summary. */
export async function buildPhotoStoryCard(wallpaper: WallpaperData): Promise<TypewriterCard> {
  const headline = wallpaper.title?.trim() || 'Saved 4K Wallpaper';
  const footer = formatCreditFooter(wallpaper.copyright);
  const card: TypewriterCard = { headline };
  if (footer) card.footer = footer;

  if (wallpaper.url === FALLBACK_WALLPAPER.url) {
    return card;
  }

  const lookupQuery = wallpaper.searchQuery?.trim() || wallpaper.title?.trim() || '';
  if (!lookupQuery) {
    return card;
  }

  const backstory = await resolveWikiBackstory(lookupQuery);
  if (backstory) {
    card.body = backstory;
  }
  return card;
}

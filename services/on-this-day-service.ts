import type { TypewriterCard } from './photo-story-service';
import { cleanWikiPlainText, decodeGzipBase64Json, trimToWordLimit } from './text-utils';
import { type DeckState, drawFromShuffledDeck, fetchJsonWithTimeout } from './wallpaper-service';

interface CachedOnThisDayDay {
  monthDay: string;
  events: OnThisDayEntry[];
}

type OnThisDayCatalog = Record<string, ReadonlyArray<OnThisDayEntry>>;

const STORAGE_KEY_ON_THIS_DAY = 'we4kw.onThisDay';
const MAX_DAILY_CACHED_EVENTS = 30;
const MAX_EVENT_WORDS = 45;
const MONTH_ABBR = [
  'JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN',
  'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'
] as const;

let activeDeckMonthDay = '';
const eventDeckState: DeckState<OnThisDayEntry> = { deck: [], lastKey: '' };
let decodedOfflineCatalog: OnThisDayCatalog | null = null;
let offlineCatalogPromise: Promise<OnThisDayCatalog> | null = null;

/** Reset module-level deck and offline catalog caches (for unit tests). */
export function resetOnThisDayStateForTests(): void {
  activeDeckMonthDay = '';
  eventDeckState.deck = [];
  eventDeckState.lastKey = '';
  decodedOfflineCatalog = null;
  offlineCatalogPromise = null;
}

/** Format a numeric year, appending `BCE` for negative values. */
export function formatHistoricalYear(year: number): string {
  const truncated = Math.trunc(year);
  return truncated < 0 ? `${Math.abs(truncated)} BCE` : String(truncated);
}

function getDateParts(now: Date): { mm: string; dd: string; monthDay: string; displayDate: string } {
  const monthIdx = now.getMonth();
  const day = now.getDate();
  const mm = String(monthIdx + 1).padStart(2, '0');
  const dd = String(day).padStart(2, '0');
  return {
    mm,
    dd,
    monthDay: `${mm}-${dd}`,
    displayDate: `${MONTH_ABBR[monthIdx]} ${day}`
  };
}

function isOnThisDayEntry(val: unknown): val is OnThisDayEntry {
  if (!val || typeof val !== 'object') return false;
  const rec = val as { year?: unknown; text?: unknown };
  return typeof rec.year === 'number' && Number.isFinite(rec.year) && typeof rec.text === 'string' && rec.text.length > 0;
}

function readDailyCache(expectedMonthDay: string): OnThisDayEntry[] | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_ON_THIS_DAY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<CachedOnThisDayDay>;
    if (parsed && parsed.monthDay === expectedMonthDay && Array.isArray(parsed.events)) {
      const valid = parsed.events.filter(isOnThisDayEntry);
      return valid.length > 0 ? valid : null;
    }
  } catch {
    // Ignore storage read errors
  }
  return null;
}

function writeDailyCache(monthDay: string, events: OnThisDayEntry[]): void {
  try {
    if (events.length > 0) {
      localStorage.setItem(STORAGE_KEY_ON_THIS_DAY, JSON.stringify({ monthDay, events }));
    }
  } catch {
    // Ignore storage quota errors
  }
}

async function loadOfflineCatalog(): Promise<OnThisDayCatalog> {
  if (decodedOfflineCatalog !== null) return decodedOfflineCatalog;
  const gz = typeof ON_THIS_DAY_POOL_GZ === 'string' ? ON_THIS_DAY_POOL_GZ : '';
  if (!gz) {
    decodedOfflineCatalog = {};
    return decodedOfflineCatalog;
  }
  if (!offlineCatalogPromise) {
    offlineCatalogPromise = decodeGzipBase64Json<OnThisDayCatalog>(gz).then((parsed) => {
      decodedOfflineCatalog = parsed && typeof parsed === 'object' ? parsed : {};
      offlineCatalogPromise = null;
      return decodedOfflineCatalog;
    });
  }
  return offlineCatalogPromise;
}

async function fetchLiveEvents(mm: string, dd: string): Promise<OnThisDayEntry[]> {
  const data = await fetchJsonWithTimeout<{ selected?: unknown }>(
    `https://en.wikipedia.org/api/rest_v1/feed/onthisday/selected/${mm}/${dd}`,
    6000
  );
  if (!data || !Array.isArray(data.selected)) return [];
  const seen = new Set<string>();
  const events: OnThisDayEntry[] = [];
  for (const raw of data.selected) {
    if (!raw || typeof raw !== 'object') continue;
    const rec = raw as { year?: unknown; text?: unknown };
    if (typeof rec.year !== 'number' || !Number.isFinite(rec.year) || typeof rec.text !== 'string') continue;
    const text = trimToWordLimit(cleanWikiPlainText(rec.text), MAX_EVENT_WORDS);
    if (!text || seen.has(text)) continue;
    seen.add(text);
    events.push({ year: Math.trunc(rec.year), text });
    if (events.length >= MAX_DAILY_CACHED_EVENTS) break;
  }
  return events;
}

async function resolveEventsForDay(mm: string, dd: string, monthDay: string): Promise<ReadonlyArray<OnThisDayEntry>> {
  const cached = readDailyCache(monthDay);
  if (cached) return cached;

  try {
    const live = await fetchLiveEvents(mm, dd);
    if (live.length > 0) {
      writeDailyCache(monthDay, live);
      return live;
    }
  } catch {
    // Fall through to bundled offline catalog
  }

  const catalog = await loadOfflineCatalog();
  const bundled = catalog[monthDay];
  return Array.isArray(bundled) ? bundled.filter(isOnThisDayEntry) : [];
}

/** Fetch and rotate an On This Day historical event card for the given local date. */
export async function fetchOnThisDayCard(now: Date = new Date()): Promise<TypewriterCard> {
  const { mm, dd, monthDay, displayDate } = getDateParts(now);
  if (activeDeckMonthDay !== monthDay) {
    activeDeckMonthDay = monthDay;
    eventDeckState.deck = [];
    eventDeckState.lastKey = '';
  }

  const pool = await resolveEventsForDay(mm, dd, monthDay);
  const pick = drawFromShuffledDeck(pool, eventDeckState, 'text');
  if (!pick) {
    return {
      headline: `ON THIS DAY · ${displayDate}`,
      body: 'No historical events available offline.'
    };
  }

  return {
    headline: `ON THIS DAY · ${displayDate}, ${formatHistoricalYear(pick.year)}`,
    body: pick.text
  };
}

import * as fs from 'fs';
import { fetchTextNode } from './utils';

export interface ScrapedOnThisDayEntry {
  year: number;
  text: string;
}

export type OnThisDayCatalogMap = Record<string, ScrapedOnThisDayEntry[]>;

const DAYS_PER_MONTH = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31] as const;
const USER_AGENT =
  'WallpaperEngine4KWallpapersCatalogBuilder/1.0 (https://docs.wallpaperengine.io/)';

export const ALL_CALENDAR_MONTH_DAYS: ReadonlyArray<string> = (() => {
  const keys: string[] = [];
  for (let m = 1; m <= 12; m++) {
    const mm = String(m).padStart(2, '0');
    for (let d = 1; d <= DAYS_PER_MONTH[m - 1]; d++) {
      keys.push(`${mm}-${String(d).padStart(2, '0')}`);
    }
  }
  return keys;
})();

function trimWords(raw: string, maxWords = 45): string {
  const cleaned = raw.replace(/\s+/g, ' ').trim();
  if (!cleaned) return '';
  const words = cleaned.split(/\s+/);
  if (words.length <= maxWords) return cleaned;
  return `${words.slice(0, maxWords).join(' ').replace(/[.,;:!?-]+$/, '')}...`;
}

export function normalizeOnThisDayFeed(
  payload: unknown,
  maxPerDay = 3
): ScrapedOnThisDayEntry[] {
  if (!payload || typeof payload !== 'object') return [];
  const rec = payload as { selected?: unknown; events?: unknown };
  const sourceList = [
    ...(Array.isArray(rec.selected) ? rec.selected : []),
    ...(Array.isArray(rec.events) ? rec.events : [])
  ];

  const seen = new Set<string>();
  const out: ScrapedOnThisDayEntry[] = [];

  for (const item of sourceList) {
    if (!item || typeof item !== 'object') continue;
    const entry = item as { year?: unknown; text?: unknown };
    if (typeof entry.year !== 'number' || !Number.isFinite(entry.year)) continue;
    if (typeof entry.text !== 'string') continue;
    const text = trimWords(entry.text, 45);
    if (!text || seen.has(text)) continue;
    seen.add(text);
    out.push({ year: Math.trunc(entry.year), text });
    if (out.length >= maxPerDay) break;
  }
  return out;
}

async function fetchDayEvents(monthDay: string, maxPerDay: number): Promise<ScrapedOnThisDayEntry[]> {
  const [mm, dd] = monthDay.split('-');
  const url = `https://en.wikipedia.org/api/rest_v1/feed/onthisday/selected/${mm}/${dd}`;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const jsonText = await fetchTextNode(url, { 'User-Agent': USER_AGENT, Accept: 'application/json' }, 12000);
      return normalizeOnThisDayFeed(JSON.parse(jsonText), maxPerDay);
    } catch (err) {
      if (attempt === 2) throw err;
      await new Promise((r) => setTimeout(r, 400 * (attempt + 1)));
    }
  }
  return [];
}

export async function refreshOnThisDayCatalog(options: {
  catalogPath: string;
  maxPerDay?: number;
  concurrency?: number;
}): Promise<void> {
  const maxPerDay = options.maxPerDay ?? 3;
  const concurrency = options.concurrency ?? 6;
  let existing: OnThisDayCatalogMap = {};
  if (fs.existsSync(options.catalogPath)) {
    try {
      existing = JSON.parse(fs.readFileSync(options.catalogPath, 'utf8')) as OnThisDayCatalogMap;
    } catch {
      existing = {};
    }
  }

  const missing = ALL_CALENDAR_MONTH_DAYS.filter(
    (key) => !Array.isArray(existing[key]) || existing[key].length === 0
  );
  console.log(`On This Day catalog: ${366 - missing.length}/366 dates present, fetching ${missing.length}...`);

  let cursor = 0;
  const workers = Array.from({ length: Math.min(concurrency, Math.max(1, missing.length)) }, async () => {
    while (cursor < missing.length) {
      const idx = cursor++;
      const key = missing[idx];
      const events = await fetchDayEvents(key, maxPerDay);
      if (events.length > 0) {
        existing[key] = events;
      }
    }
  });
  await Promise.all(workers);

  const sorted: OnThisDayCatalogMap = {};
  for (const key of ALL_CALENDAR_MONTH_DAYS) {
    sorted[key] = existing[key] ?? [];
  }
  fs.writeFileSync(options.catalogPath, `${JSON.stringify(sorted, null, 2)}\n`, 'utf8');
  const populated = ALL_CALENDAR_MONTH_DAYS.filter((k) => sorted[k].length > 0).length;
  console.log(`Saved On This Day catalog: ${populated}/366 dates populated.`);
}

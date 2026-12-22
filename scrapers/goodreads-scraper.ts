import * as fs from 'fs';
import * as path from 'path';
import { parseGoodreadsQuotes } from './goodreads-parser';
import type { QuoteCatalogEntry, RefreshQuotesOptions } from './types';
import { fetchTextNode } from './utils';

const GOODREADS_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

/**
 * Loads existing quote catalog entries from disk, returning [] on missing/invalid JSON.
 */
export function loadExistingQuotesJson(catalogPath: string): QuoteCatalogEntry[] {
  if (!fs.existsSync(catalogPath)) {
    return [];
  }
  try {
    const parsed: unknown = JSON.parse(fs.readFileSync(catalogPath, 'utf8'));
    if (Array.isArray(parsed)) {
      return parsed.filter(
        (item): item is QuoteCatalogEntry =>
          Boolean(item) &&
          typeof item === 'object' &&
          typeof (item as QuoteCatalogEntry).quote === 'string' &&
          typeof (item as QuoteCatalogEntry).author === 'string'
      );
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.warn(`Could not parse existing ${catalogPath}:`, message);
  }
  return [];
}

function normalizeQuoteText(str: string): string {
  return String(str)
    .toLowerCase()
    .replace(/[\u2018\u2019']/g, "'")
    .replace(/[^a-z0-9']+/g, ' ')
    .trim();
}

function getQuoteKey(item: QuoteCatalogEntry): string {
  return `${normalizeQuoteText(item.quote)}::${normalizeQuoteText(item.author)}`;
}

/** Merges two quote catalog entries, taking max likes and deduplicating tags. */
export function mergeQuoteEntries(
  prev: QuoteCatalogEntry,
  next: QuoteCatalogEntry
): QuoteCatalogEntry {
  const mergedTags = Array.from(
    new Set([
      ...(Array.isArray(prev.tags) ? prev.tags : []),
      ...(Array.isArray(next.tags) ? next.tags : []),
    ])
  );
  const likes =
    typeof prev.likes === 'number' || typeof next.likes === 'number'
      ? Math.max(prev.likes || 0, next.likes || 0)
      : undefined;
  const merged: QuoteCatalogEntry = { ...prev, ...next };
  if (likes !== undefined) merged.likes = likes;
  else delete merged.likes;
  if (mergedTags.length > 0) merged.tags = mergedTags;
  else delete merged.tags;
  for (const key of Object.keys(merged) as Array<keyof QuoteCatalogEntry>) {
    if (merged[key] === undefined) delete merged[key];
  }
  return merged;
}

function upsertCatalogEntry(
  item: QuoteCatalogEntry,
  catalogMap: Map<string, QuoteCatalogEntry>,
  idToKey: Map<string, string>
): 'added' | 'updated' | 'unchanged' {
  const key = (item.id && idToKey.get(item.id)) || getQuoteKey(item);
  const prev = catalogMap.get(key);
  if (!prev) {
    catalogMap.set(key, item);
    if (item.id) idToKey.set(item.id, key);
    return 'added';
  }
  const mergedItem = mergeQuoteEntries(prev, item);
  if (mergedItem.id) idToKey.set(mergedItem.id, key);
  if (JSON.stringify(prev) !== JSON.stringify(mergedItem)) {
    catalogMap.set(key, mergedItem);
    return 'updated';
  }
  return 'unchanged';
}

function selectPagesToFetch(existingCount: number): Set<number> {
  const pages = new Set<number>(existingCount === 0 ? [1, 2, 3] : []);
  const targetCount = existingCount === 0 ? 5 : 3;
  while (pages.size < targetCount) {
    pages.add(Math.floor(Math.random() * 100) + 1);
  }
  return pages;
}

/**
 * Scrape short Goodreads quotes (<= 50 words), merge into the JSON catalog,
 * and return the lean { quote, author } runtime pool.
 */
export async function refreshQuotesCatalog(
  options: RefreshQuotesOptions = {}
): Promise<QuoteCatalogEntry[]> {
  const catalogPath =
    options.catalogPath ?? path.join(__dirname, '../catalogs/quotes-catalog.json');
  const existing = loadExistingQuotesJson(catalogPath);
  const catalogMap = new Map<string, QuoteCatalogEntry>();
  const idToKey = new Map<string, string>();
  for (const item of existing) upsertCatalogEntry(item, catalogMap, idToKey);

  let addedCount = 0;
  let updatedCount = 0;
  if (typeof fetch === 'function') {
    const pagesToFetch = selectPagesToFetch(existing.length);
    console.log(`Checking Goodreads quotes pages (${Array.from(pagesToFetch).join(', ')})...`);
    for (const page of pagesToFetch) {
      try {
        const html = await fetchTextNode(
          `https://www.goodreads.com/quotes?page=${page}`,
          { 'User-Agent': GOODREADS_UA },
          10000
        );
        for (const item of parseGoodreadsQuotes(html)) {
          const status = upsertCatalogEntry(item, catalogMap, idToKey);
          if (status === 'added') addedCount++;
          else if (status === 'updated') updatedCount++;
        }
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        console.warn(`Could not fetch Goodreads page ${page}:`, message);
      }
    }
  } else {
    console.warn('Global fetch unavailable; using existing quotes catalog.');
  }

  const merged = Array.from(catalogMap.values());
  if (addedCount > 0 || updatedCount > 0 || !fs.existsSync(catalogPath)) {
    fs.mkdirSync(path.dirname(catalogPath), { recursive: true });
    fs.writeFileSync(catalogPath, JSON.stringify(merged, null, 2) + '\n', 'utf8');
  }
  console.log(`Quotes catalog ready: ${merged.length} total entries (+${addedCount} new, ${updatedCount} updated).`);
  return merged.map((item) => ({ quote: item.quote, author: item.author }));
}

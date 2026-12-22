import {
  LEGACY_STORAGE_KEY_LYRICS,
  MAX_MEMORY_LYRICS_CACHE,
  MAX_STORAGE_LYRICS_CACHE,
  STORAGE_KEY_LYRICS,
  type LyricsData,
  type RawLyricsPayload
} from './types';
import { parseLyricsFile } from './yaml-lyrics-parser';
import { parseLrc } from './lrc-parser';

interface StoredCacheEntry {
  key?: unknown;
  data?: unknown;
}

const memoryLyricsCache = new Map<string, LyricsData>();

/** Build canonical lowercase cache key for an artist/title pair. */
export function buildTrackKey(artist: string, title: string): string {
  return `${String(artist || '').trim().toLowerCase()}::${String(title || '').trim().toLowerCase()}`;
}

function readStorageLyricsCache(): StoredCacheEntry[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_LYRICS);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as StoredCacheEntry[]) : [];
  } catch {
    return [];
  }
}

/** Normalize raw LRCLIB or cached payloads into parsed word/line/plain structures. */
export function normalizeLyricsPayload(raw: unknown): LyricsData {
  if (!raw || typeof raw !== 'object') {
    return {
      syncedLines: [],
      plainLines: [],
      instrumental: false,
      hasWordSync: false,
      notFound: true
    };
  }

  const record = raw as RawLyricsPayload;
  const lyricsfile = typeof record.lyricsfile === 'string' ? record.lyricsfile : '';
  const syncedLyrics = typeof record.syncedLyrics === 'string' ? record.syncedLyrics : '';
  const plainLyrics = typeof record.plainLyrics === 'string' ? record.plainLyrics : '';
  const instrumental = Boolean(record.instrumental);

  const wordLines = parseLyricsFile(lyricsfile);
  const lrcLines = wordLines.length > 0 ? [] : parseLrc(syncedLyrics);
  const syncedLines = wordLines.length > 0 ? wordLines : lrcLines;
  const hasWordSync = syncedLines.some(
    (line) => Array.isArray(line.words) && line.words.length > 0
  );

  const plainLines = plainLyrics
    ? plainLyrics
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter(Boolean)
    : [];

  return {
    syncedLines,
    plainLines,
    instrumental,
    hasWordSync,
    notFound: syncedLines.length === 0 && plainLines.length === 0 && !instrumental
  };
}

/** Store normalized lyrics in bounded in-memory LRU cache. */
export function setMemoryLyricsCache(key: string, data: LyricsData): void {
  if (memoryLyricsCache.has(key)) {
    memoryLyricsCache.delete(key);
  } else if (memoryLyricsCache.size >= MAX_MEMORY_LYRICS_CACHE) {
    const oldestKey = memoryLyricsCache.keys().next().value;
    if (oldestKey !== undefined) {
      memoryLyricsCache.delete(oldestKey);
    }
  }
  memoryLyricsCache.set(key, data);
}

/** Retrieve cached lyrics from memory LRU or persistent localStorage cache. */
export function getCachedLyrics(key: string): LyricsData | null {
  const cached = memoryLyricsCache.get(key);
  if (cached) {
    memoryLyricsCache.delete(key);
    memoryLyricsCache.set(key, cached);
    return cached;
  }

  const stored = readStorageLyricsCache();
  for (let i = 0; i < stored.length; i++) {
    const entry = stored[i];
    if (entry && entry.key === key && entry.data) {
      const data = normalizeLyricsPayload(entry.data);
      setMemoryLyricsCache(key, data);
      return data;
    }
  }
  return null;
}

/** Persist raw lyrics payload to bounded localStorage LRU cache. */
export function saveStorageLyricsCache(key: string, payload: unknown): void {
  try {
    const existing = readStorageLyricsCache().filter((entry) => entry && entry.key !== key);
    existing.unshift({ key, data: payload });
    localStorage.setItem(
      STORAGE_KEY_LYRICS,
      JSON.stringify(existing.slice(0, MAX_STORAGE_LYRICS_CACHE))
    );
  } catch {
    // Ignore storage quota errors
  }
}

/** Remove legacy unversioned lyrics cache key from localStorage once. */
export function cleanupLegacyLyricsCache(): void {
  try {
    if (typeof localStorage !== 'undefined' && localStorage.getItem(LEGACY_STORAGE_KEY_LYRICS) !== null) {
      localStorage.removeItem(LEGACY_STORAGE_KEY_LYRICS);
    }
  } catch {
    // Ignore storage errors
  }
}

import { fetchJsonWithTimeout } from '../wallpaper-service';
import { cleanTrackQuery } from './lrc-parser';
import {
  buildTrackKey,
  normalizeLyricsPayload,
  saveStorageLyricsCache,
  setMemoryLyricsCache
} from './lyrics-cache';
import type { LyricsData, RawLyricsPayload } from './types';

/** Return true if a LRCLIB payload contains word-level YAML timing data. */
export function hasUsableLyricsFile(item: unknown): boolean {
  if (!item || typeof item !== 'object') return false;
  const lyricsfile = (item as RawLyricsPayload).lyricsfile;
  return typeof lyricsfile === 'string' && lyricsfile.includes('words:');
}

const VARIANT_PATTERN =
  /\b(remix|mix|edit|cover|live|instrumental|karaoke|acoustic|demo|version|sped up|slowed)\b/i;

function scoreSearchCandidate(
  item: unknown,
  durationSec: number,
  normTargetArtist: string,
  normTargetTitle: string,
  targetHasVariant: boolean
): number {
  if (!item || typeof item !== 'object') return -1;
  const rec = item as RawLyricsPayload;
  const hasLyrics =
    hasUsableLyricsFile(rec) ||
    (typeof rec.syncedLyrics === 'string' && rec.syncedLyrics.trim().length > 0) ||
    (typeof rec.plainLyrics === 'string' && rec.plainLyrics.trim().length > 0) ||
    Boolean(rec.instrumental);
  if (!hasLyrics) return -1;

  let score = 0;
  const itemTitle = String(rec.trackName || rec.name || '').trim().toLowerCase();
  const itemArtist = String(rec.artistName || '').trim().toLowerCase();
  const cleanedItemTitle = cleanTrackQuery(itemArtist, itemTitle).title.toLowerCase();

  if (normTargetTitle) {
    if (itemTitle === normTargetTitle) score += 200;
    else if (cleanedItemTitle === normTargetTitle) score += 120;
  }
  if (normTargetArtist) {
    if (itemArtist === normTargetArtist) score += 100;
    else if (itemArtist.includes(normTargetArtist) || normTargetArtist.includes(itemArtist)) {
      score += 40;
    } else {
      score -= 80;
    }
  }
  if (!targetHasVariant && VARIANT_PATTERN.test(itemTitle)) {
    score -= 180;
  }

  if (hasUsableLyricsFile(rec)) score += 45;
  else if (typeof rec.syncedLyrics === 'string' && rec.syncedLyrics.trim()) score += 35;
  else if (typeof rec.plainLyrics === 'string' && rec.plainLyrics.trim()) score += 15;
  else if (rec.instrumental) score += 10;

  if (durationSec > 0 && typeof rec.duration === 'number') {
    const diff = Math.abs(rec.duration - durationSec);
    if (diff <= 3) score += 40;
    else if (diff <= 10) score += 20;
    else if (diff > 30) score -= 40;
  }
  return score;
}

/** Pick the highest-scoring LRCLIB search candidate by title, artist, sync richness, and duration. */
export function pickBestSearchMatch(
  results: ReadonlyArray<unknown>,
  durationSec: number,
  targetArtist: string,
  targetTitle: string
): RawLyricsPayload | null {
  if (!Array.isArray(results) || results.length === 0) return null;

  const normTargetArtist = String(targetArtist || '').trim().toLowerCase();
  const normTargetTitle = String(targetTitle || '').trim().toLowerCase();
  const targetHasVariant = VARIANT_PATTERN.test(normTargetTitle);

  let best: RawLyricsPayload | null = null;
  let bestScore = -Infinity;
  for (let i = 0; i < results.length; i++) {
    const candidate = results[i];
    const s = scoreSearchCandidate(
      candidate,
      durationSec,
      normTargetArtist,
      normTargetTitle,
      targetHasVariant
    );
    if (s > bestScore) {
      bestScore = s;
      best = candidate as RawLyricsPayload;
    }
  }
  return bestScore > 0 ? best : null;
}

async function queryLrclibForTrack(
  rawArtist: string,
  rawTitle: string,
  durationSec: number
): Promise<RawLyricsPayload | null> {
  const cleaned = cleanTrackQuery(rawArtist, rawTitle);
  const directArtist = rawArtist.trim() || cleaned.artist;
  const directTitle = rawTitle.trim() || cleaned.title;

  let fallbackRaw: RawLyricsPayload | null = null;
  if (directArtist && directTitle) {
    try {
      const getUrl =
        `https://lrclib.net/api/get?artist_name=${encodeURIComponent(directArtist)}` +
        `&track_name=${encodeURIComponent(directTitle)}`;
      const exact = await fetchJsonWithTimeout<RawLyricsPayload | null>(getUrl, 6000);
      if (
        exact &&
        (exact.instrumental ||
          hasUsableLyricsFile(exact) ||
          (typeof exact.syncedLyrics === 'string' && exact.syncedLyrics.trim()))
      ) {
        return exact;
      }
      if (exact) fallbackRaw = exact;
    } catch {
      // Fall through to search endpoint on 404 / timeout
    }
  }

  const queryParts = [cleaned.artist, cleaned.title].filter(Boolean).join(' ');
  if (queryParts) {
    try {
      const searchUrl = `https://lrclib.net/api/search?q=${encodeURIComponent(queryParts)}`;
      const results = await fetchJsonWithTimeout<unknown>(searchUrl, 6000);
      const best = Array.isArray(results)
        ? pickBestSearchMatch(results, durationSec, cleaned.artist, cleaned.title)
        : null;
      if (best) {
        if (
          hasUsableLyricsFile(best) ||
          (typeof best.syncedLyrics === 'string' && best.syncedLyrics.trim())
        ) {
          return best;
        }
        if (!fallbackRaw) fallbackRaw = best;
      }
    } catch {
      // Ignore search errors; fallbackRaw or null handles it
    }
  }

  return fallbackRaw;
}

/** Query LRCLIB for track lyrics, normalize the payload, and populate memory + storage caches. */
export async function fetchTrackLyrics(
  artist: string,
  title: string,
  durationSec: number
): Promise<LyricsData | null> {
  const raw = await queryLrclibForTrack(artist, title, durationSec);
  const normalized = normalizeLyricsPayload(raw);
  const key = buildTrackKey(artist, title);
  setMemoryLyricsCache(key, normalized);
  if (!normalized.notFound && raw) {
    saveStorageLyricsCache(key, {
      lyricsfile: typeof raw.lyricsfile === 'string' ? raw.lyricsfile : '',
      syncedLyrics: typeof raw.syncedLyrics === 'string' ? raw.syncedLyrics : '',
      plainLyrics: typeof raw.plainLyrics === 'string' ? raw.plainLyrics : '',
      instrumental: Boolean(raw.instrumental)
    });
  }
  return normalized;
}

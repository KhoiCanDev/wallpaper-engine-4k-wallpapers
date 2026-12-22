import { LYRICS_LOOKAHEAD_SEC, type LyricLine } from './types';

/** Normalize noisy media metadata (e.g. "- Topic", "(Official Video)", "feat.") for LRCLIB queries. */
export function cleanTrackQuery(
  rawArtist: string,
  rawTitle: string
): { artist: string; title: string } {
  let artist = String(rawArtist || '').trim();
  let title = String(rawTitle || '').trim();

  if (!artist && title.includes(' - ')) {
    const parts = title.split(' - ');
    artist = parts[0].trim();
    title = parts.slice(1).join(' - ').trim();
  }

  artist = artist
    .replace(/\s*-\s*Topic$/i, '')
    .replace(/\s*(?:,|&|feat\.?|ft\.?)\s+.*$/i, '')
    .trim();

  title = title
    .replace(/\([^)]*\)/g, ' ')
    .replace(/\[[^\]]*\]/g, ' ')
    .replace(/\s*-\s*(?:remaster(?:ed)?|official.*|lyrics.*|audio.*|video.*|hd|4k).*$/i, '')
    .replace(/\s+(?:feat\.?|ft\.?)\s+.*$/i, '')
    .replace(/\s{2,}/g, ' ')
    .trim();

  return { artist, title };
}

/** Parse standard LRC text (supporting `[offset:]` and multi-timestamp lines) into sorted lines. */
export function parseLrc(lrcText: string): LyricLine[] {
  if (typeof lrcText !== 'string' || !lrcText.trim()) {
    return [];
  }

  const lines = lrcText.split(/\r?\n/);
  let offsetSec = 0;
  const parsed: LyricLine[] = [];
  const timeRegex = /\[(\d{1,3}):(\d{2})(?:[.:](\d{1,3}))?\]/g;
  const offsetRegex = /^\[offset:\s*([+-]?\d+)\s*\]$/i;

  for (let i = 0; i < lines.length; i++) {
    const rawLine = lines[i].trim();
    if (!rawLine) continue;

    const offsetMatch = rawLine.match(offsetRegex);
    if (offsetMatch) {
      offsetSec = Number(offsetMatch[1]) / 1000;
      continue;
    }

    timeRegex.lastIndex = 0;
    const timestamps: number[] = [];
    let match: RegExpExecArray | null;
    while ((match = timeRegex.exec(rawLine)) !== null) {
      const mins = Number(match[1]);
      const secs = Number(match[2]);
      const fracStr = match[3] || '';
      const frac = fracStr ? Number(fracStr) / Math.pow(10, fracStr.length) : 0;
      timestamps.push(mins * 60 + secs + frac);
    }

    if (timestamps.length === 0) continue;

    const text = rawLine.replace(timeRegex, '').trim();
    for (let t = 0; t < timestamps.length; t++) {
      parsed.push({
        timeSec: Math.max(0, timestamps[t] + offsetSec),
        endSec: 0,
        text,
        words: []
      });
    }
  }

  parsed.sort((a, b) => a.timeSec - b.timeSec);

  const normalized: LyricLine[] = [];
  for (let i = 0; i < parsed.length; i++) {
    const entry = parsed[i];
    const displayText = entry.text || '···';
    if (
      displayText === '···' &&
      normalized.length > 0 &&
      normalized[normalized.length - 1].text === '···'
    ) {
      continue;
    }
    normalized.push({
      timeSec: entry.timeSec,
      endSec: entry.endSec,
      text: displayText,
      words: []
    });
  }

  return normalized;
}

/** Binary-search the active lyric line index for `currentSec` with lookahead compensation. */
export function findActiveLyricIndex(
  lines: ReadonlyArray<LyricLine>,
  currentSec: number
): number {
  if (!Array.isArray(lines) || lines.length === 0) return -1;
  const target = currentSec + LYRICS_LOOKAHEAD_SEC;
  if (target < lines[0].timeSec) return -1;

  let lo = 0;
  let hi = lines.length - 1;
  let best = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (lines[mid].timeSec <= target) {
      best = mid;
      lo = mid + 1;
    } else {
      hi = mid - 1;
    }
  }
  return best;
}

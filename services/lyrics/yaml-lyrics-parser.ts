import type { LyricLine, LyricWord } from './types';

/** Unquote single- or double-quoted YAML scalar values used in LRCLIB lyricsfile blocks. */
export function parseYamlScalar(raw: string): string {
  const s = String(raw || '').trim();
  if (s.length >= 2 && s[0] === "'" && s[s.length - 1] === "'") {
    return s.slice(1, -1).replace(/''/g, "'");
  }
  if (s.length >= 2 && s[0] === '"' && s[s.length - 1] === '"') {
    try {
      const parsed: unknown = JSON.parse(s);
      return typeof parsed === 'string' ? parsed : String(parsed);
    } catch {
      return s.slice(1, -1);
    }
  }
  return s;
}

/** Parse Happy Ending YAML word-level `lyricsfile` text into sorted, overlap-normalized lines. */
export function parseLyricsFile(lyricsfileText: string): LyricLine[] {
  if (typeof lyricsfileText !== 'string' || !lyricsfileText.trim()) {
    return [];
  }

  const rawLines = lyricsfileText.split(/\r?\n/);
  const lines: LyricLine[] = [];
  let inLines = false;
  let inWords = false;
  let currentLine: LyricLine | null = null;
  let currentWord: LyricWord | null = null;

  for (let i = 0; i < rawLines.length; i++) {
    const line = rawLines[i];
    const trimmed = line.trim();
    if (!trimmed) continue;

    if (!inLines) {
      if (trimmed === 'lines:') inLines = true;
      continue;
    }

    // Top-level key (e.g., "plain: |-") ends the lines block
    if (/^[^\s-]/.test(line)) break;

    const lineStartMatch = line.match(/^- text:\s*(.*)$/);
    if (lineStartMatch) {
      if (currentLine) lines.push(currentLine);
      currentLine = {
        text: parseYamlScalar(lineStartMatch[1]),
        timeSec: 0,
        endSec: 0,
        words: []
      };
      currentWord = null;
      inWords = false;
      continue;
    }

    if (!currentLine) continue;

    if (/^\s+words:\s*$/.test(line)) {
      inWords = true;
      currentWord = null;
      continue;
    }

    if (inWords) {
      const wordTextMatch = line.match(/^\s+-\s+text:\s*(.*)$/);
      if (wordTextMatch) {
        currentWord = {
          text: parseYamlScalar(wordTextMatch[1]),
          startSec: 0,
          endSec: 0
        };
        currentLine.words.push(currentWord);
        continue;
      }

      const wordStartMatch = line.match(/^\s+start_ms:\s*(\d+)/);
      if (wordStartMatch && currentWord) {
        currentWord.startSec = Number(wordStartMatch[1]) / 1000;
        continue;
      }

      const wordEndMatch = line.match(/^\s+end_ms:\s*(\d+)/);
      if (wordEndMatch && currentWord) {
        currentWord.endSec = Number(wordEndMatch[1]) / 1000;
        continue;
      }
    }

    const lineStartMs = line.match(/^\s{2}start_ms:\s*(\d+)/);
    if (lineStartMs) {
      currentLine.timeSec = Number(lineStartMs[1]) / 1000;
      continue;
    }

    const lineEndMs = line.match(/^\s{2}end_ms:\s*(\d+)/);
    if (lineEndMs) {
      currentLine.endSec = Number(lineEndMs[1]) / 1000;
    }
  }

  if (currentLine) lines.push(currentLine);

  lines.sort((a, b) => a.timeSec - b.timeSec);

  const normalized: LyricLine[] = [];
  for (let i = 0; i < lines.length; i++) {
    const entry = lines[i];
    const nextEntry = i + 1 < lines.length ? lines[i + 1] : null;
    const lineEndSec =
      entry.endSec > entry.timeSec
        ? entry.endSec
        : nextEntry && nextEntry.timeSec > entry.timeSec
          ? nextEntry.timeSec
          : entry.timeSec + 3;

    const words = entry.words;
    for (let w = 0; w < words.length; w++) {
      const word = words[w];
      if (word.endSec <= word.startSec) {
        const nextWord = w + 1 < words.length ? words[w + 1] : null;
        word.endSec =
          nextWord && nextWord.startSec > word.startSec
            ? nextWord.startSec
            : Math.max(word.startSec + 0.15, lineEndSec);
      }
    }

    const displayText = entry.text.trim() ? entry.text.trim() : '···';
    if (
      displayText === '···' &&
      normalized.length > 0 &&
      normalized[normalized.length - 1].text === '···'
    ) {
      continue;
    }

    normalized.push({
      timeSec: entry.timeSec,
      endSec: lineEndSec,
      text: displayText,
      words: displayText === '···' ? [] : words
    });
  }

  return normalized;
}

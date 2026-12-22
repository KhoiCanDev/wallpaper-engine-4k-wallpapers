const STORAGE_KEY_LYRICS = 'we4kw.lyricsCache.v2';
const LEGACY_STORAGE_KEY_LYRICS = 'we4kw.lyricsCache';
const STORAGE_KEY_PANEL_OFFSET = 'we4kw.lyricsPanelOffset';
const LYRICS_OFFSET_STEP_SEC = 0.2;
const MAX_MEMORY_LYRICS_CACHE = 30;
const MAX_STORAGE_LYRICS_CACHE = 10;
const LYRICS_SYNC_INTERVAL_MS = 250;
const LYRICS_LOOKAHEAD_SEC = 0.15;

const MEDIA_STOPPED =
  (window.wallpaperMediaIntegration && window.wallpaperMediaIntegration.PLAYBACK_STOPPED) ?? 0;
const MEDIA_PLAYING =
  (window.wallpaperMediaIntegration && window.wallpaperMediaIntegration.PLAYBACK_PLAYING) ?? 1;
const MEDIA_PAUSED =
  (window.wallpaperMediaIntegration && window.wallpaperMediaIntegration.PLAYBACK_PAUSED) ?? 2;

const memoryLyricsCache = new Map();

const mediaState = {
  enabled: true,
  title: '',
  artist: '',
  albumTitle: '',
  playbackState: MEDIA_STOPPED,
  basePositionSec: 0,
  durationSec: 0,
  baseTimestampMs: 0,
  hasTimeline: false
};

const VALID_LYRICS_EFFECTS = new Set([
  'sweep',
  'pop',
  'glow',
  'fade',
  'typewriter',
  'line'
]);

let lyricsModeActive = false;
let lyricsPaused = false;
let lyricsFps = 30;
let lyricsEffect = 'sweep';
let lyricsOffsetSec = 0.5;
let panelOffsetSec = loadPanelOffset();
let activeTrackKey = '';
let trackFetchGeneration = 0;
let isFetchingLyrics = false;
let currentLyrics = null;
let lyricsSyncInterval = null;
let headerTimeInterval = null;
let karaokeRafId = null;
let lastKaraokeFrameMs = 0;
let headerTimeEl = null;
let headerOffsetValueEl = null;
let lastHeaderTimeText = '';

function loadPanelOffset() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_PANEL_OFFSET);
    if (raw === null) return 0;
    const parsed = Number(raw);
    if (!isNaN(parsed) && Number.isFinite(parsed)) {
      return Math.round(Math.min(Math.max(parsed, -15), 15) * 10) / 10;
    }
  } catch (err) {
    // Ignore storage errors
  }
  return 0;
}

function persistPanelOffset(val) {
  try {
    localStorage.setItem(STORAGE_KEY_PANEL_OFFSET, String(val));
  } catch (err) {
    // Ignore storage errors
  }
}

function getEffectiveOffsetSec() {
  return Math.round((lyricsOffsetSec + panelOffsetSec) * 10) / 10;
}

function formatOffsetLabel(sec) {
  const rounded = Math.round(sec * 10) / 10;
  return rounded >= 0 ? `+${rounded.toFixed(1)}s` : `${rounded.toFixed(1)}s`;
}
let lastRenderedSignature = '';
let activeWordNodes = [];
let measureCanvas = null;
let measureCtx = null;

function cleanTrackQuery(rawArtist, rawTitle) {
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

function parseYamlScalar(raw) {
  const s = String(raw || '').trim();
  if (s.length >= 2 && s[0] === "'" && s[s.length - 1] === "'") {
    return s.slice(1, -1).replace(/''/g, "'");
  }
  if (s.length >= 2 && s[0] === '"' && s[s.length - 1] === '"') {
    try {
      return JSON.parse(s);
    } catch (err) {
      return s.slice(1, -1);
    }
  }
  return s;
}

function parseLyricsFile(lyricsfileText) {
  if (typeof lyricsfileText !== 'string' || !lyricsfileText.trim()) {
    return [];
  }

  const rawLines = lyricsfileText.split(/\r?\n/);
  const lines = [];
  let inLines = false;
  let inWords = false;
  let currentLine = null;
  let currentWord = null;

  for (let i = 0; i < rawLines.length; i++) {
    const line = rawLines[i];
    const trimmed = line.trim();
    if (!trimmed) continue;

    if (!inLines) {
      if (trimmed === 'lines:') {
        inLines = true;
      }
      continue;
    }

    // Top-level key (e.g., "plain: |-") ends the lines block
    if (/^[^\s-]/.test(line)) {
      break;
    }

    const lineStartMatch = line.match(/^- text:\s*(.*)$/);
    if (lineStartMatch) {
      if (currentLine) {
        lines.push(currentLine);
      }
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
      continue;
    }
  }

  if (currentLine) {
    lines.push(currentLine);
  }

  lines.sort((a, b) => a.timeSec - b.timeSec);

  const normalized = [];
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
        if (nextWord && nextWord.startSec > word.startSec) {
          word.endSec = nextWord.startSec;
        } else {
          word.endSec = Math.max(word.startSec + 0.15, lineEndSec);
        }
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

function parseLrc(lrcText) {
  if (typeof lrcText !== 'string' || !lrcText.trim()) {
    return [];
  }

  const lines = lrcText.split(/\r?\n/);
  let offsetSec = 0;
  const parsed = [];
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
    const timestamps = [];
    let match;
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

  const normalized = [];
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

function findActiveLyricIndex(lines, currentSec) {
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

function buildTrackKey(artist, title) {
  return `${String(artist || '').trim().toLowerCase()}::${String(title || '').trim().toLowerCase()}`;
}

function readStorageLyricsCache() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_LYRICS);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch (err) {
    return [];
  }
}

function getCachedLyrics(key) {
  if (memoryLyricsCache.has(key)) {
    const cached = memoryLyricsCache.get(key);
    memoryLyricsCache.delete(key);
    memoryLyricsCache.set(key, cached);
    return cached;
  }

  const stored = readStorageLyricsCache();
  for (let i = 0; i < stored.length; i++) {
    if (stored[i] && stored[i].key === key && stored[i].data) {
      const data = normalizeLyricsPayload(stored[i].data);
      setMemoryLyricsCache(key, data);
      return data;
    }
  }
  return null;
}

function setMemoryLyricsCache(key, data) {
  if (memoryLyricsCache.has(key)) {
    memoryLyricsCache.delete(key);
  } else if (memoryLyricsCache.size >= MAX_MEMORY_LYRICS_CACHE) {
    const oldestKey = memoryLyricsCache.keys().next().value;
    memoryLyricsCache.delete(oldestKey);
  }
  memoryLyricsCache.set(key, data);
}

function saveStorageLyricsCache(key, payload) {
  try {
    const existing = readStorageLyricsCache().filter((entry) => entry && entry.key !== key);
    existing.unshift({ key, data: payload });
    localStorage.setItem(
      STORAGE_KEY_LYRICS,
      JSON.stringify(existing.slice(0, MAX_STORAGE_LYRICS_CACHE))
    );
  } catch (err) {
    // Ignore storage quota errors
  }
}

function normalizeLyricsPayload(raw) {
  if (!raw || typeof raw !== 'object') {
    return {
      syncedLines: [],
      plainLines: [],
      instrumental: false,
      hasWordSync: false,
      notFound: true
    };
  }
  const lyricsfile = typeof raw.lyricsfile === 'string' ? raw.lyricsfile : '';
  const syncedLyrics = typeof raw.syncedLyrics === 'string' ? raw.syncedLyrics : '';
  const plainLyrics = typeof raw.plainLyrics === 'string' ? raw.plainLyrics : '';
  const instrumental = Boolean(raw.instrumental);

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

async function fetchLyricsJson(url, timeoutMs = 6000) {
  if (typeof fetchJsonWithTimeout === 'function') {
    return fetchJsonWithTimeout(url, timeoutMs);
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

function hasUsableLyricsFile(item) {
  return Boolean(
    item &&
      typeof item.lyricsfile === 'string' &&
      item.lyricsfile.includes('words:')
  );
}

function pickBestSearchMatch(results, durationSec, targetArtist, targetTitle) {
  if (!Array.isArray(results) || results.length === 0) return null;

  const normTargetArtist = String(targetArtist || '').trim().toLowerCase();
  const normTargetTitle = String(targetTitle || '').trim().toLowerCase();
  const variantPattern = /\b(remix|mix|edit|cover|live|instrumental|karaoke|acoustic|demo|version|sped up|slowed)\b/i;
  const targetHasVariant = variantPattern.test(normTargetTitle);

  const scoreItem = (item) => {
    if (!item || typeof item !== 'object') return -1;
    const hasLyrics =
      hasUsableLyricsFile(item) ||
      (typeof item.syncedLyrics === 'string' && item.syncedLyrics.trim()) ||
      (typeof item.plainLyrics === 'string' && item.plainLyrics.trim()) ||
      item.instrumental;
    if (!hasLyrics) return -1;

    let score = 0;
    const itemTitle = String(item.trackName || item.name || '').trim().toLowerCase();
    const itemArtist = String(item.artistName || '').trim().toLowerCase();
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
    if (!targetHasVariant && variantPattern.test(itemTitle)) {
      score -= 180;
    }

    if (hasUsableLyricsFile(item)) score += 45;
    else if (typeof item.syncedLyrics === 'string' && item.syncedLyrics.trim()) score += 35;
    else if (typeof item.plainLyrics === 'string' && item.plainLyrics.trim()) score += 15;
    else if (item.instrumental) score += 10;

    if (durationSec > 0 && typeof item.duration === 'number') {
      const diff = Math.abs(item.duration - durationSec);
      if (diff <= 3) score += 40;
      else if (diff <= 10) score += 20;
      else if (diff > 30) score -= 40;
    }
    return score;
  };

  let best = null;
  let bestScore = -Infinity;
  for (let i = 0; i < results.length; i++) {
    const candidate = results[i];
    const s = scoreItem(candidate);
    if (s > bestScore) {
      bestScore = s;
      best = candidate;
    }
  }
  return bestScore > 0 ? best : null;
}

async function queryLrclibForTrack(rawArtist, rawTitle, durationSec) {
  const cleaned = cleanTrackQuery(rawArtist, rawTitle);
  const directArtist = rawArtist.trim() || cleaned.artist;
  const directTitle = rawTitle.trim() || cleaned.title;

  let fallbackRaw = null;
  if (directArtist && directTitle) {
    try {
      const getUrl =
        `https://lrclib.net/api/get?artist_name=${encodeURIComponent(directArtist)}` +
        `&track_name=${encodeURIComponent(directTitle)}`;
      const exact = await fetchLyricsJson(getUrl, 6000);
      if (
        exact &&
        (exact.instrumental ||
          hasUsableLyricsFile(exact) ||
          (typeof exact.syncedLyrics === 'string' && exact.syncedLyrics.trim()))
      ) {
        return exact;
      }
      if (exact) {
        fallbackRaw = exact;
      }
    } catch (err) {
      // Fall through to search endpoint on 404 / timeout
    }
  }

  const queryParts = [cleaned.artist, cleaned.title].filter(Boolean).join(' ');
  if (queryParts) {
    try {
      const searchUrl = `https://lrclib.net/api/search?q=${encodeURIComponent(queryParts)}`;
      const results = await fetchLyricsJson(searchUrl, 6000);
      const best = pickBestSearchMatch(results, durationSec, cleaned.artist, cleaned.title);
      if (best) {
        if (
          hasUsableLyricsFile(best) ||
          (typeof best.syncedLyrics === 'string' && best.syncedLyrics.trim())
        ) {
          return best;
        }
        if (!fallbackRaw) {
          fallbackRaw = best;
        }
      }
    } catch (err) {
      // Ignore search errors; fallbackRaw or null handles it
    }
  }

  return fallbackRaw;
}

function getCurrentPlaybackPositionSec() {
  if (mediaState.playbackState === MEDIA_PLAYING && mediaState.baseTimestampMs > 0) {
    const elapsed = Math.max(0, (performance.now() - mediaState.baseTimestampMs) / 1000);
    const pos = mediaState.basePositionSec + elapsed;
    return mediaState.durationSec > 0 ? Math.min(pos, mediaState.durationSec) : pos;
  }
  return mediaState.basePositionSec;
}

const mediaTimelineSnapshot = {
  playing: false,
  hasTimeline: false,
  positionSec: 0,
  durationSec: 0,
  trackKey: ''
};

function getMediaTimelineSnapshot() {
  mediaTimelineSnapshot.playing =
    mediaState.enabled && mediaState.playbackState === MEDIA_PLAYING;
  mediaTimelineSnapshot.hasTimeline = mediaState.hasTimeline;
  mediaTimelineSnapshot.positionSec = mediaState.hasTimeline
    ? getCurrentPlaybackPositionSec()
    : 0;
  mediaTimelineSnapshot.durationSec = mediaState.durationSec;
  mediaTimelineSnapshot.trackKey = activeTrackKey;
  return mediaTimelineSnapshot;
}

function getLyricsSyncPositionSec() {
  return Math.max(0, getCurrentPlaybackPositionSec() + getEffectiveOffsetSec());
}

function stopLyricsSyncLoop() {
  if (lyricsSyncInterval) {
    clearInterval(lyricsSyncInterval);
    lyricsSyncInterval = null;
  }
  if (headerTimeInterval) {
    clearInterval(headerTimeInterval);
    headerTimeInterval = null;
  }
  if (karaokeRafId !== null && typeof cancelAnimationFrame === 'function') {
    cancelAnimationFrame(karaokeRafId);
    karaokeRafId = null;
  }
}

function formatTrackTime(totalSeconds) {
  const clamped = Math.max(0, Math.floor(Number(totalSeconds) || 0));
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function buildHeaderTimeText() {
  if (!mediaState.hasTimeline) return '';
  const posText = formatTrackTime(getCurrentPlaybackPositionSec());
  if (mediaState.durationSec > 0) {
    return `${posText} / ${formatTrackTime(mediaState.durationSec)}`;
  }
  return posText;
}

function updateHeaderTimeDisplay() {
  if (!headerTimeEl) return;
  const nextText = buildHeaderTimeText();
  if (nextText !== lastHeaderTimeText) {
    headerTimeEl.textContent = nextText;
    lastHeaderTimeText = nextText;
  }
}

function updateHeaderOffsetDisplay() {
  if (headerOffsetValueEl) {
    headerOffsetValueEl.textContent = formatOffsetLabel(getEffectiveOffsetSec());
  }
}

function createOffsetButton(label, title, onClick) {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'lyrics-offset-btn';
  btn.title = title;
  btn.textContent = label;
  btn.addEventListener('mousedown', (event) => {
    event.stopPropagation();
  });
  btn.addEventListener('click', (event) => {
    event.stopPropagation();
    onClick();
  });
  return btn;
}

function nudgePanelOffset(deltaSec) {
  panelOffsetSec = Math.round(Math.min(Math.max(panelOffsetSec + deltaSec, -15), 15) * 10) / 10;
  persistPanelOffset(panelOffsetSec);
  updateHeaderOffsetDisplay();
  lastRenderedSignature = '';
  if (lyricsModeActive) {
    refreshLyricsDisplay();
    updateKaraokeWordProgress(getLyricsSyncPositionSec() + LYRICS_LOOKAHEAD_SEC);
  }
}

function resetPanelOffset() {
  panelOffsetSec = 0;
  persistPanelOffset(0);
  updateHeaderOffsetDisplay();
  lastRenderedSignature = '';
  if (lyricsModeActive) {
    refreshLyricsDisplay();
    updateKaraokeWordProgress(getLyricsSyncPositionSec() + LYRICS_LOOKAHEAD_SEC);
  }
}

function onLyricsSyncTick() {
  refreshLyricsDisplay();
  updateHeaderTimeDisplay();
}

function shouldUseWordSyncAnimation() {
  return Boolean(currentLyrics && currentLyrics.hasWordSync && lyricsEffect !== 'line');
}

function updateKaraokeWordProgress(posSec) {
  if (activeWordNodes.length === 0) return;

  for (let i = 0; i < activeWordNodes.length; i++) {
    const item = activeWordNodes[i];
    let pct;
    if (posSec >= item.endSec) {
      pct = 100;
    } else if (posSec <= item.startSec) {
      pct = 0;
    } else {
      const span = Math.max(0.01, item.endSec - item.startSec);
      pct = Math.round(((posSec - item.startSec) / span) * 1000) / 10;
    }

    if (pct === item.lastPct) continue;
    item.lastPct = pct;

    if (pct >= 100) {
      item.el.classList.add('is-done');
      item.el.classList.remove('is-pending', 'is-active');
      item.el.style.removeProperty('--kp');
      item.el.style.removeProperty('--kt');
    } else if (pct <= 0) {
      item.el.classList.add('is-pending');
      item.el.classList.remove('is-done', 'is-active');
      item.el.style.removeProperty('--kp');
      item.el.style.removeProperty('--kt');
    } else {
      item.el.classList.add('is-active');
      item.el.classList.remove('is-done', 'is-pending');
      item.el.style.setProperty('--kp', `${pct}%`);
      item.el.style.setProperty('--kt', (pct / 100).toFixed(3));
    }
  }
}

function runKaraokeFrame() {
  const shouldTick =
    lyricsModeActive &&
    !lyricsPaused &&
    mediaState.enabled &&
    mediaState.playbackState === MEDIA_PLAYING &&
    mediaState.hasTimeline &&
    shouldUseWordSyncAnimation() &&
    currentLyrics.syncedLines.length > 0;

  if (!shouldTick) {
    karaokeRafId = null;
    return;
  }

  karaokeRafId = requestAnimationFrame(runKaraokeFrame);

  const nowMs = performance.now();
  const minIntervalMs = 1000 / Math.max(1, lyricsFps);
  if (nowMs - lastKaraokeFrameMs < minIntervalMs) {
    return;
  }
  lastKaraokeFrameMs = nowMs;

  refreshLyricsDisplay();
  updateHeaderTimeDisplay();
  updateKaraokeWordProgress(getLyricsSyncPositionSec() + LYRICS_LOOKAHEAD_SEC);
}

function updateLyricsSyncLoop() {
  const canTick =
    lyricsModeActive &&
    !lyricsPaused &&
    mediaState.enabled &&
    mediaState.playbackState === MEDIA_PLAYING &&
    mediaState.hasTimeline;

  if (!canTick) {
    stopLyricsSyncLoop();
    return;
  }

  const hasSynced = Boolean(currentLyrics && currentLyrics.syncedLines.length > 0);
  if (!hasSynced) {
    if (lyricsSyncInterval) {
      clearInterval(lyricsSyncInterval);
      lyricsSyncInterval = null;
    }
    if (karaokeRafId !== null && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(karaokeRafId);
      karaokeRafId = null;
    }
    if (!headerTimeInterval) {
      headerTimeInterval = setInterval(updateHeaderTimeDisplay, 1000);
    }
    return;
  }

  if (headerTimeInterval) {
    clearInterval(headerTimeInterval);
    headerTimeInterval = null;
  }

  if (shouldUseWordSyncAnimation() && typeof requestAnimationFrame === 'function') {
    if (lyricsSyncInterval) {
      clearInterval(lyricsSyncInterval);
      lyricsSyncInterval = null;
    }
    if (karaokeRafId === null) {
      lastKaraokeFrameMs = 0;
      karaokeRafId = requestAnimationFrame(runKaraokeFrame);
    }
  } else {
    if (karaokeRafId !== null && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(karaokeRafId);
      karaokeRafId = null;
    }
    if (!lyricsSyncInterval) {
      lyricsSyncInterval = setInterval(onLyricsSyncTick, LYRICS_SYNC_INTERVAL_MS);
    }
  }
}

function createDiv(className, text) {
  const div = document.createElement('div');
  div.className = className;
  div.textContent = text;
  return div;
}

function buildHeaderText() {
  return mediaState.artist
    ? `♪ ${mediaState.artist} — ${mediaState.title}`
    : `♪ ${mediaState.title}`;
}

function getTextMeasurer() {
  if (!measureCtx && typeof document.createElement === 'function') {
    measureCanvas = document.createElement('canvas');
    if (measureCanvas && typeof measureCanvas.getContext === 'function') {
      measureCtx = measureCanvas.getContext('2d');
    }
  }
  return measureCtx;
}

function updateLyricsBoxWidth() {
  const typingEl = document.getElementById('typing');
  if (!typingEl) return;

  if (
    !lyricsModeActive ||
    !mediaState.enabled ||
    mediaState.playbackState === MEDIA_STOPPED ||
    !mediaState.title
  ) {
    typingEl.style.width = '';
    return;
  }

  const ctx = getTextMeasurer();
  if (!ctx || typeof window.getComputedStyle !== 'function') {
    return;
  }

  const cs = window.getComputedStyle(typingEl);
  const fontSize = parseFloat(cs.fontSize) || 32;
  const fontFamily = cs.fontFamily || 'monospace';
  const padLeft = parseFloat(cs.paddingLeft) || 0;
  const padRight = parseFloat(cs.paddingRight) || 0;

  let maxTextWidth = 0;
  ctx.font = `400 ${Math.round(fontSize * 0.52)}px ${fontFamily}`;
  const headerTime = buildHeaderTimeText();
  const offsetText = formatOffsetLabel(getEffectiveOffsetSec());
  const headerMeasure = `${buildHeaderText()}   − ${offsetText} +${headerTime ? `   ${headerTime}` : ''}`;
  const headerGapPx = headerTime ? 48 : 32;
  maxTextWidth = Math.max(maxTextWidth, ctx.measureText(headerMeasure).width + headerGapPx);

  if (currentLyrics) {
    if (currentLyrics.syncedLines.length > 0) {
      ctx.font = `700 ${fontSize}px ${fontFamily}`;
      for (let i = 0; i < currentLyrics.syncedLines.length; i++) {
        const w = ctx.measureText(currentLyrics.syncedLines[i].text).width;
        if (w > maxTextWidth) maxTextWidth = w;
      }
    } else if (currentLyrics.plainLines.length > 0) {
      ctx.font = `400 ${Math.round(fontSize * 0.72)}px ${fontFamily}`;
      const preview = currentLyrics.plainLines.slice(0, 4);
      for (let i = 0; i < preview.length; i++) {
        const w = ctx.measureText(preview[i]).width;
        if (w > maxTextWidth) maxTextWidth = w;
      }
    } else if (currentLyrics.instrumental) {
      ctx.font = `400 ${Math.round(fontSize * 0.72)}px ${fontFamily}`;
      maxTextWidth = Math.max(maxTextWidth, ctx.measureText('Instrumental').width);
    }
  }

  const maxAllowed = Math.max(120, Math.floor(window.innerWidth * 0.6) - padLeft - padRight);
  const targetWidth = Math.min(Math.ceil(maxTextWidth) + 4, maxAllowed);
  if (targetWidth > 0) {
    typingEl.style.width = `${targetWidth}px`;
  }
}

function buildKaraokeCurrentLine(lineObj, posSec) {
  const container = document.createElement('div');
  container.className = 'lyrics-line current';
  activeWordNodes = [];

  if (lyricsEffect === 'line' || !lineObj.words || lineObj.words.length === 0) {
    container.textContent = lineObj.text;
    return container;
  }

  const useSweepFill = lyricsEffect === 'sweep';
  for (let i = 0; i < lineObj.words.length; i++) {
    const word = lineObj.words[i];
    const wordSpan = document.createElement('span');
    wordSpan.className = 'karaoke-word is-pending';

    const baseSpan = document.createElement('span');
    baseSpan.className = 'kw-base';
    baseSpan.textContent = word.text;
    wordSpan.appendChild(baseSpan);

    if (useSweepFill) {
      const fillSpan = document.createElement('span');
      fillSpan.className = 'kw-fill';
      fillSpan.textContent = word.text;
      wordSpan.appendChild(fillSpan);
    }

    container.appendChild(wordSpan);

    activeWordNodes.push({
      el: wordSpan,
      startSec: word.startSec,
      endSec: word.endSec,
      lastPct: -1
    });
  }

  updateKaraokeWordProgress(posSec);
  return container;
}

function refreshLyricsDisplay() {
  if (!lyricsModeActive) return;
  const typingEl = document.getElementById('typing');
  if (!typingEl) return;

  if (!mediaState.enabled || mediaState.playbackState === MEDIA_STOPPED || !mediaState.title) {
    if (lastRenderedSignature !== 'hidden') {
      activeWordNodes = [];
      headerTimeEl = null;
      headerOffsetValueEl = null;
      lastHeaderTimeText = '';
      typingEl.style.display = 'none';
      typingEl.style.width = '';
      typingEl.replaceChildren();
      lastRenderedSignature = 'hidden';
    }
    return;
  }

  const headerText = buildHeaderText();
  const posSec = getLyricsSyncPositionSec();

  let activeIdx = -1;
  let stateTag = 'header-only';
  if (
    currentLyrics &&
    currentLyrics.syncedLines.length > 0 &&
    mediaState.hasTimeline
  ) {
    activeIdx = findActiveLyricIndex(currentLyrics.syncedLines, posSec);
    stateTag = `synced:${activeIdx}:${shouldUseWordSyncAnimation() ? `w:${lyricsEffect}` : 'l'}`;
  } else if (isFetchingLyrics) {
    stateTag = 'loading';
  } else if (currentLyrics && currentLyrics.instrumental) {
    stateTag = 'instrumental';
  } else if (currentLyrics && currentLyrics.plainLines.length > 0) {
    stateTag = 'plain';
  }

  const signature = `${activeTrackKey}|${stateTag}|${headerText}`;
  if (signature === lastRenderedSignature) {
    updateHeaderTimeDisplay();
    updateHeaderOffsetDisplay();
    return;
  }
  lastRenderedSignature = signature;
  activeWordNodes = [];

  typingEl.style.display = 'block';
  const headerEl = document.createElement('div');
  headerEl.className = 'lyrics-header';
  const headerTitleSpan = document.createElement('span');
  headerTitleSpan.className = 'lyrics-header-title';
  headerTitleSpan.textContent = headerText;
  headerEl.appendChild(headerTitleSpan);

  const offsetControls = document.createElement('span');
  offsetControls.className = 'lyrics-offset-controls';
  const minusBtn = createOffsetButton('−', 'Delay lyrics (-0.2s)', () =>
    nudgePanelOffset(-LYRICS_OFFSET_STEP_SEC)
  );
  const valueBtn = createOffsetButton(
    formatOffsetLabel(getEffectiveOffsetSec()),
    'Reset on-panel offset',
    resetPanelOffset
  );
  valueBtn.className = 'lyrics-offset-btn lyrics-offset-value';
  const plusBtn = createOffsetButton('+', 'Advance lyrics (+0.2s)', () =>
    nudgePanelOffset(LYRICS_OFFSET_STEP_SEC)
  );
  offsetControls.appendChild(minusBtn);
  offsetControls.appendChild(valueBtn);
  offsetControls.appendChild(plusBtn);
  headerOffsetValueEl = valueBtn;
  headerEl.appendChild(offsetControls);

  const timeSpan = document.createElement('span');
  timeSpan.className = 'lyrics-header-time';
  const initialTimeText = buildHeaderTimeText();
  timeSpan.textContent = initialTimeText;
  headerEl.appendChild(timeSpan);
  headerTimeEl = timeSpan;
  lastHeaderTimeText = initialTimeText;

  const nodes = [headerEl];

  if (stateTag.startsWith('synced:')) {
    const lines = currentLyrics.syncedLines;
    const windowEl = document.createElement('div');
    windowEl.className = `lyrics-lines lyrics-effect-${lyricsEffect}`;

    if (activeIdx < 0) {
      windowEl.appendChild(createDiv('lyrics-line current', '♪'));
      if (lines[0]) {
        windowEl.appendChild(createDiv('lyrics-line next', lines[0].text));
      }
    } else {
      if (activeIdx > 0) {
        windowEl.appendChild(createDiv('lyrics-line prev', lines[activeIdx - 1].text));
      }
      windowEl.appendChild(buildKaraokeCurrentLine(lines[activeIdx], posSec + LYRICS_LOOKAHEAD_SEC));
      if (activeIdx + 1 < lines.length) {
        windowEl.appendChild(createDiv('lyrics-line next', lines[activeIdx + 1].text));
      }
    }
    nodes.push(windowEl);
  } else if (stateTag === 'loading') {
    nodes.push(createDiv('lyrics-status', 'Loading lyrics...'));
  } else if (stateTag === 'instrumental') {
    nodes.push(createDiv('lyrics-status', 'Instrumental'));
  } else if (stateTag === 'plain') {
    const plainEl = document.createElement('div');
    plainEl.className = 'lyrics-plain';
    const previewLines = currentLyrics.plainLines.slice(0, 4);
    for (let i = 0; i < previewLines.length; i++) {
      plainEl.appendChild(createDiv('lyrics-line', previewLines[i]));
    }
    nodes.push(plainEl);
  }

  typingEl.replaceChildren(...nodes);
  updateLyricsBoxWidth();
  if (typeof clampElementPosition === 'function') {
    clampElementPosition('typing');
  }
}

async function loadLyricsForActiveTrack() {
  if (!mediaState.title) {
    currentLyrics = null;
    isFetchingLyrics = false;
    updateLyricsSyncLoop();
    refreshLyricsDisplay();
    return;
  }

  const key = activeTrackKey;
  const cached = getCachedLyrics(key);
  if (cached) {
    currentLyrics = cached;
    isFetchingLyrics = false;
    updateLyricsSyncLoop();
    refreshLyricsDisplay();
    return;
  }

  const generation = ++trackFetchGeneration;
  isFetchingLyrics = true;
  currentLyrics = null;
  updateLyricsSyncLoop();
  refreshLyricsDisplay();

  try {
    const raw = await queryLrclibForTrack(
      mediaState.artist,
      mediaState.title,
      mediaState.durationSec
    );
    if (generation !== trackFetchGeneration) return;

    const normalized = normalizeLyricsPayload(raw);
    currentLyrics = normalized;
    isFetchingLyrics = false;
    setMemoryLyricsCache(key, normalized);
    if (!normalized.notFound && raw) {
      saveStorageLyricsCache(key, {
        lyricsfile: typeof raw.lyricsfile === 'string' ? raw.lyricsfile : '',
        syncedLyrics: typeof raw.syncedLyrics === 'string' ? raw.syncedLyrics : '',
        plainLyrics: typeof raw.plainLyrics === 'string' ? raw.plainLyrics : '',
        instrumental: Boolean(raw.instrumental)
      });
    }
  } catch (err) {
    if (generation !== trackFetchGeneration) return;
    currentLyrics = {
      syncedLines: [],
      plainLines: [],
      instrumental: false,
      hasWordSync: false,
      notFound: true
    };
    isFetchingLyrics = false;
  }

  updateLyricsSyncLoop();
  refreshLyricsDisplay();
}

function setLyricsModeActive(active) {
  lyricsModeActive = Boolean(active);
  lastRenderedSignature = '';
  if (!lyricsModeActive) {
    activeWordNodes = [];
    headerTimeEl = null;
    headerOffsetValueEl = null;
    lastHeaderTimeText = '';
    stopLyricsSyncLoop();
    const typingEl = document.getElementById('typing');
    if (typingEl) typingEl.style.width = '';
    return;
  }
  if (mediaState.title && !currentLyrics && !isFetchingLyrics) {
    loadLyricsForActiveTrack();
  } else {
    updateLyricsSyncLoop();
    refreshLyricsDisplay();
  }
}

function setLyricsPaused(paused) {
  const nextPaused = Boolean(paused);
  if (lyricsPaused === nextPaused) return;
  lyricsPaused = nextPaused;
  updateLyricsSyncLoop();
  if (!lyricsPaused && lyricsModeActive) {
    refreshLyricsDisplay();
  }
}

function setLyricsFps(fps) {
  const parsed = Number(fps);
  if (!isNaN(parsed) && parsed > 0) {
    lyricsFps = parsed;
  }
}

function setLyricsEffect(effect) {
  const nextEffect = VALID_LYRICS_EFFECTS.has(effect) ? effect : 'sweep';
  if (lyricsEffect === nextEffect) return;
  lyricsEffect = nextEffect;
  lastRenderedSignature = '';
  activeWordNodes = [];
  updateLyricsSyncLoop();
  if (lyricsModeActive) {
    refreshLyricsDisplay();
  }
}

function setLyricsOffset(offsetSec) {
  const parsed = Number(offsetSec);
  if (isNaN(parsed) || !Number.isFinite(parsed)) return;
  lyricsOffsetSec = Math.min(Math.max(parsed, -15), 15);
  updateHeaderOffsetDisplay();
  lastRenderedSignature = '';
  if (lyricsModeActive) {
    refreshLyricsDisplay();
    updateKaraokeWordProgress(getLyricsSyncPositionSec() + LYRICS_LOOKAHEAD_SEC);
  }
}

// Register Wallpaper Engine Media Integration listeners once at top level
if (typeof window.wallpaperRegisterMediaStatusListener === 'function') {
  window.wallpaperRegisterMediaStatusListener(function (event) {
    mediaState.enabled = Boolean(event && event.enabled);
    updateLyricsSyncLoop();
    refreshLyricsDisplay();
  });
}

if (typeof window.wallpaperRegisterMediaPropertiesListener === 'function') {
  window.wallpaperRegisterMediaPropertiesListener(function (event) {
    const nextTitle = event && typeof event.title === 'string' ? event.title.trim() : '';
    const nextArtist = event && typeof event.artist === 'string' ? event.artist.trim() : '';
    const nextAlbum = event && typeof event.albumTitle === 'string' ? event.albumTitle.trim() : '';
    const nextKey = nextTitle ? buildTrackKey(nextArtist, nextTitle) : '';

    mediaState.title = nextTitle;
    mediaState.artist = nextArtist;
    mediaState.albumTitle = nextAlbum;

    if (nextKey !== activeTrackKey) {
      activeTrackKey = nextKey;
      currentLyrics = null;
      isFetchingLyrics = false;
      lastRenderedSignature = '';
      mediaState.basePositionSec = 0;
      mediaState.durationSec = 0;
      mediaState.hasTimeline = false;
      if (lyricsModeActive) {
        loadLyricsForActiveTrack();
      }
    } else if (lyricsModeActive) {
      refreshLyricsDisplay();
    }
  });
}

if (typeof window.wallpaperRegisterMediaPlaybackListener === 'function') {
  window.wallpaperRegisterMediaPlaybackListener(function (event) {
    const nextState = event && typeof event.state === 'number' ? event.state : MEDIA_STOPPED;
    if (mediaState.playbackState === MEDIA_PLAYING && nextState !== MEDIA_PLAYING) {
      mediaState.basePositionSec = getCurrentPlaybackPositionSec();
    }
    mediaState.playbackState = nextState;
    if (nextState === MEDIA_PLAYING) {
      mediaState.baseTimestampMs = performance.now();
    } else if (nextState === MEDIA_STOPPED) {
      mediaState.basePositionSec = 0;
      mediaState.hasTimeline = false;
    }
    updateLyricsSyncLoop();
    refreshLyricsDisplay();
  });
}

if (typeof window.wallpaperRegisterMediaTimelineListener === 'function') {
  window.wallpaperRegisterMediaTimelineListener(function (event) {
    if (!event) return;
    const pos = typeof event.position === 'number' ? Math.max(0, event.position) : 0;
    const dur = typeof event.duration === 'number' ? Math.max(0, event.duration) : 0;
    const nowMs = performance.now();

    if (mediaState.hasTimeline && mediaState.playbackState === MEDIA_PLAYING) {
      const predicted = getCurrentPlaybackPositionSec();
      const diff = pos - predicted;
      // Ignore small backward snaps from whole-second integer truncation or tiny forward jitter
      if ((diff < 0 && diff > -1.25) || (diff >= 0 && diff < 0.35)) {
        mediaState.durationSec = dur;
        updateHeaderTimeDisplay();
        return;
      }
    }

    mediaState.basePositionSec = pos;
    mediaState.durationSec = dur;
    mediaState.baseTimestampMs = nowMs;
    mediaState.hasTimeline = true;
    updateLyricsSyncLoop();
    refreshLyricsDisplay();
    if (lyricsModeActive) {
      updateKaraokeWordProgress(getLyricsSyncPositionSec() + LYRICS_LOOKAHEAD_SEC);
    }
  });
}

// Clean up legacy unversioned lyrics cache entry once
try {
  if (typeof localStorage !== 'undefined' && localStorage.getItem(LEGACY_STORAGE_KEY_LYRICS) !== null) {
    localStorage.removeItem(LEGACY_STORAGE_KEY_LYRICS);
  }
} catch (err) {
  // Ignore storage errors
}

if (typeof window.addEventListener === 'function') {
  window.addEventListener('resize', updateLyricsBoxWidth);
}

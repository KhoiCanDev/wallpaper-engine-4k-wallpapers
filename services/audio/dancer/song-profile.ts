const LEGACY_STORAGE_KEY_PROFILES = 'we4kw.dancerProfiles.v1';
const STORAGE_KEY_PROFILES = 'we4kw.dancerProfiles.v2';
const MAX_STORED_PROFILES = 60;
const BUCKET_SEC = 0.5;
const MAX_BUCKETS = 2400; // 20 minutes at 0.5s resolution
const MIN_RECORD_BUCKETS = 30; // 15s minimum before persisting
const MIN_BPM = 44;
const MAX_BPM = 180;
const CHECKPOINT_INTERVAL_SEC = 30;

const B64 = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz-_';
const DECODE_TABLE = new Int8Array(128).fill(-1);
for (let i = 0; i < B64.length; i++) {
  DECODE_TABLE[B64.charCodeAt(i)] = i;
}

export interface SongProfile {
  trackKey: string;
  durationSec: number;
  bpm: number;
  avgEnergy: number;
  percussiveness: number | null;
  buckets: string;
}

export interface LookaheadSample {
  valid: boolean;
  currentEnergy: number;
  lookaheadEnergy: number;
  dropDelta: number;
}

interface StoredProfileRecord {
  k?: unknown;
  d?: unknown;
  b?: unknown;
  e?: unknown;
  p?: unknown;
  g?: unknown;
}

// Pre-allocated working buffers for zero-GC recording
const recBuckets = new Float32Array(MAX_BUCKETS);
const recCounts = new Uint16Array(MAX_BUCKETS);
const ibiHist = new Uint16Array(MAX_BPM - MIN_BPM + 1);

let recTrackKey = '';
let recDurationSec = 0;
let recBucketCount = 0;
let recTotalBeats = 0;
let recLastBeatSec = -1;
let recDirty = false;
let recSinceCheckpointSec = 0;
let recPercWeightedSum = 0;
let recPercTimeSec = 0;

const lookaheadOut: LookaheadSample = {
  valid: false,
  currentEnergy: 0,
  lookaheadEnergy: 0,
  dropDelta: 0
};

function clampVal(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

function readStoredProfiles(): StoredProfileRecord[] {
  try {
    if (typeof localStorage === 'undefined') return [];
    const raw = localStorage.getItem(STORAGE_KEY_PROFILES);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as StoredProfileRecord[]) : [];
  } catch {
    return [];
  }
}

function parseProfileRecord(rec: StoredProfileRecord | undefined): SongProfile | null {
  if (!rec || typeof rec !== 'object') return null;
  if (typeof rec.k !== 'string' || !rec.k) return null;
  if (typeof rec.d !== 'number' || !Number.isFinite(rec.d) || rec.d <= 15) return null;
  if (typeof rec.g !== 'string' || rec.g.length === 0) return null;
  const bpm = typeof rec.b === 'number' && Number.isFinite(rec.b) ? rec.b : 0;
  const avgEnergy = typeof rec.e === 'number' && Number.isFinite(rec.e) ? clampVal(rec.e, 0, 1) : 0.25;
  const percussiveness =
    typeof rec.p === 'number' && Number.isFinite(rec.p) ? clampVal(rec.p, 0, 1) : null;
  return {
    trackKey: rec.k,
    durationSec: rec.d,
    bpm: bpm >= MIN_BPM && bpm <= MAX_BPM ? bpm : 0,
    avgEnergy,
    percussiveness,
    buckets: rec.g
  };
}

/** Retrieve a cached song profile from localStorage by trackKey. */
export function getCachedSongProfile(trackKey: string): SongProfile | null {
  if (!trackKey) return null;
  const list = readStoredProfiles();
  for (let i = 0; i < list.length; i++) {
    const parsed = parseProfileRecord(list[i]);
    if (parsed && parsed.trackKey === trackKey) return parsed;
  }
  return null;
}

function estimateHistogramBpm(avgEnergy: number, avgPercussiveness: number): number {
  if (recTotalBeats < 8) return 0;
  let bestIdx = -1;
  let bestScore = 0;
  const len = ibiHist.length;
  for (let i = 0; i < len; i++) {
    const prev = i > 0 ? ibiHist[i - 1] : 0;
    const next = i + 1 < len ? ibiHist[i + 1] : 0;
    const score = prev + ibiHist[i] * 2 + next;
    if (score > bestScore) {
      bestScore = score;
      bestIdx = i;
    }
  }
  if (bestIdx < 0 || bestScore <= 0) return 0;

  let weightedSum = 0;
  let weightTotal = 0;
  const start = Math.max(0, bestIdx - 2);
  const end = Math.min(len - 1, bestIdx + 2);
  for (let i = start; i <= end; i++) {
    const w = ibiHist[i];
    if (w > 0) {
      weightedSum += (MIN_BPM + i) * w;
      weightTotal += w;
    }
  }
  let bpm = weightTotal > 0 ? weightedSum / weightTotal : MIN_BPM + bestIdx;

  // Only fold <80 BPM up to 2x when the track is both energetic and percussive
  if (bpm < 80 && avgEnergy >= 0.36 && avgPercussiveness >= 0.5) {
    const dblIdx = Math.round(bpm * 2) - MIN_BPM;
    if (dblIdx >= 0 && dblIdx < len && ibiHist[dblIdx] * 3 >= ibiHist[bestIdx]) {
      bpm *= 2;
    }
  }
  return Math.round(clampVal(bpm, MIN_BPM, MAX_BPM) * 10) / 10;
}

/** Flush the active recording to localStorage, blending with any existing profile for the same track. */
export function flushTrackRecording(): void {
  if (!recTrackKey || !recDirty || recBucketCount <= 0) return;

  let covered = 0;
  let energySum = 0;
  for (let i = 0; i < recBucketCount; i++) {
    if (recCounts[i] > 0) {
      covered++;
      energySum += recBuckets[i];
    }
  }
  if (covered < MIN_RECORD_BUCKETS) return;

  const newAvgEnergy = energySum / covered;
  const newAvgPerc = recPercTimeSec > 0 ? clampVal(recPercWeightedSum / recPercTimeSec, 0, 1) : 0.4;
  const newBpm = estimateHistogramBpm(newAvgEnergy, newAvgPerc);

  const existingList = readStoredProfiles();
  let existing: SongProfile | null = null;
  const kept: StoredProfileRecord[] = [];
  for (let i = 0; i < existingList.length; i++) {
    const parsed = parseProfileRecord(existingList[i]);
    if (!parsed) continue;
    if (parsed.trackKey === recTrackKey) {
      existing = parsed;
    } else {
      kept.push(existingList[i]);
    }
  }

  const sameDuration = existing && Math.abs(existing.durationSec - recDurationSec) <= 4;
  const outChars: string[] = new Array(recBucketCount);
  let mergedSum = 0;
  let mergedCovered = 0;

  for (let i = 0; i < recBucketCount; i++) {
    const hasNew = recCounts[i] > 0;
    let oldVal = -1;
    if (sameDuration && existing && i < existing.buckets.length) {
      const code = existing.buckets.charCodeAt(i);
      const q = code < 128 ? DECODE_TABLE[code] : -1;
      if (q >= 0) oldVal = q / 63;
    }

    let val = -1;
    if (hasNew && oldVal >= 0) {
      val = oldVal * 0.65 + recBuckets[i] * 0.35;
    } else if (hasNew) {
      val = recBuckets[i];
    } else if (oldVal >= 0) {
      val = oldVal;
    }

    if (val >= 0) {
      const q = Math.round(clampVal(val, 0, 1) * 63);
      outChars[i] = B64[q];
      mergedSum += q / 63;
      mergedCovered++;
    } else {
      outChars[i] = '.';
    }
  }

  const mergedAvgEnergy = mergedCovered > 0 ? mergedSum / mergedCovered : newAvgEnergy;
  let mergedBpm = newBpm;
  if (sameDuration && existing && existing.bpm > 0) {
    if (newBpm > 0 && Math.abs(existing.bpm - newBpm) <= 8) {
      mergedBpm = Math.round((existing.bpm * 0.65 + newBpm * 0.35) * 10) / 10;
    } else if (newBpm === 0) {
      mergedBpm = existing.bpm;
    }
  }

  let mergedPerc = newAvgPerc;
  if (sameDuration && existing && existing.percussiveness !== null) {
    mergedPerc =
      recPercTimeSec > 2
        ? existing.percussiveness * 0.65 + newAvgPerc * 0.35
        : existing.percussiveness;
  }

  const record: StoredProfileRecord = {
    k: recTrackKey,
    d: Math.round(recDurationSec),
    b: mergedBpm,
    e: Math.round(mergedAvgEnergy * 1000) / 1000,
    p: Math.round(clampVal(mergedPerc, 0, 1) * 1000) / 1000,
    g: outChars.join('')
  };

  kept.unshift(record);
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(STORAGE_KEY_PROFILES, JSON.stringify(kept.slice(0, MAX_STORED_PROFILES)));
    }
    recDirty = false;
  } catch {
    // Ignore storage quota errors
  }
}

/** Start recording a track's energy profile and return any cached profile for replay lookahead. */
export function beginTrackProfile(trackKey: string, durationSec: number): SongProfile | null {
  if (recTrackKey && recTrackKey !== trackKey) {
    flushTrackRecording();
  }
  recTrackKey = trackKey;
  recDurationSec = durationSec;
  recBucketCount = clampVal(Math.ceil(durationSec / BUCKET_SEC), 1, MAX_BUCKETS);
  recBuckets.fill(0, 0, recBucketCount);
  recCounts.fill(0, 0, recBucketCount);
  ibiHist.fill(0);
  recTotalBeats = 0;
  recLastBeatSec = -1;
  recDirty = false;
  recSinceCheckpointSec = 0;
  recPercWeightedSum = 0;
  recPercTimeSec = 0;

  return getCachedSongProfile(trackKey);
}

export function resetProfileRecorder(): void {
  flushTrackRecording();
  recTrackKey = '';
  recDurationSec = 0;
  recBucketCount = 0;
  recTotalBeats = 0;
  recLastBeatSec = -1;
  recDirty = false;
  recSinceCheckpointSec = 0;
  recPercWeightedSum = 0;
  recPercTimeSec = 0;
}

/** Record an audio energy sample at trackPosSec into the active 0.5s bucket. */
export function recordTrackEnergyFrame(
  trackPosSec: number,
  energy: number,
  elapsedSec: number,
  percussiveness = 0.4
): void {
  if (!recTrackKey || recBucketCount <= 0) return;
  const idx = Math.floor(trackPosSec / BUCKET_SEC);
  if (idx < 0 || idx >= recBucketCount) return;

  const count = recCounts[idx];
  if (count === 0) {
    recBuckets[idx] = energy;
    recCounts[idx] = 1;
  } else {
    const nextCount = count < 65535 ? count + 1 : 65535;
    recCounts[idx] = nextCount;
    // Blend toward running mean while slightly emphasizing peaks
    recBuckets[idx] += (energy - recBuckets[idx]) * (1 / Math.min(nextCount, 12));
  }
  recDirty = true;

  if (elapsedSec > 0) {
    recPercWeightedSum += clampVal(percussiveness, 0, 1) * elapsedSec;
    recPercTimeSec += elapsedSec;
  }

  recSinceCheckpointSec += elapsedSec;
  if (recSinceCheckpointSec >= CHECKPOINT_INTERVAL_SEC) {
    recSinceCheckpointSec = 0;
    flushTrackRecording();
  }
}

/** Record a beat timestamp in song time to accumulate the global BPM histogram. */
export function recordTrackBeat(trackPosSec: number, percussiveness = 0.6): void {
  if (!recTrackKey) return;
  if (recLastBeatSec >= 0) {
    let ibi = trackPosSec - recLastBeatSec;
    if (ibi >= 0.22 && ibi <= 1.6) {
      while (ibi < 0.3333) ibi *= 2;
      while (ibi > 1.3636 || (ibi > 0.857 && percussiveness >= 0.55)) ibi *= 0.5;
      const bpm = Math.round(clampVal(60 / ibi, MIN_BPM, MAX_BPM));
      const idx = bpm - MIN_BPM;
      ibiHist[idx] += 2;
      if (idx > 0) ibiHist[idx - 1] += 1;
      if (idx + 1 < ibiHist.length) ibiHist[idx + 1] += 1;
      recTotalBeats++;
      recDirty = true;
    }
  }
  recLastBeatSec = trackPosSec;
}

function avgBucketRange(profile: SongProfile, startSec: number, endSec: number): number {
  const buckets = profile.buckets;
  const len = buckets.length;
  const i0 = Math.max(0, Math.floor(startSec / BUCKET_SEC));
  const i1 = Math.min(len - 1, Math.floor(endSec / BUCKET_SEC));
  let sum = 0;
  let count = 0;
  for (let i = i0; i <= i1; i++) {
    const code = buckets.charCodeAt(i);
    const q = code < 128 ? DECODE_TABLE[code] : -1;
    if (q >= 0) {
      sum += q / 63;
      count++;
    }
  }
  return count > 0 ? sum / count : -1;
}

/** Query current and upcoming (0.5s..2.0s ahead) cached energy for drop anticipation. */
export function sampleProfileLookahead(profile: SongProfile | null, posSec: number): LookaheadSample {
  if (!profile) {
    lookaheadOut.valid = false;
    return lookaheadOut;
  }
  const cur = avgBucketRange(profile, posSec, posSec + 0.5);
  const ahead = avgBucketRange(profile, posSec + 0.5, posSec + 2.0);
  if (cur < 0 || ahead < 0) {
    lookaheadOut.valid = false;
    return lookaheadOut;
  }
  lookaheadOut.valid = true;
  lookaheadOut.currentEnergy = cur;
  lookaheadOut.lookaheadEnergy = ahead;
  lookaheadOut.dropDelta = ahead - cur;
  return lookaheadOut;
}

try {
  if (typeof localStorage !== 'undefined') {
    localStorage.removeItem(LEGACY_STORAGE_KEY_PROFILES);
  }
} catch {
  // Ignore storage access errors
}

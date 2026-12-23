# Stickman Dancer Slow, Instrumental & Orchestral Musicality Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Enable the Stickman Dancer audio visualizer to automatically detect slow, instrumental, and orchestral music and perform fluid `chill` headphone-vibing and `lyrical` air-conducting/contemporary choreography with legato motion physics while keeping full street/club responsiveness on percussive upbeat tracks.

**Architecture:** Expose zero-allocation un-normalized `rawRms` amplitude from `visualizer-engine.ts` into a dedicated 2-axis musicality analyzer (`services/audio/dancer/musicality.ts`) tracking macro-dynamic `swellEnergy` (`0..1`), transient/beat-lock `legato` (`0..1`), true `44–180 BPM` slow tempo, and a `~54–65 BPM` beatless breathing cadence. Route `SongPace` across 5 tiers (`chill`, `lyrical`, `slow`, `medium`, `fast`) backed by two new 8-move choreography modules (`moves-chill.ts` and `moves-lyrical.ts`), continuous `legato` pose/spin/glow physics, beatless time-phrase switching, and backward-compatible `we4kw.dancerProfiles.v1` percussiveness caching.

**Tech Stack:** Strict TypeScript (`strict: true`, ES2022), `esbuild` `^0.28.1`, Node `v22.15.0` built-in `node:test` & `node:assert/strict`, HTML5 2D `<canvas>` in Wallpaper Engine CEF.

**Spec:** [2026-12-23-dancer-legato-lyrical-musicality-design.md](file:///d:/Sources/wallpaper-engine-4k-wallpapers/docs/superpowers/specs/2026-12-23-dancer-legato-lyrical-musicality-design.md)

## Global Constraints

- Strict TypeScript (`"strict": true`, `"noEmit": true`, `"isolatedModules": true`) across `tsconfig.json`, `tsconfig.scrapers.json`, and `tsconfig.tests.json`.
- Zero new npm runtime or dev dependencies (`esbuild` and Node 22 built-in `node:test` only).
- Browser runtime modules (`script.ts`, `services/**/*.ts`) MUST NOT import Node built-ins (`fs`, `path`, `process`, `node:*`).
- Zero per-frame heap allocations in `updateDancer`, `drawDancer`, `computeTargetPose`, or `visualizer-engine.ts` (all state stored in module-level primitive scalars or pre-allocated TypedArrays).
- Preserve idle zero-CPU sleep (`updateDancer` returns `false` and schedules wakeup via `rt.requestWakeup` once audio stops and pose settles).
- Keep `we4kw.dancerProfiles.v1` `localStorage` backward-compatible with pre-existing stored records lacking `p`.
- Do NOT modify `dist/` directly (only via `npm run build`), do NOT modify `project.json` locked/property keys, and stage ONLY the files listed in each task when committing (the working tree may contain other in-progress files).

---

## File Map

- **Create:** `tsconfig.tests.json` — TypeScript config type-checking `tests/**/*.ts` alongside browser services.
- **Create:** `scripts/run-tests.js` — Lightweight `esbuild` + `node --test` runner compiling `.test.ts` files into a temporary OS folder and running Node's test runner.
- **Modify:** `package.json` — Add `"test": "node scripts/run-tests.js"` and append `&& tsc -p tsconfig.tests.json` to `"typecheck"`.
- **Modify:** `services/audio/visualizer-types.ts` — Add optional `rawRms?: number` to `AudioVisualizerRuntime`.
- **Modify:** `services/audio/visualizer-engine.ts` — Compute un-normalized `rt.rawRms` inline inside the 128-bin peak scan loop.
- **Create:** `services/audio/dancer/musicality.ts` — Zero-allocation 2-axis musicality analyzer (`swellEnergy`, `percussiveness`, `legato`, `beatConfidence`, `effectivePeriodSec`, `isCrispBeatOnset`, `shouldFoldSlowBeat`).
- **Modify:** `services/audio/dancer/song-profile.ts` — Widen BPM histogram to `44..180`, record `percussiveness` (`p`), gate `< 80 BPM` octave doubling on percussiveness, and parse legacy records with `percussiveness: null`.
- **Modify:** `services/audio/dancer/types.ts` — Add `'chill' | 'lyrical'` to `MoveCategory` and `PaceTier`.
- **Create:** `services/audio/dancer/moves-chill.ts` — 8 intimate headphone-vibing, pocket-lean, stroll, and slow-sway moves.
- **Create:** `services/audio/dancer/moves-lyrical.ts` — 8 orchestral air-conducting, crescendo-rise, waltz-glide, and slow-pirouette moves.
- **Modify:** `services/audio/dancer/catalog.ts` — Register moves `50..65`, 5-tier `getSongPace`, `isMoveAllowedForPace`, `drawNextMove`, and `pickMoveBeatQuota`.
- **Modify:** `services/audio/dancer/pose-solver.ts` — Route `'chill'` and `'lyrical'` families, apply `legato` bounce/hop scaling, and add calm legato intro/outro poses.
- **Modify:** `services/audio/dancer/dancer-state.ts` — Wire `musicality.ts`, `44..180 BPM` beat predictor, beatless `timeUntilSwitchSec`, mood cross-switching, normalized legato transitions, soft pose/spin rates, and `getLegato` / `getSwellEnergy` getters.
- **Modify:** `services/audio/dancer/dancer-renderer.ts` — Soften beat-strobe flashes when `legato` is high and add smooth `swellEnergy * legato` floor spotlight breathing.
- **Create:** `tests/visualizer-raw-rms.test.ts`, `tests/dancer-musicality.test.ts`, `tests/dancer-catalog-moves.test.ts`, `tests/dancer-integration.test.ts`.

---

### Task 1: Test Runner Infrastructure & Un-normalized `rawRms` Engine Metric

**Files:**
- Create: `tsconfig.tests.json`
- Create: `scripts/run-tests.js`
- Modify: `package.json`
- Modify: `services/audio/visualizer-types.ts`
- Modify: `services/audio/visualizer-engine.ts`
- Test: `tests/visualizer-raw-rms.test.ts`

**Interfaces:**
- Consumes: `createVisualizerEngine` in `services/audio/visualizer-engine.ts`
- Produces:
  - `npm test` (`node scripts/run-tests.js [optional-test-file.ts]`)
  - `AudioVisualizerRuntime.rawRms?: number` (`0..1` un-normalized RMS amplitude scaled by `state.sensitivity`)

- [ ] **Step 1: Create `tsconfig.tests.json`, `scripts/run-tests.js`, and update `package.json`**

Create `tsconfig.tests.json`:
```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "ESNext",
    "moduleResolution": "Bundler",
    "lib": ["ES2022", "DOM", "DOM.Iterable"],
    "types": ["node"],
    "strict": true,
    "noEmit": true,
    "isolatedModules": true,
    "skipLibCheck": true,
    "resolveJsonModule": true
  },
  "include": ["services/**/*.ts", "types/**/*.d.ts", "tests/**/*.ts"]
}
```

Create `scripts/run-tests.js`:
```js
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');
const esbuild = require('esbuild');

function collectByExt(dir, suffix) {
  if (!fs.existsSync(dir)) return [];
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) files.push(...collectByExt(full, suffix));
    else if (entry.name.endsWith(suffix)) files.push(full);
  }
  return files;
}

async function main() {
  const rootDir = path.join(__dirname, '..');
  const cliArgs = process.argv.slice(2);
  const entryPoints =
    cliArgs.length > 0
      ? cliArgs.map((p) => path.resolve(rootDir, p))
      : collectByExt(path.join(rootDir, 'tests'), '.test.ts');

  if (entryPoints.length === 0) {
    console.error('No .test.ts files found.');
    process.exit(1);
  }

  const outdir = fs.mkdtempSync(path.join(os.tmpdir(), 'we4kw-tests-'));
  try {
    await esbuild.build({
      entryPoints,
      outdir,
      bundle: true,
      platform: 'node',
      format: 'cjs',
      target: 'node22',
      sourcemap: 'inline'
    });
    const builtFiles = collectByExt(outdir, '.js');
    execFileSync(process.execPath, ['--test', ...builtFiles], { stdio: 'inherit' });
  } finally {
    fs.rmSync(outdir, { recursive: true, force: true });
  }
}

main().catch((err) => {
  console.error(err.message || err);
  process.exit(1);
});
```

Update `scripts` in `package.json`:
```json
  "scripts": {
    "typecheck": "tsc -p tsconfig.json && tsc -p tsconfig.scrapers.json && tsc -p tsconfig.tests.json",
    "test": "node scripts/run-tests.js",
    "build": "node build.js",
    "enrich": "node scripts/run-enrich.js"
  },
```

- [ ] **Step 2: Write the failing test in `tests/visualizer-raw-rms.test.ts`**

Create `tests/visualizer-raw-rms.test.ts`:
```ts
import assert from 'node:assert/strict';
import test from 'node:test';
import { createVisualizerEngine } from '../services/audio/visualizer-engine';
import type { AudioVisualizerModeRenderer, AudioVisualizerRuntime } from '../services/audio/visualizer-types';

test('visualizer engine exposes un-normalized rawRms distinguishing quiet vs loud signals', () => {
  let capturedRawRms = -1;
  let capturedBassLevel = -1;
  let rafCallback: FrameRequestCallback | null = null;
  let nowMs = 1000;

  const prevWindow = globalThis.window;
  const prevDocument = globalThis.document;
  const prevPerf = globalThis.performance;

  const fakeCtx = {
    globalAlpha: 1,
    clearRect: () => {}
  } as unknown as CanvasRenderingContext2D;

  const fakeCanvas = {
    width: 1920,
    height: 1080,
    style: { display: 'block' },
    getContext: () => fakeCtx
  } as unknown as HTMLCanvasElement;

  Object.defineProperty(globalThis, 'performance', {
    configurable: true,
    value: { now: () => nowMs }
  });
  Object.defineProperty(globalThis, 'document', {
    configurable: true,
    value: {
      readyState: 'complete',
      getElementById: (id: string) => (id === 'audio-canvas' ? fakeCanvas : null)
    }
  });
  Object.defineProperty(globalThis, 'window', {
    configurable: true,
    value: {
      innerWidth: 1920,
      innerHeight: 1080,
      addEventListener: () => {},
      requestAnimationFrame: (cb: FrameRequestCallback) => {
        rafCallback = cb;
        return 1;
      },
      cancelAnimationFrame: () => {
        rafCallback = null;
      },
      setTimeout: globalThis.setTimeout.bind(globalThis)
    }
  });

  try {
    const probeMode: AudioVisualizerModeRenderer = {
      update(rt: AudioVisualizerRuntime): boolean {
        capturedRawRms = rt.rawRms ?? -1;
        capturedBassLevel = rt.bassLevel;
        return true;
      },
      draw(): void {}
    };

    const engine = createVisualizerEngine({ probe: probeMode });
    engine.state.mode = 'probe';
    engine.state.fps = 30;
    engine.state.sensitivity = 1;
    engine.initAudioCanvas();

    // Quiet signal (0.02 across all bins)
    engine.setAudioArray(new Array<number>(128).fill(0.02));
    nowMs += 40;
    assert.ok(rafCallback, 'expected rAF loop scheduled');
    (rafCallback as FrameRequestCallback)(nowMs);
    const quietRms = capturedRawRms;
    assert.ok(quietRms > 0.015 && quietRms < 0.025, `expected quiet rawRms ~0.02, got ${quietRms}`);
    assert.ok(capturedBassLevel > 0.5, 'fast-peak normalized bassLevel still scales up');

    // Loud signal (0.25 across all bins)
    engine.setAudioArray(new Array<number>(128).fill(0.25));
    nowMs += 40;
    (rafCallback as FrameRequestCallback)(nowMs);
    const loudRms = capturedRawRms;
    assert.ok(loudRms > 0.24 && loudRms < 0.26, `expected loud rawRms ~0.25, got ${loudRms}`);
    assert.ok(loudRms > quietRms * 8, 'loud rawRms must be much larger than quiet rawRms');

    // Stale audio (> 0.5s without setAudioArray) resets rawRms to 0
    nowMs += 600;
    (rafCallback as FrameRequestCallback)(nowMs);
    assert.equal(capturedRawRms, 0);
  } finally {
    Object.defineProperty(globalThis, 'window', { configurable: true, value: prevWindow });
    Object.defineProperty(globalThis, 'document', { configurable: true, value: prevDocument });
    Object.defineProperty(globalThis, 'performance', { configurable: true, value: prevPerf });
  }
});
```

- [ ] **Step 3: Run test to verify it fails**

Run: `node scripts/run-tests.js tests/visualizer-raw-rms.test.ts`
Expected: FAIL (`expected quiet rawRms ~0.02, got -1`)

- [ ] **Step 4: Add `rawRms` to `visualizer-types.ts` and `visualizer-engine.ts`**

In `services/audio/visualizer-types.ts`, add `rawRms?: number;` to `AudioVisualizerRuntime` right after `bassLevel: number;`:
```ts
  levels: number[];
  monoLevels: number[];
  bassLevel: number;
  rawRms?: number;
  maxHeight: number;
```

In `services/audio/visualizer-engine.ts`:
1. Initialize `rawRms: 0` on `rt`:
```ts
    state, theme: visualizerTheme, levels, monoLevels,
    bassLevel: 0, rawRms: 0, maxHeight: 0, bottomOffset: 0, dt: 0, elapsed: 0, receiving: false,
```
2. Update the 128-bin `maxVal` scan inside `run()` to also accumulate `rawSqSum` and assign `rt.rawRms`:
```ts
    let maxVal = 0;
    let rawSqSum = 0;
    if (receiving) {
      for (let i = 0; i < 128; i++) {
        const v = Math.max(0, audioData[i] || 0);
        if (v > maxVal) maxVal = v;
        rawSqSum += v * v;
      }
    }
    rt.rawRms = receiving ? Math.min(1, Math.sqrt(rawSqSum / 128) * state.sensitivity) : 0;
    peak = Math.max(maxVal, peak * Math.exp(-PEAK_DECAY * elapsed), MIN_PEAK);
```

- [ ] **Step 5: Run test and typecheck to verify they pass**

Run: `node scripts/run-tests.js tests/visualizer-raw-rms.test.ts` and `npm run typecheck`
Expected: PASS (`1/1` test passing, `tsc` exits with `0`).

- [ ] **Step 6: Commit**

```bash
git add package.json tsconfig.tests.json scripts/run-tests.js services/audio/visualizer-types.ts services/audio/visualizer-engine.ts tests/visualizer-raw-rms.test.ts
git commit -m "feat(audio): add test runner and expose un-normalized rawRms metric"
```

---

### Task 2: 2-Axis Musicality Analyzer & Song Profile Slow/Percussive Persistence

**Files:**
- Create: `services/audio/dancer/musicality.ts`
- Modify: `services/audio/dancer/song-profile.ts`
- Test: `tests/dancer-musicality.test.ts`

**Interfaces:**
- Consumes: `clamp` from `services/audio/dancer/pose.ts`
- Produces:
  - `services/audio/dancer/musicality.ts`:
    - `export interface MusicalityState` (`refPeak`, `swellEnergy`, `prevHigh`, `fluxAvg`, `beatConfidence`, `percussiveness`, `legato`, `effectivePeriodSec`)
    - `export function createMusicalityState(): MusicalityState`
    - `export function resetMusicalityState(m: MusicalityState): void`
    - `export function seedMusicalityFromProfile(m: MusicalityState, avgEnergy: number, percussiveness: number | null): void`
    - `export function isCrispBeatOnset(bassLevel: number, bassAvg: number, bassRise: number, elapsed: number): boolean`
    - `export function registerMusicalityBeat(m: MusicalityState, ibiMatched: boolean): void`
    - `export function shouldFoldSlowBeat(m: MusicalityState, ibiSec: number): boolean`
    - `export function updateMusicalityFrame(m: MusicalityState, receiving: boolean, rawRms: number, bassLevel: number, midEnergy: number, highEnergy: number, posBassFlux: number, beatPeriodSec: number, elapsed: number): void`
  - `services/audio/dancer/song-profile.ts`:
    - `SongProfile.percussiveness: number | null`
    - `recordTrackEnergyFrame(trackPosSec: number, energy: number, elapsedSec: number, percussiveness?: number): void`
    - `MIN_BPM = 44`

- [ ] **Step 1: Write the failing tests in `tests/dancer-musicality.test.ts`**

Create `tests/dancer-musicality.test.ts`:
```ts
import assert from 'node:assert/strict';
import test from 'node:test';
import {
  createMusicalityState,
  isCrispBeatOnset,
  registerMusicalityBeat,
  resetMusicalityState,
  seedMusicalityFromProfile,
  shouldFoldSlowBeat,
  updateMusicalityFrame
} from '../services/audio/dancer/musicality';
import {
  beginTrackProfile,
  flushTrackRecording,
  getCachedSongProfile,
  recordTrackBeat,
  recordTrackEnergyFrame,
  resetProfileRecorder
} from '../services/audio/dancer/song-profile';

test('quiet solo piano stays in low swellEnergy, high legato, and slow breathing cadence', () => {
  const m = createMusicalityState();
  const dt = 1 / 30;
  let prevBass = 0.08;
  for (let i = 0; i < 180; i++) {
    const bass = 0.08 + Math.sin(i * 0.08) * 0.02;
    const mid = 0.22 + Math.sin(i * 0.11) * 0.04;
    const high = 0.09 + Math.cos(i * 0.09) * 0.02;
    const posBassFlux = Math.max(0, bass - prevBass);
    prevBass = bass;
    updateMusicalityFrame(m, true, 0.014, bass, mid, high, posBassFlux, 0.5, dt);
  }
  assert.ok(m.legato > 0.75, `expected high legato > 0.75, got ${m.legato}`);
  assert.ok(m.swellEnergy < 0.35, `expected intimate swellEnergy < 0.35, got ${m.swellEnergy}`);
  assert.ok(
    m.effectivePeriodSec > 0.95 && m.effectivePeriodSec < 1.15,
    `expected slow breathing period ~1.05s, got ${m.effectivePeriodSec}`
  );
});

test('orchestral crescendo reaches high swellEnergy without triggering false drum beats', () => {
  const m = createMusicalityState();
  const dt = 1 / 30;
  let prevBass = 0.1;
  let bassAvg = 0.1;
  let falseBeats = 0;

  for (let i = 0; i < 150; i++) {
    const progress = Math.min(1, i / 90);
    const bass = 0.1 + progress * 0.55;
    const mid = 0.2 + progress * 0.58;
    const high = 0.12 + progress * 0.42;
    const bassRise = bass - prevBass;
    prevBass = bass;
    bassAvg += (bass - bassAvg) * (1 - Math.exp(-3.5 * dt));

    if (isCrispBeatOnset(bass, bassAvg, bassRise, dt)) {
      falseBeats++;
    }
    updateMusicalityFrame(m, true, 0.02 + progress * 0.18, bass, mid, high, Math.max(0, bassRise), 0.5, dt);
  }

  assert.equal(falseBeats, 0, 'smooth cello/brass swell must not trigger crisp drum beats');
  assert.ok(m.legato > 0.7, `expected orchestral legato > 0.7, got ${m.legato}`);
  assert.ok(m.swellEnergy > 0.55, `expected orchestral swellEnergy > 0.55, got ${m.swellEnergy}`);
  assert.equal(shouldFoldSlowBeat(m, 1.05), false);
});

test('crisp periodic drum beats lower legato quickly for upbeat hip-hop', () => {
  const m = createMusicalityState();
  resetMusicalityState(m);
  const dt = 1 / 30;
  const beatFrames = 14; // ~0.467s (128.5 BPM)
  let prevBass = 0.1;
  let bassAvg = 0.15;
  let beatsDetected = 0;

  for (let i = 0; i < 120; i++) {
    const inKick = i % beatFrames === 0;
    const bass = inKick ? 0.72 : Math.max(0.1, prevBass * 0.72);
    const mid = inKick ? 0.48 : 0.28;
    const high = i % 7 === 0 ? 0.42 : 0.18;
    const bassRise = bass - prevBass;
    prevBass = bass;
    bassAvg += (bass - bassAvg) * (1 - Math.exp(-3.5 * dt));

    if (isCrispBeatOnset(bass, bassAvg, bassRise, dt)) {
      beatsDetected++;
      registerMusicalityBeat(m, beatsDetected > 1);
    }
    updateMusicalityFrame(m, true, 0.12, bass, mid, high, Math.max(0, bassRise), 0.468, dt);
  }

  assert.ok(beatsDetected >= 7, `expected >= 7 crisp beats, got ${beatsDetected}`);
  assert.ok(m.legato < 0.35, `expected percussive legato < 0.35, got ${m.legato}`);
  assert.ok(m.beatConfidence > 0.6, `expected beatConfidence > 0.6, got ${m.beatConfidence}`);
});

test('song-profile preserves slow 64 BPM ballad tempo, stores percussiveness, and reads legacy records', () => {
  const store = new Map<string, string>();
  const prevStorage = globalThis.localStorage;
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => {
        store.set(k, v);
      },
      removeItem: (k: string) => {
        store.delete(k);
      }
    }
  });

  try {
    beginTrackProfile('slow-ballad', 120);
    // Record 20s of low-percussiveness music with 64 BPM (0.9375s interval) soft beats
    for (let t = 0; t < 20; t += 0.25) {
      recordTrackEnergyFrame(t, 0.48, 0.25, 0.18);
    }
    for (let b = 1; b < 18; b++) {
      recordTrackBeat(b * 0.9375);
    }
    flushTrackRecording();

    const saved = getCachedSongProfile('slow-ballad');
    assert.ok(saved, 'expected cached ballad profile');
    assert.ok(saved.bpm >= 62 && saved.bpm <= 66, `expected true ~64 BPM (unfolded), got ${saved.bpm}`);
    assert.ok(
      saved.percussiveness !== null && saved.percussiveness < 0.25,
      `expected low percussiveness, got ${saved.percussiveness}`
    );

    const m = createMusicalityState();
    seedMusicalityFromProfile(m, saved.avgEnergy, saved.percussiveness);
    assert.ok(m.legato > 0.75, 'seeded musicality starts immediately in legato mode');

    // Legacy record without 'p' field parses with percussiveness === null
    store.set(
      'we4kw.dancerProfiles.v1',
      JSON.stringify([{ k: 'legacy-track', d: 180, b: 120, e: 0.4, g: 'UUUUUUUUUUUUUUUUUUUUUUUUUUUUUUUU' }])
    );
    const legacy = getCachedSongProfile('legacy-track');
    assert.ok(legacy);
    assert.equal(legacy.percussiveness, null);
    resetProfileRecorder();
  } finally {
    Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: prevStorage });
  }
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node scripts/run-tests.js tests/dancer-musicality.test.ts`
Expected: FAIL (`Could not resolve "../services/audio/dancer/musicality"`)

- [ ] **Step 3: Implement `services/audio/dancer/musicality.ts` and update `services/audio/dancer/song-profile.ts`**

Create `services/audio/dancer/musicality.ts`:
```ts
import { clamp } from './pose';

const INITIAL_REF_PEAK = 0.03;
const MIN_REF_PEAK = 0.03;
const REF_PEAK_DECAY = 0.028; // ~25s half-life
const DEFAULT_LEGATO = 0.6;

export interface MusicalityState {
  refPeak: number;
  swellEnergy: number;
  prevHigh: number;
  fluxAvg: number;
  beatConfidence: number;
  percussiveness: number;
  legato: number;
  effectivePeriodSec: number;
}

export function createMusicalityState(): MusicalityState {
  return {
    refPeak: INITIAL_REF_PEAK,
    swellEnergy: 0.2,
    prevHigh: 0,
    fluxAvg: 0,
    beatConfidence: 0,
    percussiveness: 1 - DEFAULT_LEGATO,
    legato: DEFAULT_LEGATO,
    effectivePeriodSec: 1.05
  };
}

export function resetMusicalityState(m: MusicalityState): void {
  m.refPeak = INITIAL_REF_PEAK;
  m.swellEnergy = 0.2;
  m.prevHigh = 0;
  m.fluxAvg = 0;
  m.beatConfidence = 0;
  m.percussiveness = 1 - DEFAULT_LEGATO;
  m.legato = DEFAULT_LEGATO;
  m.effectivePeriodSec = 1.05;
}

export function seedMusicalityFromProfile(
  m: MusicalityState,
  avgEnergy: number,
  percussiveness: number | null
): void {
  m.swellEnergy = clamp(avgEnergy, 0.08, 0.95);
  if (percussiveness !== null) {
    const p = clamp(percussiveness, 0, 1);
    m.percussiveness = p;
    m.legato = 1 - p;
    m.beatConfidence = p > 0.5 ? p * 0.75 : 0;
  }
}

/** Distinguish sharp drum transients from smooth orchestral cello/timpani/pad swells. */
export function isCrispBeatOnset(
  bassLevel: number,
  bassAvg: number,
  bassRise: number,
  elapsed: number
): boolean {
  if (bassLevel <= 0.16) return false;
  const safeDt = Math.max(0.008, elapsed);
  const bassSlope = Math.max(0, bassRise) / safeDt;
  const sharpSpike = bassRise > 0.11 || bassSlope > 1.8;
  return sharpSpike && (bassLevel - bassAvg > 0.085 || bassRise > 0.13);
}

export function registerMusicalityBeat(m: MusicalityState, ibiMatched: boolean): void {
  m.beatConfidence = clamp(m.beatConfidence + (ibiMatched ? 0.24 : 0.1), 0, 1);
}

/** Only fold slow <68 BPM intervals to double-time on strongly percussive high-swell tracks. */
export function shouldFoldSlowBeat(m: MusicalityState, ibiSec: number): boolean {
  if (ibiSec > 1.36) return true;
  if (ibiSec > 0.88) {
    return m.legato < 0.35 && m.swellEnergy > 0.55;
  }
  return false;
}

export function updateMusicalityFrame(
  m: MusicalityState,
  receiving: boolean,
  rawRms: number,
  bassLevel: number,
  midEnergy: number,
  highEnergy: number,
  posBassFlux: number,
  beatPeriodSec: number,
  elapsed: number
): void {
  const safeDt = Math.max(0.008, elapsed);
  const posHighFlux = Math.max(0, highEnergy - m.prevHigh);
  m.prevHigh = receiving ? highEnergy : 0;

  if (receiving) {
    if (rawRms > 0) {
      m.refPeak = Math.max(rawRms, m.refPeak * Math.exp(-REF_PEAK_DECAY * elapsed), MIN_REF_PEAK);
    }
    const broadband = clamp(bassLevel * 0.24 + midEnergy * 0.5 + highEnergy * 0.26, 0, 1);
    const macroGain = rawRms > 0 ? clamp(Math.sqrt(rawRms / m.refPeak), 0.35, 1.15) : 1;
    const instantSwell = clamp(broadband * macroGain, 0, 1);
    const swellRate = instantSwell > m.swellEnergy ? 4.5 : 1.8;
    m.swellEnergy += (instantSwell - m.swellEnergy) * (1 - Math.exp(-swellRate * elapsed));

    const instantFluxRate = (posBassFlux * 0.7 + posHighFlux * 0.3) / safeDt;
    m.fluxAvg += (instantFluxRate - m.fluxAvg) * (1 - Math.exp(-2.4 * elapsed));
  } else {
    m.swellEnergy *= Math.exp(-2.2 * elapsed);
    m.fluxAvg *= Math.exp(-3.0 * elapsed);
  }

  m.beatConfidence *= Math.exp(-0.32 * elapsed);

  if (receiving) {
    const transientRatio = clamp((m.fluxAvg - 0.35) / 1.35, 0, 1);
    const targetPerc = clamp(m.beatConfidence * 0.68 + transientRatio * 0.32, 0, 1);
    const targetLegato = 1 - targetPerc;
    const legatoRate = targetLegato < m.legato ? 1.6 : 0.45;
    m.legato += (targetLegato - m.legato) * (1 - Math.exp(-legatoRate * elapsed));
    m.percussiveness = 1 - m.legato;
  }

  const breathingPeriodSec = 1.12 - m.swellEnergy * 0.2;
  const freeTimeBlend = clamp(m.legato * (1 - m.beatConfidence), 0, 1);
  m.effectivePeriodSec = beatPeriodSec * (1 - freeTimeBlend) + breathingPeriodSec * freeTimeBlend;
}
```

Update `services/audio/dancer/song-profile.ts`:
1. Change `MIN_BPM` from `60` to `44`:
```ts
const MIN_BPM = 44;
const MAX_BPM = 180;
```
2. Add `percussiveness: number | null` to `SongProfile` and `p?: unknown` to `StoredProfileRecord`:
```ts
export interface SongProfile {
  trackKey: string;
  durationSec: number;
  bpm: number;
  avgEnergy: number;
  percussiveness: number | null;
  buckets: string;
}
```
```ts
interface StoredProfileRecord {
  k?: unknown;
  d?: unknown;
  b?: unknown;
  e?: unknown;
  p?: unknown;
  g?: unknown;
}
```
3. Add module-level accumulators alongside `recSinceCheckpointSec`:
```ts
let recPercWeightedSum = 0;
let recPercTimeSec = 0;
```
Reset both to `0` in `beginTrackProfile` and `resetProfileRecorder`.
4. Update `parseProfileRecord` to read optional `rec.p`:
```ts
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
```
5. Update `estimateHistogramBpm(avgEnergy: number, avgPercussiveness: number)` so `< 80 BPM` doubling only happens when percussiveness is high:
```ts
  // Only fold <80 BPM up to 2x when the track is both energetic and percussive
  if (bpm < 80 && avgEnergy >= 0.36 && avgPercussiveness >= 0.5) {
    const dblIdx = Math.round(bpm * 2) - MIN_BPM;
    if (dblIdx >= 0 && dblIdx < len && ibiHist[dblIdx] * 3 >= ibiHist[bestIdx]) {
      bpm *= 2;
    }
  }
```
6. Update `flushTrackRecording()` to compute `newAvgPerc` and merge/persist `p`:
```ts
  const newAvgEnergy = energySum / covered;
  const newAvgPerc = recPercTimeSec > 0 ? clampVal(recPercWeightedSum / recPercTimeSec, 0, 1) : 0.4;
  const newBpm = estimateHistogramBpm(newAvgEnergy, newAvgPerc);
```
And when constructing `record`:
```ts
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
```
7. Update `recordTrackEnergyFrame` and `recordTrackBeat`:
- In `recordTrackEnergyFrame(trackPosSec: number, energy: number, elapsedSec: number, percussiveness = 0.4)`:
  Before the checkpoint flush check, accumulate:
  ```ts
  if (elapsedSec > 0) {
    recPercWeightedSum += clampVal(percussiveness, 0, 1) * elapsedSec;
    recPercTimeSec += elapsedSec;
  }
  ```
- In `recordTrackBeat(trackPosSec: number)`:
  Widen single-beat histogram window to `44..180 BPM` (`1.3636s` max single beat before `0.5` folding):
  ```ts
    if (ibi >= 0.22 && ibi <= 1.6) {
      while (ibi < 0.3333) ibi *= 2;
      while (ibi > 1.3636) ibi *= 0.5;
  ```

- [ ] **Step 4: Run tests and typecheck to verify they pass**

Run: `node scripts/run-tests.js tests/dancer-musicality.test.ts` and `npm run typecheck`
Expected: PASS (`4/4` tests passing, `tsc` exits with `0`).

- [ ] **Step 5: Commit**

```bash
git add services/audio/dancer/musicality.ts services/audio/dancer/song-profile.ts tests/dancer-musicality.test.ts
git commit -m "feat(dancer): add 2-axis musicality analyzer and slow BPM profile support"
```

---

### Task 3: 5-Tier `SongPace` Catalog & 16 New `chill` + `lyrical` Choreography Moves

**Files:**
- Modify: `services/audio/dancer/types.ts`
- Create: `services/audio/dancer/moves-chill.ts`
- Create: `services/audio/dancer/moves-lyrical.ts`
- Modify: `services/audio/dancer/catalog.ts`
- Test: `tests/dancer-catalog-moves.test.ts`

**Interfaces:**
- Consumes: `writePose` from `services/audio/dancer/pose.ts`
- Produces:
  - `MoveCategory` including `'chill' | 'lyrical'`
  - `PaceTier` / `SongPace` = `'chill' | 'lyrical' | 'slow' | 'medium' | 'fast'`
  - `applyChillMove(target: Float64Array, v: number, groovePhase: number, stageDir: number, swellEnergy: number, midEnergy: number): void`
  - `applyLyricalMove(target: Float64Array, v: number, groovePhase: number, spinAngle: number, stageDir: number, swellEnergy: number, midEnergy: number, highEnergy: number): void`
  - `getSongPace(beatPeriodSec: number, songAvgEnergy: number, beatCount: number, legato?: number, swellEnergy?: number): SongPace`
  - `isMoveAllowedForPace(idx: number, pace: SongPace, legato?: number): boolean`
  - `drawNextMove(pace: SongPace, currentMoveIndex: number, legato?: number): number`
  - `MOVES` expanded to `66` moves (`0..49` street/club, `50..57` `chill`, `58..65` `lyrical`)

- [ ] **Step 1: Write the failing tests in `tests/dancer-catalog-moves.test.ts`**

Create `tests/dancer-catalog-moves.test.ts`:
```ts
import assert from 'node:assert/strict';
import test from 'node:test';
import { MOVES, drawNextMove, getSongPace, pickMoveBeatQuota } from '../services/audio/dancer/catalog';
import { applyChillMove } from '../services/audio/dancer/moves-chill';
import { applyLyricalMove } from '../services/audio/dancer/moves-lyrical';
import { POSE_FIELDS } from '../services/audio/dancer/pose';

test('getSongPace and drawNextMove isolate chill and lyrical moves from street families', () => {
  // Quiet legato piano -> chill
  const chillPace = getSongPace(1.05, 0.22, 0, 0.82, 0.2);
  assert.equal(chillPace, 'chill');
  for (let i = 0; i < 20; i++) {
    const idx = drawNextMove(chillPace, -1, 0.82);
    assert.equal(MOVES[idx].family, 'chill', `expected chill family, got ${MOVES[idx].family} (#${idx})`);
  }

  // Loud orchestral swell (high energy + high swell, but high legato) -> lyrical, NEVER street/hiphop/floor
  const lyricalPace = getSongPace(0.98, 0.72, 2, 0.85, 0.68);
  assert.equal(lyricalPace, 'lyrical');
  for (let i = 0; i < 20; i++) {
    const idx = drawNextMove(lyricalPace, -1, 0.85);
    assert.equal(MOVES[idx].family, 'lyrical', `expected lyrical family, got ${MOVES[idx].family} (#${idx})`);
  }

  // 72 BPM percussive lo-fi / R&B -> slow (blends chill + smooth slow groove/travel)
  const slowBeatPace = getSongPace(60 / 72, 0.34, 8, 0.3, 0.32);
  assert.equal(slowBeatPace, 'slow');
  for (let i = 0; i < 25; i++) {
    const idx = drawNextMove(slowBeatPace, -1, 0.3);
    assert.ok(
      MOVES[idx].tier === 'chill' || MOVES[idx].tier === 'slow',
      `expected chill or slow tier on 72 BPM track, got ${MOVES[idx].tier}`
    );
  }

  // 128 BPM percussive hip-hop -> fast (existing street/club moves only)
  const fastPace = getSongPace(60 / 128, 0.55, 12, 0.18, 0.52);
  assert.equal(fastPace, 'fast');
  for (let i = 0; i < 25; i++) {
    const idx = drawNextMove(fastPace, -1, 0.18);
    assert.notEqual(MOVES[idx].family, 'chill');
    assert.notEqual(MOVES[idx].family, 'lyrical');
    assert.ok(pickMoveBeatQuota(idx, fastPace) >= 4);
  }
});

test('all 16 chill and lyrical move variants emit finite, anatomically bounded 19-field poses', () => {
  const buf = new Float64Array(POSE_FIELDS);
  for (let v = 0; v < 8; v++) {
    for (const ph of [0, 1.1, Math.PI, 4.5]) {
      applyChillMove(buf, v, ph, 1, 0.25, 0.3);
      for (let f = 0; f < POSE_FIELDS; f++) {
        assert.ok(Number.isFinite(buf[f]), `chill v=${v} field ${f} not finite`);
        assert.ok(Math.abs(buf[f]) < 4, `chill v=${v} field ${f} out of range: ${buf[f]}`);
      }

      applyLyricalMove(buf, v, ph, 0.5, -1, 0.72, 0.6, 0.45);
      for (let f = 0; f < POSE_FIELDS; f++) {
        assert.ok(Number.isFinite(buf[f]), `lyrical v=${v} field ${f} not finite`);
        assert.ok(Math.abs(buf[f]) < 4, `lyrical v=${v} field ${f} out of range: ${buf[f]}`);
      }
    }
  }
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node scripts/run-tests.js tests/dancer-catalog-moves.test.ts`
Expected: FAIL (`Could not resolve "../services/audio/dancer/moves-chill"`)

- [ ] **Step 3: Update `types.ts`, create `moves-chill.ts` and `moves-lyrical.ts`, and update `catalog.ts`**

Update `services/audio/dancer/types.ts`:
```ts
export type MoveCategory =
  | 'groove'
  | 'disco'
  | 'travel'
  | 'poplock'
  | 'hiphop'
  | 'toprock'
  | 'floor'
  | 'party'
  | 'chill'
  | 'lyrical';

export type PaceTier = 'chill' | 'lyrical' | 'slow' | 'medium' | 'fast';

export type SongPace = PaceTier;
```
(Keep `SongSection`, `MoveDef`, and `DancerMotionParams` unchanged.)

Create `services/audio/dancer/moves-chill.ts`:
```ts
import { writePose } from './pose';

/** 8 intimate headphone-vibing, pocket-sway, and contemplative stroll moves for quiet/slow passages. */
export function applyChillMove(
  target: Float64Array,
  v: number,
  groovePhase: number,
  stageDir: number,
  swellEnergy: number,
  midEnergy: number
): void {
  const s1 = Math.sin(groovePhase);
  const c1 = Math.cos(groovePhase);
  const sHalf = Math.sin(groovePhase * 0.5);
  const cHalf = Math.cos(groovePhase * 0.5);
  const breath = 0.5 + 0.5 * s1;

  let hipX = sHalf * 0.04;
  let hipY = -0.012 - breath * 0.014;
  let torsoTilt = -sHalf * 0.065;
  let torsoPitch = 0.02;
  let yaw = sHalf * 0.18;
  let headBob = breath * 0.014;
  let headTilt = sHalf * 0.08;

  let lHandX = -0.17;
  let lHandY = 0.26;
  let lHandZ = 0.04;
  let rHandX = 0.17;
  let rHandY = 0.26;
  let rHandZ = 0.04;

  let lFootX = -0.1;
  let lFootY = 0;
  let lFootZ = 0.01;
  let rFootX = 0.1;
  let rFootY = 0;
  let rFootZ = -0.01;

  if (v === 0) {
    // One-Hand Headphone Hold & Sway: right hand holds right earcup, head tilted into the music
    torsoPitch = -0.04 + s1 * 0.03;
    headTilt = -0.12 + sHalf * 0.06;
    yaw = 0.14 + sHalf * 0.2;
    rHandX = 0.11;
    rHandY = -0.11 + headBob * 0.5;
    rHandZ = 0.04;
    lHandX = -0.18 + sHalf * 0.03;
    lHandY = 0.25 - breath * 0.03;
    lHandZ = 0.06;
  } else if (v === 1) {
    // Two-Hand Headphone Immersion: both hands cup headphones, eyes-closed upward drift
    hipX = sHalf * 0.03;
    torsoPitch = -0.07 + s1 * 0.035;
    torsoTilt = sHalf * 0.055;
    yaw = sHalf * 0.24;
    headBob = -0.008 + breath * 0.012;
    headTilt = sHalf * 0.1;
    lHandX = -0.11;
    lHandY = -0.11 + headBob * 0.4;
    lHandZ = 0.04;
    rHandX = 0.11;
    rHandY = -0.11 + headBob * 0.4;
    rHandZ = 0.04;
  } else if (v === 2) {
    // Hoodie-Pocket Lean & Nod: hands tucked into front hoodie pocket with mellow nod
    hipX = cHalf * 0.05;
    torsoTilt = -cHalf * 0.075;
    torsoPitch = 0.05 + breath * 0.025;
    yaw = cHalf * 0.16;
    headBob = (0.5 + 0.5 * c1) * 0.024;
    headTilt = -cHalf * 0.07;
    lHandX = -0.08;
    lHandY = 0.22;
    lHandZ = 0.11;
    rHandX = 0.08;
    rHandY = 0.22;
    rHandZ = 0.11;
    lFootX = -0.11;
    rFootX = 0.11;
  } else if (v === 3) {
    // Soulful Figure-8 Sway: grounded wide stance with continuous figure-8 hip/shoulder counter-wave
    hipX = s1 * (0.055 + midEnergy * 0.025);
    hipY = -0.018 - Math.abs(c1) * 0.018;
    torsoTilt = -c1 * 0.085;
    torsoPitch = 0.03 + sHalf * 0.04;
    yaw = s1 * 0.22;
    headTilt = c1 * 0.09;
    lHandX = -0.2 - Math.max(0, -s1) * 0.04;
    lHandY = 0.2 - (0.5 + 0.5 * c1) * 0.06;
    lHandZ = 0.09 + s1 * 0.05;
    rHandX = 0.2 + Math.max(0, s1) * 0.04;
    rHandY = 0.2 - (0.5 - 0.5 * c1) * 0.06;
    rHandZ = 0.09 - s1 * 0.05;
    lFootX = -0.125;
    rFootX = 0.125;
  } else if (v === 4) {
    // Contemplative Stage Stroll: unhurried walk across stage with relaxed pocket/side arms
    const stride = s1;
    const liftL = Math.max(0, stride) * 0.026;
    const liftR = Math.max(0, -stride) * 0.026;
    yaw = stageDir * 0.48 + cHalf * 0.08;
    hipX = c1 * 0.02;
    hipY = -0.01 - Math.abs(c1) * 0.012;
    torsoPitch = 0.04;
    torsoTilt = stageDir * 0.025;
    headBob = Math.abs(c1) * 0.012;
    lHandX = -0.14;
    lHandY = 0.24;
    lHandZ = 0.07 - stride * 0.045;
    rHandX = 0.09;
    rHandY = 0.22;
    rHandZ = 0.1;
    lFootX = -0.085;
    rFootX = 0.085;
    lFootY = liftL;
    rFootY = liftR;
    lFootZ = stride * 0.085;
    rFootZ = -stride * 0.085;
  } else if (v === 5) {
    // Heart-Feel Chest Touch: left hand over heart, right arm relaxed, feeling the vocal/melody
    torsoPitch = -0.02 + s1 * 0.045;
    torsoTilt = sHalf * 0.07;
    yaw = -0.12 + sHalf * 0.22;
    headTilt = -0.08 + sHalf * 0.09;
    lHandX = -0.035;
    lHandY = 0.055 - breath * 0.015;
    lHandZ = 0.16;
    rHandX = 0.19 + breath * 0.03;
    rHandY = 0.23 - breath * 0.04;
    rHandZ = 0.07;
  } else if (v === 6) {
    // Slow Lo-Fi Pocket Sway: soft single-time knee flex and mellow head-nod for slow <94 BPM drums
    const pulse = 0.5 + 0.5 * c1;
    hipX = sHalf * 0.045;
    hipY = -0.016 - pulse * (0.024 + swellEnergy * 0.02);
    torsoPitch = 0.06 + pulse * 0.03;
    torsoTilt = sHalf * 0.07;
    yaw = sHalf * 0.25;
    headBob = pulse * 0.028;
    headTilt = -sHalf * 0.08;
    lHandX = -0.19;
    rHandX = 0.19;
    lHandY = 0.2 - s1 * 0.045;
    rHandY = 0.2 + s1 * 0.045;
    lHandZ = 0.09 + s1 * 0.05;
    rHandZ = 0.09 - s1 * 0.05;
    lFootX = -0.115;
    rFootX = 0.115;
  } else {
    // Gentle Breath & Sky Gaze: slight arch gazing upward with open palms rising on deep breath
    torsoPitch = -0.085 - breath * 0.04;
    hipY = -0.008 + breath * 0.01;
    torsoTilt = sHalf * 0.05;
    yaw = sHalf * 0.2;
    headBob = -0.012 * breath;
    headTilt = sHalf * 0.07;
    lHandX = -0.21 - breath * 0.045;
    rHandX = 0.21 + breath * 0.045;
    lHandY = 0.24 - breath * 0.09;
    rHandY = 0.24 - breath * 0.09;
    lHandZ = 0.08 + breath * 0.06;
    rHandZ = 0.08 + breath * 0.06;
  }

  writePose(
    target,
    hipX, hipY, torsoTilt, torsoPitch, yaw, headBob, headTilt,
    lHandX, lHandY, lHandZ, rHandX, rHandY, rHandZ,
    lFootX, lFootY, lFootZ, rFootX, rFootY, rFootZ
  );
}
```

Create `services/audio/dancer/moves-lyrical.ts`:
```ts
import { writePose } from './pose';

/** 8 expressive air-conducting, orchestral-crescendo, waltz, and lyrical contemporary moves. */
export function applyLyricalMove(
  target: Float64Array,
  v: number,
  groovePhase: number,
  spinAngle: number,
  stageDir: number,
  swellEnergy: number,
  midEnergy: number,
  highEnergy: number
): void {
  const s1 = Math.sin(groovePhase);
  const c1 = Math.cos(groovePhase);
  const sHalf = Math.sin(groovePhase * 0.5);
  const cHalf = Math.cos(groovePhase * 0.5);
  const swell = 0.35 + swellEnergy * 0.65;

  let hipX = sHalf * 0.05;
  let hipY = -0.015 + s1 * 0.014;
  let torsoTilt = -sHalf * 0.09;
  let torsoPitch = -0.03;
  let yaw = sHalf * 0.28 + spinAngle;
  let headBob = -s1 * 0.012;
  let headTilt = sHalf * 0.1;

  let lHandX = -0.24;
  let lHandY = 0.04;
  let lHandZ = 0.16;
  let rHandX = 0.24;
  let rHandY = 0.04;
  let rHandZ = 0.16;

  let lFootX = -0.11;
  let lFootY = 0;
  let lFootZ = 0.02;
  let rFootX = 0.11;
  let rFootY = 0;
  let rFootZ = -0.02;

  if (v === 0) {
    // Maestro Air-Conducting: right hand sweeps figure-8 baton arcs while left hand shapes dynamics
    const fig8X = Math.sin(groovePhase);
    const fig8Y = Math.sin(groovePhase * 2) * 0.5;
    torsoPitch = 0.03 - swellEnergy * 0.06;
    torsoTilt = fig8X * 0.075;
    yaw = fig8X * 0.22 + spinAngle;
    headTilt = fig8X * 0.08;
    rHandX = 0.15 + fig8X * (0.11 + swell * 0.06);
    rHandY = -0.05 - fig8Y * (0.1 + swell * 0.07) - swellEnergy * 0.06;
    rHandZ = 0.23 + c1 * 0.04;
    lHandX = -0.14 - (0.5 + 0.5 * cHalf) * (0.08 + swellEnergy * 0.08);
    lHandY = 0.06 - (0.5 + 0.5 * sHalf) * (0.12 + swellEnergy * 0.1);
    lHandZ = 0.19 + sHalf * 0.04;
  } else if (v === 1) {
    // Orchestral Crescendo Rise: arms sweep from low crossed front up to wide skyward V-reach
    const rise = (0.5 - 0.5 * cHalf) * (0.55 + swellEnergy * 0.45);
    hipY = -0.02 + rise * 0.032;
    torsoPitch = 0.05 - rise * 0.18;
    torsoTilt = s1 * 0.04;
    yaw = sHalf * 0.18 + spinAngle;
    headBob = -rise * 0.016;
    lHandX = -0.04 - rise * 0.24;
    rHandX = 0.04 + rise * 0.24;
    lHandY = 0.18 - rise * 0.48;
    rHandY = 0.18 - rise * 0.48;
    lHandZ = 0.14 + Math.sin(rise * Math.PI) * 0.1;
    rHandZ = 0.14 + Math.sin(rise * Math.PI) * 0.1;
    lFootX = -0.11 - rise * 0.02;
    rFootX = 0.11 + rise * 0.02;
  } else if (v === 2) {
    // Cross-to-Open Horizon Arc: fold gently over chest then unfurl wide to the horizon
    const open = 0.5 + 0.5 * sHalf;
    hipX = cHalf * 0.045;
    torsoPitch = 0.04 - open * 0.11;
    torsoTilt = -cHalf * 0.08;
    yaw = cHalf * 0.3 + spinAngle;
    headTilt = cHalf * 0.11;
    lHandX = 0.04 - open * (0.31 + midEnergy * 0.05);
    rHandX = -0.04 + open * (0.31 + midEnergy * 0.05);
    lHandY = 0.06 - open * 0.12;
    rHandY = 0.08 - open * 0.12;
    lHandZ = 0.17 + (1 - Math.abs(open - 0.5) * 2) * 0.08;
    rHandZ = 0.15 + (1 - Math.abs(open - 0.5) * 2) * 0.08;
  } else if (v === 3) {
    // Lyrical Waltz Glide: smooth 3-feel rise-and-fall stage glide with trailing ribbon arms
    const waltzRise = Math.max(0, s1);
    hipY = -0.022 + waltzRise * 0.034;
    hipX = stageDir * 0.03;
    torsoTilt = -stageDir * 0.08 + c1 * 0.04;
    torsoPitch = -0.04;
    yaw = stageDir * 0.38 + sHalf * 0.16 + spinAngle;
    headTilt = -stageDir * 0.09;
    const leadArmUp = -0.08 - waltzRise * 0.12;
    const trailArmY = 0.06 - c1 * 0.06;
    if (stageDir >= 0) {
      rHandX = 0.27; rHandY = leadArmUp; rHandZ = 0.18;
      lHandX = -0.28; lHandY = trailArmY; lHandZ = 0.08;
    } else {
      lHandX = -0.27; lHandY = leadArmUp; lHandZ = 0.18;
      rHandX = 0.28; rHandY = trailArmY; rHandZ = 0.08;
    }
    lFootX = -0.09;
    rFootX = 0.09;
    lFootY = Math.max(0, s1) * 0.032;
    rFootY = Math.max(0, -s1) * 0.032;
    lFootZ = s1 * 0.09;
    rFootZ = -s1 * 0.09;
  } else if (v === 4) {
    // Alternating Melody Reach: left then right hand extending forward/skyward in overlapping arcs
    const reachL = 0.5 + 0.5 * s1;
    const reachR = 0.5 - 0.5 * s1;
    const lift = 0.18 + midEnergy * 0.1 + highEnergy * 0.08;
    yaw = (reachL - reachR) * 0.26 + spinAngle;
    torsoTilt = (reachR - reachL) * 0.07;
    torsoPitch = -0.04 * swell;
    lHandX = -0.15 - reachL * 0.08;
    lHandY = 0.14 - reachL * (0.22 + lift);
    lHandZ = 0.1 + reachL * 0.18;
    rHandX = 0.15 + reachR * 0.08;
    rHandY = 0.14 - reachR * (0.22 + lift);
    rHandZ = 0.1 + reachR * 0.18;
  } else if (v === 5) {
    // Graceful Slow Pirouette: poised contemporary curved-arm frame built for slow 360 turns
    const crown = 0.5 + 0.5 * sHalf;
    hipY = -0.01 + crown * 0.022;
    torsoPitch = -0.05;
    torsoTilt = s1 * 0.05;
    yaw = spinAngle + sHalf * 0.2;
    headTilt = sHalf * 0.09;
    rHandX = 0.16;
    rHandY = -0.22 - crown * 0.07;
    rHandZ = 0.12;
    lHandX = -0.25;
    lHandY = 0.02 - (1 - crown) * 0.08;
    lHandZ = 0.16;
    lFootX = -0.08;
    rFootX = 0.08;
    rFootZ = 0.04;
  } else if (v === 6) {
    // Strings Ribbon Flow: continuous phase-delayed infinity wave from hips through wrists
    const wHip = Math.sin(groovePhase);
    const wTorso = Math.sin(groovePhase - 0.65);
    const wArmL = Math.sin(groovePhase - 1.25);
    const wArmR = Math.sin(groovePhase - 1.85);
    hipX = wHip * 0.065;
    torsoTilt = -wTorso * 0.11;
    torsoPitch = -0.02 + Math.cos(groovePhase - 0.65) * 0.05;
    yaw = wTorso * 0.25 + spinAngle;
    headTilt = wTorso * 0.1;
    lHandX = -0.25 - Math.abs(wArmL) * 0.06;
    lHandY = 0.02 - wArmL * (0.15 + swell * 0.07);
    lHandZ = 0.13 + Math.cos(groovePhase - 1.25) * 0.08;
    rHandX = 0.25 + Math.abs(wArmR) * 0.06;
    rHandY = 0.02 + wArmR * (0.15 + swell * 0.07);
    rHandZ = 0.13 + Math.cos(groovePhase - 1.85) * 0.08;
    lFootX = -0.12;
    rFootX = 0.12;
  } else {
    // Soaring Horizon Lean: wide counter-balanced side lunge with one arm arcing overhead
    const side = sHalf;
    hipX = side * 0.08;
    hipY = -0.035 - Math.abs(side) * 0.02;
    torsoTilt = side * 0.13;
    torsoPitch = -0.05;
    yaw = side * 0.28 + spinAngle;
    headTilt = side * 0.1;
    const leftArc = Math.max(0, side);
    const rightArc = Math.max(0, -side);
    lHandX = -0.24 + leftArc * 0.3;
    lHandY = 0.08 - leftArc * 0.36;
    lHandZ = 0.14;
    rHandX = 0.24 - rightArc * 0.3;
    rHandY = 0.08 - rightArc * 0.36;
    rHandZ = 0.14;
    lFootX = -0.15;
    rFootX = 0.15;
  }

  writePose(
    target,
    hipX, hipY, torsoTilt, torsoPitch, yaw, headBob, headTilt,
    lHandX, lHandY, lHandZ, rHandX, rHandY, rHandZ,
    lFootX, lFootY, lFootZ, rFootX, rFootY, rFootZ
  );
}
```

Update `services/audio/dancer/catalog.ts`:
1. Append the 16 new moves (`50..57` `chill`, `58..65` `lyrical`) to `MOVES`:
```ts
  // 46..49: Latin & Finale Energy
  { family: 'party', v: 0, tier: 'slow', travelSpeed: 0, spinEvery: 0 }, // 46: Salsa Hip Twist
  { family: 'party', v: 1, tier: 'fast', travelSpeed: 0, spinEvery: 0 }, // 47: Cross Kick / Charleston
  { family: 'party', v: 2, tier: 'fast', travelSpeed: 0, spinEvery: 0 }, // 48: Clap & Jump
  { family: 'party', v: 3, tier: 'fast', travelSpeed: 0, spinEvery: 0 }, // 49: Victory Fist-Pump Jump
  // 50..57: Chill Headphone Vibing & Intimate Slow Sway
  { family: 'chill', v: 0, tier: 'chill', travelSpeed: 0, spinEvery: 0 }, // 50: One-Hand Headphone Hold & Sway
  { family: 'chill', v: 1, tier: 'chill', travelSpeed: 0, spinEvery: 0 }, // 51: Two-Hand Headphone Immersion
  { family: 'chill', v: 2, tier: 'chill', travelSpeed: 0, spinEvery: 0 }, // 52: Hoodie-Pocket Lean & Nod
  { family: 'chill', v: 3, tier: 'chill', travelSpeed: 0, spinEvery: 0 }, // 53: Soulful Figure-8 Sway
  { family: 'chill', v: 4, tier: 'chill', travelSpeed: 0.026, spinEvery: 0 }, // 54: Contemplative Stage Stroll
  { family: 'chill', v: 5, tier: 'chill', travelSpeed: 0, spinEvery: 0 }, // 55: Heart-Feel Chest Touch
  { family: 'chill', v: 6, tier: 'chill', travelSpeed: 0, spinEvery: 0 }, // 56: Slow Lo-Fi Pocket Sway
  { family: 'chill', v: 7, tier: 'chill', travelSpeed: 0, spinEvery: 0 }, // 57: Gentle Breath & Sky Gaze
  // 58..65: Lyrical Contemporary & Orchestral Expression
  { family: 'lyrical', v: 0, tier: 'lyrical', travelSpeed: 0, spinEvery: 0 }, // 58: Maestro Air-Conducting
  { family: 'lyrical', v: 1, tier: 'lyrical', travelSpeed: 0, spinEvery: 0 }, // 59: Orchestral Crescendo Rise
  { family: 'lyrical', v: 2, tier: 'lyrical', travelSpeed: 0, spinEvery: 0 }, // 60: Cross-to-Open Horizon Arc
  { family: 'lyrical', v: 3, tier: 'lyrical', travelSpeed: 0.036, spinEvery: 0 }, // 61: Lyrical Waltz Glide
  { family: 'lyrical', v: 4, tier: 'lyrical', travelSpeed: 0, spinEvery: 0 }, // 62: Alternating Melody Reach
  { family: 'lyrical', v: 5, tier: 'lyrical', travelSpeed: 0, spinEvery: 8 }, // 63: Graceful Slow Pirouette
  { family: 'lyrical', v: 6, tier: 'lyrical', travelSpeed: 0, spinEvery: 0 }, // 64: Strings Ribbon Flow
  { family: 'lyrical', v: 7, tier: 'lyrical', travelSpeed: 0, spinEvery: 0 } // 65: Soaring Horizon Lean
];
```
2. Update `getSongPace`, `isMoveAllowedForPace`, `drawNextMove`, and `pickMoveBeatQuota` in `services/audio/dancer/catalog.ts`:
```ts
export function getSongPace(
  beatPeriodSec: number,
  songAvgEnergy: number,
  beatCount: number,
  legato = 0,
  swellEnergy = songAvgEnergy
): SongPace {
  if (legato >= 0.55) {
    return swellEnergy >= 0.44 ? 'lyrical' : 'chill';
  }
  const bpm = 60 / Math.max(0.25, beatPeriodSec);
  if (songAvgEnergy < 0.26 || (beatCount >= 3 && bpm < 94 && songAvgEnergy < 0.46)) {
    return 'slow';
  }
  if (songAvgEnergy >= 0.48 || (beatCount >= 3 && bpm >= 126 && songAvgEnergy >= 0.34)) {
    return 'fast';
  }
  return 'medium';
}

export function isMoveAllowedForPace(idx: number, pace: SongPace, legato = 0): boolean {
  const def = MOVES[idx];
  const tier = def.tier;
  if (pace === 'chill') return tier === 'chill';
  if (pace === 'lyrical') return tier === 'lyrical';
  if (pace === 'slow') {
    if (tier === 'chill') return true;
    if (tier !== 'slow') return false;
    return legato < 0.4 || def.family === 'groove' || def.family === 'travel';
  }
  if (pace === 'medium') return tier === 'medium' || tier === 'slow';
  return tier === 'fast' || tier === 'medium';
}

export function drawNextMove(pace: SongPace, currentMoveIndex: number, legato = 0): number {
  for (let pass = 0; pass < 2; pass++) {
    for (let i = moveDeckPos; i < MOVE_COUNT; i++) {
      const candidate = moveDeck[i];
      if (candidate !== currentMoveIndex && isMoveAllowedForPace(candidate, pace, legato)) {
        moveDeck[i] = moveDeck[moveDeckPos];
        moveDeck[moveDeckPos] = candidate;
        moveDeckPos++;
        return candidate;
      }
    }
    shuffleMoveDeck(currentMoveIndex);
  }
  return pace === 'chill' ? 50 : pace === 'lyrical' ? 58 : 0;
}

/** Pick a musical phrase length (4, 8, 12, or 16 beats) tailored to the move family and song pace. */
export function pickMoveBeatQuota(moveIdx: number, pace: SongPace): number {
  const def = MOVES[moveIdx] || MOVES[0];
  const r = Math.random();
  if (def.family === 'chill' || def.family === 'lyrical') {
    return r < 0.35 ? 8 : r < 0.78 ? 12 : 16;
  }
  if (def.family === 'floor' || def.spinEvery > 0) {
    return r < 0.7 ? 4 : 8;
  }
  if (def.family === 'travel' || def.family === 'groove') {
    if (pace === 'fast') return r < 0.45 ? 8 : r < 0.8 ? 12 : 16;
    return r < 0.3 ? 8 : r < 0.7 ? 12 : 16;
  }
  if (pace === 'fast') return r < 0.35 ? 4 : r < 0.82 ? 8 : 12;
  if (pace === 'slow') return r < 0.15 ? 4 : r < 0.65 ? 8 : 12;
  return r < 0.25 ? 4 : r < 0.75 ? 8 : 12;
}
```

- [ ] **Step 4: Run tests and typecheck to verify they pass**

Run: `node scripts/run-tests.js tests/dancer-catalog-moves.test.ts` and `npm run typecheck`
Expected: PASS (`2/2` tests passing, `tsc` exits with `0`).

- [ ] **Step 5: Commit**

```bash
git add services/audio/dancer/types.ts services/audio/dancer/moves-chill.ts services/audio/dancer/moves-lyrical.ts services/audio/dancer/catalog.ts tests/dancer-catalog-moves.test.ts
git commit -m "feat(dancer): add chill and lyrical choreography families and 5-tier pace routing"
```

---

### Task 4: Legato Pose Physics, State Integration & Breathing Renderer Glow

**Files:**
- Modify: `services/audio/dancer/pose-solver.ts`
- Modify: `services/audio/dancer/dancer-state.ts`
- Modify: `services/audio/dancer/dancer-renderer.ts`
- Test: `tests/dancer-integration.test.ts`

**Interfaces:**
- Consumes:
  - `musicality.ts` (`createMusicalityState`, `resetMusicalityState`, `seedMusicalityFromProfile`, `isCrispBeatOnset`, `registerMusicalityBeat`, `shouldFoldSlowBeat`, `updateMusicalityFrame`)
  - `moves-chill.ts` (`applyChillMove`) and `moves-lyrical.ts` (`applyLyricalMove`)
  - `catalog.ts` (`getSongPace`, `isMoveAllowedForPace`, `drawNextMove`)
- Produces:
  - `getLegato(): number` and `getSwellEnergy(): number` exported from `services/audio/dancer/dancer-state.ts`
  - End-to-end adaptive dancer behavior across piano, orchestral crescendos, slow 72 BPM lo-fi/R&B, 128 BPM street tracks, hybrid intro→drop transitions, and silent zero-CPU idle sleep

- [ ] **Step 1: Write the failing end-to-end integration tests in `tests/dancer-integration.test.ts`**

Create `tests/dancer-integration.test.ts`:
```ts
import assert from 'node:assert/strict';
import test from 'node:test';
import { MOVES } from '../services/audio/dancer/catalog';
import {
  getActiveMoveIndex,
  getLegato,
  getSwellEnergy,
  resetDancer,
  updateDancer
} from '../services/audio/dancer/dancer-state';
import type { AudioVisualizerRuntime } from '../services/audio/visualizer-types';

function makeRuntime(): AudioVisualizerRuntime {
  const mono = new Array<number>(64).fill(0);
  const levels = new Array<number>(128).fill(0);
  return {
    canvas: { width: 1920, height: 1080 } as HTMLCanvasElement,
    ctx: {} as CanvasRenderingContext2D,
    levels,
    monoLevels: mono,
    bassLevel: 0,
    rawRms: 0,
    maxHeight: 200,
    bottomOffset: 48,
    dt: 1 / 30,
    elapsed: 1 / 30,
    receiving: true,
    state: {
      mode: 'dancer',
      colorMode: 'scheme',
      schemeColor: 'rgb(240,240,240)',
      customColor: 'rgb(255,255,255)',
      sensitivity: 1,
      opacity: 0.6,
      heightPct: 15,
      bottomOffsetMode: 'auto',
      bottomOffsetPx: 48,
      glow: true,
      fps: 30,
      paused: false
    },
    theme: {} as AudioVisualizerRuntime['theme'],
    trackPlaying: false,
    trackHasTimeline: false,
    trackPosSec: 0,
    trackDurSec: 0,
    trackKey: '',
    hasSyncedPhrases: false,
    lyricPhraseIndex: -1,
    lyricInstrumentalGap: true,
    wakeupPending: false,
    requestWakeup() {}
  };
}

function fillSpectrum(rt: AudioVisualizerRuntime, bass: number, mid: number, high: number, rawRms: number): void {
  rt.bassLevel = bass;
  rt.rawRms = rawRms;
  for (let i = 0; i < 8; i++) rt.monoLevels[i] = bass;
  for (let i = 8; i < 28; i++) rt.monoLevels[i] = mid;
  for (let i = 28; i < 64; i++) rt.monoLevels[i] = high;
}

test('quiet beatless piano stays in chill moves and rotates via time-phrase timer without stalling', () => {
  resetDancer();
  const rt = makeRuntime();
  const seenMoves = new Set<number>();

  // Simulate 16 seconds at 30 FPS (480 frames) of gentle solo piano
  for (let f = 0; f < 480; f++) {
    const bass = 0.08 + Math.sin(f * 0.06) * 0.015;
    const mid = 0.22 + Math.sin(f * 0.09) * 0.04;
    const high = 0.08 + Math.cos(f * 0.07) * 0.02;
    fillSpectrum(rt, bass, mid, high, 0.014);
    updateDancer(rt);
    if (f > 30) {
      const idx = getActiveMoveIndex();
      seenMoves.add(idx);
      assert.equal(
        MOVES[idx].family,
        'chill',
        `frame ${f}: expected chill move on quiet piano, got ${MOVES[idx].family} (#${idx})`
      );
    }
  }

  assert.ok(getLegato() > 0.75, `expected legato > 0.75, got ${getLegato()}`);
  assert.ok(seenMoves.size >= 2, `expected beatless piano to switch across >= 2 chill moves, saw ${seenMoves.size}`);
});

test('orchestral crescendo promotes from chill to lyrical moves and never enters street families', () => {
  resetDancer();
  const rt = makeRuntime();
  let sawLyrical = false;

  // 4s quiet strings intro -> 8s soaring full orchestral crescendo
  for (let f = 0; f < 360; f++) {
    const swell = f < 120 ? 0 : Math.min(1, (f - 120) / 90);
    const bass = 0.09 + swell * 0.56;
    const mid = 0.2 + swell * 0.6;
    const high = 0.1 + swell * 0.45;
    fillSpectrum(rt, bass, mid, high, 0.015 + swell * 0.19);
    updateDancer(rt);

    const fam = MOVES[getActiveMoveIndex()].family;
    assert.ok(fam === 'chill' || fam === 'lyrical', `unexpected street family ${fam} during orchestra`);
    if (fam === 'lyrical') sawLyrical = true;
  }

  assert.ok(sawLyrical, 'expected dancer to promote into lyrical choreography during orchestral crescendo');
  assert.ok(getSwellEnergy() > 0.5, `expected swellEnergy > 0.5, got ${getSwellEnergy()}`);
});

test('hybrid track transitions from legato strings intro into fast street dance on 128 BPM beat drop', () => {
  resetDancer();
  const rt = makeRuntime();

  // 5s legato intro
  for (let f = 0; f < 150; f++) {
    fillSpectrum(rt, 0.1, 0.24, 0.12, 0.02);
    updateDancer(rt);
  }
  assert.equal(MOVES[getActiveMoveIndex()].family, 'chill');

  // 6s heavy 128 BPM kick/hi-hat beat drop (kick every 14 frames at 30 FPS ≈ 0.467s)
  let prevBass = 0.12;
  for (let f = 0; f < 180; f++) {
    const isKick = f % 14 === 0;
    const bass = isKick ? 0.78 : Math.max(0.12, prevBass * 0.7);
    prevBass = bass;
    const mid = isKick ? 0.55 : 0.36;
    const high = f % 7 === 0 ? 0.48 : 0.22;
    fillSpectrum(rt, bass, mid, high, 0.15);
    updateDancer(rt);
  }

  const dropFam = MOVES[getActiveMoveIndex()].family;
  assert.ok(getLegato() < 0.4, `expected legato < 0.4 after beat drop, got ${getLegato()}`);
  assert.notEqual(dropFam, 'chill', 'expected dancer to leave chill moves on heavy 128 BPM drop');
  assert.notEqual(dropFam, 'lyrical', 'expected dancer to leave lyrical moves on heavy 128 BPM drop');
});

test('dancer settles cleanly to zero-CPU idle sleep when audio stops', () => {
  resetDancer();
  const rt = makeRuntime();
  let wakeDelay = -1;
  rt.requestWakeup = (ms: number) => {
    wakeDelay = ms;
    rt.wakeupPending = true;
  };

  for (let f = 0; f < 45; f++) {
    fillSpectrum(rt, 0.1, 0.25, 0.1, 0.02);
    updateDancer(rt);
  }

  rt.receiving = false;
  fillSpectrum(rt, 0, 0, 0, 0);
  let active = true;
  for (let f = 0; f < 150; f++) {
    active = updateDancer(rt);
    if (!active) break;
  }

  assert.equal(active, false, 'expected updateDancer to return false once silent pose settles');
  assert.ok(wakeDelay >= 8000, `expected idle wakeup scheduled >= 8000ms, got ${wakeDelay}`);
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node scripts/run-tests.js tests/dancer-integration.test.ts`
Expected: FAIL (`No matching export in "services/audio/dancer/dancer-state.ts" for import "getLegato"`)

- [ ] **Step 3: Update `pose-solver.ts`, `dancer-state.ts`, and `dancer-renderer.ts`**

1. Update `services/audio/dancer/pose-solver.ts`:
- Import `applyChillMove` from `./moves-chill` and `applyLyricalMove` from `./moves-lyrical`.
- Add `legato = 0` and `swellEnergy = activeEnergy` parameters to `computeTargetPose` and `solveBlendedTargetPose`:
```ts
export function computeTargetPose(
  target: Float64Array,
  activeEnergy: number,
  midEnergy: number,
  highEnergy: number,
  section: SongSection,
  moveIdx: number,
  groovePhase: number,
  beatPulse: number,
  spinAngle: number,
  sectionClockSec: number,
  stageDir: number,
  pace: SongPace,
  idleMoveIdx = -1,
  idleMoveElapsedSec = 0,
  idleDir = 1,
  idleMoveDurationSec = 0,
  legato = 0,
  swellEnergy = activeEnergy
): void {
  if (section === 'intro_wave') {
    if (legato >= 0.5) {
      // Calm headphone touch & gentle breath instead of rapid hand wave
      const breath = Math.sin(sectionClockSec * 2.1);
      writePose(
        target,
        breath * 0.025, -0.014, -breath * 0.04, -0.03, breath * 0.14, 0.01 * breath, -0.08,
        -0.17, 0.25, 0.05, 0.11, -0.11, 0.04,
        -0.095, 0, 0.01, 0.095, 0, -0.01
      );
      return;
    }
    const wave = Math.sin(sectionClockSec * 6.5);
    writePose(
      target,
      0,
      -0.02 - Math.abs(Math.sin(sectionClockSec * 3.2)) * 0.02,
      -0.05,
      0.04,
      0,
      0,
      0.08 + wave * 0.05,
      -0.17,
      0.23,
      0.05,
      0.24 + wave * 0.09,
      -0.26 - Math.abs(wave) * 0.04,
      0.12,
      -0.09,
      0,
      0,
      0.09,
      0,
      0
    );
    return;
  }

  if (section === 'intro_warmup') {
    const warm = Math.cos(groovePhase);
    const warm2 = legato >= 0.5 ? warm : Math.cos(groovePhase * 2);
    const amp = legato >= 0.5 ? 0.55 : 1;
    writePose(
      target,
      warm * 0.04 * amp,
      -0.025 * (0.5 + 0.5 * warm2) * amp - activeEnergy * 0.02 * amp,
      -warm * 0.06 * amp,
      legato >= 0.5 ? -0.02 : 0.06,
      warm * 0.22 * amp,
      0.015 * (0.5 + 0.5 * warm2) * amp,
      -warm * 0.06,
      -0.19,
      0.18 - warm * 0.06 * amp,
      0.07 - warm * 0.04 * amp,
      0.19,
      0.18 + warm * 0.06 * amp,
      0.07 + warm * 0.04 * amp,
      -0.105,
      0,
      0,
      0.105,
      0,
      0
    );
    return;
  }

  if (section === 'outro_finale') {
    if (legato >= 0.5) {
      // Gentle open-arm crescendo release easing toward outro_bow (no hype jump)
      const sHalf = Math.sin(groovePhase * 0.5);
      const lift = 0.2 + swellEnergy * 0.35;
      writePose(
        target,
        sHalf * 0.03, -0.015, -sHalf * 0.05, -0.06, spinAngle + sHalf * 0.16, -0.01, sHalf * 0.06,
        -0.22 - lift * 0.12, 0.12 - lift * 0.22, 0.14,
        0.22 + lift * 0.12, 0.12 - lift * 0.22, 0.14,
        -0.11, 0, 0.01, 0.11, 0, -0.01
      );
      return;
    }
    const c2 = Math.cos(groovePhase * 2);
    const c1 = Math.cos(groovePhase);
    const bounceF = (0.03 + activeEnergy * 0.05) * (0.5 + 0.5 * c2) + beatPulse * 0.035;
    const hopF = beatPulse > 0.25 ? (beatPulse - 0.25) * 0.085 : 0;
    writePose(
      target,
      c1 * 0.04,
      -bounceF + hopF,
      c1 * 0.06,
      0.04,
      spinAngle,
      bounceF * 0.4,
      -c1 * 0.06,
      -0.26,
      -0.27 - (0.5 + 0.5 * c2) * 0.07,
      0.12,
      0.26,
      -0.27 - (0.5 + 0.5 * c2) * 0.07,
      0.12,
      -0.12,
      hopF,
      0,
      0.12,
      hopF,
      0
    );
    return;
  }
```
- Scale `bounce`, `hop`, and `armAmp` with `legato` and dispatch `'chill'` and `'lyrical'` moves:
```ts
  const c2 = Math.cos(groovePhase * 2);
  const legatoBounceScale = 1 - legato * 0.82;
  const legatoHopScale = 1 - legato * 0.95;
  const bounce =
    ((0.025 + activeEnergy * 0.06) * (0.5 + 0.5 * c2) + beatPulse * 0.035) *
    (pace === 'slow' ? 0.65 : 1) *
    legatoBounceScale;
  const hop =
    (beatPulse > 0.3 ? (beatPulse - 0.3) * 0.085 : 0) *
    (pace === 'slow' ? 0.25 : pace === 'medium' ? 0.85 : 1) *
    legatoHopScale;
  const armAmp = (0.1 + highEnergy * 0.17 + beatPulse * 0.06) * (pace === 'slow' ? 0.72 : 1);

  const moveDef = MOVES[moveIdx] || MOVES[0];
  if (moveDef.family === 'chill') {
    applyChillMove(target, moveDef.v, groovePhase, stageDir, swellEnergy, midEnergy);
  } else if (moveDef.family === 'lyrical') {
    applyLyricalMove(target, moveDef.v, groovePhase, spinAngle, stageDir, swellEnergy, midEnergy, highEnergy);
  } else if (moveDef.family === 'groove') {
```
- Forward `legato` and `swellEnergy` in `solveBlendedTargetPose` to both `computeTargetPose` calls.

2. Update `services/audio/dancer/dancer-state.ts`:
- Import `createMusicalityState`, `isCrispBeatOnset`, `registerMusicalityBeat`, `resetMusicalityState`, `seedMusicalityFromProfile`, `shouldFoldSlowBeat`, `updateMusicalityFrame` from `./musicality`, plus `isMoveAllowedForPace` from `./catalog`.
- Add `const mus = createMusicalityState();` and extend `st` with:
  - `transitionProgress: 1` (replacing `transitionElapsed: TRANSITION_DURATION_SEC`),
  - `timeUntilSwitchSec: 9.0`,
  - `activeMovePace: 'chill' as SongPace`,
  - `lyricalTurnUsed: false`,
  - Default initial `moveIndex: 50` (*One-Hand Headphone Hold & Sway* so uncached tracks open calmly instead of street bouncing before beats arrive).
- Add helper `randomTimePhraseSec(): number { return 7.5 + Math.random() * 4.0; }` and update `switchToNextDanceMove(pace: SongPace)`:
```ts
function switchToNextDanceMove(pace: SongPace): void {
  st.moveIndex = drawNextMove(pace, st.moveIndex, mus.legato);
  st.activeMovePace = pace;
  st.beatsUntilSwitch = pickMoveBeatQuota(st.moveIndex, pace);
  st.phrasesUntilSwitch = pickMovePhraseQuota(st.moveIndex);
  st.timeUntilSwitchSec = randomTimePhraseSec();
  st.lyricalTurnUsed = false;
  st.moveHoldSec = 0;
}
```
- Export `getLegato` and `getSwellEnergy`:
```ts
export const getLegato = (): number => mus.legato;
export const getSwellEnergy = (): number => mus.swellEnergy;
```
- Update `updateBeatPredictor(beatTimeSec: number)` to use `44..180 BPM` (`shouldFoldSlowBeat`) and return `boolean` (`ibiMatched`) so `registerMusicalityBeat(mus, ibiMatched)` receives periodic lock feedback:
```ts
function updateBeatPredictor(beatTimeSec: number): boolean {
  if (st.lastBeatTimeSec < 0) {
    st.lastBeatTimeSec = beatTimeSec;
    return false;
  }
  let ibi = beatTimeSec - st.lastBeatTimeSec;
  st.lastBeatTimeSec = beatTimeSec;
  if (ibi < 0.22 || ibi > 1.6) {
    st.prevCandidateIbi = 0;
    return false;
  }
  while (ibi < 0.333) ibi *= 2;
  while (shouldFoldSlowBeat(mus, ibi)) ibi *= 0.5;

  let matched = false;
  if (st.profileBpmLocked && st.activeProfile && st.activeProfile.bpm > 0) {
    const lockedPeriod = 60 / st.activeProfile.bpm;
    matched = Math.abs(ibi - lockedPeriod) / lockedPeriod < 0.22;
    st.beatPeriodSec += (lockedPeriod - st.beatPeriodSec) * 0.5;
  } else if (Math.abs(ibi - st.beatPeriodSec) / st.beatPeriodSec < 0.18) {
    st.beatPeriodSec += (ibi - st.beatPeriodSec) * 0.38;
    st.prevCandidateIbi = ibi;
    matched = true;
  } else if (st.prevCandidateIbi > 0 && Math.abs(ibi - st.prevCandidateIbi) < 0.11) {
    st.beatPeriodSec = (ibi + st.prevCandidateIbi) * 0.5;
    st.prevCandidateIbi = ibi;
    matched = true;
  } else {
    st.prevCandidateIbi = ibi;
  }

  const nearestBeat = Math.round(st.groovePhase / Math.PI) * Math.PI;
  st.groovePhase += (nearestBeat - st.groovePhase) * (0.45 * (1 - mus.legato * 0.6));
  return matched;
}
```
- On track change / restart in `updateDancer`, call `resetMusicalityState(mus)`, set `st.moveIndex = 50`, `st.activeMovePace = 'chill'`, `st.timeUntilSwitchSec = randomTimePhraseSec()`, `st.lyricalTurnUsed = false`.
- When loading `st.activeProfile`:
```ts
      if (st.activeProfile) {
        seedMusicalityFromProfile(mus, st.activeProfile.avgEnergy, st.activeProfile.percussiveness);
        if (
          st.activeProfile.bpm > 0 &&
          (st.activeProfile.percussiveness !== null || st.activeProfile.bpm >= 92)
        ) {
          st.beatPeriodSec = 60 / st.activeProfile.bpm;
          st.profileBpmLocked = true;
        }
        st.songAvgEnergy = st.activeProfile.avgEnergy;
        const initPace = getSongPace(
          st.beatPeriodSec,
          st.songAvgEnergy,
          3,
          mus.legato,
          mus.swellEnergy
        );
        switchToNextDanceMove(initPace);
      }
```
- In `outro_finale` section entry, only trigger automatic spin when `mus.legato < 0.5`:
```ts
    if (st.currentSection === 'outro_finale' && !st.outroSpinTriggered && mus.legato < 0.5) {
      st.outroSpinTriggered = true;
      st.spinRemaining = Math.PI * 2;
    }
```
- Compute `bassRise = bassLevel - st.prevBass` and `posBassFlux = Math.max(0, bassRise)` before updating `mus`:
```ts
  const bassRise = bassLevel - st.prevBass;
  const posBassFlux = Math.max(0, bassRise);
  st.prevBass = bassLevel;
  updateMusicalityFrame(
    mus,
    receiving,
    rt.rawRms ?? 0,
    bassLevel,
    midEnergy,
    highEnergy,
    posBassFlux,
    st.beatPeriodSec,
    elapsed
  );
```
- Record `recordedEnergy = mus.legato >= 0.5 ? mus.swellEnergy : targetEnergy` and `mus.percussiveness` in `recordTrackEnergyFrame(rt.trackPosSec, recordedEnergy, elapsed, mus.percussiveness)`.
- Compute `predictedSwell`:
```ts
  const predictedSwell =
    mus.legato >= 0.5 && lookaheadValid && lookahead
      ? mus.swellEnergy * 0.4 + lookahead.lookaheadEnergy * 0.4 + lookahead.currentEnergy * 0.2
      : mus.swellEnergy;
```
- Only arm percussive street drops (`st.dropArmed = true`) when `mus.legato < 0.5`!
- Compute `currentPace = getSongPace(mus.effectivePeriodSec, predictedEnergy, paceBeatsNow, mus.legato, predictedSwell)`.
- Use `isCrispBeatOnset(bassLevel, st.bassAvg, bassRise, elapsed)` for the beat trigger condition:
```ts
  if (receiving && st.beatCooldown <= 0 && isCrispBeatOnset(bassLevel, st.bassAvg, bassRise, elapsed)) {
    st.beatPulse = 1;
    st.beatCooldown = 0.22;
    st.beatCount++;
    const matched = updateBeatPredictor(st.songClockSec);
    registerMusicalityBeat(mus, matched);
```
- Add **Time-Phrase Switching, Mood Cross-Switching & Beatless Slow Pirouette** right after the beat detection block when `st.currentSection === 'main' && (receiving || st.energy >= 0.01)`:
```ts
  if (st.currentSection === 'main' && (receiving || st.energy >= 0.01)) {
    const activeVocals = usePhraseSync && !rt.lyricInstrumentalGap;
    if (!activeVocals && mus.beatConfidence < 0.35) {
      st.timeUntilSwitchSec -= elapsed;
      if (st.timeUntilSwitchSec <= 0 && !st.dropArmed) {
        switchToNextDanceMove(currentPace);
      }
    }

    // Promptly cross-switch when musicality crosses incompatible mood boundaries (crescendo or beat drop)
    if (!isMoveAllowedForPace(st.moveIndex, currentPace, mus.legato)) {
      const minHold = currentPace === 'medium' || currentPace === 'fast' ? 1.5 : 2.4;
      if (st.moveHoldSec >= minHold && !st.dropArmed) {
        switchToNextDanceMove(currentPace);
      }
    }

    // Trigger a single graceful turn on Graceful Slow Pirouette during beatless swells
    const curDef = MOVES[st.moveIndex] || MOVES[0];
    if (
      curDef.family === 'lyrical' &&
      curDef.spinEvery > 0 &&
      mus.beatConfidence < 0.35 &&
      !st.lyricalTurnUsed &&
      st.moveHoldSec >= 3.0 &&
      st.spinRemaining <= 0.01
    ) {
      st.lyricalTurnUsed = true;
      st.spinRemaining = Math.PI * 2;
    }
  }
```
- Scale spin speed, groove phase rate, transition crossfade duration, stage walk velocity, and joint blend rate with `mus.legato`:
  - `const spinRate = 10.5 - mus.legato * 6.9;` (`spinStep = Math.min(st.spinRemaining, elapsed * spinRate)`)
  - `st.groovePhase += elapsed * (Math.PI / Math.max(0.25, mus.effectivePeriodSec));`
  - Normalized crossfade:
    ```ts
    if (st.currentSection !== prevSectionSnapshot || st.moveIndex !== prevMoveSnapshot) {
      st.prevSection = prevSectionSnapshot;
      st.prevMoveIndex = prevMoveSnapshot;
      st.transitionProgress = 0;
    }
    let alpha = 1;
    if (st.transitionProgress < 1) {
      const transDurSec = 0.45 + mus.legato * 0.7;
      st.transitionProgress = Math.min(1, st.transitionProgress + elapsed / transDurSec);
      const rawT = st.transitionProgress;
      alpha = rawT * rawT * (3 - 2 * rawT);
    }
    ```
  - Pass `mus.legato, mus.swellEnergy` to `solveBlendedTargetPose`.
  - Traveling velocity:
    ```ts
    const walkEnergy =
      activeDef.family === 'chill' || activeDef.family === 'lyrical'
        ? 0.45 + mus.swellEnergy * 0.65
        : 0.5 + st.energy * 0.8;
    const targetStageVel =
      st.energy > 0.008 && isTravelingMove ? st.stageDir * activeDef.travelSpeed * walkEnergy : 0;
    ```
  - Joint tracking blend:
    ```ts
    const poseRate = st.currentSection === 'outro_bow' ? 8 : 26 - mus.legato * 18.5;
    const poseBlend = 1 - Math.exp(-poseRate * elapsed);
    let maxDelta =
      Math.abs(st.stageVel) * elapsed +
      Math.abs(targetStageZ - st.stageZ) * 0.1 +
      (1 - st.transitionProgress);
    ```
  - In the zero-CPU idle sleep condition, replace `st.transitionElapsed >= TRANSITION_DURATION_SEC` with `st.transitionProgress >= 1`.
  - In `resetDancer()`, call `resetMusicalityState(mus)` and reset `st.moveIndex = 50`, `st.activeMovePace = 'chill'`, `st.transitionProgress = 1`, `st.timeUntilSwitchSec = randomTimePhraseSec()`, `st.lyricalTurnUsed = false`.

3. Update `services/audio/dancer/dancer-renderer.ts`:
- Import `getLegato, getSwellEnergy` alongside `getBeatPulse, getEnergy, getStageX, getStageZ` from `./dancer-state`.
- In `drawDancer`, compute:
```ts
  const energy = getEnergy();
  const legato = getLegato();
  const swellEnergy = getSwellEnergy();
  const beatPulse = getBeatPulse() * (1 - legato * 0.75);
  const auraEnergy = energy * (1 - legato * 0.45) + swellEnergy * (legato * 0.65);
```
- Pass `auraEnergy` and softened `beatPulse` to `drawStageEffects` and `drawPart` so chest graphics, visor glints, and floor spotlight breathe smoothly with orchestral swells instead of strobing sharply.

- [ ] **Step 4: Run full test suite, typecheck, and production build**

Run:
- `npm test`
- `npm run typecheck`
- `npm run build`

Expected: All 4 test files pass (`0` failures), `tsc` reports `0` errors across all 3 tsconfigs, and `dist/bundle.js` builds cleanly.

- [ ] **Step 5: Commit**

```bash
git add services/audio/dancer/pose-solver.ts services/audio/dancer/dancer-state.ts services/audio/dancer/dancer-renderer.ts tests/dancer-integration.test.ts
git commit -m "feat(dancer): integrate legato physics, beatless phrase switching, and swell glow"
```

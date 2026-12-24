import assert from 'node:assert/strict';
import test from 'node:test';
import { MOVES } from '../services/audio/dancer/catalog';
import {
  getActiveMoveIndex,
  getLegato,
  getSwellEnergy,
  resetDancer
} from '../services/audio/dancer/dancer-state';
import { dancerModes } from '../services/audio/modes-dancer';
import { createVisualizerEngine } from '../services/audio/visualizer-engine';

interface SimSummary {
  legato: number;
  swell: number;
  families: Record<string, number>;
}

function runFullPipelineSim(
  fps: number,
  durationSec: number,
  genAudio30Hz: (tSec: number) => number[]
): SimSummary {
  let nowMs = 1000;
  let rafCallback: FrameRequestCallback | null = null;

  const prevWindow = globalThis.window;
  const prevDocument = globalThis.document;
  const prevPerf = globalThis.performance;

  const fakeCtx = {
    globalAlpha: 1,
    globalCompositeOperation: 'source-over',
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    lineCap: 'round',
    clearRect() {},
    save() {},
    restore() {},
    translate() {},
    scale() {},
    beginPath() {},
    arc() {},
    fill() {},
    stroke() {},
    moveTo() {},
    lineTo() {},
    quadraticCurveTo() {},
    closePath() {}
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
      addEventListener() {},
      requestAnimationFrame: (cb: FrameRequestCallback) => {
        rafCallback = cb;
        return 1;
      },
      cancelAnimationFrame() {
        rafCallback = null;
      },
      setTimeout: globalThis.setTimeout.bind(globalThis)
    }
  });

  try {
    resetDancer();
    const engine = createVisualizerEngine(dancerModes);
    engine.state.mode = 'dancer';
    engine.state.fps = fps;
    engine.initAudioCanvas();
    engine.startLoop();

    const frameMs = 1000 / fps;
    let lastAudioMs = -100;
    const families: Record<string, number> = {};
    const totalMs = durationSec * 1000;

    for (let tMs = frameMs; tMs <= totalMs; tMs += frameMs) {
      nowMs = 1000 + tMs;
      if (tMs - lastAudioMs >= 33.33) {
        lastAudioMs = tMs;
        engine.setAudioArray(genAudio30Hz(tMs / 1000));
        if (!engine.isRunning()) engine.startLoop();
      }
      const cb = rafCallback as FrameRequestCallback | null;
      if (cb) cb(nowMs);
      if (tMs > 3000) {
        const fam = MOVES[getActiveMoveIndex()].family;
        families[fam] = (families[fam] || 0) + 1;
      }
    }

    return {
      legato: getLegato(),
      swell: getSwellEnergy(),
      families
    };
  } finally {
    if (prevWindow === undefined) delete (globalThis as Record<string, unknown>).window;
    else Object.defineProperty(globalThis, 'window', { configurable: true, value: prevWindow });
    if (prevDocument === undefined) delete (globalThis as Record<string, unknown>).document;
    else Object.defineProperty(globalThis, 'document', { configurable: true, value: prevDocument });
    Object.defineProperty(globalThis, 'performance', { configurable: true, value: prevPerf });
  }
}

test('mastered 118 BPM pop/rock with continuous bassline dances upbeat street moves at 60 and 144 FPS', () => {
  const masteredPopRock118 = (t: number): number[] => {
    const arr = new Array<number>(128).fill(0);
    const bp = (t % 0.508) / 0.508;
    const kick = Math.exp(-bp * 6) * 0.11;
    const snare = ((t + 0.254) % 1.016) / 1.016 < 0.16 ? 0.1 : 0;
    for (let i = 0; i < 8; i++) arr[i] = arr[i + 64] = 0.14 + kick;
    for (let i = 8; i < 28; i++) arr[i] = arr[i + 64] = 0.12 + snare + Math.sin(t * 9 + i) * 0.02;
    for (let i = 28; i < 64; i++) arr[i] = arr[i + 64] = 0.05 + (t % 0.254 < 0.05 ? 0.05 : 0);
    return arr;
  };

  for (const fps of [60, 144]) {
    const res = runFullPipelineSim(fps, 15, masteredPopRock118);
    assert.ok(res.legato < 0.35, `fps=${fps}: expected legato < 0.35 on 118 BPM pop/rock, got ${res.legato}`);
    assert.equal(res.families.chill ?? 0, 0, `fps=${fps}: expected 0 chill frames after 3s, got ${JSON.stringify(res.families)}`);
    assert.equal(res.families.lyrical ?? 0, 0, `fps=${fps}: expected 0 lyrical frames after 3s, got ${JSON.stringify(res.families)}`);
  }
});

test('syncopated 96 BPM hip-hop (3-3-2 boom-bap/trap kicks) dances street moves without falling into chill/lyrical', () => {
  const hiphopSync96 = (t: number): number[] => {
    const arr = new Array<number>(128).fill(0);
    const barPos = (t % 2.5) / 2.5;
    let kick = 0;
    for (const kt of [0, 0.375, 0.75]) {
      const d = barPos - kt;
      if (d >= 0 && d < 0.2) kick = Math.max(kick, Math.exp(-d * 18) * 0.24);
    }
    const snare = Math.abs(barPos - 0.25) < 0.04 || Math.abs(barPos - 0.75) < 0.04 ? 0.16 : 0;
    const hat = t % 0.156 < 0.04 ? 0.07 : 0.01;
    for (let i = 0; i < 8; i++) arr[i] = arr[i + 64] = 0.07 + kick;
    for (let i = 8; i < 28; i++) arr[i] = arr[i + 64] = 0.04 + snare;
    for (let i = 28; i < 64; i++) arr[i] = arr[i + 64] = hat;
    return arr;
  };

  const res = runFullPipelineSim(60, 15, hiphopSync96);
  assert.ok(res.legato < 0.3, `expected legato < 0.3 on syncopated hip-hop, got ${res.legato}`);
  assert.equal(res.families.chill ?? 0, 0, `expected 0 chill frames after 3s, got ${JSON.stringify(res.families)}`);
  assert.equal(res.families.lyrical ?? 0, 0, `expected 0 lyrical frames after 3s, got ${JSON.stringify(res.families)}`);
});

test('solo piano and orchestral crescendo still route to chill and lyrical at 60 FPS through full engine', () => {
  const soloPiano = (t: number): number[] => {
    const arr = new Array<number>(128).fill(0);
    const noteEnv = 0.4 + 0.6 * Math.exp(-((t % 0.95) / 0.95) * 2.2);
    for (let i = 2; i < 6; i++) arr[i] = arr[i + 64] = 0.008 * noteEnv;
    for (const b of [10, 14, 19, 24, 31]) arr[b] = arr[b + 64] = 0.045 * noteEnv;
    return arr;
  };

  const pianoRes = runFullPipelineSim(60, 15, soloPiano);
  assert.ok(pianoRes.legato > 0.7, `expected piano legato > 0.7, got ${pianoRes.legato}`);
  assert.ok((pianoRes.families.chill ?? 0) > 0, `expected chill moves on solo piano, got ${JSON.stringify(pianoRes.families)}`);

  const orchestraCrescendo = (t: number): number[] => {
    const arr = new Array<number>(128).fill(0);
    const swell = t < 3 ? 0.15 : Math.min(1, 0.15 + (t - 3) / 5);
    const vib = 1 + Math.sin(t * 4.5) * 0.06;
    for (let i = 0; i < 8; i++) arr[i] = arr[i + 64] = 0.2 * swell * vib;
    for (let i = 8; i < 32; i++) arr[i] = arr[i + 64] = 0.24 * swell * vib;
    for (let i = 32; i < 56; i++) arr[i] = arr[i + 64] = 0.13 * swell * vib;
    return arr;
  };

  const orchRes = runFullPipelineSim(60, 15, orchestraCrescendo);
  assert.ok(orchRes.legato > 0.7, `expected orchestra legato > 0.7, got ${orchRes.legato}`);
  assert.ok((orchRes.families.lyrical ?? 0) > 0, `expected lyrical moves on orchestra crescendo, got ${JSON.stringify(orchRes.families)}`);
  for (const fam of Object.keys(orchRes.families)) {
    assert.ok(fam === 'chill' || fam === 'lyrical', `unexpected street family ${fam} during orchestra`);
  }
});

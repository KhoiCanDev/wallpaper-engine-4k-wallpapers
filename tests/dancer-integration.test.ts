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

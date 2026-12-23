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

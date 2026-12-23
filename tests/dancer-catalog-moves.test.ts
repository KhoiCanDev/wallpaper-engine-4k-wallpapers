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

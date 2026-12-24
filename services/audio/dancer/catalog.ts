import type { AudioVisualizerRuntime } from '../visualizer-types';
import type { MoveDef, SongPace, SongSection } from './types';

// 66-move catalog grouped into 10 choreography families
// travelSpeed > 0 roams horizontally; spinEvery > 0 triggers 360 spins on beat cadence
export const MOVES: readonly MoveDef[] = [
  // 0..7: Groove & Bounce
  { family: 'groove', v: 0, tier: 'slow', travelSpeed: 0, spinEvery: 0 }, // 0: Groove Bounce
  { family: 'groove', v: 1, tier: 'slow', travelSpeed: 0, spinEvery: 0 }, // 1: Deep Pocket Bounce
  { family: 'groove', v: 2, tier: 'fast', travelSpeed: 0, spinEvery: 0 }, // 2: Double-Time Bounce
  { family: 'groove', v: 3, tier: 'medium', travelSpeed: 0, spinEvery: 0 }, // 3: Cross-Body Chest Pump
  { family: 'groove', v: 4, tier: 'medium', travelSpeed: 0, spinEvery: 0 }, // 4: Open-Close Clap Groove
  { family: 'groove', v: 5, tier: 'slow', travelSpeed: 0, spinEvery: 0 }, // 5: Swag Lean Back
  { family: 'groove', v: 6, tier: 'medium', travelSpeed: 0, spinEvery: 0 }, // 6: Shoulder Pop & Nod
  { family: 'groove', v: 7, tier: 'medium', travelSpeed: 0, spinEvery: 0 }, // 7: Criss-Cross Arm Swing
  // 8..14: Disco, Funk & Retro
  { family: 'disco', v: 0, tier: 'medium', travelSpeed: 0, spinEvery: 0 }, // 8: Disco Point
  { family: 'disco', v: 1, tier: 'medium', travelSpeed: 0, spinEvery: 0 }, // 9: Saturday Night Double-Point
  { family: 'disco', v: 2, tier: 'medium', travelSpeed: 0, spinEvery: 0 }, // 10: Classic YMCA
  { family: 'disco', v: 3, tier: 'medium', travelSpeed: 0, spinEvery: 0 }, // 11: Hustle Reach & Pull
  { family: 'disco', v: 4, tier: 'medium', travelSpeed: 0, spinEvery: 0 }, // 12: Twist & Shout
  { family: 'disco', v: 5, tier: 'medium', travelSpeed: 0, spinEvery: 0 }, // 13: Funky Chicken
  { family: 'disco', v: 6, tier: 'slow', travelSpeed: 0, spinEvery: 0 }, // 14: Travolta Sway
  // 15..20: Traveling Stage Moves
  { family: 'travel', v: 0, tier: 'medium', travelSpeed: 0.068, spinEvery: 0 }, // 15: Stage Strut
  { family: 'travel', v: 1, tier: 'slow', travelSpeed: 0.052, spinEvery: 0 }, // 16: Classic Moonwalk
  { family: 'travel', v: 2, tier: 'slow', travelSpeed: 0.055, spinEvery: 0 }, // 17: Sidewalk Glide
  { family: 'travel', v: 3, tier: 'fast', travelSpeed: 0.072, spinEvery: 0 }, // 18: Happy Skip & Hop
  { family: 'travel', v: 4, tier: 'medium', travelSpeed: 0.058, spinEvery: 0 }, // 19: Swagger Walk
  { family: 'travel', v: 5, tier: 'fast', travelSpeed: 0.078, spinEvery: 0 }, // 20: Fast Reverse Moonwalk
  // 21..27: Popping, Locking & Robot
  { family: 'poplock', v: 0, tier: 'medium', travelSpeed: 0, spinEvery: 0 }, // 21: The Robot
  { family: 'poplock', v: 1, tier: 'slow', travelSpeed: 0, spinEvery: 0 }, // 22: Slow-Mo Matrix
  { family: 'poplock', v: 2, tier: 'slow', travelSpeed: 0, spinEvery: 0 }, // 23: Body Wave
  { family: 'poplock', v: 3, tier: 'slow', travelSpeed: 0, spinEvery: 0 }, // 24: Reverse Body Wave
  { family: 'poplock', v: 4, tier: 'slow', travelSpeed: 0, spinEvery: 0 }, // 25: Arm Wave Isolation
  { family: 'poplock', v: 5, tier: 'medium', travelSpeed: 0, spinEvery: 0 }, // 26: Wrist Twirl & Lock
  { family: 'poplock', v: 6, tier: 'medium', travelSpeed: 0, spinEvery: 0 }, // 27: Marionette Pop
  // 28..34: Hip Hop & Club Classics
  { family: 'hiphop', v: 0, tier: 'fast', travelSpeed: 0, spinEvery: 0 }, // 28: Running Man
  { family: 'hiphop', v: 1, tier: 'slow', travelSpeed: 0, spinEvery: 0 }, // 29: The Dougie
  { family: 'hiphop', v: 2, tier: 'fast', travelSpeed: 0, spinEvery: 0 }, // 30: Shoot Hop
  { family: 'hiphop', v: 3, tier: 'medium', travelSpeed: 0, spinEvery: 0 }, // 31: Dab & Drop
  { family: 'hiphop', v: 4, tier: 'medium', travelSpeed: 0, spinEvery: 0 }, // 32: Whip & Nae Nae
  { family: 'hiphop', v: 5, tier: 'medium', travelSpeed: 0, spinEvery: 0 }, // 33: Milly Rock
  { family: 'hiphop', v: 6, tier: 'fast', travelSpeed: 0, spinEvery: 0 }, // 34: Shuffle Step
  // 35..40: Breaking Toprock & Spins
  { family: 'toprock', v: 0, tier: 'medium', travelSpeed: 0, spinEvery: 0 }, // 35: Toprock Indian Step
  { family: 'toprock', v: 1, tier: 'medium', travelSpeed: 0, spinEvery: 0 }, // 36: Toprock Salsa Step
  { family: 'toprock', v: 2, tier: 'fast', travelSpeed: 0, spinEvery: 0 }, // 37: Toprock Kick & Pose
  { family: 'toprock', v: 3, tier: 'fast', travelSpeed: 0, spinEvery: 4 }, // 38: Spin & Hype Pump
  { family: 'toprock', v: 4, tier: 'fast', travelSpeed: 0, spinEvery: 2 }, // 39: Tornado 360 Spin
  { family: 'toprock', v: 5, tier: 'fast', travelSpeed: 0, spinEvery: 2 }, // 40: Corkscrew Drop Spin
  // 41..45: Breaking Floor & Freezes
  { family: 'floor', v: 0, tier: 'medium', travelSpeed: 0, spinEvery: 0 }, // 41: Floor Six-Step
  { family: 'floor', v: 1, tier: 'medium', travelSpeed: 0, spinEvery: 0 }, // 42: Reverse Six-Step
  { family: 'floor', v: 2, tier: 'fast', travelSpeed: 0, spinEvery: 0 }, // 43: Cossack Squat Kick
  { family: 'floor', v: 3, tier: 'fast', travelSpeed: 0, spinEvery: 0 }, // 44: Chair Freeze
  { family: 'floor', v: 4, tier: 'fast', travelSpeed: 0, spinEvery: 0 }, // 45: One-Hand Pike Freeze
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

export const MOVE_COUNT = MOVES.length;
const moveDeck = new Int32Array(MOVE_COUNT);
for (let i = 0; i < MOVE_COUNT; i++) moveDeck[i] = i;
let moveDeckPos = MOVE_COUNT;

export function shuffleMoveDeck(avoidMove: number): void {
  for (let i = MOVE_COUNT - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = moveDeck[i];
    moveDeck[i] = moveDeck[j];
    moveDeck[j] = tmp;
  }
  if (MOVE_COUNT > 1 && moveDeck[0] === avoidMove) {
    const swapIdx = 1 + Math.floor(Math.random() * (MOVE_COUNT - 1));
    const tmp = moveDeck[0];
    moveDeck[0] = moveDeck[swapIdx];
    moveDeck[swapIdx] = tmp;
  }
  moveDeckPos = 0;
}

export function getSongPace(
  beatPeriodSec: number,
  songAvgEnergy: number,
  beatCount: number,
  legato = 0,
  swellEnergy = songAvgEnergy,
  highOnsetAvg = 0
): SongPace {
  if (legato >= 0.55) {
    return swellEnergy >= 0.44 ? 'lyrical' : 'chill';
  }
  const bpm = 60 / Math.max(0.25, beatPeriodSec);
  if (beatCount >= 3 && bpm < 84 && highOnsetAvg < 0.038) {
    return 'slow';
  }
  const slowEnergyFloor = legato < 0.45 && beatCount >= 4 && bpm >= 112 ? 0.18 : 0.26;
  if (songAvgEnergy < slowEnergyFloor || (beatCount >= 3 && bpm < 94 && songAvgEnergy < 0.46)) {
    return 'slow';
  }
  if (songAvgEnergy >= 0.48 || (beatCount >= 3 && bpm >= 122 && songAvgEnergy >= 0.32)) {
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

/** Pick a 1- or 2-phrase vocal quota when synced lyrics are driving move changes. */
export function pickMovePhraseQuota(moveIdx: number): number {
  const def = MOVES[moveIdx] || MOVES[0];
  if (def.family === 'floor' || def.spinEvery > 0) {
    return Math.random() < 0.75 ? 1 : 2;
  }
  return Math.random() < 0.45 ? 1 : 2;
}

export function getSongSection(rt: AudioVisualizerRuntime): SongSection {
  if (!rt.trackPlaying || !rt.trackHasTimeline || !rt.trackDurSec || rt.trackDurSec <= 15) {
    return 'main';
  }
  const pos = rt.trackPosSec || 0;
  const dur = rt.trackDurSec;
  if (pos < 2.5) return 'intro_wave';
  if (pos < 5.5) return 'intro_warmup';
  if (pos >= dur - 2.5) return 'outro_bow';
  if (pos >= dur - 6.0) return 'outro_finale';
  return 'main';
}

shuffleMoveDeck(0);

import { clamp, writePose } from './pose';

export interface IdleMoveDef {
  readonly name: string;
  readonly durationSec: number;
}

export const IDLE_MOVES: readonly IdleMoveDef[] = [
  { name: 'Weight Shift & Hip Sway', durationSec: 4.4 },
  { name: 'Look Around', durationSec: 4.6 },
  { name: 'Overhead Stretch', durationSec: 4.2 },
  { name: 'Shoulder & Neck Roll', durationSec: 4.4 },
  { name: 'Foot Tap', durationSec: 4.6 },
  { name: 'Check Wristwatch', durationSec: 4.0 },
  { name: 'Loose Shake-Out', durationSec: 3.8 }
];

export const IDLE_MOVE_COUNT = IDLE_MOVES.length;

const idleDeck = new Int32Array(IDLE_MOVE_COUNT);
for (let i = 0; i < IDLE_MOVE_COUNT; i++) idleDeck[i] = i;
let idleDeckPos = IDLE_MOVE_COUNT;

/** Shuffle the idle move deck so idle animations cycle without immediate repeats. */
export function shuffleIdleDeck(avoidMove = -1): void {
  for (let i = IDLE_MOVE_COUNT - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = idleDeck[i];
    idleDeck[i] = idleDeck[j];
    idleDeck[j] = tmp;
  }
  if (IDLE_MOVE_COUNT > 1 && idleDeck[0] === avoidMove) {
    const swapIdx = 1 + Math.floor(Math.random() * (IDLE_MOVE_COUNT - 1));
    const tmp = idleDeck[0];
    idleDeck[0] = idleDeck[swapIdx];
    idleDeck[swapIdx] = tmp;
  }
  idleDeckPos = 0;
}

/** Draw the next idle move index from the shuffled deck. */
export function drawNextIdleMove(currentIdleMove: number): number {
  if (idleDeckPos >= IDLE_MOVE_COUNT) {
    shuffleIdleDeck(currentIdleMove);
  }
  const next = idleDeck[idleDeckPos++];
  if (next === currentIdleMove && IDLE_MOVE_COUNT > 1) {
    return drawNextIdleMove(currentIdleMove);
  }
  return next;
}

export function getIdleMoveDuration(idx: number): number {
  return (IDLE_MOVES[idx] || IDLE_MOVES[0]).durationSec;
}

/** Sample a randomized duration (0.82x..1.25x of base) so idle animations vary naturally in tempo. */
export function pickIdleMoveDuration(idx: number): number {
  const base = getIdleMoveDuration(idx);
  const scale = 0.82 + Math.random() * 0.43;
  return Math.round(base * scale * 100) / 100;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

function envelope(t: number, rampIn = 0.22, rampOut = 0.22): number {
  return smoothstep(0, rampIn, t) * (1 - smoothstep(1 - rampOut, 1, t));
}

/** Compute the target pose for an idle move at elapsedSec, easing smoothly from and back to neutral. */
export function applyIdleMove(
  target: Float64Array,
  idx: number,
  elapsedSec: number,
  dir: number,
  durationSec = 0
): void {
  const dur = durationSec > 0 ? durationSec : getIdleMoveDuration(idx);
  const t = clamp(elapsedSec / dur, 0, 1);
  const env = envelope(t);
  const breath = Math.sin(t * Math.PI * 2);

  // Neutral baseline
  let hipX = 0;
  let hipY = 0;
  let torsoTilt = 0;
  let torsoPitch = 0;
  let yaw = 0;
  let headBob = 0;
  let headTilt = 0;
  let lHandX = -0.17;
  let lHandY = 0.27;
  let lHandZ = 0.03;
  let rHandX = 0.17;
  let rHandY = 0.27;
  let rHandZ = 0.03;
  let lFootX = -0.09;
  let lFootY = 0;
  let lFootZ = 0.01;
  let rFootX = 0.09;
  let rFootY = 0;
  let rFootZ = -0.01;

  if (idx === 0) {
    // Weight Shift & Hip Sway: shift weight onto one hip with relaxed counter-tilt
    const sway = Math.sin(t * Math.PI) * env * dir;
    hipX = sway * 0.055;
    hipY = -Math.abs(sway) * 0.018;
    torsoTilt = -sway * 0.075;
    yaw = sway * 0.14;
    headTilt = sway * 0.09;
    lHandX = -0.17 + sway * 0.03;
    rHandX = 0.17 + sway * 0.03;
    lHandY = 0.27 - Math.max(0, sway) * 0.03;
    rHandY = 0.27 - Math.max(0, -sway) * 0.03;
    if (dir > 0) {
      rFootX = 0.09 + 0.025 * env;
      rFootZ = -0.01 + 0.05 * env;
    } else {
      lFootX = -0.09 - 0.025 * env;
      lFootZ = 0.01 + 0.03 * env;
    }
  } else if (idx === 1) {
    // Look Around: turn upper body and head left then right
    const scan = Math.sin(t * Math.PI * 2) * env * dir;
    yaw = scan * 0.52;
    headTilt = scan * 0.11;
    torsoTilt = scan * 0.035;
    hipY = -Math.abs(breath) * 0.008 * env;
    lHandZ = 0.03 - scan * 0.03;
    rHandZ = 0.03 + scan * 0.03;
  } else if (idx === 2) {
    // Overhead Stretch: reach both arms up overhead and arch slightly back
    const reach = envelope(t, 0.28, 0.28);
    hipY = 0.008 * reach;
    torsoPitch = -0.11 * reach;
    headBob = -0.012 * reach;
    lHandX = -0.17 + 0.04 * reach;
    rHandX = 0.17 - 0.04 * reach;
    lHandY = 0.27 - 0.58 * reach;
    rHandY = 0.27 - 0.58 * reach;
    lHandZ = 0.03 + 0.02 * reach;
    rHandZ = 0.03 + 0.02 * reach;
    lFootX = -0.1 * reach - 0.09 * (1 - reach);
    rFootX = 0.1 * reach + 0.09 * (1 - reach);
  } else if (idx === 3) {
    // Shoulder & Neck Roll: alternating loose shoulder lift + smooth neck circle
    const rollL = Math.sin(t * Math.PI * 4) * env;
    const rollR = Math.sin(t * Math.PI * 4 - Math.PI) * env;
    const neckPhase = t * Math.PI * 2 * dir;
    hipY = -0.008 * env;
    torsoTilt = (rollL - rollR) * 0.025;
    headTilt = Math.sin(neckPhase) * 0.16 * env;
    headBob = (0.5 - 0.5 * Math.cos(neckPhase)) * 0.018 * env;
    yaw = Math.sin(neckPhase) * 0.12 * env;
    lHandX = -0.17 - 0.015 * env;
    rHandX = 0.17 + 0.015 * env;
    lHandY = 0.27 - (0.5 + 0.5 * rollL) * 0.06 * env;
    rHandY = 0.27 - (0.5 + 0.5 * rollR) * 0.06 * env;
    lHandZ = 0.03 + Math.cos(t * Math.PI * 4) * 0.025 * env;
    rHandZ = 0.03 - Math.cos(t * Math.PI * 4) * 0.025 * env;
  } else if (idx === 4) {
    // Foot Tap: hands on hips while tapping one foot rhythmically
    const hold = envelope(t, 0.2, 0.2);
    const tapWave = Math.max(0, Math.sin(t * Math.PI * 8)) * hold;
    hipX = -0.03 * dir * hold;
    hipY = -0.012 * hold;
    torsoTilt = 0.04 * dir * hold;
    headBob = tapWave * 0.012;
    headTilt = -0.05 * dir * hold;
    lHandX = -0.17 + 0.06 * hold;
    rHandX = 0.17 - 0.06 * hold;
    lHandY = 0.27 - 0.05 * hold;
    rHandY = 0.27 - 0.05 * hold;
    lHandZ = 0.03 + 0.01 * hold;
    rHandZ = 0.03 + 0.01 * hold;
    if (dir > 0) {
      rFootX = 0.09 + 0.02 * hold;
      rFootY = tapWave * 0.036;
      rFootZ = -0.01 + 0.06 * hold;
    } else {
      lFootX = -0.09 - 0.02 * hold;
      lFootY = tapWave * 0.036;
      lFootZ = 0.01 + 0.04 * hold;
    }
  } else if (idx === 5) {
    // Check Wristwatch: lift left wrist in front of chest and glance down at it
    const watch = envelope(t, 0.26, 0.24);
    yaw = -0.22 * watch;
    torsoPitch = 0.08 * watch;
    headBob = 0.022 * watch;
    headTilt = -0.15 * watch;
    lHandX = -0.17 + 0.15 * watch;
    lHandY = 0.27 - 0.18 * watch;
    lHandZ = 0.03 + 0.18 * watch;
    rHandY = 0.27 + 0.01 * watch;
  } else {
    // Loose Shake-Out: two gentle knee bounces with relaxed arm shake
    const bounceWave = Math.abs(Math.sin(t * Math.PI * 4)) * env;
    const shake = Math.sin(t * Math.PI * 10) * env;
    hipY = -bounceWave * 0.034;
    torsoPitch = 0.04 * env;
    headBob = bounceWave * 0.016;
    lHandX = -0.17 - 0.05 * env + shake * 0.035;
    rHandX = 0.17 + 0.05 * env - shake * 0.035;
    lHandY = 0.27 - 0.05 * env - bounceWave * 0.02;
    rHandY = 0.27 - 0.05 * env - bounceWave * 0.02;
    lHandZ = 0.03 + 0.05 * env + shake * 0.03;
    rHandZ = 0.03 + 0.05 * env - shake * 0.03;
  }

  writePose(
    target,
    hipX, hipY, torsoTilt, torsoPitch, yaw, headBob, headTilt,
    lHandX, lHandY, lHandZ, rHandX, rHandY, rHandZ,
    lFootX, lFootY, lFootZ, rFootX, rFootY, rFootZ
  );
}

shuffleIdleDeck();

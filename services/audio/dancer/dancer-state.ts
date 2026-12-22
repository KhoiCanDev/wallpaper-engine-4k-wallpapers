import type { AudioVisualizerRuntime } from '../visualizer-types';
import { MOVES, drawNextMove, getSongPace, getSongSection, shuffleMoveDeck } from './catalog';
import { POSE_FIELDS, poseCurrent, posePrevBuf, poseTargetBuf, wrapAngle } from './pose';
import { solveBlendedTargetPose } from './pose-solver';
import type { SongSection } from './types';

const TRANSITION_DURATION_SEC = 0.45;

const st = {
  groovePhase: 0, energy: 0, songAvgEnergy: 0.25, prevBass: 0, bassAvg: 0,
  beatPulse: 0, beatCooldown: 0, beatCount: 0, moveIndex: 0, idleActive: false,
  songClockSec: 0, lastBeatTimeSec: -1, beatPeriodSec: 0.5, prevCandidateIbi: 0,
  stageX: 0.5, stageZ: 0, stageDir: 1, stageVel: 0, spinAngle: 0, spinRemaining: 0,
  currentSection: 'main' as SongSection, prevSection: 'main' as SongSection,
  prevMoveIndex: 0, transitionElapsed: TRANSITION_DURATION_SEC,
  sectionClockSec: 0, lastSeenTrackKey: '', outroSpinTriggered: false
};

export const getStageX = (): number => st.stageX;
export const getStageZ = (): number => st.stageZ;
export const getEnergy = (): number => st.energy;
export const getBeatPulse = (): number => st.beatPulse;

function avgBand(levels: number[], start: number, end: number): number {
  let sum = 0;
  for (let i = start; i < end; i++) sum += levels[i];
  return sum / (end - start);
}

function updateBeatPredictor(beatTimeSec: number): void {
  if (st.lastBeatTimeSec < 0) {
    st.lastBeatTimeSec = beatTimeSec;
    return;
  }
  let ibi = beatTimeSec - st.lastBeatTimeSec;
  st.lastBeatTimeSec = beatTimeSec;
  if (ibi < 0.22 || ibi > 1.5) {
    st.prevCandidateIbi = 0;
    return;
  }
  while (ibi < 0.333) ibi *= 2;
  while (ibi > 0.857) ibi *= 0.5;

  if (Math.abs(ibi - st.beatPeriodSec) / st.beatPeriodSec < 0.16) {
    st.beatPeriodSec += (ibi - st.beatPeriodSec) * 0.38;
    st.prevCandidateIbi = ibi;
  } else if (st.prevCandidateIbi > 0 && Math.abs(ibi - st.prevCandidateIbi) < 0.09) {
    st.beatPeriodSec = (ibi + st.prevCandidateIbi) * 0.5;
    st.prevCandidateIbi = ibi;
  } else {
    st.prevCandidateIbi = ibi;
  }

  const nearestBeat = Math.round(st.groovePhase / Math.PI) * Math.PI;
  st.groovePhase += (nearestBeat - st.groovePhase) * 0.45;
}

export function updateDancer(rt: AudioVisualizerRuntime): boolean {
  const { monoLevels, bassLevel, elapsed, receiving } = rt;
  const prevSectionSnapshot = st.currentSection;
  const prevMoveSnapshot = st.moveIndex;

  const incomingTrackKey = typeof rt.trackKey === 'string' ? rt.trackKey : '';
  if (incomingTrackKey !== st.lastSeenTrackKey) {
    st.lastSeenTrackKey = incomingTrackKey;
    st.moveIndex = 0;
    shuffleMoveDeck(0);
    st.songAvgEnergy = 0.25;
    st.beatCount = 0;
    st.outroSpinTriggered = false;
    st.sectionClockSec = 0;
  }

  const nextSection = getSongSection(rt);
  if (nextSection !== st.currentSection) {
    st.currentSection = nextSection;
    st.sectionClockSec = 0;
    if (st.currentSection === 'outro_finale' && !st.outroSpinTriggered) {
      st.outroSpinTriggered = true;
      st.spinRemaining = Math.PI * 2;
    }
  } else {
    st.sectionClockSec += elapsed;
  }

  const midEnergy = avgBand(monoLevels, 8, 28);
  const highEnergy = avgBand(monoLevels, 28, 56);
  const targetEnergy = receiving ? Math.min(1, bassLevel * 0.72 + midEnergy * 0.28) : 0;
  st.energy += (targetEnergy - st.energy) * (1 - Math.exp(-(targetEnergy > st.energy ? 36 : 9) * elapsed));
  st.bassAvg += ((receiving ? bassLevel : 0) - st.bassAvg) * (1 - Math.exp(-3.5 * elapsed));
  if (receiving) {
    st.songAvgEnergy += (targetEnergy - st.songAvgEnergy) * (1 - Math.exp(-0.8 * elapsed));
    st.songClockSec += elapsed;
  } else if (st.energy < 0.01) {
    st.lastBeatTimeSec = -1;
    st.prevCandidateIbi = 0;
  }

  if (st.beatCooldown > 0) st.beatCooldown = Math.max(0, st.beatCooldown - elapsed);

  const bassRise = bassLevel - st.prevBass;
  st.prevBass = bassLevel;
  if (receiving && st.beatCooldown <= 0 && bassLevel > 0.16 && (bassLevel - st.bassAvg > 0.08 || bassRise > 0.09)) {
    st.beatPulse = 1;
    st.beatCooldown = 0.22;
    st.beatCount++;
    updateBeatPredictor(st.songClockSec);
    if (st.currentSection === 'main') {
      const activeMoveDef = MOVES[st.moveIndex] || MOVES[0];
      if (activeMoveDef.spinEvery > 0 && st.beatCount % activeMoveDef.spinEvery === 0 && st.spinRemaining <= 0.05) {
        st.spinRemaining = Math.PI * 2;
      }
      if (st.beatCount % 8 === 0) {
        st.moveIndex = drawNextMove(getSongPace(st.beatPeriodSec, st.songAvgEnergy, st.beatCount), st.moveIndex);
      }
    }
  } else {
    st.beatPulse *= Math.exp(-7 * elapsed);
  }

  if (st.spinRemaining > 0.001) {
    const spinStep = Math.min(st.spinRemaining, elapsed * 10.5);
    st.spinAngle += spinStep;
    st.spinRemaining -= spinStep;
    if (st.spinRemaining <= 0.001) {
      st.spinRemaining = 0;
      st.spinAngle %= Math.PI * 2;
    }
  }

  if (st.energy > 0.005 || st.currentSection === 'intro_warmup' || st.currentSection === 'outro_finale') {
    st.groovePhase += elapsed * (Math.PI / st.beatPeriodSec);
    if (st.groovePhase > Math.PI * 100) st.groovePhase -= Math.PI * 100;
    st.idleActive = false;
  }

  if (st.currentSection !== prevSectionSnapshot || st.moveIndex !== prevMoveSnapshot) {
    st.prevSection = prevSectionSnapshot;
    st.prevMoveIndex = prevMoveSnapshot;
    st.transitionElapsed = 0;
  }

  let alpha = 1;
  if (st.transitionElapsed < TRANSITION_DURATION_SEC) {
    st.transitionElapsed = Math.min(TRANSITION_DURATION_SEC, st.transitionElapsed + elapsed);
    const rawT = st.transitionElapsed / TRANSITION_DURATION_SEC;
    alpha = rawT * rawT * (3 - 2 * rawT);
  }
  const pace = getSongPace(st.beatPeriodSec, st.songAvgEnergy, st.beatCount);
  solveBlendedTargetPose(
    st.energy, midEnergy, highEnergy, st.prevSection, st.prevMoveIndex, st.currentSection, st.moveIndex,
    st.groovePhase, st.beatPulse, st.spinAngle, st.sectionClockSec, st.stageDir, pace, alpha
  );

  const activeDef = MOVES[st.moveIndex] || MOVES[0];
  const isTravelingMove = st.currentSection === 'main' && activeDef.travelSpeed > 0;
  const targetStageVel = st.energy > 0.015 && isTravelingMove ? st.stageDir * activeDef.travelSpeed * (0.5 + st.energy * 0.8) : 0;
  st.stageVel += (targetStageVel - st.stageVel) * (1 - Math.exp(-(isTravelingMove ? 5 : 10) * elapsed));
  st.stageX += st.stageVel * elapsed;
  if (st.stageX >= 0.82) { st.stageX = 0.82; st.stageDir = -1; }
  else if (st.stageX <= 0.18) { st.stageX = 0.18; st.stageDir = 1; }

  const targetStageZ = st.energy > 0.01 && isTravelingMove ? Math.sin(st.groovePhase * 0.25) * 0.1 : 0;
  st.stageZ += (targetStageZ - st.stageZ) * (1 - Math.exp(-3 * elapsed));

  const poseBlend = 1 - Math.exp(-(st.currentSection === 'outro_bow' ? 10 : 26) * elapsed);
  let maxDelta = Math.abs(st.stageVel) * elapsed + Math.abs(targetStageZ - st.stageZ) * 0.1 + (TRANSITION_DURATION_SEC - st.transitionElapsed);
  for (let i = 0; i < POSE_FIELDS; i++) {
    const diff = i === 4 ? wrapAngle(poseTargetBuf[4] - poseCurrent[4]) : poseTargetBuf[i] - poseCurrent[i];
    if (Math.abs(diff) > maxDelta) maxDelta = Math.abs(diff);
    poseCurrent[i] += diff * poseBlend;
  }

  const isAnimatedSection = st.currentSection === 'intro_wave' || st.currentSection === 'intro_warmup' || st.currentSection === 'outro_finale';
  if (!isAnimatedSection && !receiving && st.energy < 0.004 && st.beatPulse < 0.004 && st.spinRemaining === 0 && st.transitionElapsed >= TRANSITION_DURATION_SEC && maxDelta < 0.0015) {
    for (let i = 0; i < POSE_FIELDS; i++) poseCurrent[i] = poseTargetBuf[i];
    st.energy = 0;
    st.beatPulse = 0;
    if (st.idleActive) return false;
    st.idleActive = true;
    return true;
  }

  st.idleActive = false;
  return true;
}

export function resetDancer(): void {
  poseCurrent.fill(0); poseTargetBuf.fill(0); posePrevBuf.fill(0);
  st.groovePhase = 0; st.energy = 0; st.songAvgEnergy = 0.25; st.prevBass = 0; st.bassAvg = 0;
  st.beatPulse = 0; st.beatCooldown = 0; st.beatCount = 0; st.moveIndex = 0;
  shuffleMoveDeck(0);
  st.idleActive = false;
  st.stageX = 0.5; st.stageZ = 0; st.stageDir = 1; st.stageVel = 0; st.spinAngle = 0; st.spinRemaining = 0;
  st.currentSection = 'main'; st.prevSection = 'main'; st.prevMoveIndex = 0;
  st.transitionElapsed = TRANSITION_DURATION_SEC; st.sectionClockSec = 0;
  st.lastSeenTrackKey = ''; st.outroSpinTriggered = false;
  st.songClockSec = 0; st.lastBeatTimeSec = -1; st.beatPeriodSec = 0.5; st.prevCandidateIbi = 0;
}

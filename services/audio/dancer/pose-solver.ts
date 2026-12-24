import { MOVES } from './catalog';
import { getLegatoCurve } from './musicality';
import { applyChillMove } from './moves-chill';
import { applyDiscoMove } from './moves-disco';
import { applyFloorBreakMove } from './moves-floorbreak';
import { applyGrooveMove } from './moves-groove';
import { applyHipHopMove } from './moves-hiphop';
import { applyIdleMove } from './moves-idle';
import { applyLyricalMove } from './moves-lyrical';
import { applyPartyMove } from './moves-party';
import { applyPopLockMove } from './moves-poplock';
import { applyToprockSpinMove } from './moves-toprock';
import { applyTravelMove } from './moves-travel';
import { POSE_FIELDS, posePrevBuf, poseTargetBuf, wrapAngle, writePose } from './pose';
import type { SongPace, SongSection } from './types';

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

  if (section === 'outro_bow') {
    writePose(
      target,
      0, -0.02, 0.02, 0.42, 0, 0.03, 0.08,
      0.05, 0.11, 0.18, 0.29, 0.19, -0.04,
      -0.08, 0, 0.02, 0.08, 0, -0.05
    );
    return;
  }

  if (activeEnergy < 0.005) {
    if (idleMoveIdx >= 0) {
      applyIdleMove(target, idleMoveIdx, idleMoveElapsedSec, idleDir, idleMoveDurationSec);
    } else {
      writePose(
        target,
        0, 0, 0, 0, 0, 0, 0,
        -0.17, 0.27, 0.03, 0.17, 0.27, 0.03,
        -0.09, 0, 0.01, 0.09, 0, -0.01
      );
    }
    return;
  }

  const c2 = Math.cos(groovePhase * 2);
  const lc = getLegatoCurve(legato);
  const legatoBounceScale = 1 - lc * 0.82;
  const legatoHopScale = 1 - lc * 0.95;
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
    applyGrooveMove(target, moveDef.v, groovePhase, beatPulse, activeEnergy, midEnergy, bounce, hop, armAmp);
  } else if (moveDef.family === 'disco') {
    applyDiscoMove(target, moveDef.v, groovePhase, beatPulse, midEnergy, highEnergy, bounce, hop, armAmp);
  } else if (moveDef.family === 'travel') {
    applyTravelMove(target, moveDef.v, groovePhase, stageDir, activeEnergy, bounce, hop);
  } else if (moveDef.family === 'poplock') {
    applyPopLockMove(target, moveDef.v, groovePhase, beatPulse, midEnergy, bounce, hop, armAmp);
  } else if (moveDef.family === 'hiphop') {
    applyHipHopMove(target, moveDef.v, groovePhase, beatPulse, stageDir, activeEnergy, midEnergy, bounce, hop, armAmp);
  } else if (moveDef.family === 'toprock') {
    applyToprockSpinMove(target, moveDef.v, groovePhase, spinAngle, stageDir, midEnergy, bounce, hop, armAmp);
  } else if (moveDef.family === 'floor') {
    applyFloorBreakMove(target, moveDef.v, groovePhase, beatPulse);
  } else {
    applyPartyMove(target, moveDef.v, groovePhase, beatPulse, activeEnergy, midEnergy, highEnergy, bounce, hop, armAmp);
  }
}

export function solveBlendedTargetPose(
  activeEnergy: number,
  midEnergy: number,
  highEnergy: number,
  prevSection: SongSection,
  prevMoveIdx: number,
  currentSection: SongSection,
  moveIdx: number,
  groovePhase: number,
  beatPulse: number,
  spinAngle: number,
  sectionClockSec: number,
  stageDir: number,
  pace: SongPace,
  alpha: number,
  idleMoveIdx = -1,
  idleMoveElapsedSec = 0,
  idleDir = 1,
  idleMoveDurationSec = 0,
  legato = 0,
  swellEnergy = activeEnergy
): void {
  if (alpha < 1) {
    computeTargetPose(posePrevBuf, activeEnergy, midEnergy, highEnergy, prevSection, prevMoveIdx, groovePhase, beatPulse, spinAngle, sectionClockSec, stageDir, pace, idleMoveIdx, idleMoveElapsedSec, idleDir, idleMoveDurationSec, legato, swellEnergy);
    computeTargetPose(poseTargetBuf, activeEnergy, midEnergy, highEnergy, currentSection, moveIdx, groovePhase, beatPulse, spinAngle, sectionClockSec, stageDir, pace, idleMoveIdx, idleMoveElapsedSec, idleDir, idleMoveDurationSec, legato, swellEnergy);
    for (let i = 0; i < POSE_FIELDS; i++) {
      poseTargetBuf[i] =
        i === 4
          ? posePrevBuf[4] + wrapAngle(poseTargetBuf[4] - posePrevBuf[4]) * alpha
          : posePrevBuf[i] + (poseTargetBuf[i] - posePrevBuf[i]) * alpha;
    }
    return;
  }
  computeTargetPose(poseTargetBuf, activeEnergy, midEnergy, highEnergy, currentSection, moveIdx, groovePhase, beatPulse, spinAngle, sectionClockSec, stageDir, pace, idleMoveIdx, idleMoveElapsedSec, idleDir, idleMoveDurationSec, legato, swellEnergy);
}

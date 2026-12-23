import type { AudioVisualizerRuntime } from '../visualizer-types';
import {
  MOVES,
  drawNextMove,
  getSongPace,
  getSongSection,
  isMoveAllowedForPace,
  pickMoveBeatQuota,
  pickMovePhraseQuota,
  shuffleMoveDeck
} from './catalog';
import {
  createMusicalityState,
  isCrispBeatOnset,
  registerMusicalityBeat,
  resetMusicalityState,
  seedMusicalityFromProfile,
  shouldFoldSlowBeat,
  updateMusicalityFrame
} from './musicality';
import { drawNextIdleMove, getIdleMoveDuration, pickIdleMoveDuration, shuffleIdleDeck } from './moves-idle';
import { POSE_FIELDS, poseCurrent, posePrevBuf, poseTargetBuf, wrapAngle } from './pose';
import { solveBlendedTargetPose } from './pose-solver';
import {
  beginTrackProfile,
  flushTrackRecording,
  recordTrackBeat,
  recordTrackEnergyFrame,
  resetProfileRecorder,
  sampleProfileLookahead,
  type SongProfile
} from './song-profile';
import type { SongPace, SongSection } from './types';

const BASE_TRANSITION_SEC = 0.45;
const IDLE_REST_MIN_MS = 8000;
const IDLE_REST_SPAN_MS = 7000;
const MIN_PHRASE_HOLD_SEC = 2.0;
const MAX_VOCAL_HOLD_SEC = 9.0;

const mus = createMusicalityState();

const st = {
  groovePhase: 0, energy: 0, songAvgEnergy: 0.25, prevBass: 0, bassAvg: 0,
  beatPulse: 0, beatCooldown: 0, beatCount: 0, beatsUntilSwitch: 8,
  phrasesUntilSwitch: 1, lastPhraseIndex: -1, lastPhraseWasGap: true, moveHoldSec: 0,
  timeUntilSwitchSec: 9.0, activeMovePace: 'chill' as SongPace, lyricalTurnUsed: false,
  moveIndex: 50, idleActive: false,
  idleMoveActive: false, idleMoveIndex: -1, idleMoveElapsed: 0, idleMoveDuration: 0, idleDir: 1, idleWakeAtMs: 0,
  songClockSec: 0, lastBeatTimeSec: -1, beatPeriodSec: 0.5, prevCandidateIbi: 0,
  stageX: 0.5, stageZ: 0, stageDir: 1, stageVel: 0, spinAngle: 0, spinRemaining: 0,
  currentSection: 'main' as SongSection, prevSection: 'main' as SongSection,
  prevMoveIndex: 50, transitionProgress: 1,
  sectionClockSec: 0, lastSeenTrackKey: '', outroSpinTriggered: false,
  profileLoadedKey: '', activeProfile: null as SongProfile | null,
  profileBpmLocked: false, dropArmed: false, dropArmedSec: 0, lastTrackPosSec: 0
};

function randomIdleRestMs(): number {
  return IDLE_REST_MIN_MS + Math.random() * IDLE_REST_SPAN_MS;
}

function randomTimePhraseSec(): number {
  return 7.5 + Math.random() * 4.0;
}

function startIdleMove(): void {
  st.idleActive = false;
  st.idleMoveActive = true;
  st.idleMoveIndex = drawNextIdleMove(st.idleMoveIndex);
  st.idleMoveDuration = pickIdleMoveDuration(st.idleMoveIndex);
  st.idleMoveElapsed = 0;
  st.idleDir = Math.random() < 0.5 ? 1 : -1;
}

function stopIdleMove(): void {
  st.idleMoveActive = false;
  st.idleMoveElapsed = 0;
  st.idleMoveDuration = 0;
}

function switchToNextDanceMove(pace: SongPace): void {
  st.moveIndex = drawNextMove(pace, st.moveIndex, mus.legato);
  st.activeMovePace = pace;
  st.beatsUntilSwitch = pickMoveBeatQuota(st.moveIndex, pace);
  st.phrasesUntilSwitch = pickMovePhraseQuota(st.moveIndex);
  st.timeUntilSwitchSec = randomTimePhraseSec();
  st.lyricalTurnUsed = false;
  st.moveHoldSec = 0;
}

export const getStageX = (): number => st.stageX;
export const getStageZ = (): number => st.stageZ;
export const getEnergy = (): number => st.energy;
export const getBeatPulse = (): number => st.beatPulse;
export const getActiveMoveIndex = (): number => st.moveIndex;
export const getLegato = (): number => mus.legato;
export const getSwellEnergy = (): number => mus.swellEnergy;

function avgBand(levels: number[], start: number, end: number): number {
  let sum = 0;
  for (let i = start; i < end; i++) sum += levels[i];
  return sum / (end - start);
}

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

export function updateDancer(rt: AudioVisualizerRuntime): boolean {
  const { monoLevels, bassLevel, elapsed, receiving } = rt;
  const prevSectionSnapshot = st.currentSection;
  const prevMoveSnapshot = st.moveIndex;

  const incomingTrackKey = typeof rt.trackKey === 'string' ? rt.trackKey : '';
  const trackRestarted =
    Boolean(incomingTrackKey) &&
    incomingTrackKey === st.lastSeenTrackKey &&
    rt.trackHasTimeline &&
    rt.trackPosSec < st.lastTrackPosSec - 5;

  if (incomingTrackKey !== st.lastSeenTrackKey || trackRestarted) {
    flushTrackRecording();
    st.lastSeenTrackKey = incomingTrackKey;
    st.profileLoadedKey = '';
    st.activeProfile = null;
    st.profileBpmLocked = false;
    st.dropArmed = false;
    st.dropArmedSec = 0;
    resetMusicalityState(mus);
    st.moveIndex = 50;
    st.activeMovePace = 'chill';
    shuffleMoveDeck(50);
    st.songAvgEnergy = 0.25;
    st.beatCount = 0;
    st.beatsUntilSwitch = pickMoveBeatQuota(50, 'chill');
    st.phrasesUntilSwitch = pickMovePhraseQuota(50);
    st.timeUntilSwitchSec = randomTimePhraseSec();
    st.lyricalTurnUsed = false;
    st.lastPhraseIndex = -1;
    st.lastPhraseWasGap = true;
    st.moveHoldSec = 0;
    st.outroSpinTriggered = false;
    st.sectionClockSec = 0;
  }

  if (incomingTrackKey && rt.trackHasTimeline && rt.trackDurSec > 15) {
    if (st.profileLoadedKey !== incomingTrackKey) {
      st.profileLoadedKey = incomingTrackKey;
      st.activeProfile = beginTrackProfile(incomingTrackKey, rt.trackDurSec);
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
    }
    st.lastTrackPosSec = rt.trackPosSec;
  } else if (!rt.trackPlaying) {
    flushTrackRecording();
    st.lastTrackPosSec = 0;
  }

  const nextSection = getSongSection(rt);
  if (nextSection !== st.currentSection) {
    st.currentSection = nextSection;
    st.sectionClockSec = 0;
    if (st.currentSection === 'outro_finale' && !st.outroSpinTriggered && mus.legato < 0.5) {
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
  if (receiving) {
    st.songAvgEnergy += (targetEnergy - st.songAvgEnergy) * (1 - Math.exp(-0.8 * elapsed));
    st.songClockSec += elapsed;
    if (rt.trackPlaying && rt.trackHasTimeline && rt.trackDurSec > 15 && incomingTrackKey) {
      const recordedEnergy = mus.legato >= 0.5 ? mus.swellEnergy : targetEnergy;
      recordTrackEnergyFrame(rt.trackPosSec, recordedEnergy, elapsed, mus.percussiveness);
    }
  } else if (st.energy < 0.01) {
    st.lastBeatTimeSec = -1;
    st.prevCandidateIbi = 0;
  }

  const lookahead =
    rt.trackPlaying && rt.trackHasTimeline && st.activeProfile
      ? sampleProfileLookahead(st.activeProfile, rt.trackPosSec)
      : null;
  const lookaheadValid = Boolean(lookahead && lookahead.valid);
  if (st.dropArmed) st.dropArmedSec += elapsed;
  if (!lookaheadValid || mus.legato >= 0.5 || st.dropArmedSec > 2.5) {
    st.dropArmed = false;
    st.dropArmedSec = 0;
  } else if (
    !st.dropArmed &&
    lookahead &&
    lookahead.dropDelta > 0.18 &&
    lookahead.lookaheadEnergy >= 0.32
  ) {
    st.dropArmed = true;
    st.dropArmedSec = 0;
  }
  const predictedEnergy =
    lookaheadValid && lookahead
      ? st.songAvgEnergy * 0.35 + lookahead.lookaheadEnergy * 0.45 + lookahead.currentEnergy * 0.2
      : st.songAvgEnergy;
  const predictedSwell =
    mus.legato >= 0.5 && lookaheadValid && lookahead
      ? mus.swellEnergy * 0.4 + lookahead.lookaheadEnergy * 0.4 + lookahead.currentEnergy * 0.2
      : mus.swellEnergy;

  if (receiving || st.energy >= 0.005) {
    st.moveHoldSec += elapsed;
  }

  const paceBeatsNow = st.profileBpmLocked ? Math.max(st.beatCount, 3) : st.beatCount;
  const currentPace = getSongPace(mus.effectivePeriodSec, predictedEnergy, paceBeatsNow, mus.legato, predictedSwell);

  // Sync move switches to 1-2 vocal phrases when synced lyrics are active
  const usePhraseSync = Boolean(rt.hasSyncedPhrases && rt.trackPlaying && rt.trackHasTimeline);
  if (usePhraseSync && st.currentSection === 'main') {
    const curPhraseIdx = typeof rt.lyricPhraseIndex === 'number' ? rt.lyricPhraseIndex : -1;
    const isGap = Boolean(rt.lyricInstrumentalGap);
    if (curPhraseIdx !== st.lastPhraseIndex) {
      const prevPhraseIdx = st.lastPhraseIndex;
      const wasGap = st.lastPhraseWasGap;
      st.lastPhraseIndex = curPhraseIdx;
      st.lastPhraseWasGap = isGap;

      if (!isGap && (prevPhraseIdx < 0 || wasGap)) {
        // Vocal entry after intro or instrumental break
        if (st.moveHoldSec >= MIN_PHRASE_HOLD_SEC && (receiving || st.energy >= 0.01)) {
          switchToNextDanceMove(currentPace);
        } else {
          st.phrasesUntilSwitch = pickMovePhraseQuota(st.moveIndex);
        }
      } else if (!isGap && prevPhraseIdx >= 0 && !wasGap) {
        // Artist finished one vocal phrase and started the next
        st.phrasesUntilSwitch--;
        if (st.phrasesUntilSwitch <= 0) {
          if (st.moveHoldSec >= MIN_PHRASE_HOLD_SEC && !st.dropArmed && (receiving || st.energy >= 0.01)) {
            switchToNextDanceMove(currentPace);
          } else {
            st.phrasesUntilSwitch = 1;
          }
        }
      } else if (isGap && prevPhraseIdx >= 0 && !wasGap) {
        // Artist finished a vocal line into an instrumental break
        st.phrasesUntilSwitch--;
        if (st.phrasesUntilSwitch <= 0 && st.moveHoldSec >= MIN_PHRASE_HOLD_SEC && (receiving || st.energy >= 0.01)) {
          switchToNextDanceMove(currentPace);
        }
      }
    }
  } else if (!usePhraseSync) {
    st.lastPhraseIndex = -1;
    st.lastPhraseWasGap = true;
  }

  if (st.beatCooldown > 0) st.beatCooldown = Math.max(0, st.beatCooldown - elapsed);

  if (receiving && st.beatCooldown <= 0 && isCrispBeatOnset(bassLevel, st.bassAvg, bassRise, elapsed)) {
    st.beatPulse = 1;
    st.beatCooldown = 0.22;
    st.beatCount++;
    const matched = updateBeatPredictor(st.songClockSec);
    registerMusicalityBeat(mus, matched);
    if (rt.trackPlaying && rt.trackHasTimeline && rt.trackDurSec > 15 && incomingTrackKey) {
      recordTrackBeat(rt.trackPosSec);
    }
    if (st.currentSection === 'main') {
      if (st.beatsUntilSwitch > 0) st.beatsUntilSwitch--;
      const activeMoveDef = MOVES[st.moveIndex] || MOVES[0];
      const dropArrived =
        Boolean(lookaheadValid && lookahead) &&
        st.dropArmed &&
        lookahead!.currentEnergy >= lookahead!.lookaheadEnergy - 0.08 &&
        lookahead!.currentEnergy >= 0.35 &&
        (!usePhraseSync || Boolean(rt.lyricInstrumentalGap) || st.moveHoldSec >= MIN_PHRASE_HOLD_SEC);

      if (dropArrived) {
        st.dropArmed = false;
        st.dropArmedSec = 0;
        const dropPace = getSongPace(
          st.beatPeriodSec,
          Math.max(predictedEnergy, lookahead!.currentEnergy),
          Math.max(st.beatCount, 3),
          mus.legato,
          predictedSwell
        );
        switchToNextDanceMove(dropPace);
        if ((MOVES[st.moveIndex]?.spinEvery > 0 || lookahead!.currentEnergy >= 0.5) && st.spinRemaining <= 0.05) {
          st.spinRemaining = Math.PI * 2;
        }
      } else {
        if (st.dropArmed && lookaheadValid && lookahead && lookahead.dropDelta <= 0.02) {
          st.dropArmed = false;
          st.dropArmedSec = 0;
        }
        if (activeMoveDef.spinEvery > 0 && st.beatCount % activeMoveDef.spinEvery === 0 && st.spinRemaining <= 0.05) {
          st.spinRemaining = Math.PI * 2;
        }
        const allowBeatFallback =
          !usePhraseSync || Boolean(rt.lyricInstrumentalGap) || st.moveHoldSec >= MAX_VOCAL_HOLD_SEC;
        if (allowBeatFallback && st.beatsUntilSwitch <= 0 && !st.dropArmed) {
          switchToNextDanceMove(currentPace);
        }
      }
    }
  } else {
    st.beatPulse *= Math.exp(-7 * elapsed);
  }

  // Disarm passed drops during beatless passages where crisp-beat else branch does not run
  if (st.dropArmed && mus.beatConfidence < 0.35 && lookaheadValid && lookahead && lookahead.dropDelta <= 0.02) {
    st.dropArmed = false;
    st.dropArmedSec = 0;
  }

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

  if (st.spinRemaining > 0.001) {
    const spinRate = 10.5 - mus.legato * 6.9;
    const spinStep = Math.min(st.spinRemaining, elapsed * spinRate);
    st.spinAngle += spinStep;
    st.spinRemaining -= spinStep;
    if (st.spinRemaining <= 0.001) {
      st.spinRemaining = 0;
      st.spinAngle %= Math.PI * 2;
    }
  }

  if (st.energy > 0.005 || st.currentSection === 'intro_warmup' || st.currentSection === 'outro_finale') {
    st.groovePhase += elapsed * (Math.PI / Math.max(0.25, mus.effectivePeriodSec));
    if (st.groovePhase > Math.PI * 100) st.groovePhase -= Math.PI * 100;
    st.idleActive = false;
  }

  if (receiving || st.energy >= 0.005 || st.currentSection !== 'main') {
    if (st.idleMoveActive) stopIdleMove();
    st.idleActive = false;
    st.idleWakeAtMs = 0;
  } else if (st.idleMoveActive) {
    st.idleMoveElapsed += elapsed;
    const activeIdleDur = st.idleMoveDuration > 0 ? st.idleMoveDuration : getIdleMoveDuration(st.idleMoveIndex);
    if (st.idleMoveElapsed >= activeIdleDur) {
      stopIdleMove();
    }
  }

  if (st.currentSection !== prevSectionSnapshot || st.moveIndex !== prevMoveSnapshot) {
    st.prevSection = prevSectionSnapshot;
    st.prevMoveIndex = prevMoveSnapshot;
    st.transitionProgress = 0;
  }

  let alpha = 1;
  if (st.transitionProgress < 1) {
    const transDurSec = BASE_TRANSITION_SEC + mus.legato * 0.7;
    st.transitionProgress = Math.min(1, st.transitionProgress + elapsed / transDurSec);
    const rawT = st.transitionProgress;
    alpha = rawT * rawT * (3 - 2 * rawT);
  }
  const pace = getSongPace(
    mus.effectivePeriodSec,
    predictedEnergy,
    st.profileBpmLocked ? Math.max(st.beatCount, 3) : st.beatCount,
    mus.legato,
    predictedSwell
  );
  solveBlendedTargetPose(
    st.energy, midEnergy, highEnergy, st.prevSection, st.prevMoveIndex, st.currentSection, st.moveIndex,
    st.groovePhase, st.beatPulse, st.spinAngle, st.sectionClockSec, st.stageDir, pace, alpha,
    st.idleMoveActive ? st.idleMoveIndex : -1, st.idleMoveElapsed, st.idleDir, st.idleMoveDuration,
    mus.legato, mus.swellEnergy
  );

  const activeDef = MOVES[st.moveIndex] || MOVES[0];
  const isTravelingMove = st.currentSection === 'main' && activeDef.travelSpeed > 0;
  const walkEnergy =
    activeDef.family === 'chill' || activeDef.family === 'lyrical'
      ? 0.45 + mus.swellEnergy * 0.65
      : 0.5 + st.energy * 0.8;
  const targetStageVel =
    st.energy > 0.008 && isTravelingMove ? st.stageDir * activeDef.travelSpeed * walkEnergy : 0;
  st.stageVel += (targetStageVel - st.stageVel) * (1 - Math.exp(-(isTravelingMove ? 5 : 10) * elapsed));
  st.stageX += st.stageVel * elapsed;
  if (st.stageX >= 0.82) { st.stageX = 0.82; st.stageDir = -1; }
  else if (st.stageX <= 0.18) { st.stageX = 0.18; st.stageDir = 1; }

  const targetStageZ = st.energy > 0.01 && isTravelingMove ? Math.sin(st.groovePhase * 0.25) * 0.1 : 0;
  st.stageZ += (targetStageZ - st.stageZ) * (1 - Math.exp(-3 * elapsed));

  const poseRate = st.currentSection === 'outro_bow' ? 8 : 26 - mus.legato * 18.5;
  const poseBlend = 1 - Math.exp(-poseRate * elapsed);
  let maxDelta =
    Math.abs(st.stageVel) * elapsed +
    Math.abs(targetStageZ - st.stageZ) * 0.1 +
    (1 - st.transitionProgress);
  for (let i = 0; i < POSE_FIELDS; i++) {
    const diff = i === 4 ? wrapAngle(poseTargetBuf[4] - poseCurrent[4]) : poseTargetBuf[i] - poseCurrent[i];
    if (Math.abs(diff) > maxDelta) maxDelta = Math.abs(diff);
    poseCurrent[i] += diff * poseBlend;
  }

  const isAnimatedSection = st.currentSection === 'intro_wave' || st.currentSection === 'intro_warmup' || st.currentSection === 'outro_finale';
  if (
    !isAnimatedSection &&
    !st.idleMoveActive &&
    !receiving &&
    st.energy < 0.004 &&
    st.beatPulse < 0.004 &&
    st.spinRemaining === 0 &&
    st.transitionProgress >= 1 &&
    maxDelta < 0.0015
  ) {
    for (let i = 0; i < POSE_FIELDS; i++) poseCurrent[i] = poseTargetBuf[i];
    st.energy = 0;
    st.beatPulse = 0;
    const nowMs = performance.now();
    if (!st.idleActive) {
      st.idleActive = true;
      const restMs = randomIdleRestMs();
      st.idleWakeAtMs = nowMs + restMs;
      rt.requestWakeup?.(restMs);
      return true;
    }
    if (nowMs + 50 >= st.idleWakeAtMs) {
      startIdleMove();
      return true;
    }
    if (!rt.wakeupPending) {
      rt.requestWakeup?.(Math.max(50, st.idleWakeAtMs - nowMs));
    }
    return false;
  }

  st.idleActive = false;
  return true;
}

export function resetDancer(): void {
  poseCurrent.fill(0); poseTargetBuf.fill(0); posePrevBuf.fill(0);
  resetMusicalityState(mus);
  st.groovePhase = 0; st.energy = 0; st.songAvgEnergy = 0.25; st.prevBass = 0; st.bassAvg = 0;
  st.beatPulse = 0; st.beatCooldown = 0; st.beatCount = 0;
  st.beatsUntilSwitch = pickMoveBeatQuota(50, 'chill');
  st.phrasesUntilSwitch = pickMovePhraseQuota(50);
  st.timeUntilSwitchSec = randomTimePhraseSec();
  st.activeMovePace = 'chill'; st.lyricalTurnUsed = false;
  st.lastPhraseIndex = -1; st.lastPhraseWasGap = true; st.moveHoldSec = 0;
  st.moveIndex = 50;
  shuffleMoveDeck(50);
  shuffleIdleDeck(-1);
  st.idleActive = false;
  st.idleMoveActive = false; st.idleMoveIndex = -1; st.idleMoveElapsed = 0; st.idleMoveDuration = 0; st.idleDir = 1; st.idleWakeAtMs = 0;
  st.stageX = 0.5; st.stageZ = 0; st.stageDir = 1; st.stageVel = 0; st.spinAngle = 0; st.spinRemaining = 0;
  st.currentSection = 'main'; st.prevSection = 'main'; st.prevMoveIndex = 50;
  st.transitionProgress = 1; st.sectionClockSec = 0;
  st.lastSeenTrackKey = ''; st.outroSpinTriggered = false;
  st.profileLoadedKey = ''; st.activeProfile = null;
  st.profileBpmLocked = false; st.dropArmed = false; st.dropArmedSec = 0; st.lastTrackPosSec = 0;
  resetProfileRecorder();
  st.songClockSec = 0; st.lastBeatTimeSec = -1; st.beatPeriodSec = 0.5; st.prevCandidateIbi = 0;
}

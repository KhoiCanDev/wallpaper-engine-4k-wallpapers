import { clamp } from './pose';

const INITIAL_REF_PEAK = 0.03;
const MIN_REF_PEAK = 0.03;
const REF_PEAK_DECAY = 0.028; // ~25s half-life
const DEFAULT_LEGATO = 0.45;
const FAST_ENV_RATE = 70; // ~14ms drum transient attack/release
const MID_ENV_RATE = 11; // ~90ms local baseline

export interface MusicalityState {
  primed: boolean;
  refPeak: number;
  swellEnergy: number;
  fastBass: number;
  midBass: number;
  fastHigh: number;
  midHigh: number;
  linearBass: number;
  bassOnset: number;
  highOnset: number;
  onsetAvg: number;
  highOnsetAvg: number;
  beatConfidence: number;
  percussiveness: number;
  legato: number;
  effectivePeriodSec: number;
}

export function createMusicalityState(): MusicalityState {
  return {
    primed: false,
    refPeak: INITIAL_REF_PEAK,
    swellEnergy: 0.2,
    fastBass: 0,
    midBass: 0,
    fastHigh: 0,
    midHigh: 0,
    linearBass: 0,
    bassOnset: 0,
    highOnset: 0,
    onsetAvg: 0,
    highOnsetAvg: 0,
    beatConfidence: 0,
    percussiveness: 1 - DEFAULT_LEGATO,
    legato: DEFAULT_LEGATO,
    effectivePeriodSec: 0.5
  };
}

export function resetMusicalityState(m: MusicalityState): void {
  m.primed = false;
  m.refPeak = INITIAL_REF_PEAK;
  m.swellEnergy = 0.2;
  m.fastBass = 0;
  m.midBass = 0;
  m.fastHigh = 0;
  m.midHigh = 0;
  m.linearBass = 0;
  m.bassOnset = 0;
  m.highOnset = 0;
  m.onsetAvg = 0;
  m.highOnsetAvg = 0;
  m.beatConfidence = 0;
  m.percussiveness = 1 - DEFAULT_LEGATO;
  m.legato = DEFAULT_LEGATO;
  m.effectivePeriodSec = 0.5;
}

/** Map legato into a deadzoned 0..1 physics factor so percussive tracks (legato <= 0.5) retain 100% speed & bounce. */
export function getLegatoCurve(legato: number): number {
  return clamp((legato - 0.5) / 0.4, 0, 1);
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

/** FPS-invariant drum transient onset check on uncompressed linear bass band-pass envelope. */
export function isCrispBeatOnset(m: MusicalityState): boolean {
  return m.linearBass > 0.14 && m.bassOnset > 0.115;
}

export function registerMusicalityBeat(m: MusicalityState, ibiMatched: boolean): void {
  m.beatConfidence = clamp(m.beatConfidence + (ibiMatched ? 0.28 : 0.16), 0, 1);
}

/** Fold <70 BPM intervals (syncopated hip-hop tresillo / 2-beat spacing) on percussive tracks while preserving legato adagios. */
export function shouldFoldSlowBeat(m: MusicalityState, ibiSec: number): boolean {
  if (ibiSec > 1.36) return true;
  if (ibiSec > 0.857) return m.legato < 0.45;
  return false;
}

export function updateMusicalityFrame(
  m: MusicalityState,
  receiving: boolean,
  rawRms: number,
  bassLevel: number,
  midEnergy: number,
  highEnergy: number,
  beatPeriodSec: number,
  elapsed: number,
  rawLinearBass?: number,
  rawLinearHigh?: number
): void {
  const dt = Number.isFinite(elapsed) ? Math.max(0, elapsed) : 0;
  const linBass = receiving ? (rawLinearBass !== undefined ? rawLinearBass : bassLevel * bassLevel) : 0;
  const linHigh = receiving
    ? (rawLinearHigh !== undefined ? rawLinearHigh : (midEnergy * 0.35 + highEnergy * 0.65) ** 2)
    : 0;
  m.linearBass = linBass;

  const aFast = 1 - Math.exp(-FAST_ENV_RATE * dt);
  const aMid = 1 - Math.exp(-MID_ENV_RATE * dt);
  if (!receiving) {
    m.primed = false;
  } else if (!m.primed && (linBass > 0 || linHigh > 0)) {
    m.primed = true;
    m.fastBass = linBass;
    m.midBass = linBass;
    m.fastHigh = linHigh;
    m.midHigh = linHigh;
  }
  m.fastBass += (linBass - m.fastBass) * aFast;
  m.midBass += (linBass - m.midBass) * aMid;
  m.fastHigh += (linHigh - m.fastHigh) * aFast;
  m.midHigh += (linHigh - m.midHigh) * aMid;

  m.bassOnset = receiving ? Math.max(0, m.fastBass - m.midBass) : 0;
  m.highOnset = receiving ? Math.max(0, m.fastHigh - m.midHigh) : 0;

  if (receiving) {
    if (rawRms > 0) {
      m.refPeak = Math.max(rawRms, m.refPeak * Math.exp(-REF_PEAK_DECAY * dt), MIN_REF_PEAK);
    }
    const broadband = clamp(bassLevel * 0.24 + midEnergy * 0.5 + highEnergy * 0.26, 0, 1);
    const macroGain = rawRms > 0 ? clamp(Math.sqrt(rawRms / m.refPeak), 0.35, 1.15) : 1;
    const instantSwell = clamp(broadband * macroGain, 0, 1);
    const swellRate = instantSwell > m.swellEnergy ? 4.5 : 1.8;
    m.swellEnergy += (instantSwell - m.swellEnergy) * (1 - Math.exp(-swellRate * dt));

    const combinedOnset = m.bassOnset * 0.72 + m.highOnset * 0.55;
    const onsetRate = combinedOnset > m.onsetAvg ? 14 : 1.8;
    m.onsetAvg += (combinedOnset - m.onsetAvg) * (1 - Math.exp(-onsetRate * dt));
    const highRate = m.highOnset > m.highOnsetAvg ? 14 : 1.8;
    m.highOnsetAvg += (m.highOnset - m.highOnsetAvg) * (1 - Math.exp(-highRate * dt));
  } else {
    m.swellEnergy *= Math.exp(-2.2 * dt);
    m.onsetAvg *= Math.exp(-3.0 * dt);
    m.highOnsetAvg *= Math.exp(-3.0 * dt);
  }

  m.beatConfidence *= Math.exp(-0.28 * dt);

  if (receiving) {
    const transientScore = clamp((m.onsetAvg - 0.028) / 0.075, 0, 1);
    const targetPerc = clamp(m.beatConfidence * 0.55 + transientScore * 0.55, 0, 1);
    const targetLegato = 1 - targetPerc;
    const legatoRate = targetLegato < m.legato ? 2.2 : 0.75;
    m.legato += (targetLegato - m.legato) * (1 - Math.exp(-legatoRate * dt));
    m.percussiveness = 1 - m.legato;
  }

  const breathingPeriodSec = 1.12 - m.swellEnergy * 0.2;
  const freeTimeBlend = clamp(getLegatoCurve(m.legato) * (1 - m.beatConfidence), 0, 1);
  m.effectivePeriodSec = beatPeriodSec * (1 - freeTimeBlend) + breathingPeriodSec * freeTimeBlend;
}

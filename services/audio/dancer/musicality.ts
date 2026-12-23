import { clamp } from './pose';

const INITIAL_REF_PEAK = 0.03;
const MIN_REF_PEAK = 0.03;
const REF_PEAK_DECAY = 0.028; // ~25s half-life
const DEFAULT_LEGATO = 0.6;

export interface MusicalityState {
  refPeak: number;
  swellEnergy: number;
  prevHigh: number;
  fluxAvg: number;
  beatConfidence: number;
  percussiveness: number;
  legato: number;
  effectivePeriodSec: number;
}

export function createMusicalityState(): MusicalityState {
  return {
    refPeak: INITIAL_REF_PEAK,
    swellEnergy: 0.2,
    prevHigh: 0,
    fluxAvg: 0,
    beatConfidence: 0,
    percussiveness: 1 - DEFAULT_LEGATO,
    legato: DEFAULT_LEGATO,
    effectivePeriodSec: 1.05
  };
}

export function resetMusicalityState(m: MusicalityState): void {
  m.refPeak = INITIAL_REF_PEAK;
  m.swellEnergy = 0.2;
  m.prevHigh = 0;
  m.fluxAvg = 0;
  m.beatConfidence = 0;
  m.percussiveness = 1 - DEFAULT_LEGATO;
  m.legato = DEFAULT_LEGATO;
  m.effectivePeriodSec = 1.05;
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

/** Distinguish sharp drum transients from smooth orchestral cello/timpani/pad swells. */
export function isCrispBeatOnset(
  bassLevel: number,
  bassAvg: number,
  bassRise: number,
  elapsed: number
): boolean {
  if (bassLevel <= 0.16) return false;
  const safeDt = Math.max(0.008, elapsed);
  const bassSlope = Math.max(0, bassRise) / safeDt;
  const sharpSpike = bassRise > 0.11 || bassSlope > 1.8;
  return sharpSpike && (bassLevel - bassAvg > 0.085 || bassRise > 0.13);
}

export function registerMusicalityBeat(m: MusicalityState, ibiMatched: boolean): void {
  m.beatConfidence = clamp(m.beatConfidence + (ibiMatched ? 0.24 : 0.1), 0, 1);
}

/** Only fold slow <68 BPM intervals to double-time on strongly percussive high-swell tracks. */
export function shouldFoldSlowBeat(m: MusicalityState, ibiSec: number): boolean {
  if (ibiSec > 1.36) return true;
  if (ibiSec > 0.88) {
    return m.legato < 0.35 && m.swellEnergy > 0.55;
  }
  return false;
}

export function updateMusicalityFrame(
  m: MusicalityState,
  receiving: boolean,
  rawRms: number,
  bassLevel: number,
  midEnergy: number,
  highEnergy: number,
  posBassFlux: number,
  beatPeriodSec: number,
  elapsed: number
): void {
  const safeDt = Math.max(0.008, elapsed);
  const posHighFlux = Math.max(0, highEnergy - m.prevHigh);
  m.prevHigh = receiving ? highEnergy : 0;

  if (receiving) {
    if (rawRms > 0) {
      m.refPeak = Math.max(rawRms, m.refPeak * Math.exp(-REF_PEAK_DECAY * elapsed), MIN_REF_PEAK);
    }
    const broadband = clamp(bassLevel * 0.24 + midEnergy * 0.5 + highEnergy * 0.26, 0, 1);
    const macroGain = rawRms > 0 ? clamp(Math.sqrt(rawRms / m.refPeak), 0.35, 1.15) : 1;
    const instantSwell = clamp(broadband * macroGain, 0, 1);
    const swellRate = instantSwell > m.swellEnergy ? 4.5 : 1.8;
    m.swellEnergy += (instantSwell - m.swellEnergy) * (1 - Math.exp(-swellRate * elapsed));

    const instantFluxRate = (posBassFlux * 0.7 + posHighFlux * 0.3) / safeDt;
    m.fluxAvg += (instantFluxRate - m.fluxAvg) * (1 - Math.exp(-2.4 * elapsed));
  } else {
    m.swellEnergy *= Math.exp(-2.2 * elapsed);
    m.fluxAvg *= Math.exp(-3.0 * elapsed);
  }

  m.beatConfidence *= Math.exp(-0.32 * elapsed);

  if (receiving) {
    const transientRatio = clamp((m.fluxAvg - 0.35) / 1.35, 0, 1);
    const targetPerc = clamp(m.beatConfidence * 0.68 + transientRatio * 0.32, 0, 1);
    const targetLegato = 1 - targetPerc;
    const legatoRate = targetLegato < m.legato ? 1.6 : 0.45;
    m.legato += (targetLegato - m.legato) * (1 - Math.exp(-legatoRate * elapsed));
    m.percussiveness = 1 - m.legato;
  }

  const breathingPeriodSec = 1.12 - m.swellEnergy * 0.2;
  const freeTimeBlend = clamp(m.legato * (1 - m.beatConfidence), 0, 1);
  m.effectivePeriodSec = beatPeriodSec * (1 - freeTimeBlend) + breathingPeriodSec * freeTimeBlend;
}

import type { AudioVisualizerRuntime } from './visualizer-types';

const RANDOM_MIN_HOLD_SEC = 15;
const RANDOM_MAX_HOLD_SEC = 45;
const RANDOM_FADE_SEC = 3;

let randomLastHue = Math.random();
const randomFromRgb: [number, number, number] = [255, 255, 255];
const randomTargetRgb: [number, number, number] = [255, 255, 255];
const randomCurrentRgb: [number, number, number] = [255, 255, 255];
let randomHoldRemaining = nextRandomHoldDuration();
let randomFadeProgress = 1;

function nextRandomHoldDuration(): number {
  return RANDOM_MIN_HOLD_SEC + Math.random() * (RANDOM_MAX_HOLD_SEC - RANDOM_MIN_HOLD_SEC);
}

function hueToRgb(p: number, q: number, t: number): number {
  let x = t;
  if (x < 0) x += 1;
  if (x > 1) x -= 1;
  if (x < 1 / 6) return p + (q - p) * 6 * x;
  if (x < 1 / 2) return q;
  if (x < 2 / 3) return p + (q - p) * (2 / 3 - x) * 6;
  return p;
}

/** Pick a saturated, readable RGB color, optionally shifted away from the previous hue. */
export function pickVibrantRandomRgb(avoidLastHue = false): [number, number, number] {
  let h = Math.random();
  if (avoidLastHue) {
    // Shift hue by at least ~65 degrees so transitions always produce a distinct color
    h = (randomLastHue + 0.18 + Math.random() * 0.64) % 1;
  }
  randomLastHue = h;
  const s = 0.72 + Math.random() * 0.23;
  const l = 0.58 + Math.random() * 0.18;
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  return [
    Math.round(hueToRgb(p, q, h + 1 / 3) * 255),
    Math.round(hueToRgb(p, q, h) * 255),
    Math.round(hueToRgb(p, q, h - 1 / 3) * 255)
  ];
}

export function pickVibrantRandomCss(avoidLastHue = false): string {
  const [r, g, b] = pickVibrantRandomRgb(avoidLastHue);
  return `rgb(${r}, ${g}, ${b})`;
}

export function initRandomColorImmediate(): void {
  const rgb = pickVibrantRandomRgb(true);
  for (let i = 0; i < 3; i++) {
    randomFromRgb[i] = rgb[i];
    randomTargetRgb[i] = rgb[i];
    randomCurrentRgb[i] = rgb[i];
  }
  randomFadeProgress = 1;
  randomHoldRemaining = nextRandomHoldDuration();
}

export function startRandomColorFade(): void {
  const nextRgb = pickVibrantRandomRgb(true);
  for (let i = 0; i < 3; i++) {
    randomFromRgb[i] = randomCurrentRgb[i];
    randomTargetRgb[i] = nextRgb[i];
  }
  randomFadeProgress = 0;
  randomHoldRemaining = nextRandomHoldDuration();
}

export function updateRandomColorTransition(rt: AudioVisualizerRuntime): boolean {
  const { state, elapsed, receiving } = rt;
  if (state.colorMode !== 'random' || state.mode === 'particles') {
    return false;
  }

  if (randomFadeProgress < 1) {
    randomFadeProgress = Math.min(1, randomFadeProgress + elapsed / RANDOM_FADE_SEC);
    const t = randomFadeProgress * randomFadeProgress * (3 - 2 * randomFadeProgress);
    for (let i = 0; i < 3; i++) {
      randomCurrentRgb[i] = Math.round(
        randomFromRgb[i] + (randomTargetRgb[i] - randomFromRgb[i]) * t
      );
    }
    return true;
  }

  if (receiving) {
    randomHoldRemaining -= elapsed;
    if (randomHoldRemaining <= 0) {
      startRandomColorFade();
      return true;
    }
  }

  return false;
}

let cachedRawColorStr: string | null = null;
const cachedParsedRgb: [number, number, number] = [255, 255, 255];

export function parseColorComponents(raw: string): [number, number, number] {
  if (raw === cachedRawColorStr) {
    return cachedParsedRgb;
  }
  cachedRawColorStr = raw;
  const match = raw.match(/\d+/g);
  if (match && match.length >= 3) {
    cachedParsedRgb[0] = Number(match[0]);
    cachedParsedRgb[1] = Number(match[1]);
    cachedParsedRgb[2] = Number(match[2]);
  } else {
    cachedParsedRgb[0] = 255;
    cachedParsedRgb[1] = 255;
    cachedParsedRgb[2] = 255;
  }
  return cachedParsedRgb;
}

export function getActiveColorComponents(rt: AudioVisualizerRuntime): [number, number, number] {
  const { state } = rt;
  if (state.colorMode === 'random') {
    return randomCurrentRgb;
  }
  const raw = state.colorMode === 'custom' ? state.customColor : state.schemeColor;
  return parseColorComponents(raw);
}

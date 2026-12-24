export type AudioColorMode = 'scheme' | 'custom' | 'random';

export type BottomOffsetMode = 'auto' | 'manual';

export type AudioVisualizerModeName =
  | 'off'
  | 'orb'
  | 'radial'
  | 'rings'
  | 'bars'
  | 'segments'
  | 'mirrorbars'
  | 'wave'
  | 'line'
  | 'glow'
  | 'vignette'
  | 'particles'
  | 'dancer';

export interface AudioVisualizerState {
  mode: AudioVisualizerModeName | string;
  colorMode: AudioColorMode | string;
  schemeColor: string;
  customColor: string;
  sensitivity: number;
  opacity: number;
  heightPct: number;
  bottomOffsetMode: BottomOffsetMode | string;
  bottomOffsetPx: number;
  glow: boolean;
  fps: number;
  paused: boolean;
}

export interface VignetteGradients {
  top: CanvasGradient;
  bottom: CanvasGradient;
  left: CanvasGradient;
  right: CanvasGradient;
}

export interface AudioVisualizerTheme {
  pickVibrantRandomRgb(avoidLastHue?: boolean): [number, number, number];
  pickVibrantRandomCss(avoidLastHue?: boolean): string;
  initRandomColorImmediate(): void;
  startRandomColorFade(): void;
  updateRandomColorTransition(rt: AudioVisualizerRuntime): boolean;
  getActiveColorComponents(rt: AudioVisualizerRuntime): [number, number, number];
  invalidateGradient(): void;
  getBottomOffsetPx(rt: AudioVisualizerRuntime): number;
  getOrbRadialGradient(rt: AudioVisualizerRuntime, maxRadius: number): CanvasGradient | null;
  getVerticalGradient(
    rt: AudioVisualizerRuntime,
    maxHeight: number,
    bottomOffset?: number
  ): CanvasGradient | null;
  getSymmetricGradient(
    rt: AudioVisualizerRuntime,
    centerY: number,
    halfMax: number
  ): CanvasGradient | null;
  getVignetteGradients(rt: AudioVisualizerRuntime, depth: number): VignetteGradients | null;
}

export interface AudioVisualizerRuntime {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  levels: number[];
  monoLevels: number[];
  bassLevel: number;
  rawRms?: number;
  linearBass?: number;
  linearHigh?: number;
  maxHeight: number;
  bottomOffset: number;
  dt: number;
  elapsed: number;
  receiving: boolean;
  state: AudioVisualizerState;
  theme: AudioVisualizerTheme;
  trackPlaying: boolean;
  trackHasTimeline: boolean;
  trackPosSec: number;
  trackDurSec: number;
  trackKey: string;
  hasSyncedPhrases?: boolean;
  lyricPhraseIndex?: number;
  lyricInstrumentalGap?: boolean;
  wakeupPending?: boolean;
  requestWakeup?(delayMs: number): void;
}

export interface AudioVisualizerModeRenderer {
  update?(rt: AudioVisualizerRuntime): boolean;
  draw(rt: AudioVisualizerRuntime): void;
  reset?(): void;
  randomizeColors?(): void;
}

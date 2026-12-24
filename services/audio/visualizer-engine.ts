import { getLyricPhraseSnapshot, getMediaTimelineSnapshot } from '../lyrics-service';
import { visualizerTheme } from './visualizer-theme';
import type { AudioVisualizerModeRenderer, AudioVisualizerRuntime, AudioVisualizerState } from './visualizer-types';

const RISE_SPEED = 30, FALL_SPEED = 8, PEAK_DECAY = 0.5, MIN_PEAK = 0.001, AUDIO_STALE_SEC = 0.5;

export interface VisualizerEngine {
  state: AudioVisualizerState;
  getCanvas(): HTMLCanvasElement | null;
  resizeCanvas(): void;
  clearCanvas(): void;
  startLoop(): void;
  stopLoop(keepWakeup?: boolean): void;
  cancelWakeup(): void;
  markChanged(): void;
  isRunning(): boolean;
  setAudioArray(audioArray: number[]): void;
  initAudioCanvas(): void;
}

/** Create the audio visualizer loop controller and register the top-level Wallpaper Engine audio listener. */
export function createVisualizerEngine(modes: Record<string, AudioVisualizerModeRenderer>): VisualizerEngine {
  const state: AudioVisualizerState = {
    mode: 'orb', colorMode: 'scheme', schemeColor: 'rgb(240, 240, 240)', customColor: 'rgb(255, 255, 255)',
    sensitivity: 1, opacity: 0.6, heightPct: 15, bottomOffsetMode: 'auto', bottomOffsetPx: 48,
    glow: true, fps: 30, paused: false
  };

  let canvas: HTMLCanvasElement | null = null;
  let ctx: CanvasRenderingContext2D | null = null;
  let audioData: number[] = new Array<number>(128).fill(0);
  const levels: number[] = new Array<number>(128).fill(0);
  const monoLevels: number[] = new Array<number>(64).fill(0);

  let peak = MIN_PEAK;
  let audioAge = AUDIO_STALE_SEC;
  let changed = true;
  let rafId: number | null = null;
  let idleWakeTimer: number | null = null;
  let last = performance.now() / 1000;
  let lastDraw = last;
  let fpsThreshold = 0;

  function cancelWakeup(): void {
    if (idleWakeTimer !== null) {
      clearTimeout(idleWakeTimer);
      idleWakeTimer = null;
    }
    rt.wakeupPending = false;
  }

  function scheduleWakeup(delayMs: number): void {
    if (state.mode === 'off' || state.paused) return;
    if (typeof window === 'undefined' || typeof window.setTimeout !== 'function') return;
    cancelWakeup();
    rt.wakeupPending = true;
    idleWakeTimer = window.setTimeout(() => {
      idleWakeTimer = null;
      rt.wakeupPending = false;
      if (state.mode === 'off' || state.paused) return;
      changed = true;
      startLoop();
    }, Math.max(50, Math.round(delayMs)));
  }

  // Single pre-allocated runtime context passed to visualizer modes each frame
  const rt: AudioVisualizerRuntime = {
    canvas: null as unknown as HTMLCanvasElement, ctx: null as unknown as CanvasRenderingContext2D,
    state, theme: visualizerTheme, levels, monoLevels,
    bassLevel: 0, rawRms: 0, linearBass: 0, linearHigh: 0, maxHeight: 0, bottomOffset: 0, dt: 0, elapsed: 0, receiving: false,
    trackPlaying: false, trackHasTimeline: false, trackPosSec: 0, trackDurSec: 0, trackKey: '',
    hasSyncedPhrases: false, lyricPhraseIndex: -1, lyricInstrumentalGap: false,
    wakeupPending: false,
    requestWakeup: scheduleWakeup
  };

  function resizeCanvas(): void {
    if (!canvas || typeof window === 'undefined') return;
    if (canvas.width !== window.innerWidth || canvas.height !== window.innerHeight) {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
      visualizerTheme.invalidateGradient();
      changed = true;
    }
  }

  function clearCanvas(): void {
    if (ctx && canvas) ctx.clearRect(0, 0, canvas.width, canvas.height);
  }

  function stopLoop(keepWakeup = false): void {
    if (!keepWakeup) cancelWakeup();
    if (rafId === null) return;
    if (typeof window !== 'undefined' && typeof window.cancelAnimationFrame === 'function') {
      window.cancelAnimationFrame(rafId);
    }
    rafId = null;
  }

  function startLoop(): void {
    cancelWakeup();
    if (rafId !== null || state.mode === 'off' || state.paused || !canvas || !ctx) return;
    if (typeof window === 'undefined' || typeof window.requestAnimationFrame !== 'function') return;
    last = performance.now() / 1000;
    lastDraw = last;
    fpsThreshold = 0;
    rafId = window.requestAnimationFrame(run);
  }

  function run(): void {
    if (state.mode === 'off' || state.paused || !canvas || !ctx) { rafId = null; return; }
    rafId = window.requestAnimationFrame(run);
    resizeCanvas();
    if (canvas.width === 0 || canvas.height === 0) return;

    const now = performance.now() / 1000;
    const dt = Math.min(now - last, 1);
    last = now;
    const interval = 1 / Math.max(1, state.fps);
    fpsThreshold += dt;
    if (fpsThreshold < interval) return;
    fpsThreshold %= interval;

    const elapsed = Math.min(now - lastDraw, 0.25);
    lastDraw = now;
    audioAge += elapsed;
    const receiving = audioAge < AUDIO_STALE_SEC;

    let maxVal = 0;
    let rawSqSum = 0;
    if (receiving) {
      for (let i = 0; i < 128; i++) {
        const v = Math.max(0, audioData[i] || 0);
        if (v > maxVal) maxVal = v;
        rawSqSum += v * v;
      }
    }
    rt.rawRms = receiving ? Math.min(1, Math.sqrt(rawSqSum / 128) * state.sensitivity) : 0;
    peak = Math.max(maxVal, peak * Math.exp(-PEAK_DECAY * elapsed), MIN_PEAK);

    const rise = 1 - Math.exp(-RISE_SPEED * elapsed);
    const fall = 1 - Math.exp(-FALL_SPEED * elapsed);
    rt.dt = dt; rt.elapsed = elapsed; rt.receiving = receiving;
    const bottomOffset = visualizerTheme.getBottomOffsetPx(rt);
    const availableHeight = Math.max(20, canvas.height - bottomOffset);
    const maxHeight = Math.min(availableHeight, Math.max(20, Math.round(canvas.height * (state.heightPct / 100))));

    let linBassSum = 0;
    let linHighSum = 0;
    for (let i = 0; i < 128; i++) {
      const sample = receiving ? Math.max(0, audioData[i] || 0) : 0;
      const lin = receiving ? Math.min(1, (sample / peak) * state.sensitivity) : 0;
      const bin = i & 63;
      if (bin < 8) linBassSum += lin;
      else if (bin >= 12 && bin < 56) linHighSum += lin;
      const target = receiving ? Math.min(Math.sqrt(sample / peak) * state.sensitivity, 1) : 0;
      const diff = target - levels[i];
      if (Math.abs(diff) * maxHeight < 0.5) {
        if (levels[i] !== target) { levels[i] = target; changed = true; }
      } else {
        levels[i] += diff * (diff > 0 ? rise : fall);
        changed = true;
      }
    }
    rt.linearBass = linBassSum / 16;
    rt.linearHigh = linHighSum / 88;

    for (let i = 0; i < 64; i++) monoLevels[i] = (levels[i] + levels[i + 64]) * 0.5;
    let bassSum = 0;
    for (let i = 0; i < 8; i++) bassSum += monoLevels[i];
    rt.bassLevel = bassSum / 8; rt.maxHeight = maxHeight; rt.bottomOffset = bottomOffset;

    const snap = getMediaTimelineSnapshot();
    rt.trackPlaying = snap.playing; rt.trackHasTimeline = snap.hasTimeline;
    rt.trackPosSec = snap.positionSec; rt.trackDurSec = snap.durationSec; rt.trackKey = snap.trackKey;
    const phraseSnap = getLyricPhraseSnapshot();
    rt.hasSyncedPhrases = phraseSnap.hasSyncedPhrases;
    rt.lyricPhraseIndex = phraseSnap.phraseIndex;
    rt.lyricInstrumentalGap = phraseSnap.isInstrumentalGap;

    const modeImpl = modes[state.mode];
    if (modeImpl?.update?.(rt)) changed = true;
    if (visualizerTheme.updateRandomColorTransition(rt)) changed = true;
    if (!changed) { if (!receiving) stopLoop(true); return; }
    changed = false;

    clearCanvas();
    ctx.globalAlpha = state.opacity;
    modeImpl?.draw?.(rt);
  }

  function initAudioCanvas(): void {
    if (typeof document === 'undefined') return;
    const el = document.getElementById('audio-canvas') as HTMLCanvasElement | null;
    if (!el) return;
    canvas = el;
    const context = canvas.getContext('2d');
    if (canvas.style) canvas.style.display = state.mode === 'off' ? 'none' : 'block';
    if (!context) return;
    ctx = context;
    rt.canvas = canvas;
    rt.ctx = ctx;
    resizeCanvas();
    if (state.mode !== 'off' && !state.paused) startLoop();
  }

  if (typeof window !== 'undefined') {
    window.addEventListener?.('resize', resizeCanvas);
    if (typeof document !== 'undefined') {
      if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initAudioCanvas);
      else initAudioCanvas();
    }
    // Register at the top level while the page loads so Wallpaper Engine detects it for supportsaudioprocessing
    window.wallpaperRegisterAudioListener?.((audioArray: number[]) => {
      if (!audioArray || typeof audioArray.length !== 'number' || audioArray.length < 128) return;
      let hasSignal = false;
      for (let i = 0; i < 128; i++) {
        const val = audioArray[i] || 0;
        audioData[i] = val;
        if (val > 1e-6) hasSignal = true;
      }
      if (hasSignal) {
        audioAge = 0;
        if (state.mode !== 'off' && !state.paused && rafId === null) startLoop();
      }
    });
  }

  return {
    state, getCanvas: () => canvas, resizeCanvas, clearCanvas, startLoop, stopLoop, cancelWakeup,
    markChanged: () => { changed = true; },
    isRunning: () => rafId !== null,
    setAudioArray: (audioArray: number[]) => { audioData = audioArray; audioAge = 0; },
    initAudioCanvas
  };
}

import { getActiveColorComponents } from './theme-color';
import type { AudioVisualizerRuntime, VignetteGradients } from './visualizer-types';

let cachedGradient: CanvasGradient | null = null;
let cachedGradientKey = '';
let cachedOrbGradient: CanvasGradient | null = null;
let cachedOrbGradientKey = '';
let cachedSymGradient: CanvasGradient | null = null;
let cachedSymGradientKey = '';
let cachedVignetteGradients: VignetteGradients | null = null;
let cachedVignetteKey = '';

export function invalidateGradient(): void {
  cachedGradient = null;
  cachedGradientKey = '';
  cachedOrbGradient = null;
  cachedOrbGradientKey = '';
  cachedSymGradient = null;
  cachedSymGradientKey = '';
  cachedVignetteGradients = null;
  cachedVignetteKey = '';
}

function isBottomAnchoredMode(mode: string): boolean {
  return (
    mode === 'bars' ||
    mode === 'wave' ||
    mode === 'line' ||
    mode === 'segments' ||
    mode === 'mirrorbars' ||
    mode === 'dancer'
  );
}

/** Compute the bottom inset in canvas pixels so bottom-anchored modes clear the taskbar. */
export function getBottomOffsetPx(rt: AudioVisualizerRuntime): number {
  const { canvas, state } = rt;
  if (!canvas || !isBottomAnchoredMode(state.mode)) {
    return 0;
  }

  if (state.bottomOffsetMode === 'manual') {
    const maxOffset = Math.max(0, Math.floor(canvas.height * 0.5));
    return Math.min(Math.max(0, Math.round(state.bottomOffsetPx)), maxOffset);
  }

  if (window.wallpaperGetUtilities?.()?.isScreensaver?.()) {
    return 0;
  }

  const scr = window.screen;
  if (!scr || typeof scr.height !== 'number' || typeof scr.availHeight !== 'number' || scr.height <= 0) {
    return 0;
  }

  const screenAvailTop = (scr as Screen & { availTop?: number }).availTop;
  const availTop = typeof screenAvailTop === 'number' ? screenAvailTop : 0;
  const rawBottomInset = Math.max(0, scr.height - scr.availHeight - availTop);
  if (rawBottomInset <= 0) {
    return 0;
  }

  const scale = canvas.height / scr.height;
  const scaled = Math.round(rawBottomInset * scale);
  return Math.min(scaled, Math.floor(canvas.height * 0.35));
}

export function getOrbRadialGradient(
  rt: AudioVisualizerRuntime,
  maxRadius: number
): CanvasGradient | null {
  const { ctx } = rt;
  if (!ctx) return null;
  const [r, g, b] = getActiveColorComponents(rt);
  const key = `${r},${g},${b},${Math.round(maxRadius)}`;
  if (cachedOrbGradient && cachedOrbGradientKey === key) {
    return cachedOrbGradient;
  }
  const grad = ctx.createRadialGradient(0, 0, maxRadius * 0.15, 0, 0, maxRadius);
  grad.addColorStop(0, `rgba(${r}, ${g}, ${b}, 0.45)`);
  grad.addColorStop(0.55, `rgba(${r}, ${g}, ${b}, 0.18)`);
  grad.addColorStop(1, `rgba(${r}, ${g}, ${b}, 0)`);
  cachedOrbGradient = grad;
  cachedOrbGradientKey = key;
  return grad;
}

export function getVerticalGradient(
  rt: AudioVisualizerRuntime,
  maxHeight: number,
  bottomOffset = 0
): CanvasGradient | null {
  const { ctx, canvas, state } = rt;
  if (!ctx || !canvas) return null;
  const [r, g, b] = getActiveColorComponents(rt);
  const key = `${r},${g},${b},${canvas.height},${maxHeight},${bottomOffset},${state.mode}`;
  if (cachedGradient && cachedGradientKey === key) {
    return cachedGradient;
  }
  const bottomY = Math.max(0, canvas.height - bottomOffset);
  const topY = Math.max(0, bottomY - maxHeight);
  const grad = ctx.createLinearGradient(0, topY, 0, bottomY);
  if (state.mode === 'glow') {
    grad.addColorStop(0, `rgba(${r}, ${g}, ${b}, 0)`);
    grad.addColorStop(1, `rgba(${r}, ${g}, ${b}, 0.85)`);
  } else {
    grad.addColorStop(0, `rgba(${r}, ${g}, ${b}, 0.95)`);
    grad.addColorStop(1, `rgba(${r}, ${g}, ${b}, 0.35)`);
  }
  cachedGradient = grad;
  cachedGradientKey = key;
  return grad;
}

export function getSymmetricGradient(
  rt: AudioVisualizerRuntime,
  centerY: number,
  halfMax: number
): CanvasGradient | null {
  const { ctx, canvas } = rt;
  if (!ctx || !canvas) return null;
  const [r, g, b] = getActiveColorComponents(rt);
  const key = `${r},${g},${b},${Math.round(centerY)},${Math.round(halfMax)}`;
  if (cachedSymGradient && cachedSymGradientKey === key) {
    return cachedSymGradient;
  }
  const grad = ctx.createLinearGradient(0, centerY - halfMax, 0, centerY + halfMax);
  grad.addColorStop(0, `rgba(${r}, ${g}, ${b}, 0.95)`);
  grad.addColorStop(0.5, `rgba(${r}, ${g}, ${b}, 0.4)`);
  grad.addColorStop(1, `rgba(${r}, ${g}, ${b}, 0.95)`);
  cachedSymGradient = grad;
  cachedSymGradientKey = key;
  return grad;
}

export function getVignetteGradients(
  rt: AudioVisualizerRuntime,
  depth: number
): VignetteGradients | null {
  const { ctx, canvas } = rt;
  if (!ctx || !canvas) return null;
  const [r, g, b] = getActiveColorComponents(rt);
  const key = `${r},${g},${b},${canvas.width},${canvas.height},${depth}`;
  if (cachedVignetteGradients && cachedVignetteKey === key) {
    return cachedVignetteGradients;
  }
  const cEdge = `rgba(${r}, ${g}, ${b}, 0.72)`;
  const cZero = `rgba(${r}, ${g}, ${b}, 0)`;

  const top = ctx.createLinearGradient(0, 0, 0, depth);
  top.addColorStop(0, cEdge);
  top.addColorStop(1, cZero);

  const bottom = ctx.createLinearGradient(0, canvas.height, 0, canvas.height - depth);
  bottom.addColorStop(0, cEdge);
  bottom.addColorStop(1, cZero);

  const left = ctx.createLinearGradient(0, 0, depth, 0);
  left.addColorStop(0, cEdge);
  left.addColorStop(1, cZero);

  const right = ctx.createLinearGradient(canvas.width, 0, canvas.width - depth, 0);
  right.addColorStop(0, cEdge);
  right.addColorStop(1, cZero);

  cachedVignetteGradients = { top, bottom, left, right };
  cachedVignetteKey = key;
  return cachedVignetteGradients;
}

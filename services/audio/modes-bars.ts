import type { AudioVisualizerModeRenderer, AudioVisualizerRuntime } from './visualizer-types';

export const BAR_COUNT = 64;
const barPeaks = new Float64Array(BAR_COUNT);
const barPeakTimers = new Float64Array(BAR_COUNT);

/** Advance peak-hold indicators for bar visualizers; returns true while peaks remain active. */
export function updateBarPeaks(rt: AudioVisualizerRuntime): boolean {
  const { state, monoLevels, elapsed, receiving } = rt;
  if (!state.glow) {
    return false;
  }
  let anyActive = false;
  for (let i = 0; i < BAR_COUNT; i++) {
    const level = monoLevels[i];
    if (level >= barPeaks[i]) {
      barPeaks[i] = level;
      barPeakTimers[i] = 0.22;
    } else if (barPeakTimers[i] > 0) {
      barPeakTimers[i] = Math.max(0, barPeakTimers[i] - elapsed);
    } else if (barPeaks[i] > 0) {
      barPeaks[i] = Math.max(0, barPeaks[i] - elapsed * 0.45);
    }
    if (barPeaks[i] > 0.002 || (receiving && level > 0.002)) {
      anyActive = true;
    } else if (barPeaks[i] !== 0) {
      barPeaks[i] = 0;
      anyActive = true;
    }
  }
  return anyActive;
}

export function resetBarPeaks(): void {
  barPeaks.fill(0);
  barPeakTimers.fill(0);
}

function drawBars(rt: AudioVisualizerRuntime): void {
  const { canvas, ctx, state, monoLevels, maxHeight, bottomOffset } = rt;
  const width = canvas.width;
  const baselineY = canvas.height - bottomOffset;
  const slotWidth = width / BAR_COUNT;
  const gap = Math.max(1, Math.floor(slotWidth * 0.25));
  const barWidth = Math.max(1, Math.floor(slotWidth - gap));
  const [r, g, b] = rt.theme.getActiveColorComponents(rt);
  const prevAlpha = ctx.globalAlpha;

  if (state.glow) {
    // Subtle contrast shadow behind bars for bright wallpapers
    ctx.globalAlpha = prevAlpha * 0.22;
    ctx.fillStyle = 'rgb(0, 0, 0)';
    ctx.beginPath();
    for (let i = 0; i < BAR_COUNT; i++) {
      const h = Math.round(monoLevels[i] * maxHeight);
      if (h > 0) {
        const x = Math.floor(i * slotWidth + gap * 0.5);
        ctx.rect(x - 1, baselineY - h - 1, barWidth + 2, h + 1);
      }
    }
    ctx.fill();
    ctx.globalAlpha = prevAlpha;
  }

  const grad = rt.theme.getVerticalGradient(rt, maxHeight, bottomOffset);
  if (grad) ctx.fillStyle = grad;
  ctx.beginPath();
  for (let i = 0; i < BAR_COUNT; i++) {
    const h = Math.round(monoLevels[i] * maxHeight);
    if (h > 0) {
      const x = Math.floor(i * slotWidth + gap * 0.5);
      ctx.rect(x, baselineY - h, barWidth, h);
    }
  }
  ctx.fill();

  if (state.glow) {
    ctx.fillStyle = `rgb(${r}, ${g}, ${b})`;
    ctx.globalAlpha = prevAlpha * 0.92;
    ctx.beginPath();
    for (let i = 0; i < BAR_COUNT; i++) {
      const peakY = Math.round(barPeaks[i] * maxHeight);
      if (peakY > 2) {
        const x = Math.floor(i * slotWidth + gap * 0.5);
        ctx.rect(x, baselineY - peakY - 2, barWidth, 2);
      }
    }
    ctx.fill();
    ctx.globalAlpha = prevAlpha;
  }
}

function drawSegmentedBars(rt: AudioVisualizerRuntime): void {
  const { canvas, ctx, state, monoLevels, maxHeight, bottomOffset } = rt;
  const width = canvas.width;
  const baselineY = canvas.height - bottomOffset;
  const slotWidth = width / BAR_COUNT;
  const gap = Math.max(1, Math.floor(slotWidth * 0.25));
  const barWidth = Math.max(1, Math.floor(slotWidth - gap));
  const segStep = Math.max(4, Math.round(maxHeight / 18));
  const segGap = Math.max(1, Math.floor(segStep * 0.3));
  const segHeight = Math.max(2, segStep - segGap);
  const [r, g, b] = rt.theme.getActiveColorComponents(rt);
  const prevAlpha = ctx.globalAlpha;

  if (state.glow) {
    ctx.globalAlpha = prevAlpha * 0.2;
    ctx.fillStyle = 'rgb(0, 0, 0)';
    ctx.beginPath();
    for (let i = 0; i < BAR_COUNT; i++) {
      const litCount = Math.round((monoLevels[i] * maxHeight) / segStep);
      if (litCount > 0) {
        const x = Math.floor(i * slotWidth + gap * 0.5);
        for (let s = 0; s < litCount; s++) {
          const y = baselineY - (s + 1) * segStep + segGap;
          if (y >= baselineY - maxHeight) {
            ctx.rect(x + 1, y + 1, barWidth, segHeight);
          }
        }
      }
    }
    ctx.fill();
    ctx.globalAlpha = prevAlpha;
  }

  const grad = rt.theme.getVerticalGradient(rt, maxHeight, bottomOffset);
  if (grad) ctx.fillStyle = grad;
  ctx.beginPath();
  for (let i = 0; i < BAR_COUNT; i++) {
    const litCount = Math.round((monoLevels[i] * maxHeight) / segStep);
    if (litCount > 0) {
      const x = Math.floor(i * slotWidth + gap * 0.5);
      for (let s = 0; s < litCount; s++) {
        const y = baselineY - (s + 1) * segStep + segGap;
        if (y >= baselineY - maxHeight) {
          ctx.rect(x, y, barWidth, segHeight);
        }
      }
    }
  }
  ctx.fill();

  if (state.glow) {
    ctx.fillStyle = `rgb(${r}, ${g}, ${b})`;
    ctx.globalAlpha = prevAlpha * 0.92;
    ctx.beginPath();
    for (let i = 0; i < BAR_COUNT; i++) {
      const peakSeg = Math.round((barPeaks[i] * maxHeight) / segStep);
      if (peakSeg > 0) {
        const x = Math.floor(i * slotWidth + gap * 0.5);
        const y = Math.max(baselineY - maxHeight, baselineY - peakSeg * segStep + segGap);
        ctx.rect(x, y, barWidth, Math.max(2, Math.floor(segHeight * 0.7)));
      }
    }
    ctx.fill();
    ctx.globalAlpha = prevAlpha;
  }
}

export const bottomBarModes: {
  bars: AudioVisualizerModeRenderer;
  segments: AudioVisualizerModeRenderer;
} = {
  bars: { update: updateBarPeaks, draw: drawBars, reset: resetBarPeaks },
  segments: { update: updateBarPeaks, draw: drawSegmentedBars, reset: resetBarPeaks }
};

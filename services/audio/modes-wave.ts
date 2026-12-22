import { BAR_COUNT } from './modes-bars';
import type { AudioVisualizerModeRenderer, AudioVisualizerRuntime } from './visualizer-types';

function strokeGlowOverlay(
  ctx: CanvasRenderingContext2D, prevAlpha: number, darkAlpha: number,
  darkWidth: number, glowAlpha: number, glowWidth: number, rgbStr: string
): void {
  ctx.globalAlpha = prevAlpha * darkAlpha;
  ctx.lineWidth = darkWidth;
  ctx.strokeStyle = 'rgb(0, 0, 0)';
  ctx.stroke();

  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = prevAlpha * glowAlpha;
  ctx.lineWidth = glowWidth;
  ctx.strokeStyle = rgbStr;
  ctx.stroke();
  ctx.globalCompositeOperation = 'source-over';
}

function drawSymmetricBars(rt: AudioVisualizerRuntime): void {
  const { canvas, ctx, state, monoLevels, maxHeight, bottomOffset } = rt;
  const width = canvas.width;
  const halfMax = maxHeight * 0.5;
  const centerY = canvas.height - bottomOffset - halfMax;
  const slotWidth = width / BAR_COUNT;
  const gap = Math.max(1, Math.floor(slotWidth * 0.25));
  const barWidth = Math.max(1, Math.floor(slotWidth - gap));
  const [r, g, b] = rt.theme.getActiveColorComponents(rt);
  const prevAlpha = ctx.globalAlpha;

  if (state.glow) {
    ctx.globalAlpha = prevAlpha * 0.2;
    ctx.fillStyle = 'rgb(0, 0, 0)';
    ctx.beginPath();
    for (let i = 0; i < BAR_COUNT; i++) {
      const h = Math.round(monoLevels[i] * halfMax);
      if (h > 0) {
        const x = Math.floor(i * slotWidth + gap * 0.5);
        ctx.rect(x - 1, centerY - h - 1, barWidth + 2, h * 2 + 2);
      }
    }
    ctx.fill();
    ctx.globalAlpha = prevAlpha;
  }

  const grad = rt.theme.getSymmetricGradient(rt, centerY, halfMax);
  if (grad) ctx.fillStyle = grad;
  ctx.beginPath();
  for (let i = 0; i < BAR_COUNT; i++) {
    const h = Math.round(monoLevels[i] * halfMax);
    if (h > 0) {
      const x = Math.floor(i * slotWidth + gap * 0.5);
      ctx.rect(x, centerY - h, barWidth, h * 2);
    }
  }
  ctx.fill();

  // Subtle center baseline
  ctx.globalAlpha = prevAlpha * 0.25;
  ctx.fillStyle = `rgb(${r}, ${g}, ${b})`;
  ctx.fillRect(0, Math.round(centerY), width, 1);
  ctx.globalAlpha = prevAlpha;
}

/** Trace a smooth mirrored quadratic stereo curve across the canvas width. */
export function traceMirroredWavePath(
  ctx: CanvasRenderingContext2D, width: number, baselineY: number,
  maxHeight: number, levels: ReadonlyArray<number>
): void {
  const halfWidth = width / 2;
  const step = halfWidth / (BAR_COUNT - 1);
  ctx.beginPath();
  ctx.moveTo(0, baselineY);

  let prevX = 0;
  let prevY = baselineY - levels[63] * maxHeight;
  ctx.lineTo(prevX, prevY);
  for (let i = 1; i < BAR_COUNT; i++) {
    const x = i * step;
    const y = baselineY - levels[63 - i] * maxHeight;
    ctx.quadraticCurveTo(prevX, prevY, (prevX + x) * 0.5, (prevY + y) * 0.5);
    prevX = x;
    prevY = y;
  }
  ctx.lineTo(halfWidth, prevY);

  for (let i = 0; i < BAR_COUNT; i++) {
    const x = halfWidth + i * step;
    const y = baselineY - levels[64 + i] * maxHeight;
    ctx.quadraticCurveTo(prevX, prevY, (prevX + x) * 0.5, (prevY + y) * 0.5);
    prevX = x;
    prevY = y;
  }
  ctx.lineTo(width, prevY);
}

function drawMirroredWave(rt: AudioVisualizerRuntime): void {
  const { canvas, ctx, state, levels, maxHeight, bottomOffset } = rt;
  const width = canvas.width;
  const baselineY = canvas.height - bottomOffset;
  const [r, g, b] = rt.theme.getActiveColorComponents(rt);
  const rgbStr = `rgb(${r}, ${g}, ${b})`;
  const prevAlpha = ctx.globalAlpha;

  traceMirroredWavePath(ctx, width, baselineY, maxHeight, levels);
  ctx.lineTo(width, baselineY);
  ctx.closePath();

  const grad = rt.theme.getVerticalGradient(rt, maxHeight, bottomOffset);
  if (grad) ctx.fillStyle = grad;
  ctx.fill();

  if (state.glow) {
    traceMirroredWavePath(ctx, width, baselineY, maxHeight, levels);
    strokeGlowOverlay(ctx, prevAlpha, 0.2, 4, 0.24, 7, rgbStr);
  }

  ctx.globalAlpha = prevAlpha * 0.92;
  ctx.lineWidth = 2;
  ctx.strokeStyle = rgbStr;
  ctx.stroke();
  ctx.globalAlpha = prevAlpha;
}

function drawSpectrumLine(rt: AudioVisualizerRuntime): void {
  const { canvas, ctx, state, levels, monoLevels, maxHeight, bottomOffset } = rt;
  const width = canvas.width;
  const baselineY = canvas.height - bottomOffset;
  const halfWidth = width / 2;
  const step = halfWidth / (BAR_COUNT - 1);
  const [r, g, b] = rt.theme.getActiveColorComponents(rt);
  const rgbStr = `rgb(${r}, ${g}, ${b})`;
  const prevAlpha = ctx.globalAlpha;

  traceMirroredWavePath(ctx, width, baselineY, maxHeight, levels);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  if (state.glow) {
    strokeGlowOverlay(ctx, prevAlpha, 0.18, 4.5, 0.28, 7, rgbStr);
  }

  ctx.globalAlpha = prevAlpha * 0.95;
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = rgbStr;
  ctx.stroke();

  // Secondary subtle mono inner trace for depth
  ctx.beginPath();
  let prevX = 0;
  let prevY = baselineY - monoLevels[BAR_COUNT - 1] * maxHeight * 0.55;
  ctx.moveTo(prevX, prevY);
  for (let i = 1; i < BAR_COUNT; i++) {
    const x = i * step;
    const y = baselineY - monoLevels[BAR_COUNT - 1 - i] * maxHeight * 0.55;
    ctx.quadraticCurveTo(prevX, prevY, (prevX + x) * 0.5, (prevY + y) * 0.5);
    prevX = x;
    prevY = y;
  }
  for (let i = 0; i < BAR_COUNT; i++) {
    const x = halfWidth + i * step;
    const y = baselineY - monoLevels[i] * maxHeight * 0.55;
    ctx.quadraticCurveTo(prevX, prevY, (prevX + x) * 0.5, (prevY + y) * 0.5);
    prevX = x;
    prevY = y;
  }
  ctx.lineTo(width, prevY);
  ctx.globalAlpha = prevAlpha * 0.4;
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.lineCap = 'butt';
  ctx.lineJoin = 'miter';
  ctx.globalAlpha = prevAlpha;
}

export const bottomWaveModes: Record<'mirrorbars' | 'wave' | 'line', AudioVisualizerModeRenderer> = {
  mirrorbars: { draw: drawSymmetricBars },
  wave: { draw: drawMirroredWave },
  line: { draw: drawSpectrumLine }
};

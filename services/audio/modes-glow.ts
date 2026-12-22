import type { AudioVisualizerModeRenderer, AudioVisualizerRuntime } from './visualizer-types';

function drawBassGlow(rt: AudioVisualizerRuntime): void {
  const { canvas, ctx, bassLevel } = rt;
  if (bassLevel <= 0.002) return;
  const glowHeight = Math.round(canvas.height * (0.2 + 0.35 * bassLevel));
  const grad = rt.theme.getVerticalGradient(rt, glowHeight);
  if (!grad) return;
  const prevAlpha = ctx.globalAlpha;
  ctx.globalAlpha = prevAlpha * Math.min(1, bassLevel * 1.15);
  ctx.fillStyle = grad;
  ctx.fillRect(0, canvas.height - glowHeight, canvas.width, glowHeight);
  ctx.globalAlpha = prevAlpha;
}

function drawEdgeVignette(rt: AudioVisualizerRuntime): void {
  const { canvas, ctx, bassLevel } = rt;
  if (bassLevel <= 0.002) return;
  const minDim = Math.min(canvas.width, canvas.height);
  const depth = Math.max(40, Math.round(minDim * 0.22));
  const grads = rt.theme.getVignetteGradients(rt, depth);
  if (!grads) return;

  const prevAlpha = ctx.globalAlpha;
  ctx.globalAlpha = prevAlpha * Math.min(1, bassLevel * 1.15);

  ctx.fillStyle = grads.top;
  ctx.fillRect(0, 0, canvas.width, depth);

  ctx.fillStyle = grads.bottom;
  ctx.fillRect(0, canvas.height - depth, canvas.width, depth);

  ctx.fillStyle = grads.left;
  ctx.fillRect(0, 0, depth, canvas.height);

  ctx.fillStyle = grads.right;
  ctx.fillRect(canvas.width - depth, 0, depth, canvas.height);

  ctx.globalAlpha = prevAlpha;
}

export const glowModes: {
  glow: AudioVisualizerModeRenderer;
  vignette: AudioVisualizerModeRenderer;
} = {
  glow: { draw: drawBassGlow },
  vignette: { draw: drawEdgeVignette }
};

import type { AudioVisualizerModeRenderer, AudioVisualizerRuntime } from './visualizer-types';

// Pre-allocated polar ring coordinates (128 points around the orb)
const ORB_POINTS = 128;
const orbX = new Float64Array(ORB_POINTS);
const orbY = new Float64Array(ORB_POINTS);

function drawCenteredOrb(rt: AudioVisualizerRuntime): void {
  const { canvas, ctx, state, levels, bassLevel } = rt;
  const cx = canvas.width * 0.5;
  const cy = canvas.height * 0.44;
  const minDim = Math.min(canvas.width, canvas.height);
  const baseRadius = minDim * (0.06 + (state.heightPct / 100) * 0.35);
  const pulseRadius = baseRadius * (1 + bassLevel * 0.16);
  const maxSpike = baseRadius * 0.78;
  const haloRadius = baseRadius * 1.95;
  const [r, g, b] = rt.theme.getActiveColorComponents(rt);
  const prevAlpha = ctx.globalAlpha;

  // 1. Bass-reactive radial halo
  const haloScale = 0.85 + bassLevel * 0.35;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(haloScale, haloScale);
  if (state.glow) {
    ctx.globalCompositeOperation = 'lighter';
  }
  ctx.globalAlpha = prevAlpha * (0.45 + bassLevel * 0.55);
  const grad = rt.theme.getOrbRadialGradient(rt, haloRadius);
  if (grad) {
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, haloRadius, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // 2. Compute 128 symmetric polar points around the circle (bass at top, treble at bottom)
  const halfCount = 64;
  const angleStep = Math.PI / halfCount;
  for (let i = 0; i < halfCount; i++) {
    const rightAngle = -Math.PI * 0.5 + i * angleStep;
    const rightRadius = pulseRadius + levels[64 + i] * maxSpike;
    orbX[i] = cx + Math.cos(rightAngle) * rightRadius;
    orbY[i] = cy + Math.sin(rightAngle) * rightRadius;

    const leftIdx = 63 - i;
    const leftAngle = Math.PI * 0.5 + i * angleStep;
    const leftRadius = pulseRadius + levels[leftIdx] * maxSpike;
    orbX[halfCount + i] = cx + Math.cos(leftAngle) * leftRadius;
    orbY[halfCount + i] = cy + Math.sin(leftAngle) * leftRadius;
  }

  // 3. Smooth closed polar wave
  ctx.beginPath();
  const startMidX = (orbX[ORB_POINTS - 1] + orbX[0]) * 0.5;
  const startMidY = (orbY[ORB_POINTS - 1] + orbY[0]) * 0.5;
  ctx.moveTo(startMidX, startMidY);
  for (let i = 0; i < ORB_POINTS; i++) {
    const next = (i + 1) % ORB_POINTS;
    const midX = (orbX[i] + orbX[next]) * 0.5;
    const midY = (orbY[i] + orbY[next]) * 0.5;
    ctx.quadraticCurveTo(orbX[i], orbY[i], midX, midY);
  }
  ctx.closePath();

  ctx.globalAlpha = prevAlpha * 0.25;
  ctx.fillStyle = `rgb(${r}, ${g}, ${b})`;
  ctx.fill();

  if (state.glow) {
    ctx.globalAlpha = prevAlpha * 0.2;
    ctx.lineWidth = 4;
    ctx.strokeStyle = 'rgb(0, 0, 0)';
    ctx.stroke();

    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = prevAlpha * 0.22;
    ctx.lineWidth = 6;
    ctx.strokeStyle = `rgb(${r}, ${g}, ${b})`;
    ctx.stroke();
    ctx.globalCompositeOperation = 'source-over';
  }

  ctx.globalAlpha = prevAlpha * 0.9;
  ctx.lineWidth = 2;
  ctx.strokeStyle = `rgb(${r}, ${g}, ${b})`;
  ctx.stroke();

  // 4. Radial frequency ticks + inner core ring
  ctx.beginPath();
  for (let i = 0; i < halfCount; i++) {
    const rightAngle = -Math.PI * 0.5 + i * angleStep;
    const cosR = Math.cos(rightAngle);
    const sinR = Math.sin(rightAngle);
    const rOuter = pulseRadius + levels[64 + i] * maxSpike * 0.85;
    ctx.moveTo(cx + cosR * pulseRadius, cy + sinR * pulseRadius);
    ctx.lineTo(cx + cosR * rOuter, cy + sinR * rOuter);

    const leftAngle = -Math.PI * 0.5 - i * angleStep;
    const cosL = Math.cos(leftAngle);
    const sinL = Math.sin(leftAngle);
    const lOuter = pulseRadius + levels[i] * maxSpike * 0.85;
    ctx.moveTo(cx + cosL * pulseRadius, cy + sinL * pulseRadius);
    ctx.lineTo(cx + cosL * lOuter, cy + sinL * lOuter);
  }
  ctx.globalAlpha = prevAlpha * 0.45;
  ctx.lineWidth = Math.max(1.5, minDim * 0.0022);
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(cx, cy, pulseRadius, 0, Math.PI * 2);
  ctx.globalAlpha = prevAlpha * 0.85;
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.globalAlpha = prevAlpha;
}

export const orbModes: { orb: AudioVisualizerModeRenderer } = {
  orb: { draw: drawCenteredOrb }
};

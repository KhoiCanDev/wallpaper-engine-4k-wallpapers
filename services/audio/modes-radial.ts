import type { AudioVisualizerModeRenderer, AudioVisualizerRuntime } from './visualizer-types';

const RADIAL_POINTS = 128;
const radialCos = new Float64Array(RADIAL_POINTS);
const radialSin = new Float64Array(RADIAL_POINTS);
for (let i = 0; i < 64; i++) {
  const angleStep = Math.PI / 64;
  const rightAngle = -Math.PI * 0.5 + i * angleStep;
  radialCos[i] = Math.cos(rightAngle);
  radialSin[i] = Math.sin(rightAngle);
  const leftAngle = Math.PI * 0.5 + i * angleStep;
  radialCos[64 + i] = Math.cos(leftAngle);
  radialSin[64 + i] = Math.sin(leftAngle);
}

// Pre-allocated beat ripple pool
const MAX_RINGS = 8;
const ringActive = new Uint8Array(MAX_RINGS);
const ringRadius = new Float64Array(MAX_RINGS);
const ringAlpha = new Float64Array(MAX_RINGS);
const ringSpeed = new Float64Array(MAX_RINGS);
let prevBassLevel = 0;
let ringCooldown = 0;

function strokeCurrentPathWithGlow(
  ctx: CanvasRenderingContext2D, baseAlpha: number, darkAlpha: number,
  darkWidth: number, glowAlpha: number, glowWidth: number, rgbStr: string
): void {
  ctx.globalAlpha = baseAlpha * darkAlpha;
  ctx.lineWidth = darkWidth;
  ctx.strokeStyle = 'rgb(0, 0, 0)';
  ctx.stroke();

  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = baseAlpha * glowAlpha;
  ctx.lineWidth = glowWidth;
  ctx.strokeStyle = rgbStr;
  ctx.stroke();
  ctx.globalCompositeOperation = 'source-over';
}

function drawRadialBars(rt: AudioVisualizerRuntime): void {
  const { canvas, ctx, state, levels, bassLevel } = rt;
  const cx = canvas.width * 0.5;
  const cy = canvas.height * 0.44;
  const minDim = Math.min(canvas.width, canvas.height);
  const baseRadius = minDim * (0.07 + (state.heightPct / 100) * 0.35);
  const pulseRadius = baseRadius * (1 + bassLevel * 0.12);
  const maxBarLen = baseRadius * 0.85;
  const baseLineWidth = Math.max(2, (Math.PI * 2 * baseRadius) / 220);
  const [r, g, b] = rt.theme.getActiveColorComponents(rt);
  const rgbStr = `rgb(${r}, ${g}, ${b})`;
  const prevAlpha = ctx.globalAlpha;

  ctx.lineCap = 'round';
  ctx.beginPath();
  for (let i = 0; i < 64; i++) {
    const rightLen = Math.max(2, levels[64 + i] * maxBarLen);
    const cosR = radialCos[i];
    const sinR = radialSin[i];
    ctx.moveTo(cx + cosR * pulseRadius, cy + sinR * pulseRadius);
    ctx.lineTo(cx + cosR * (pulseRadius + rightLen), cy + sinR * (pulseRadius + rightLen));

    const leftLen = Math.max(2, levels[63 - i] * maxBarLen);
    const cosL = radialCos[64 + i];
    const sinL = radialSin[64 + i];
    ctx.moveTo(cx + cosL * pulseRadius, cy + sinL * pulseRadius);
    ctx.lineTo(cx + cosL * (pulseRadius + leftLen), cy + sinL * (pulseRadius + leftLen));
  }

  if (state.glow) {
    strokeCurrentPathWithGlow(ctx, prevAlpha, 0.2, baseLineWidth + 2, 0.2, baseLineWidth * 2.6, rgbStr);
  }

  ctx.strokeStyle = rgbStr;
  ctx.lineWidth = baseLineWidth;
  ctx.globalAlpha = prevAlpha * 0.92;
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(cx, cy, pulseRadius * 0.96, 0, Math.PI * 2);
  ctx.globalAlpha = prevAlpha * 0.4;
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.lineCap = 'butt';
  ctx.globalAlpha = prevAlpha;
}

function updateBeatRipples(rt: AudioVisualizerRuntime): boolean {
  const { canvas, state, bassLevel, elapsed, receiving } = rt;
  let hasChanges = false;
  if (ringCooldown > 0) ringCooldown = Math.max(0, ringCooldown - elapsed);

  const minDim = Math.min(canvas.width, canvas.height);
  const maxRadius = minDim * (0.18 + (state.heightPct / 100) * 0.7);
  const bassJump = bassLevel - prevBassLevel;
  prevBassLevel = bassLevel;

  if (receiving && ringCooldown <= 0 && bassLevel > 0.14 && bassJump > 0.035) {
    for (let i = 0; i < MAX_RINGS; i++) {
      if (!ringActive[i]) {
        ringActive[i] = 1;
        ringRadius[i] = minDim * 0.04;
        ringAlpha[i] = Math.min(1, 0.5 + bassLevel * 0.5);
        ringSpeed[i] = maxRadius * (0.45 + bassLevel * 0.55);
        ringCooldown = 0.18;
        hasChanges = true;
        break;
      }
    }
  }

  for (let i = 0; i < MAX_RINGS; i++) {
    if (!ringActive[i]) continue;
    ringRadius[i] += ringSpeed[i] * elapsed;
    ringAlpha[i] -= 0.48 * elapsed;
    if (ringAlpha[i] <= 0.01 || ringRadius[i] >= maxRadius) {
      ringActive[i] = 0;
      ringAlpha[i] = 0;
    }
    hasChanges = true;
  }

  return hasChanges;
}

function drawBeatRipples(rt: AudioVisualizerRuntime): void {
  const { canvas, ctx, state, bassLevel } = rt;
  const cx = canvas.width * 0.5;
  const cy = canvas.height * 0.44;
  const minDim = Math.min(canvas.width, canvas.height);
  const baseLineWidth = Math.max(2, minDim * 0.0025);
  const [r, g, b] = rt.theme.getActiveColorComponents(rt);
  const rgbStr = `rgb(${r}, ${g}, ${b})`;
  const prevAlpha = ctx.globalAlpha;

  const drawRing = (radius: number, alpha: number): void => {
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    if (state.glow) {
      strokeCurrentPathWithGlow(ctx, alpha, 0.18, baseLineWidth + 2, 0.24, baseLineWidth * 2.8, rgbStr);
    }
    ctx.globalAlpha = alpha;
    ctx.lineWidth = baseLineWidth;
    ctx.strokeStyle = rgbStr;
    ctx.stroke();
  };

  for (let i = 0; i < MAX_RINGS; i++) {
    if (ringActive[i]) drawRing(ringRadius[i], prevAlpha * Math.max(0, ringAlpha[i]));
  }
  if (bassLevel > 0.002) {
    drawRing(minDim * 0.035 * (1 + bassLevel * 0.4), prevAlpha * Math.min(0.85, 0.2 + bassLevel * 0.65));
  }
  ctx.globalAlpha = prevAlpha;
}

function resetBeatRipples(): void {
  ringActive.fill(0);
  prevBassLevel = 0;
  ringCooldown = 0;
}

export const radialModes: Record<'radial' | 'rings', AudioVisualizerModeRenderer> = {
  radial: { draw: drawRadialBars },
  rings: { update: updateBeatRipples, draw: drawBeatRipples, reset: resetBeatRipples }
};

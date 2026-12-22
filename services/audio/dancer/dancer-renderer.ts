import type { AudioVisualizerRuntime } from '../visualizer-types';
import { PART_COUNT, jx, partDepth, partOrder, projectSkeleton25D, sScale, sx, sy } from './dancer-geometry';
import { getBeatPulse, getEnergy, getStageX, getStageZ } from './dancer-state';
import { clamp, poseCurrent } from './pose';

function drawTaperedCapsule(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  r1: number,
  x2: number,
  y2: number,
  r2: number
): void {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.sqrt(dx * dx + dy * dy);
  if (len < 0.5) {
    ctx.beginPath();
    ctx.arc(x1, y1, Math.max(r1, r2), 0, Math.PI * 2);
    ctx.fill();
    return;
  }
  const nx = -dy / len;
  const ny = dx / len;
  ctx.beginPath();
  ctx.moveTo(x1 + nx * r1, y1 + ny * r1);
  ctx.lineTo(x2 + nx * r2, y2 + ny * r2);
  ctx.arc(x2, y2, r2, Math.atan2(ny, nx), Math.atan2(-ny, -nx), true);
  ctx.lineTo(x1 - nx * r1, y1 - ny * r1);
  ctx.arc(x1, y1, r1, Math.atan2(-ny, -nx), Math.atan2(ny, nx), true);
  ctx.closePath();
  ctx.fill();
}

function drawTorsoVolumetric(
  ctx: CanvasRenderingContext2D,
  lSh: number,
  rSh: number,
  rHp: number,
  lHp: number,
  H: number,
  outlinePad: number
): void {
  const padSh = sScale[1] * (H * 0.036 + outlinePad);
  const padHp = sScale[0] * (H * 0.03 + outlinePad);

  drawTaperedCapsule(ctx, sx[1], sy[1], padSh, sx[0], sy[0], padHp);
  ctx.beginPath();
  ctx.moveTo(sx[lSh], sy[lSh] - outlinePad * 0.5);
  ctx.lineTo(sx[rSh], sy[rSh] - outlinePad * 0.5);
  ctx.lineTo(sx[rHp], sy[rHp] + outlinePad * 0.5);
  ctx.lineTo(sx[lHp], sy[lHp] + outlinePad * 0.5);
  ctx.closePath();
  ctx.fill();
}

function drawPart(
  ctx: CanvasRenderingContext2D,
  partId: number,
  H: number,
  baseR: number,
  gR: number,
  gG: number,
  gB: number,
  isOutlinePass: boolean,
  prevAlpha: number
): void {
  const shade = isOutlinePass
    ? 1
    : clamp(0.78 + (partDepth[partId] / (0.28 * H)) * 0.24, 0.62, 1.05);
  if (!isOutlinePass) {
    const cr = Math.min(255, Math.round(gR * shade));
    const cg = Math.min(255, Math.round(gG * shade));
    const cb = Math.min(255, Math.round(gB * shade));
    ctx.fillStyle = `rgb(${cr}, ${cg}, ${cb})`;
    ctx.globalAlpha = prevAlpha * 0.96;
  }

  const pad = isOutlinePass ? Math.max(1.5, baseR * 0.35) : 0;

  if (partId === 0 || partId === 1) {
    const hip = partId === 0 ? 9 : 12;
    const knee = partId === 0 ? 10 : 13;
    const foot = partId === 0 ? 11 : 14;
    drawTaperedCapsule(ctx, sx[hip], sy[hip], baseR * 1.15 * sScale[hip] + pad, sx[knee], sy[knee], baseR * 0.92 * sScale[knee] + pad);
    drawTaperedCapsule(ctx, sx[knee], sy[knee], baseR * 0.92 * sScale[knee] + pad, sx[foot], sy[foot], baseR * 0.78 * sScale[foot] + pad);
  } else if (partId === 3 || partId === 4) {
    const sh = partId === 3 ? 3 : 6;
    const el = partId === 3 ? 4 : 7;
    const hd = partId === 3 ? 5 : 8;
    drawTaperedCapsule(ctx, sx[sh], sy[sh], baseR * 0.95 * sScale[sh] + pad, sx[el], sy[el], baseR * 0.78 * sScale[el] + pad);
    drawTaperedCapsule(ctx, sx[el], sy[el], baseR * 0.78 * sScale[el] + pad, sx[hd], sy[hd], baseR * 0.68 * sScale[hd] + pad);
  } else if (partId === 2) {
    drawTorsoVolumetric(ctx, 3, 6, 12, 9, H, pad + baseR * 0.65);
  } else if (partId === 5) {
    const headR = H * 0.095 * sScale[2] + pad;
    ctx.beginPath();
    ctx.arc(sx[2], sy[2], headR, 0, Math.PI * 2);
    ctx.fill();

    if (!isOutlinePass) {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.25)';
      ctx.beginPath();
      ctx.arc(sx[2] - headR * 0.28, sy[2] - headR * 0.28, headR * 0.34, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

export function drawDancer(rt: AudioVisualizerRuntime): void {
  const { canvas, ctx, state, maxHeight, bottomOffset, bassLevel } = rt;
  const [r, g, b] = rt.theme.getActiveColorComponents(rt);
  const prevAlpha = ctx.globalAlpha;

  const H = Math.max(56, maxHeight);
  const baseR = Math.max(1.8, H * 0.026);
  const baselineY = canvas.height - bottomOffset - baseR * 1.5;
  const anchorX = canvas.width * getStageX();
  const anchorZ = getStageZ() * H;

  const floorScale = projectSkeleton25D(H, anchorX, anchorZ, baselineY);
  const pelX = jx[0];

  const energy = getEnergy();
  const beatPulse = getBeatPulse();
  const hopFactor = Math.max(0.55, 1 - Math.max(0, poseCurrent[1]) * 3);
  const shadowR = H * 0.19 * floorScale * hopFactor;
  ctx.save();
  ctx.translate(anchorX + pelX * floorScale, baselineY + baseR * 0.8);
  ctx.scale(1, 0.25);
  ctx.globalAlpha = prevAlpha * 0.28 * hopFactor;
  ctx.fillStyle = 'rgb(0, 0, 0)';
  ctx.beginPath();
  ctx.arc(0, 0, shadowR, 0, Math.PI * 2);
  ctx.fill();

  if (state.glow && (energy > 0.01 || beatPulse > 0.01)) {
    const spotR = H * (0.24 + bassLevel * 0.14 + beatPulse * 0.07) * floorScale;
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = prevAlpha * (0.2 + beatPulse * 0.25);
    ctx.fillStyle = `rgb(${r}, ${g}, ${b})`;
    ctx.beginPath();
    ctx.arc(0, 0, spotR, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  if (state.glow) {
    ctx.globalAlpha = prevAlpha * 0.28;
    ctx.fillStyle = 'rgb(0, 0, 0)';
    for (let i = 0; i < PART_COUNT; i++) {
      drawPart(ctx, partOrder[i], H, baseR, r, g, b, true, prevAlpha);
    }
  }

  for (let i = 0; i < PART_COUNT; i++) {
    drawPart(ctx, partOrder[i], H, baseR, r, g, b, false, prevAlpha);
  }

  ctx.globalAlpha = prevAlpha;
}

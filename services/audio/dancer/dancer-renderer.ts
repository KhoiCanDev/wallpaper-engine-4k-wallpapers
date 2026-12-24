import type { AudioVisualizerRuntime } from '../visualizer-types';
import { PART_COUNT, jx, jz, partDepth, partOrder, projectSkeleton25D, sScale, sx, sy } from './dancer-geometry';
import { getBeatPulse, getEnergy, getLegato, getStageX, getStageZ, getSwellEnergy } from './dancer-state';
import { getLegatoCurve } from './musicality';
import { clamp, poseCurrent } from './pose';

function rgbStr(r: number, g: number, b: number, mult: number, lift = 0, floor = 0): string {
  const k = 1 - lift;
  const cr = clamp(Math.round(Math.max(floor, r * mult) * k + 255 * lift), 0, 255);
  const cg = clamp(Math.round(Math.max(floor, g * mult) * k + 255 * lift), 0, 255);
  const cb = clamp(Math.round(Math.max(floor, b * mult) * k + 255 * lift), 0, 255);
  return `rgb(${cr}, ${cg}, ${cb})`;
}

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
    ctx.arc(x1, y1, Math.max(0.5, r1, r2), 0, Math.PI * 2);
    ctx.fill();
    return;
  }
  const nx = -dy / len;
  const ny = dx / len;
  const a = Math.atan2(ny, nx);
  const b = Math.atan2(-ny, -nx);
  ctx.beginPath();
  ctx.moveTo(x1 + nx * r1, y1 + ny * r1);
  ctx.lineTo(x2 + nx * r2, y2 + ny * r2);
  ctx.arc(x2, y2, Math.max(0.4, r2), a, b, true);
  ctx.lineTo(x1 - nx * r1, y1 - ny * r1);
  ctx.arc(x1, y1, Math.max(0.4, r1), b, a, true);
  ctx.closePath();
  ctx.fill();
}

function drawLimbHighlight(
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
  if (len < 2) return;
  // Offset slightly toward upper-left light source
  const ox = -r1 * 0.28;
  const oy = -r1 * 0.22;
  const sx1 = x1 + dx * 0.1 + ox;
  const sy1 = y1 + dy * 0.1 + oy;
  const sx2 = x1 + dx * 0.86 + ox * 0.7;
  const sy2 = y1 + dy * 0.86 + oy * 0.7;
  drawTaperedCapsule(ctx, sx1, sy1, r1 * 0.28, sx2, sy2, r2 * 0.24);
}

function drawSneaker(
  ctx: CanvasRenderingContext2D,
  kneeIdx: number,
  ankleIdx: number,
  toeIdx: number,
  baseR: number,
  gR: number,
  gG: number,
  gB: number,
  shade: number,
  pad: number,
  isOutlinePass: boolean,
  prevAlpha: number
): void {
  const sc = sScale[ankleIdx];
  const ax = sx[ankleIdx];
  const ay = sy[ankleIdx];
  const tx = sx[toeIdx];
  const ty = sy[toeIdx];
  let sux = ax - sx[kneeIdx];
  let suy = ay - sy[kneeIdx];
  const sLen = Math.sqrt(sux * sux + suy * suy) || 1;
  sux /= sLen;
  suy /= sLen;

  const fdx = tx - ax;
  const fdy = ty - ay;
  const airBlend = clamp(poseCurrent[ankleIdx === 11 ? 14 : 17] * 8, 0, 1);
  const downX = sux * airBlend;
  const downY = suy * airBlend + (1 - airBlend);

  const hx = ax - fdx * 0.32 + downX * baseR * 0.2 * sc;
  const hy = ay - fdy * 0.32 + downY * baseR * 0.2 * sc;
  const tipX = tx + downX * baseR * 0.22 * sc;
  const tipY = ty + downY * baseR * 0.22 * sc;

  const heelR = baseR * 0.96 * sc + pad;
  const toeR = baseR * 0.78 * sc + pad;
  const soleOff = baseR * 0.34 * sc;

  const midFootX = hx + (tipX - hx) * 0.52;
  const midFootY = hy + (tipY - hy) * 0.52;

  if (isOutlinePass) {
    drawTaperedCapsule(ctx, ax, ay, baseR * 0.88 * sc + pad, midFootX, midFootY, heelR * 0.85);
    drawTaperedCapsule(ctx, hx, hy, heelR, tipX, tipY, toeR);
    drawTaperedCapsule(
      ctx,
      hx + downX * soleOff,
      hy + downY * soleOff,
      baseR * 0.48 * sc + pad,
      tipX + downX * soleOff,
      tipY + downY * soleOff,
      baseR * 0.42 * sc + pad
    );
    return;
  }

  // Dark ankle cuff / sock collar
  ctx.fillStyle = rgbStr(gR, gG, gB, shade * 0.34, 0, 20);
  ctx.globalAlpha = prevAlpha;
  drawTaperedCapsule(ctx, ax - sux * baseR * 0.28 * sc, ay - suy * baseR * 0.28 * sc, baseR * 0.88 * sc, ax + downX * baseR * 0.14 * sc, ay + downY * baseR * 0.14 * sc, baseR * 0.92 * sc);

  // Sneaker upper in vibrant theme color
  ctx.fillStyle = rgbStr(gR, gG, gB, shade * 0.98, 0.06);
  drawTaperedCapsule(ctx, ax, ay, baseR * 0.86 * sc, midFootX, midFootY, heelR * 0.86);
  drawTaperedCapsule(ctx, hx, hy, heelR, tipX, tipY, toeR);

  // Bright contrasting sneaker midsole
  ctx.fillStyle = rgbStr(gR, gG, gB, shade, 0.75);
  drawTaperedCapsule(
    ctx,
    hx + downX * soleOff,
    hy + downY * soleOff,
    baseR * 0.42 * sc,
    tipX + downX * soleOff,
    tipY + downY * soleOff,
    baseR * 0.38 * sc
  );
}

function drawHoodieTorso(
  ctx: CanvasRenderingContext2D,
  H: number,
  baseR: number,
  gR: number,
  gG: number,
  gB: number,
  shade: number,
  pad: number,
  isOutlinePass: boolean,
  prevAlpha: number,
  energy: number,
  beatPulse: number
): void {
  const nx0 = sx[1];
  const ny0 = sy[1];
  const px0 = sx[0];
  const py0 = sy[0];
  let ux = px0 - nx0;
  let uy = py0 - ny0;
  const spineLen = Math.sqrt(ux * ux + uy * uy) || 1;
  ux /= spineLen;
  uy /= spineLen;
  const rx = -uy;
  const ry = ux;

  const shSpan = Math.hypot(sx[6] - sx[3], sy[6] - sy[3]) * 0.5;
  const hpSpan = Math.hypot(sx[12] - sx[9], sy[12] - sy[9]) * 0.5;
  const scSh = sScale[1];
  const scHp = sScale[0];

  // Elliptical 3D cross-section keeps realistic chest/waist depth through 90° profile spins
  const chestHalf = Math.hypot(shSpan * 0.96, H * 0.06 * scSh) + pad;
  const waistHalf = Math.hypot(hpSpan * 0.88, H * 0.048 * scHp) + pad;
  const hemHalf = Math.hypot(hpSpan * 1.06, H * 0.055 * scHp) + pad;

  const topX = nx0 + ux * H * 0.014 * scSh;
  const topY = ny0 + uy * H * 0.014 * scSh;
  const midX = nx0 + ux * spineLen * 0.58;
  const midY = ny0 + uy * spineLen * 0.58;
  const hemX = px0 + ux * H * 0.018 * scHp;
  const hemY = py0 + uy * H * 0.018 * scHp;

  // Pelvis / hip shorts bridge so leg sockets never show gaps on deep bends or freezes
  if (!isOutlinePass) {
    ctx.fillStyle = rgbStr(gR, gG, gB, shade * 0.44, 0, 24);
    ctx.globalAlpha = prevAlpha;
  }
  drawTaperedCapsule(ctx, sx[9], sy[9], baseR * 1.18 * scHp + pad, sx[12], sy[12], baseR * 1.18 * scHp + pad);

  if (!isOutlinePass) {
    ctx.fillStyle = rgbStr(gR, gG, gB, shade * 0.96, 0.04);
  }

  // Shoulder caps first so hoodie body blends seamlessly into shoulders
  const shCapR = baseR * 1.18 * scSh + pad;
  drawTaperedCapsule(ctx, sx[3], sy[3], shCapR, sx[6], sy[6], shCapR);

  // Sculpted V-taper hoodie silhouette with curved waist & overhanging hem
  ctx.beginPath();
  ctx.moveTo(topX - rx * chestHalf, topY - ry * chestHalf);
  ctx.quadraticCurveTo(topX - ux * H * 0.022 * scSh, topY - uy * H * 0.022 * scSh, topX + rx * chestHalf, topY + ry * chestHalf);
  ctx.quadraticCurveTo(midX + rx * waistHalf, midY + ry * waistHalf, hemX + rx * hemHalf, hemY + ry * hemHalf);
  ctx.quadraticCurveTo(hemX + ux * H * 0.028 * scHp, hemY + uy * H * 0.028 * scHp, hemX - rx * hemHalf, hemY - ry * hemHalf);
  ctx.quadraticCurveTo(midX - rx * waistHalf, midY - ry * waistHalf, topX - rx * chestHalf, topY - ry * chestHalf);
  ctx.closePath();
  ctx.fill();

  if (isOutlinePass) return;

  // Rim highlight along left/upper chest edge
  ctx.fillStyle = rgbStr(gR, gG, gB, shade, 0.48);
  ctx.globalAlpha = prevAlpha * 0.24;
  drawTaperedCapsule(
    ctx,
    topX - rx * chestHalf * 0.72,
    topY - ry * chestHalf * 0.72 + uy * spineLen * 0.08,
    baseR * 0.42 * scSh,
    hemX - rx * hemHalf * 0.72,
    hemY - ry * hemHalf * 0.72 - uy * spineLen * 0.1,
    baseR * 0.32 * scHp
  );

  // Subtle ribbed hoodie hem band at waist
  ctx.fillStyle = rgbStr(gR, gG, gB, shade * 0.68, 0, 26);
  ctx.globalAlpha = prevAlpha * 0.85;
  drawTaperedCapsule(
    ctx,
    hemX - rx * hemHalf * 0.86,
    hemY - ry * hemHalf * 0.86,
    baseR * 0.32 * scHp,
    hemX + rx * hemHalf * 0.86,
    hemY + ry * hemHalf * 0.86,
    baseR * 0.32 * scHp
  );

  const yaw = poseCurrent[4];
  const cosY = Math.cos(yaw);
  const sinY = Math.sin(yaw);

  if (cosY > -0.1) {
    const frontVis = clamp((cosY + 0.1) / 1.1, 0, 1);
    const shift = sinY * chestHalf * 0.52;

    // Subtle V-neck hood collar notch + short hoodie drawstrings
    const colX = topX + rx * shift * 0.75;
    const colY = topY + ry * shift * 0.75;
    ctx.fillStyle = rgbStr(gR, gG, gB, shade * 0.46, 0, 22);
    ctx.globalAlpha = prevAlpha * 0.85 * frontVis;
    ctx.beginPath();
    ctx.moveTo(colX - rx * chestHalf * 0.28, colY - ry * chestHalf * 0.28 - uy * baseR * 0.3 * scSh);
    ctx.quadraticCurveTo(colX + ux * baseR * 1.15 * scSh, colY + uy * baseR * 1.15 * scSh, colX + rx * chestHalf * 0.28, colY + ry * chestHalf * 0.28 - uy * baseR * 0.3 * scSh);
    ctx.closePath();
    ctx.fill();

    // Two crisp hoodie drawstrings
    if (frontVis > 0.35) {
      const strSpread = chestHalf * 0.14 * frontVis;
      const strLen = spineLen * 0.22;
      const sW = Math.max(0.9, baseR * 0.17 * scSh);
      ctx.fillStyle = rgbStr(gR, gG, gB, shade, 0.7);
      ctx.globalAlpha = prevAlpha * 0.75 * frontVis;
      drawTaperedCapsule(ctx, colX - rx * strSpread, colY - ry * strSpread + uy * baseR * 0.4 * scSh, sW, colX - rx * strSpread + ux * strLen, colY - ry * strSpread + uy * strLen, sW * 0.9);
      drawTaperedCapsule(ctx, colX + rx * strSpread, colY + ry * strSpread + uy * baseR * 0.4 * scSh, sW, colX + rx * strSpread + ux * strLen, colY + ry * strSpread + uy * strLen, sW * 0.9);
    }

    // Beat-reactive chest graphic bar
    const barHalf = chestHalf * (0.28 + beatPulse * 0.08) * frontVis;
    if (barHalf > 1.2) {
      const bx = nx0 + ux * spineLen * 0.36 + rx * shift;
      const by = ny0 + uy * spineLen * 0.36 + ry * shift;
      ctx.fillStyle = rgbStr(gR, gG, gB, shade, 0.68 + beatPulse * 0.25);
      ctx.globalAlpha = prevAlpha * (0.45 + energy * 0.34 + beatPulse * 0.2) * frontVis;
      drawTaperedCapsule(ctx, bx - rx * barHalf, by - ry * barHalf, baseR * 0.26 * scSh, bx + rx * barHalf, by + ry * barHalf, baseR * 0.26 * scSh);
    }
  } else {
    // Back-view draped hood V-detail when turned away
    const backVis = clamp((-cosY - 0.1) / 0.9, 0, 1);
    const hTipX = nx0 + ux * spineLen * 0.34 - rx * sinY * chestHalf * 0.35;
    const hTipY = ny0 + uy * spineLen * 0.34 - ry * sinY * chestHalf * 0.35;
    ctx.fillStyle = rgbStr(gR, gG, gB, shade * 0.56, 0, 24);
    ctx.globalAlpha = prevAlpha * 0.78 * backVis;
    ctx.beginPath();
    ctx.moveTo(topX - rx * chestHalf * 0.46, topY - ry * chestHalf * 0.46);
    ctx.quadraticCurveTo(hTipX, hTipY, topX + rx * chestHalf * 0.46, topY + ry * chestHalf * 0.46);
    ctx.closePath();
    ctx.fill();
  }
}

function drawEarcup(
  ctx: CanvasRenderingContext2D,
  cupIdx: number,
  headR: number,
  baseR: number,
  gR: number,
  gG: number,
  gB: number,
  shade: number,
  pad: number,
  isOutlinePass: boolean,
  prevAlpha: number,
  bassLevel: number,
  beatPulse: number,
  isNearSide: boolean
): void {
  const cx = sx[cupIdx];
  const cy = sy[cupIdx];
  const sc = sScale[cupIdx];
  const cupR = headR * 0.34 + pad;
  // Orient earcup along neck-to-head vertical axis
  let ux = sx[2] - sx[1];
  let uy = sy[2] - sy[1];
  const uLen = Math.sqrt(ux * ux + uy * uy) || 1;
  ux /= uLen;
  uy /= uLen;
  const halfH = headR * 0.2;

  if (isOutlinePass) {
    drawTaperedCapsule(ctx, cx - ux * halfH, cy - uy * halfH, cupR, cx + ux * halfH, cy + uy * halfH, cupR);
    return;
  }

  ctx.fillStyle = rgbStr(gR, gG, gB, shade * 0.32, 0, 18);
  ctx.globalAlpha = prevAlpha;
  drawTaperedCapsule(ctx, cx - ux * halfH, cy - uy * halfH, cupR, cx + ux * halfH, cy + uy * halfH, cupR);

  const showRing = isNearSide || jz[cupIdx] >= jz[2] - (headR / sScale[2]) * 0.35;
  if (showRing) {
    ctx.strokeStyle = rgbStr(gR, gG, gB, shade, 0.58 + beatPulse * 0.25);
    ctx.lineWidth = Math.max(1.1, baseR * 0.25 * sc);
    ctx.globalAlpha = prevAlpha * (0.55 + bassLevel * 0.25 + beatPulse * 0.2);
    ctx.beginPath();
    ctx.arc(cx, cy, Math.max(1, cupR * 0.6), 0, Math.PI * 2);
    ctx.stroke();
  }
}

function drawStreetHead(
  ctx: CanvasRenderingContext2D,
  H: number,
  baseR: number,
  gR: number,
  gG: number,
  gB: number,
  shade: number,
  pad: number,
  isOutlinePass: boolean,
  prevAlpha: number,
  bassLevel: number,
  beatPulse: number
): void {
  const hx = sx[2];
  const hy = sy[2];
  const sc = sScale[2];
  const headR = H * 0.076 * sc;

  // Neck connecting collar (1) to lower head (covered cleanly by the head sphere)
  const nDx = hx - sx[1];
  const nDy = hy - sy[1];
  if (!isOutlinePass) {
    ctx.fillStyle = rgbStr(gR, gG, gB, shade * 0.52, 0, 26);
    ctx.globalAlpha = prevAlpha;
  }
  drawTaperedCapsule(
    ctx,
    sx[1] + nDx * 0.08,
    sy[1] + nDy * 0.08,
    baseR * 0.78 * sScale[1] + pad,
    hx - nDx * 0.25,
    hy - nDy * 0.25,
    baseR * 0.72 * sc + pad
  );

  const leftInFront = jz[17] >= jz[18];
  const farCup = leftInFront ? 18 : 17;
  const nearCup = leftInFront ? 17 : 18;

  // Far headphone earcup behind head sphere
  drawEarcup(ctx, farCup, headR, baseR, gR, gG, gB, shade, pad, isOutlinePass, prevAlpha, bassLevel, beatPulse, false);

  // Head sphere
  if (!isOutlinePass) {
    ctx.fillStyle = rgbStr(gR, gG, gB, shade * 0.88, 0.1);
    ctx.globalAlpha = prevAlpha;
  }
  ctx.beginPath();
  ctx.arc(hx, hy, headR + pad, 0, Math.PI * 2);
  ctx.fill();

  // Headphone band arching over crown (joint 21)
  const midCupX = (sx[17] + sx[18]) * 0.5;
  const midCupY = (sy[17] + sy[18]) * 0.5;
  const ctrlX = sx[21] * 2 - midCupX;
  const ctrlY = sy[21] * 2 - midCupY;

  ctx.save();
  ctx.lineCap = 'round';
  ctx.strokeStyle = isOutlinePass ? 'rgb(0, 0, 0)' : rgbStr(gR, gG, gB, shade * 0.3, 0, 18);
  ctx.lineWidth = Math.max(1.8, baseR * 0.68 * sc + pad * 1.6);
  if (!isOutlinePass) ctx.globalAlpha = prevAlpha * 0.98;
  ctx.beginPath();
  ctx.moveTo(sx[17], sy[17]);
  ctx.quadraticCurveTo(ctrlX, ctrlY, sx[18], sy[18]);
  ctx.stroke();

  if (!isOutlinePass) {
    // Subtle specular highlight along headband crown
    ctx.strokeStyle = rgbStr(gR, gG, gB, shade, 0.5);
    ctx.lineWidth = Math.max(0.9, baseR * 0.22 * sc);
    ctx.globalAlpha = prevAlpha * 0.35;
    ctx.beginPath();
    ctx.moveTo(sx[17], sy[17]);
    ctx.quadraticCurveTo(ctrlX, ctrlY, sx[18], sy[18]);
    ctx.stroke();
  }
  ctx.restore();

  if (!isOutlinePass) {
    // Top-left specular highlight on head
    ctx.fillStyle = 'rgba(255, 255, 255, 0.24)';
    ctx.globalAlpha = prevAlpha * 0.9;
    ctx.beginPath();
    ctx.arc(hx - headR * 0.28, hy - headR * 0.3, headR * 0.3, 0, Math.PI * 2);
    ctx.fill();

    // 3D directional visor aligned cleanly to head tilt axis (avoids floor-horizon perspective skew)
    const rawWorldR = H * 0.076;
    const visorDepthNorm = ((jz[19] + jz[20]) * 0.5 - jz[2]) / Math.max(1, rawWorldR * 0.74);
    if (visorDepthNorm > -0.18) {
      const visAlpha = clamp((visorDepthNorm + 0.18) / 0.45, 0, 1);
      let hUpX2 = hx - sx[1];
      let hUpY2 = hy - sy[1];
      const hAxisLen = Math.hypot(hUpX2, hUpY2) || 1;
      hUpX2 /= hAxisLen;
      hUpY2 /= hAxisLen;
      const hRightX2 = -hUpY2;
      const hRightY2 = hUpX2;

      const yaw = poseCurrent[4];
      const pitchOff = clamp(Math.sin(poseCurrent[3]) * 0.22, -0.18, 0.22);
      const faceShift = Math.sin(yaw) * headR * 0.46;
      const halfSpan = headR * (0.18 + 0.38 * Math.max(0, Math.cos(yaw)));

      const vcx = hx + hRightX2 * faceShift + hUpX2 * headR * (-0.06 + pitchOff);
      const vcy = hy + hRightY2 * faceShift + hUpY2 * headR * (-0.06 + pitchOff);
      const vx1 = vcx - hRightX2 * halfSpan;
      const vy1 = vcy - hRightY2 * halfSpan;
      const vx2 = vcx + hRightX2 * halfSpan;
      const vy2 = vcy + hRightY2 * halfSpan;
      const visorR = headR * 0.21;

      ctx.fillStyle = rgbStr(gR, gG, gB, shade * 0.2, 0, 14);
      ctx.globalAlpha = prevAlpha * 0.96 * visAlpha;
      drawTaperedCapsule(ctx, vx1, vy1, visorR, vx2, vy2, visorR);

      // Glowing beat-reactive visor glint bar
      const gx1 = vx1 + (vx2 - vx1) * 0.16 - hUpX2 * visorR * 0.14;
      const gy1 = vy1 + (vy2 - vy1) * 0.16 - hUpY2 * visorR * 0.14;
      const gx2 = vx1 + (vx2 - vx1) * 0.84 - hUpX2 * visorR * 0.14;
      const gy2 = vy1 + (vy2 - vy1) * 0.84 - hUpY2 * visorR * 0.14;
      ctx.fillStyle = rgbStr(gR, gG, gB, shade, 0.7 + beatPulse * 0.25);
      ctx.globalAlpha = prevAlpha * (0.62 + beatPulse * 0.32) * visAlpha;
      drawTaperedCapsule(ctx, gx1, gy1, visorR * 0.36, gx2, gy2, visorR * 0.32);
    }
  }

  // Near headphone earcup drawn on top of head & visor edge
  drawEarcup(ctx, nearCup, headR, baseR, gR, gG, gB, shade, pad, isOutlinePass, prevAlpha, bassLevel, beatPulse, true);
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
  prevAlpha: number,
  bassLevel: number,
  energy: number,
  beatPulse: number
): void {
  const shade = isOutlinePass
    ? 1
    : clamp(0.8 + (partDepth[partId] / (0.28 * H)) * 0.24, 0.62, 1.06);
  const pad = isOutlinePass ? Math.max(1.4, baseR * 0.34) : 0;

  if (partId === 0 || partId === 1) {
    // Jogger legs + 3D sneakers
    const hip = partId === 0 ? 9 : 12;
    const knee = partId === 0 ? 10 : 13;
    const foot = partId === 0 ? 11 : 14;
    const toe = partId === 0 ? 15 : 16;

    const rHip = baseR * 1.24 * sScale[hip] + pad;
    const rKnee = baseR * 1.04 * sScale[knee] + pad;
    const rAnkle = baseR * 0.84 * sScale[foot] + pad;

    if (!isOutlinePass) {
      ctx.fillStyle = rgbStr(gR, gG, gB, shade * 0.46, 0, 24);
      ctx.globalAlpha = prevAlpha;
    }
    drawTaperedCapsule(ctx, sx[hip], sy[hip], rHip, sx[knee], sy[knee], rKnee);
    drawTaperedCapsule(ctx, sx[knee], sy[knee], rKnee, sx[foot], sy[foot], rAnkle);

    if (!isOutlinePass) {
      // Jogger rim / side-stripe highlight
      ctx.fillStyle = rgbStr(gR, gG, gB, shade, 0.38);
      ctx.globalAlpha = prevAlpha * 0.26;
      drawLimbHighlight(ctx, sx[hip], sy[hip], rHip, sx[knee], sy[knee], rKnee);
      drawLimbHighlight(ctx, sx[knee], sy[knee], rKnee, sx[foot], sy[foot], rAnkle);
    }

    drawSneaker(ctx, knee, foot, toe, baseR, gR, gG, gB, shade, pad, isOutlinePass, prevAlpha);
  } else if (partId === 3 || partId === 4) {
    // Hoodie sleeves + cuffs + hands
    const sh = partId === 3 ? 3 : 6;
    const el = partId === 3 ? 4 : 7;
    const hd = partId === 3 ? 5 : 8;

    const rSh = baseR * 1.08 * sScale[sh] + pad;
    const rEl = baseR * 0.9 * sScale[el] + pad;
    const rWr = baseR * 0.74 * sScale[hd] + pad;
    const rHand = baseR * 0.88 * sScale[hd] + pad;

    if (!isOutlinePass) {
      ctx.fillStyle = rgbStr(gR, gG, gB, shade * 0.94, 0.03);
      ctx.globalAlpha = prevAlpha;
    }
    drawTaperedCapsule(ctx, sx[sh], sy[sh], rSh, sx[el], sy[el], rEl);
    drawTaperedCapsule(ctx, sx[el], sy[el], rEl, sx[hd], sy[hd], rWr);

    if (isOutlinePass) {
      ctx.beginPath();
      ctx.arc(sx[hd], sy[hd], rHand, 0, Math.PI * 2);
      ctx.fill();
      return;
    }

    // Sleeve rim highlight
    ctx.fillStyle = rgbStr(gR, gG, gB, shade, 0.48);
    ctx.globalAlpha = prevAlpha * 0.24;
    drawLimbHighlight(ctx, sx[sh], sy[sh], rSh, sx[el], sy[el], rEl);

    // Dark wrist cuff just above hand
    const fdx = sx[hd] - sx[el];
    const fdy = sy[hd] - sy[el];
    ctx.fillStyle = rgbStr(gR, gG, gB, shade * 0.36, 0, 20);
    ctx.globalAlpha = prevAlpha * 0.95;
    drawTaperedCapsule(
      ctx,
      sx[hd] - fdx * 0.18,
      sy[hd] - fdy * 0.18,
      rWr * 1.05,
      sx[hd] - fdx * 0.05,
      sy[hd] - fdy * 0.05,
      rWr * 1.02
    );

    // Hand / glove mitt projected slightly past wrist
    const hLen = Math.hypot(fdx, fdy) || 1;
    const palmX = sx[hd] + (fdx / hLen) * baseR * 0.22 * sScale[hd];
    const palmY = sy[hd] + (fdy / hLen) * baseR * 0.22 * sScale[hd];
    ctx.fillStyle = rgbStr(gR, gG, gB, shade * 0.88, 0.22);
    ctx.globalAlpha = prevAlpha * 0.98;
    drawTaperedCapsule(ctx, sx[hd], sy[hd], rWr * 0.92, palmX, palmY, rHand);
  } else if (partId === 2) {
    drawHoodieTorso(ctx, H, baseR, gR, gG, gB, shade, pad, isOutlinePass, prevAlpha, energy, beatPulse);
  } else if (partId === 5) {
    drawStreetHead(ctx, H, baseR, gR, gG, gB, shade, pad, isOutlinePass, prevAlpha, bassLevel, beatPulse);
  }
}

function drawStageEffects(
  ctx: CanvasRenderingContext2D,
  anchorX: number,
  baselineY: number,
  pelX: number,
  floorScale: number,
  H: number,
  baseR: number,
  r: number,
  g: number,
  b: number,
  glow: boolean,
  prevAlpha: number,
  bassLevel: number,
  energy: number,
  beatPulse: number
): void {
  const hopFactor = Math.max(0.52, 1 - Math.max(0, poseCurrent[1]) * 2.8);
  const shadowR = H * 0.2 * floorScale * hopFactor;
  const stageCenterX = anchorX + pelX * floorScale;
  const stageCenterY = baselineY + baseR * 0.95;

  // Ground contact shadows under each sneaker when close to the floor
  const lGround = clamp(1 - poseCurrent[14] * 10, 0, 1);
  const rGround = clamp(1 - poseCurrent[17] * 10, 0, 1);
  ctx.fillStyle = 'rgb(0, 0, 0)';
  if (lGround > 0.05) {
    const lCx = (sx[11] + sx[15]) * 0.5;
    const lCy = Math.max(sy[11], sy[15]) + baseR * 0.55;
    ctx.save();
    ctx.translate(lCx, lCy);
    ctx.scale(1, 0.26);
    ctx.globalAlpha = prevAlpha * 0.24 * lGround;
    ctx.beginPath();
    ctx.arc(0, 0, baseR * 2.1 * sScale[11], 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  if (rGround > 0.05) {
    const rCx = (sx[14] + sx[16]) * 0.5;
    const rCy = Math.max(sy[14], sy[16]) + baseR * 0.55;
    ctx.save();
    ctx.translate(rCx, rCy);
    ctx.scale(1, 0.26);
    ctx.globalAlpha = prevAlpha * 0.24 * rGround;
    ctx.beginPath();
    ctx.arc(0, 0, baseR * 2.1 * sScale[14], 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  ctx.save();
  ctx.translate(stageCenterX, stageCenterY);
  ctx.scale(1, 0.24);

  // Soft main body shadow
  ctx.globalAlpha = prevAlpha * 0.26 * hopFactor;
  ctx.fillStyle = 'rgb(0, 0, 0)';
  ctx.beginPath();
  ctx.arc(0, 0, shadowR, 0, Math.PI * 2);
  ctx.fill();

  if (glow && (energy > 0.008 || beatPulse > 0.01)) {
    const spotR = H * (0.23 + bassLevel * 0.13 + beatPulse * 0.07) * floorScale;
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = `rgb(${r}, ${g}, ${b})`;

    // Outer & inner layered stage reflection glow (no blur/gradient allocations)
    ctx.globalAlpha = prevAlpha * (0.14 + energy * 0.12 + beatPulse * 0.14);
    ctx.beginPath();
    ctx.arc(0, 0, spotR, 0, Math.PI * 2);
    ctx.fill();

    ctx.globalAlpha = prevAlpha * (0.16 + beatPulse * 0.2);
    ctx.beginPath();
    ctx.arc(0, 0, spotR * 0.58, 0, Math.PI * 2);
    ctx.fill();

    // Expanding beat-pulse stage ring
    if (beatPulse > 0.04) {
      const ringProgress = 1 - beatPulse;
      const ringR = H * (0.19 + ringProgress * 0.27) * floorScale;
      ctx.strokeStyle = rgbStr(r, g, b, 1, 0.45);
      ctx.lineWidth = Math.max(2, baseR * 0.55);
      ctx.globalAlpha = prevAlpha * beatPulse * 0.42;
      ctx.beginPath();
      ctx.arc(0, 0, ringR, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
  ctx.restore();
}

export function drawDancer(rt: AudioVisualizerRuntime): void {
  const { canvas, ctx, state, maxHeight, bottomOffset, bassLevel } = rt;
  const [r, g, b] = rt.theme.getActiveColorComponents(rt);
  const prevAlpha = ctx.globalAlpha;

  const H = Math.max(56, maxHeight);
  const baseR = Math.max(1.8, H * 0.026);
  const baselineY = canvas.height - bottomOffset - baseR * 1.9;
  const anchorX = canvas.width * getStageX();
  const anchorZ = getStageZ() * H;

  const floorScale = projectSkeleton25D(H, anchorX, anchorZ, baselineY);
  const pelX = jx[0];
  const energy = getEnergy();
  const lc = getLegatoCurve(getLegato());
  const swellEnergy = getSwellEnergy();
  const beatPulse = getBeatPulse() * (1 - lc * 0.75);
  const auraEnergy = Math.min(1, energy * (1 - lc * 0.45) + swellEnergy * (lc * 0.65));

  drawStageEffects(
    ctx,
    anchorX,
    baselineY,
    pelX,
    floorScale,
    H,
    baseR,
    r,
    g,
    b,
    state.glow,
    prevAlpha,
    bassLevel,
    auraEnergy,
    beatPulse
  );

  // Crisp outer silhouette contour (stronger when glow is on, subtle otherwise for bright wallpaper contrast)
  ctx.globalAlpha = prevAlpha * (state.glow ? 0.34 : 0.2);
  ctx.fillStyle = 'rgb(0, 0, 0)';
  for (let i = 0; i < PART_COUNT; i++) {
    drawPart(ctx, partOrder[i], H, baseR, r, g, b, true, prevAlpha, bassLevel, auraEnergy, beatPulse);
  }

  for (let i = 0; i < PART_COUNT; i++) {
    drawPart(ctx, partOrder[i], H, baseR, r, g, b, false, prevAlpha, bassLevel, auraEnergy, beatPulse);
  }

  ctx.globalAlpha = prevAlpha;
}

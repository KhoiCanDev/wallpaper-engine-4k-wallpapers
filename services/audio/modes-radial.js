(function (AV) {
  AV.modes = AV.modes || {};

  // Pre-allocated polar ring coordinates (128 points around the orb/radial)
  const ORB_POINTS = 128;
  const orbX = new Float64Array(ORB_POINTS);
  const orbY = new Float64Array(ORB_POINTS);
  const radialCos = new Float64Array(ORB_POINTS);
  const radialSin = new Float64Array(ORB_POINTS);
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

  function drawCenteredOrb(rt) {
    const { canvas, ctx, state, levels, bassLevel } = rt;
    const cx = canvas.width * 0.5;
    const cy = canvas.height * 0.44;
    const minDim = Math.min(canvas.width, canvas.height);
    const baseRadius = minDim * (0.06 + (state.heightPct / 100) * 0.35);
    const pulseRadius = baseRadius * (1 + bassLevel * 0.16);
    const maxSpike = baseRadius * 0.78;
    const haloRadius = baseRadius * 1.95;
    const [r, g, b] = AV.theme.getActiveColorComponents(rt);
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
    ctx.fillStyle = AV.theme.getOrbRadialGradient(rt, haloRadius);
    ctx.beginPath();
    ctx.arc(0, 0, haloRadius, 0, Math.PI * 2);
    ctx.fill();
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

  function drawRadialBars(rt) {
    const { canvas, ctx, state, levels, bassLevel } = rt;
    const cx = canvas.width * 0.5;
    const cy = canvas.height * 0.44;
    const minDim = Math.min(canvas.width, canvas.height);
    const baseRadius = minDim * (0.07 + (state.heightPct / 100) * 0.35);
    const pulseRadius = baseRadius * (1 + bassLevel * 0.12);
    const maxBarLen = baseRadius * 0.85;
    const baseLineWidth = Math.max(2, (Math.PI * 2 * baseRadius) / 220);
    const [r, g, b] = AV.theme.getActiveColorComponents(rt);
    const prevAlpha = ctx.globalAlpha;

    ctx.lineCap = 'round';
    ctx.beginPath();
    for (let i = 0; i < 64; i++) {
      const rightLen = Math.max(2, levels[64 + i] * maxBarLen);
      const cosR = radialCos[i];
      const sinR = radialSin[i];
      ctx.moveTo(cx + cosR * pulseRadius, cy + sinR * pulseRadius);
      ctx.lineTo(cx + cosR * (pulseRadius + rightLen), cy + sinR * (pulseRadius + rightLen));

      const leftIdx = 63 - i;
      const leftLen = Math.max(2, levels[leftIdx] * maxBarLen);
      const cosL = radialCos[64 + i];
      const sinL = radialSin[64 + i];
      ctx.moveTo(cx + cosL * pulseRadius, cy + sinL * pulseRadius);
      ctx.lineTo(cx + cosL * (pulseRadius + leftLen), cy + sinL * (pulseRadius + leftLen));
    }

    if (state.glow) {
      ctx.globalAlpha = prevAlpha * 0.2;
      ctx.lineWidth = baseLineWidth + 2;
      ctx.strokeStyle = 'rgb(0, 0, 0)';
      ctx.stroke();

      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = prevAlpha * 0.2;
      ctx.lineWidth = baseLineWidth * 2.6;
      ctx.strokeStyle = `rgb(${r}, ${g}, ${b})`;
      ctx.stroke();
      ctx.globalCompositeOperation = 'source-over';
    }

    ctx.strokeStyle = `rgb(${r}, ${g}, ${b})`;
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

  function updateBeatRipples(rt) {
    const { canvas, state, bassLevel, elapsed, receiving } = rt;
    let hasChanges = false;
    if (ringCooldown > 0) {
      ringCooldown = Math.max(0, ringCooldown - elapsed);
    }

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

  function strokeRingWithGlow(ctx, cx, cy, radius, baseLineWidth, alpha, rgbStr, useGlow) {
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);

    if (useGlow) {
      ctx.globalAlpha = alpha * 0.18;
      ctx.lineWidth = baseLineWidth + 2;
      ctx.strokeStyle = 'rgb(0, 0, 0)';
      ctx.stroke();

      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = alpha * 0.24;
      ctx.lineWidth = baseLineWidth * 2.8;
      ctx.strokeStyle = rgbStr;
      ctx.stroke();
      ctx.globalCompositeOperation = 'source-over';
    }

    ctx.globalAlpha = alpha;
    ctx.lineWidth = baseLineWidth;
    ctx.strokeStyle = rgbStr;
    ctx.stroke();
  }

  function drawBeatRipples(rt) {
    const { canvas, ctx, state, bassLevel } = rt;
    const cx = canvas.width * 0.5;
    const cy = canvas.height * 0.44;
    const minDim = Math.min(canvas.width, canvas.height);
    const baseLineWidth = Math.max(2, minDim * 0.0025);
    const [r, g, b] = AV.theme.getActiveColorComponents(rt);
    const rgbStr = `rgb(${r}, ${g}, ${b})`;
    const prevAlpha = ctx.globalAlpha;

    for (let i = 0; i < MAX_RINGS; i++) {
      if (!ringActive[i]) continue;
      strokeRingWithGlow(
        ctx,
        cx,
        cy,
        ringRadius[i],
        baseLineWidth,
        prevAlpha * Math.max(0, ringAlpha[i]),
        rgbStr,
        state.glow
      );
    }

    if (bassLevel > 0.002) {
      const coreRadius = minDim * 0.035 * (1 + bassLevel * 0.4);
      strokeRingWithGlow(
        ctx,
        cx,
        cy,
        coreRadius,
        baseLineWidth,
        prevAlpha * Math.min(0.85, 0.2 + bassLevel * 0.65),
        rgbStr,
        state.glow
      );
    }

    ctx.globalAlpha = prevAlpha;
  }

  function resetBeatRipples() {
    ringActive.fill(0);
    prevBassLevel = 0;
    ringCooldown = 0;
  }

  AV.modes.orb = { draw: drawCenteredOrb };
  AV.modes.radial = { draw: drawRadialBars };
  AV.modes.rings = { update: updateBeatRipples, draw: drawBeatRipples, reset: resetBeatRipples };
})((window.AudioVisualizerRegistry = window.AudioVisualizerRegistry || {}));

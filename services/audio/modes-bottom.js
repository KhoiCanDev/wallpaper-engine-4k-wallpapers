(function (AV) {
  AV.modes = AV.modes || {};

  const BAR_COUNT = 64;
  const barPeaks = new Float64Array(BAR_COUNT);
  const barPeakTimers = new Float64Array(BAR_COUNT);

  function updateBarPeaks(rt) {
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

  function resetBarPeaks() {
    barPeaks.fill(0);
    barPeakTimers.fill(0);
  }

  function drawBars(rt) {
    const { canvas, ctx, state, monoLevels, maxHeight, bottomOffset } = rt;
    const width = canvas.width;
    const baselineY = canvas.height - bottomOffset;
    const slotWidth = width / BAR_COUNT;
    const gap = Math.max(1, Math.floor(slotWidth * 0.25));
    const barWidth = Math.max(1, Math.floor(slotWidth - gap));
    const [r, g, b] = AV.theme.getActiveColorComponents(rt);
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

    ctx.fillStyle = AV.theme.getVerticalGradient(rt, maxHeight, bottomOffset);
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

  function drawSegmentedBars(rt) {
    const { canvas, ctx, state, monoLevels, maxHeight, bottomOffset } = rt;
    const width = canvas.width;
    const baselineY = canvas.height - bottomOffset;
    const slotWidth = width / BAR_COUNT;
    const gap = Math.max(1, Math.floor(slotWidth * 0.25));
    const barWidth = Math.max(1, Math.floor(slotWidth - gap));
    const segStep = Math.max(4, Math.round(maxHeight / 18));
    const segGap = Math.max(1, Math.floor(segStep * 0.3));
    const segHeight = Math.max(2, segStep - segGap);
    const [r, g, b] = AV.theme.getActiveColorComponents(rt);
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

    ctx.fillStyle = AV.theme.getVerticalGradient(rt, maxHeight, bottomOffset);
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

  function drawSymmetricBars(rt) {
    const { canvas, ctx, state, monoLevels, maxHeight, bottomOffset } = rt;
    const width = canvas.width;
    const halfMax = maxHeight * 0.5;
    const centerY = canvas.height - bottomOffset - halfMax;
    const slotWidth = width / BAR_COUNT;
    const gap = Math.max(1, Math.floor(slotWidth * 0.25));
    const barWidth = Math.max(1, Math.floor(slotWidth - gap));
    const [r, g, b] = AV.theme.getActiveColorComponents(rt);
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

    ctx.fillStyle = AV.theme.getSymmetricGradient(rt, centerY, halfMax);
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

  function traceMirroredWavePath(ctx, width, baselineY, maxHeight, levels) {
    const halfWidth = width / 2;
    const step = halfWidth / (BAR_COUNT - 1);
    ctx.beginPath();
    ctx.moveTo(0, baselineY);

    let prevX = 0;
    let prevY = baselineY - levels[63] * maxHeight;
    ctx.lineTo(prevX, prevY);
    for (let i = 1; i < BAR_COUNT; i++) {
      const idx = 63 - i;
      const x = i * step;
      const y = baselineY - levels[idx] * maxHeight;
      ctx.quadraticCurveTo(prevX, prevY, (prevX + x) * 0.5, (prevY + y) * 0.5);
      prevX = x;
      prevY = y;
    }
    ctx.lineTo(halfWidth, prevY);

    for (let i = 0; i < BAR_COUNT; i++) {
      const idx = 64 + i;
      const x = halfWidth + i * step;
      const y = baselineY - levels[idx] * maxHeight;
      ctx.quadraticCurveTo(prevX, prevY, (prevX + x) * 0.5, (prevY + y) * 0.5);
      prevX = x;
      prevY = y;
    }
    ctx.lineTo(width, prevY);
  }

  function drawMirroredWave(rt) {
    const { canvas, ctx, state, levels, maxHeight, bottomOffset } = rt;
    const width = canvas.width;
    const baselineY = canvas.height - bottomOffset;
    const [r, g, b] = AV.theme.getActiveColorComponents(rt);
    const prevAlpha = ctx.globalAlpha;

    traceMirroredWavePath(ctx, width, baselineY, maxHeight, levels);
    ctx.lineTo(width, baselineY);
    ctx.closePath();

    ctx.fillStyle = AV.theme.getVerticalGradient(rt, maxHeight, bottomOffset);
    ctx.fill();

    if (state.glow) {
      traceMirroredWavePath(ctx, width, baselineY, maxHeight, levels);
      ctx.globalAlpha = prevAlpha * 0.2;
      ctx.lineWidth = 4;
      ctx.strokeStyle = 'rgb(0, 0, 0)';
      ctx.stroke();

      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = prevAlpha * 0.24;
      ctx.lineWidth = 7;
      ctx.strokeStyle = `rgb(${r}, ${g}, ${b})`;
      ctx.stroke();
      ctx.globalCompositeOperation = 'source-over';
    }

    ctx.globalAlpha = prevAlpha * 0.92;
    ctx.lineWidth = 2;
    ctx.strokeStyle = `rgb(${r}, ${g}, ${b})`;
    ctx.stroke();
    ctx.globalAlpha = prevAlpha;
  }

  function drawSpectrumLine(rt) {
    const { canvas, ctx, state, levels, monoLevels, maxHeight, bottomOffset } = rt;
    const width = canvas.width;
    const baselineY = canvas.height - bottomOffset;
    const halfWidth = width / 2;
    const step = halfWidth / (BAR_COUNT - 1);
    const [r, g, b] = AV.theme.getActiveColorComponents(rt);
    const prevAlpha = ctx.globalAlpha;

    traceMirroredWavePath(ctx, width, baselineY, maxHeight, levels);
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';

    if (state.glow) {
      ctx.globalAlpha = prevAlpha * 0.18;
      ctx.lineWidth = 4.5;
      ctx.strokeStyle = 'rgb(0, 0, 0)';
      ctx.stroke();

      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = prevAlpha * 0.28;
      ctx.lineWidth = 7;
      ctx.strokeStyle = `rgb(${r}, ${g}, ${b})`;
      ctx.stroke();
      ctx.globalCompositeOperation = 'source-over';
    }

    ctx.globalAlpha = prevAlpha * 0.95;
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = `rgb(${r}, ${g}, ${b})`;
    ctx.stroke();

    // Secondary subtle mono inner trace for depth
    ctx.beginPath();
    let prevX = 0;
    let prevY = baselineY - monoLevels[BAR_COUNT - 1] * maxHeight * 0.55;
    ctx.moveTo(prevX, prevY);
    for (let i = 1; i < BAR_COUNT; i++) {
      const idx = BAR_COUNT - 1 - i;
      const x = i * step;
      const y = baselineY - monoLevels[idx] * maxHeight * 0.55;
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

  AV.modes.bars = { update: updateBarPeaks, draw: drawBars, reset: resetBarPeaks };
  AV.modes.segments = { update: updateBarPeaks, draw: drawSegmentedBars, reset: resetBarPeaks };
  AV.modes.mirrorbars = { draw: drawSymmetricBars };
  AV.modes.wave = { draw: drawMirroredWave };
  AV.modes.line = { draw: drawSpectrumLine };
})((window.AudioVisualizerRegistry = window.AudioVisualizerRegistry || {}));

(function (AV) {
  AV.modes = AV.modes || {};

  // Pre-allocated bokeh particle pool
  const PARTICLE_COUNT = 56;
  const BOKEH_SPRITE_SIZE = 64;
  const BOKEH_PALETTE_SIZE = 16;

  const pX = new Float64Array(PARTICLE_COUNT);
  const pY = new Float64Array(PARTICLE_COUNT);
  const pSpeed = new Float64Array(PARTICLE_COUNT);
  const pSize = new Float64Array(PARTICLE_COUNT);
  const pPhase = new Float64Array(PARTICLE_COUNT);
  const pBand = new Uint8Array(PARTICLE_COUNT);
  const pAlpha = new Float64Array(PARTICLE_COUNT);
  const pColorIdx = new Uint8Array(PARTICLE_COUNT);

  const bokehPalette = new Array(BOKEH_PALETTE_SIZE);
  let cachedSingleBokeh = null;
  let cachedSingleBokehKey = '';

  function renderBokehSprite(canvasEl, r, g, b) {
    const sCtx = canvasEl.getContext('2d');
    const half = BOKEH_SPRITE_SIZE * 0.5;
    sCtx.clearRect(0, 0, BOKEH_SPRITE_SIZE, BOKEH_SPRITE_SIZE);
    const grad = sCtx.createRadialGradient(half, half, 0, half, half, half);
    grad.addColorStop(0, `rgba(${r}, ${g}, ${b}, 0.95)`);
    grad.addColorStop(0.28, `rgba(${r}, ${g}, ${b}, 0.65)`);
    grad.addColorStop(0.62, `rgba(${r}, ${g}, ${b}, 0.28)`);
    grad.addColorStop(0.8, `rgba(${r}, ${g}, ${b}, 0.36)`);
    grad.addColorStop(1, `rgba(${r}, ${g}, ${b}, 0)`);
    sCtx.fillStyle = grad;
    sCtx.fillRect(0, 0, BOKEH_SPRITE_SIZE, BOKEH_SPRITE_SIZE);
  }

  function createSpriteCanvas() {
    const c = document.createElement('canvas');
    c.width = BOKEH_SPRITE_SIZE;
    c.height = BOKEH_SPRITE_SIZE;
    return c;
  }

  for (let i = 0; i < BOKEH_PALETTE_SIZE; i++) {
    bokehPalette[i] = {
      canvas: createSpriteCanvas(),
      css: ''
    };
  }

  function randomizeParticleColors() {
    for (let i = 0; i < BOKEH_PALETTE_SIZE; i++) {
      const [r, g, b] = AV.theme.pickVibrantRandomRgb(false);
      bokehPalette[i].css = `rgb(${r}, ${g}, ${b})`;
      renderBokehSprite(bokehPalette[i].canvas, r, g, b);
    }
  }

  for (let i = 0; i < PARTICLE_COUNT; i++) {
    pX[i] = Math.random();
    pY[i] = Math.random();
    pSpeed[i] = 0.015 + Math.random() * 0.035;
    pSize[i] = 2.5 + Math.random() * 5.5;
    pPhase[i] = Math.random() * Math.PI * 2;
    pBand[i] = Math.floor((i / PARTICLE_COUNT) * 48);
    pAlpha[i] = 0;
    pColorIdx[i] = i % BOKEH_PALETTE_SIZE;
  }
  randomizeParticleColors();

  function getSingleBokehSprite(r, g, b) {
    const key = `${r},${g},${b}`;
    if (cachedSingleBokeh && cachedSingleBokehKey === key) {
      return cachedSingleBokeh;
    }
    if (!cachedSingleBokeh) {
      cachedSingleBokeh = createSpriteCanvas();
    }
    renderBokehSprite(cachedSingleBokeh, r, g, b);
    cachedSingleBokehKey = key;
    return cachedSingleBokeh;
  }

  function resetAudioParticles() {
    pAlpha.fill(0);
  }

  function drawBassGlow(rt) {
    const { canvas, ctx, bassLevel } = rt;
    if (bassLevel <= 0.002) return;
    const glowHeight = Math.round(canvas.height * (0.2 + 0.35 * bassLevel));
    const prevAlpha = ctx.globalAlpha;
    ctx.globalAlpha = prevAlpha * Math.min(1, bassLevel * 1.15);
    ctx.fillStyle = AV.theme.getVerticalGradient(rt, glowHeight);
    ctx.fillRect(0, canvas.height - glowHeight, canvas.width, glowHeight);
    ctx.globalAlpha = prevAlpha;
  }

  function drawEdgeVignette(rt) {
    const { canvas, ctx, bassLevel } = rt;
    if (bassLevel <= 0.002) return;
    const minDim = Math.min(canvas.width, canvas.height);
    const depth = Math.max(40, Math.round(minDim * 0.22));
    const grads = AV.theme.getVignetteGradients(rt, depth);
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

  function updateAudioParticles(rt) {
    const { state, monoLevels, elapsed, receiving } = rt;
    let anyEnergy = false;
    for (let i = 0; i < 64; i++) {
      if (monoLevels[i] > 0.002) {
        anyEnergy = true;
        break;
      }
    }

    if (receiving || anyEnergy) {
      for (let i = 0; i < PARTICLE_COUNT; i++) {
        const energy = monoLevels[pBand[i]];
        pY[i] -= elapsed * (pSpeed[i] + energy * 0.14);
        if (pY[i] < -0.03) {
          pY[i] = 1.03;
          pX[i] = Math.random();
          if (state.colorMode === 'random') {
            pColorIdx[i] = Math.floor(Math.random() * BOKEH_PALETTE_SIZE);
          }
        }
        pPhase[i] += elapsed * (0.7 + energy * 1.6);
        const targetAlpha = Math.min(1, 0.18 + energy * 0.9);
        pAlpha[i] += (targetAlpha - pAlpha[i]) * Math.min(1, elapsed * 6);
      }
      return true;
    }

    let anyVisible = false;
    for (let i = 0; i < PARTICLE_COUNT; i++) {
      if (pAlpha[i] > 0) {
        pAlpha[i] = Math.max(0, pAlpha[i] - elapsed * 1.2);
        pY[i] -= elapsed * pSpeed[i] * 0.4;
        if (pY[i] < -0.03) pY[i] = 1.03;
        anyVisible = true;
      }
    }
    return anyVisible;
  }

  function drawAudioParticles(rt) {
    const { canvas, ctx, state, monoLevels } = rt;
    const width = canvas.width;
    const height = canvas.height;
    const sizeScale = 0.6 + state.heightPct / 20;
    const prevAlpha = ctx.globalAlpha;

    if (state.glow) {
      ctx.globalCompositeOperation = 'lighter';
      if (state.colorMode === 'random') {
        for (let i = 0; i < PARTICLE_COUNT; i++) {
          const a = pAlpha[i];
          if (a <= 0.005) continue;
          const energy = monoLevels[pBand[i]];
          const x = pX[i] * width + Math.sin(pPhase[i]) * 18;
          const y = pY[i] * height;
          const rad = pSize[i] * sizeScale * (1.5 + energy * 1.15);
          ctx.globalAlpha = prevAlpha * a;
          ctx.drawImage(bokehPalette[pColorIdx[i]].canvas, x - rad, y - rad, rad * 2, rad * 2);
        }
      } else {
        const [r, g, b] = AV.theme.getActiveColorComponents(rt);
        const sprite = getSingleBokehSprite(r, g, b);
        for (let i = 0; i < PARTICLE_COUNT; i++) {
          const a = pAlpha[i];
          if (a <= 0.005) continue;
          const energy = monoLevels[pBand[i]];
          const x = pX[i] * width + Math.sin(pPhase[i]) * 18;
          const y = pY[i] * height;
          const rad = pSize[i] * sizeScale * (1.5 + energy * 1.15);
          ctx.globalAlpha = prevAlpha * a;
          ctx.drawImage(sprite, x - rad, y - rad, rad * 2, rad * 2);
        }
      }
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = prevAlpha;
      return;
    }

    if (state.colorMode === 'random') {
      for (let i = 0; i < PARTICLE_COUNT; i++) {
        const a = pAlpha[i];
        if (a <= 0.005) continue;
        const energy = monoLevels[pBand[i]];
        const x = pX[i] * width + Math.sin(pPhase[i]) * 18;
        const y = pY[i] * height;
        const rad = pSize[i] * sizeScale * (1 + energy * 0.85);
        ctx.globalAlpha = prevAlpha * a;
        ctx.fillStyle = bokehPalette[pColorIdx[i]].css;
        ctx.beginPath();
        ctx.arc(x, y, rad, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = prevAlpha;
      return;
    }

    const [r, g, b] = AV.theme.getActiveColorComponents(rt);
    ctx.fillStyle = `rgb(${r}, ${g}, ${b})`;

    // Batch into 3 opacity buckets to minimize draw calls
    const tierThresholds = [0, 0.34, 0.67, 1.01];
    const tierAlphas = [0.22, 0.55, 0.9];

    for (let t = 0; t < 3; t++) {
      const minA = tierThresholds[t];
      const maxA = tierThresholds[t + 1];
      let hasBucketPoints = false;
      ctx.beginPath();
      for (let i = 0; i < PARTICLE_COUNT; i++) {
        const a = pAlpha[i];
        if (a <= 0.005 || a < minA || a >= maxA) continue;
        const energy = monoLevels[pBand[i]];
        const x = pX[i] * width + Math.sin(pPhase[i]) * 18;
        const y = pY[i] * height;
        const rad = pSize[i] * sizeScale * (1 + energy * 0.85);
        ctx.moveTo(x + rad, y);
        ctx.arc(x, y, rad, 0, Math.PI * 2);
        hasBucketPoints = true;
      }
      if (hasBucketPoints) {
        ctx.globalAlpha = prevAlpha * tierAlphas[t];
        ctx.fill();
      }
    }

    ctx.globalAlpha = prevAlpha;
  }

  AV.modes.glow = { draw: drawBassGlow };
  AV.modes.vignette = { draw: drawEdgeVignette };
  AV.modes.particles = {
    update: updateAudioParticles,
    draw: drawAudioParticles,
    reset: resetAudioParticles,
    randomizeColors: randomizeParticleColors
  };
})((window.AudioVisualizerRegistry = window.AudioVisualizerRegistry || {}));

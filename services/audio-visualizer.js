(function () {
  const RISE_SPEED = 30;
  const FALL_SPEED = 8;
  const PEAK_DECAY = 0.5;
  const MIN_PEAK = 0.001;
  const AUDIO_STALE_SEC = 0.5;

  const state = {
    mode: 'orb', // 'off' | 'bars' | 'wave' | 'glow' | 'orb'
    colorMode: 'scheme', // 'scheme' | 'custom'
    schemeColor: 'rgb(240, 240, 240)',
    customColor: 'rgb(255, 255, 255)',
    sensitivity: 1,
    opacity: 0.6,
    heightPct: 15,
    bottomOffsetMode: 'auto', // 'auto' | 'manual'
    bottomOffsetPx: 48,
    fps: 30,
    paused: false
  };

  let canvas = null;
  let ctx = null;
  let audioData = new Array(128).fill(0);
  const levels = new Array(128).fill(0);
  const monoLevels = new Array(64).fill(0);
  let bassLevel = 0;

  let peak = MIN_PEAK;
  let audioAge = AUDIO_STALE_SEC;
  let changed = true;
  let rafId = null;

  let last = performance.now() / 1000;
  let lastDraw = last;
  let fpsThreshold = 0;

  let cachedGradient = null;
  let cachedGradientKey = '';
  let cachedOrbGradient = null;
  let cachedOrbGradientKey = '';

  // Pre-allocated polar ring coordinates (128 points around the orb) to avoid per-frame allocations
  const ORB_POINTS = 128;
  const orbX = new Float64Array(ORB_POINTS);
  const orbY = new Float64Array(ORB_POINTS);

  function getActiveColorComponents() {
    const raw = state.colorMode === 'custom' ? state.customColor : state.schemeColor;
    const match = raw.match(/\d+/g);
    if (match && match.length >= 3) {
      return [Number(match[0]), Number(match[1]), Number(match[2])];
    }
    return [255, 255, 255];
  }

  function invalidateGradient() {
    cachedGradient = null;
    cachedGradientKey = '';
    cachedOrbGradient = null;
    cachedOrbGradientKey = '';
  }

  function getOrbRadialGradient(maxRadius) {
    if (!ctx) return null;
    const [r, g, b] = getActiveColorComponents();
    const key = `${r},${g},${b},${Math.round(maxRadius)}`;
    if (cachedOrbGradient && cachedOrbGradientKey === key) {
      return cachedOrbGradient;
    }
    const grad = ctx.createRadialGradient(0, 0, maxRadius * 0.15, 0, 0, maxRadius);
    grad.addColorStop(0, `rgba(${r}, ${g}, ${b}, 0.45)`);
    grad.addColorStop(0.55, `rgba(${r}, ${g}, ${b}, 0.18)`);
    grad.addColorStop(1, `rgba(${r}, ${g}, ${b}, 0)`);
    cachedOrbGradient = grad;
    cachedOrbGradientKey = key;
    return grad;
  }

  function getBottomOffsetPx() {
    if (!canvas || (state.mode !== 'bars' && state.mode !== 'wave')) {
      return 0;
    }

    if (state.bottomOffsetMode === 'manual') {
      const maxOffset = Math.max(0, Math.floor(canvas.height * 0.5));
      return Math.min(Math.max(0, Math.round(state.bottomOffsetPx)), maxOffset);
    }

    if (
      typeof window.wallpaperGetUtilities === 'function' &&
      window.wallpaperGetUtilities().isScreensaver()
    ) {
      return 0;
    }

    const scr = window.screen;
    if (!scr || typeof scr.height !== 'number' || typeof scr.availHeight !== 'number' || scr.height <= 0) {
      return 0;
    }

    const availTop = typeof scr.availTop === 'number' ? scr.availTop : 0;
    const rawBottomInset = Math.max(0, scr.height - scr.availHeight - availTop);
    if (rawBottomInset <= 0) {
      return 0;
    }

    const scale = canvas.height / scr.height;
    const scaled = Math.round(rawBottomInset * scale);
    return Math.min(scaled, Math.floor(canvas.height * 0.35));
  }

  function getVerticalGradient(maxHeight, bottomOffset = 0) {
    if (!ctx || !canvas) return null;
    const [r, g, b] = getActiveColorComponents();
    const key = `${r},${g},${b},${canvas.height},${maxHeight},${bottomOffset},${state.mode}`;
    if (cachedGradient && cachedGradientKey === key) {
      return cachedGradient;
    }
    const bottomY = Math.max(0, canvas.height - bottomOffset);
    const topY = Math.max(0, bottomY - maxHeight);
    const grad = ctx.createLinearGradient(0, topY, 0, bottomY);
    if (state.mode === 'glow') {
      grad.addColorStop(0, `rgba(${r}, ${g}, ${b}, 0)`);
      grad.addColorStop(1, `rgba(${r}, ${g}, ${b}, 0.85)`);
    } else {
      grad.addColorStop(0, `rgba(${r}, ${g}, ${b}, 0.95)`);
      grad.addColorStop(1, `rgba(${r}, ${g}, ${b}, 0.35)`);
    }
    cachedGradient = grad;
    cachedGradientKey = key;
    return grad;
  }

  function resizeCanvas() {
    if (!canvas) return;
    if (canvas.width !== window.innerWidth || canvas.height !== window.innerHeight) {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
      invalidateGradient();
      changed = true;
    }
  }

  function clearCanvas() {
    if (ctx && canvas) {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
    }
  }

  function stopLoop() {
    if (rafId !== null) {
      window.cancelAnimationFrame(rafId);
      rafId = null;
    }
  }

  function startLoop() {
    if (rafId !== null || state.mode === 'off' || state.paused || !canvas || !ctx) {
      return;
    }
    last = performance.now() / 1000;
    lastDraw = last;
    fpsThreshold = 0;
    rafId = window.requestAnimationFrame(run);
  }

  function drawBars(maxHeight, bottomOffset) {
    const width = canvas.width;
    const baselineY = canvas.height - bottomOffset;
    const count = 64;
    const slotWidth = width / count;
    const gap = Math.max(1, Math.floor(slotWidth * 0.25));
    const barWidth = Math.max(1, Math.floor(slotWidth - gap));

    ctx.fillStyle = getVerticalGradient(maxHeight, bottomOffset);
    ctx.beginPath();
    for (let i = 0; i < count; i++) {
      const h = Math.round(monoLevels[i] * maxHeight);
      if (h > 0) {
        const x = Math.floor(i * slotWidth + gap * 0.5);
        ctx.rect(x, baselineY - h, barWidth, h);
      }
    }
    ctx.fill();
  }

  function drawMirroredWave(maxHeight, bottomOffset) {
    const width = canvas.width;
    const baselineY = canvas.height - bottomOffset;
    const halfWidth = width / 2;
    const count = 64;
    const step = halfWidth / (count - 1);
    const [r, g, b] = getActiveColorComponents();

    ctx.beginPath();
    ctx.moveTo(0, baselineY);

    // Left channel: outer left (treble: 63) -> center (bass: 0)
    let prevX = 0;
    let prevY = baselineY - levels[63] * maxHeight;
    ctx.lineTo(prevX, prevY);
    for (let i = 1; i < count; i++) {
      const idx = 63 - i;
      const x = i * step;
      const y = baselineY - levels[idx] * maxHeight;
      const midX = (prevX + x) * 0.5;
      const midY = (prevY + y) * 0.5;
      ctx.quadraticCurveTo(prevX, prevY, midX, midY);
      prevX = x;
      prevY = y;
    }
    ctx.lineTo(halfWidth, prevY);

    // Right channel: center (bass: 64) -> outer right (treble: 127)
    for (let i = 0; i < count; i++) {
      const idx = 64 + i;
      const x = halfWidth + i * step;
      const y = baselineY - levels[idx] * maxHeight;
      const midX = (prevX + x) * 0.5;
      const midY = (prevY + y) * 0.5;
      ctx.quadraticCurveTo(prevX, prevY, midX, midY);
      prevX = x;
      prevY = y;
    }
    ctx.lineTo(width, prevY);
    ctx.lineTo(width, baselineY);
    ctx.closePath();

    ctx.fillStyle = getVerticalGradient(maxHeight, bottomOffset);
    ctx.fill();

    ctx.lineWidth = 2;
    ctx.strokeStyle = `rgba(${r}, ${g}, ${b}, 0.9)`;
    ctx.stroke();
  }

  function drawBassGlow() {
    if (bassLevel <= 0.002) return;
    const glowHeight = Math.round(canvas.height * (0.2 + 0.35 * bassLevel));
    const prevAlpha = ctx.globalAlpha;
    ctx.globalAlpha = prevAlpha * Math.min(1, bassLevel * 1.15);
    ctx.fillStyle = getVerticalGradient(glowHeight);
    ctx.fillRect(0, canvas.height - glowHeight, canvas.width, glowHeight);
    ctx.globalAlpha = prevAlpha;
  }

  function drawCenteredOrb() {
    const cx = canvas.width * 0.5;
    const cy = canvas.height * 0.44;
    const minDim = Math.min(canvas.width, canvas.height);
    const baseRadius = minDim * (0.06 + (state.heightPct / 100) * 0.35);
    const pulseRadius = baseRadius * (1 + bassLevel * 0.16);
    const maxSpike = baseRadius * 0.78;
    const haloRadius = baseRadius * 1.95;
    const [r, g, b] = getActiveColorComponents();
    const prevAlpha = ctx.globalAlpha;

    // 1. Bass-reactive radial halo (uses cached centered gradient scaled via transform)
    const haloScale = 0.85 + bassLevel * 0.35;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(haloScale, haloScale);
    ctx.globalAlpha = prevAlpha * (0.45 + bassLevel * 0.55);
    ctx.fillStyle = getOrbRadialGradient(haloRadius);
    ctx.beginPath();
    ctx.arc(0, 0, haloRadius, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // 2. Compute 128 symmetric polar points around the circle (bass at top, treble at bottom)
    const halfCount = 64;
    const angleStep = Math.PI / halfCount;
    for (let i = 0; i < halfCount; i++) {
      // Right side clockwise: top (-PI/2) -> bottom (+PI/2)
      const rightAngle = -Math.PI * 0.5 + i * angleStep;
      const rightRadius = pulseRadius + levels[64 + i] * maxSpike;
      orbX[i] = cx + Math.cos(rightAngle) * rightRadius;
      orbY[i] = cy + Math.sin(rightAngle) * rightRadius;

      // Left side clockwise continuation: bottom (+PI/2) -> top (3*PI/2)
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

  function run() {
    if (state.mode === 'off' || state.paused) {
      rafId = null;
      return;
    }
    rafId = window.requestAnimationFrame(run);

    resizeCanvas();
    if (canvas.width === 0 || canvas.height === 0) {
      return;
    }

    const now = performance.now() / 1000;
    const dt = Math.min(now - last, 1);
    last = now;

    const interval = 1 / Math.max(1, state.fps);
    fpsThreshold += dt;
    if (fpsThreshold < interval) {
      return;
    }
    fpsThreshold %= interval;

    const elapsed = Math.min(now - lastDraw, 0.25);
    lastDraw = now;

    audioAge += elapsed;
    const receiving = audioAge < AUDIO_STALE_SEC;

    let maxVal = 0;
    if (receiving) {
      for (let i = 0; i < 128; i++) {
        if (audioData[i] > maxVal) maxVal = audioData[i];
      }
    }
    peak = Math.max(maxVal, peak * Math.exp(-PEAK_DECAY * elapsed), MIN_PEAK);

    const rise = 1 - Math.exp(-RISE_SPEED * elapsed);
    const fall = 1 - Math.exp(-FALL_SPEED * elapsed);
    const bottomOffset = getBottomOffsetPx();
    const availableHeight = Math.max(20, canvas.height - bottomOffset);
    const maxHeight = Math.min(
      availableHeight,
      Math.max(20, Math.round(canvas.height * (state.heightPct / 100)))
    );

    for (let i = 0; i < 128; i++) {
      const sample = receiving ? Math.max(0, audioData[i] || 0) : 0;
      const target = receiving ? Math.min(Math.sqrt(sample / peak) * state.sensitivity, 1) : 0;
      const diff = target - levels[i];
      if (Math.abs(diff) * maxHeight < 0.5) {
        if (levels[i] !== target) {
          levels[i] = target;
          changed = true;
        }
      } else {
        levels[i] += diff * (diff > 0 ? rise : fall);
        changed = true;
      }
    }

    if (!changed) {
      if (!receiving) {
        stopLoop();
      }
      return;
    }
    changed = false;

    for (let i = 0; i < 64; i++) {
      monoLevels[i] = (levels[i] + levels[i + 64]) * 0.5;
    }

    let bassSum = 0;
    for (let i = 0; i < 8; i++) {
      bassSum += monoLevels[i];
    }
    bassLevel = bassSum / 8;

    clearCanvas();
    ctx.globalAlpha = state.opacity;

    if (state.mode === 'bars') {
      drawBars(maxHeight, bottomOffset);
    } else if (state.mode === 'wave') {
      drawMirroredWave(maxHeight, bottomOffset);
    } else if (state.mode === 'glow') {
      drawBassGlow();
    } else if (state.mode === 'orb') {
      drawCenteredOrb();
    }
  }

  function initAudioCanvas() {
    canvas = document.getElementById('audio-canvas');
    if (!canvas) return;
    ctx = canvas.getContext('2d');
    resizeCanvas();
    canvas.style.display = state.mode === 'off' ? 'none' : 'block';
    if (state.mode !== 'off' && !state.paused) {
      startLoop();
    }
  }

  window.addEventListener('resize', resizeCanvas);
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initAudioCanvas);
  } else {
    initAudioCanvas();
  }

  // Register at the top level while the page loads so Wallpaper Engine detects it for supportsaudioprocessing
  if (typeof window.wallpaperRegisterAudioListener === 'function') {
    window.wallpaperRegisterAudioListener(function (audioArray) {
      if (!audioArray || typeof audioArray.length !== 'number' || audioArray.length < 128) return;
      let hasSignal = false;
      for (let i = 0; i < 128; i++) {
        const val = audioArray[i] || 0;
        audioData[i] = val;
        if (val > 1e-6) hasSignal = true;
      }
      if (hasSignal) {
        audioAge = 0;
        if (state.mode !== 'off' && !state.paused && rafId === null) {
          startLoop();
        }
      }
    });
  }

  window.AudioVisualizer = {
    updateConfig(partial) {
      if (!partial) return;
      if (typeof partial.mode === 'string') {
        state.mode = partial.mode;
        if (canvas) {
          canvas.style.display = state.mode === 'off' ? 'none' : 'block';
        }
        invalidateGradient();
      }
      if (typeof partial.colorMode === 'string') {
        state.colorMode = partial.colorMode;
        invalidateGradient();
      }
      if (typeof partial.schemeColor === 'string') {
        state.schemeColor = partial.schemeColor;
        invalidateGradient();
      }
      if (typeof partial.customColor === 'string') {
        state.customColor = partial.customColor;
        invalidateGradient();
      }
      if (typeof partial.sensitivity === 'number' && !isNaN(partial.sensitivity)) {
        state.sensitivity = partial.sensitivity;
      }
      if (typeof partial.opacity === 'number' && !isNaN(partial.opacity)) {
        state.opacity = Math.min(1, Math.max(0.05, partial.opacity));
      }
      if (typeof partial.heightPct === 'number' && !isNaN(partial.heightPct)) {
        state.heightPct = Math.min(50, Math.max(5, partial.heightPct));
        invalidateGradient();
      }
      if (typeof partial.bottomOffsetMode === 'string') {
        state.bottomOffsetMode = partial.bottomOffsetMode === 'manual' ? 'manual' : 'auto';
        invalidateGradient();
      }
      if (typeof partial.bottomOffsetPx === 'number' && !isNaN(partial.bottomOffsetPx)) {
        state.bottomOffsetPx = Math.max(0, partial.bottomOffsetPx);
        invalidateGradient();
      }
      if (typeof partial.fps === 'number' && partial.fps > 0) {
        state.fps = partial.fps;
      }

      changed = true;
      if (state.mode === 'off') {
        stopLoop();
        clearCanvas();
      } else if (!state.paused) {
        startLoop();
      }
    },

    setPaused(paused) {
      state.paused = Boolean(paused);
      if (state.paused) {
        stopLoop();
      } else if (state.mode !== 'off') {
        changed = true;
        startLoop();
      }
    },

    // Exposed for local preview/testing outside Wallpaper Engine
    _pushTestAudio(audioArray) {
      if (Array.isArray(audioArray) && audioArray.length >= 128) {
        audioData = audioArray;
        audioAge = 0;
      }
    }
  };
})();

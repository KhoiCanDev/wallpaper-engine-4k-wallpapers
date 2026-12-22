(function (AV) {
  const RISE_SPEED = 30;
  const FALL_SPEED = 8;
  const PEAK_DECAY = 0.5;
  const MIN_PEAK = 0.001;
  const AUDIO_STALE_SEC = 0.5;

  const state = {
    mode: 'orb', // 'off' | 'orb' | 'radial' | 'rings' | 'bars' | 'segments' | 'mirrorbars' | 'wave' | 'line' | 'glow' | 'vignette' | 'particles'
    colorMode: 'scheme', // 'scheme' | 'custom' | 'random'
    schemeColor: 'rgb(240, 240, 240)',
    customColor: 'rgb(255, 255, 255)',
    sensitivity: 1,
    opacity: 0.6,
    heightPct: 15,
    bottomOffsetMode: 'auto', // 'auto' | 'manual'
    bottomOffsetPx: 48,
    glow: true,
    fps: 30,
    paused: false
  };

  let canvas = null;
  let ctx = null;
  let audioData = new Array(128).fill(0);
  const levels = new Array(128).fill(0);
  const monoLevels = new Array(64).fill(0);

  let peak = MIN_PEAK;
  let audioAge = AUDIO_STALE_SEC;
  let changed = true;
  let rafId = null;

  let last = performance.now() / 1000;
  let lastDraw = last;
  let fpsThreshold = 0;

  // Single pre-allocated runtime context passed to visualizer modes each frame
  const rt = {
    canvas: null,
    ctx: null,
    state,
    levels,
    monoLevels,
    bassLevel: 0,
    maxHeight: 0,
    bottomOffset: 0,
    elapsed: 0,
    receiving: false,
    trackPlaying: false,
    trackHasTimeline: false,
    trackPosSec: 0,
    trackDurSec: 0,
    trackKey: ''
  };

  function resizeCanvas() {
    if (!canvas) return;
    if (canvas.width !== window.innerWidth || canvas.height !== window.innerHeight) {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
      AV.theme.invalidateGradient();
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

    rt.elapsed = elapsed;
    rt.receiving = receiving;
    const bottomOffset = AV.theme.getBottomOffsetPx(rt);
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

    for (let i = 0; i < 64; i++) {
      monoLevels[i] = (levels[i] + levels[i + 64]) * 0.5;
    }

    let bassSum = 0;
    for (let i = 0; i < 8; i++) {
      bassSum += monoLevels[i];
    }

    rt.bassLevel = bassSum / 8;
    rt.maxHeight = maxHeight;
    rt.bottomOffset = bottomOffset;

    if (typeof getMediaTimelineSnapshot === 'function') {
      const snap = getMediaTimelineSnapshot();
      rt.trackPlaying = snap.playing;
      rt.trackHasTimeline = snap.hasTimeline;
      rt.trackPosSec = snap.positionSec;
      rt.trackDurSec = snap.durationSec;
      rt.trackKey = snap.trackKey;
    }

    const modeImpl = AV.modes && AV.modes[state.mode];
    if (modeImpl && modeImpl.update && modeImpl.update(rt)) {
      changed = true;
    }
    if (AV.theme.updateRandomColorTransition(rt)) {
      changed = true;
    }

    if (!changed) {
      if (!receiving) {
        stopLoop();
      }
      return;
    }
    changed = false;

    clearCanvas();
    ctx.globalAlpha = state.opacity;

    if (modeImpl && modeImpl.draw) {
      modeImpl.draw(rt);
    }
  }

  function initAudioCanvas() {
    canvas = document.getElementById('audio-canvas');
    if (!canvas) return;
    ctx = canvas.getContext('2d');
    rt.canvas = canvas;
    rt.ctx = ctx;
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
        if (state.mode !== partial.mode) {
          const prevImpl = AV.modes && AV.modes[state.mode];
          if (prevImpl && prevImpl.reset) {
            prevImpl.reset();
          }
        }
        state.mode = partial.mode;
        if (canvas) {
          canvas.style.display = state.mode === 'off' ? 'none' : 'block';
        }
        AV.theme.invalidateGradient();
      }
      if (typeof partial.colorMode === 'string') {
        if (partial.colorMode === 'random' && state.colorMode !== 'random') {
          AV.theme.initRandomColorImmediate();
          if (AV.modes && AV.modes.particles && AV.modes.particles.randomizeColors) {
            AV.modes.particles.randomizeColors();
          }
        }
        state.colorMode = partial.colorMode;
        AV.theme.invalidateGradient();
      }
      if (typeof partial.schemeColor === 'string') {
        state.schemeColor = partial.schemeColor;
        AV.theme.invalidateGradient();
      }
      if (typeof partial.customColor === 'string') {
        state.customColor = partial.customColor;
        AV.theme.invalidateGradient();
      }
      if (typeof partial.sensitivity === 'number' && !isNaN(partial.sensitivity)) {
        state.sensitivity = partial.sensitivity;
      }
      if (typeof partial.opacity === 'number' && !isNaN(partial.opacity)) {
        state.opacity = Math.min(1, Math.max(0.05, partial.opacity));
      }
      if (typeof partial.heightPct === 'number' && !isNaN(partial.heightPct)) {
        state.heightPct = Math.min(50, Math.max(5, partial.heightPct));
        AV.theme.invalidateGradient();
      }
      if (typeof partial.bottomOffsetMode === 'string') {
        state.bottomOffsetMode = partial.bottomOffsetMode === 'manual' ? 'manual' : 'auto';
        AV.theme.invalidateGradient();
      }
      if (typeof partial.bottomOffsetPx === 'number' && !isNaN(partial.bottomOffsetPx)) {
        state.bottomOffsetPx = Math.max(0, partial.bottomOffsetPx);
        AV.theme.invalidateGradient();
      }
      if (typeof partial.glow === 'boolean') {
        state.glow = partial.glow;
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

    randomizeColor() {
      if (AV.modes && AV.modes.particles && AV.modes.particles.randomizeColors) {
        AV.modes.particles.randomizeColors();
      }
      if (state.colorMode === 'random') {
        if (state.mode !== 'particles' && rafId !== null) {
          AV.theme.startRandomColorFade();
        } else {
          AV.theme.initRandomColorImmediate();
          AV.theme.invalidateGradient();
        }
        changed = true;
        if (state.mode !== 'off' && !state.paused) {
          startLoop();
        }
      } else {
        AV.theme.initRandomColorImmediate();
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
})((window.AudioVisualizerRegistry = window.AudioVisualizerRegistry || {}));

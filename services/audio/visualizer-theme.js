(function (AV) {
  const RANDOM_MIN_HOLD_SEC = 15;
  const RANDOM_MAX_HOLD_SEC = 45;
  const RANDOM_FADE_SEC = 3;

  let randomLastHue = Math.random();
  const randomFromRgb = [255, 255, 255];
  const randomTargetRgb = [255, 255, 255];
  const randomCurrentRgb = [255, 255, 255];
  let randomHoldRemaining = nextRandomHoldDuration();
  let randomFadeProgress = 1;

  let cachedGradient = null;
  let cachedGradientKey = '';
  let cachedOrbGradient = null;
  let cachedOrbGradientKey = '';
  let cachedSymGradient = null;
  let cachedSymGradientKey = '';
  let cachedVignetteGradients = null;
  let cachedVignetteKey = '';

  function nextRandomHoldDuration() {
    return RANDOM_MIN_HOLD_SEC + Math.random() * (RANDOM_MAX_HOLD_SEC - RANDOM_MIN_HOLD_SEC);
  }

  function pickVibrantRandomRgb(avoidLastHue = false) {
    let h = Math.random();
    if (avoidLastHue) {
      // Shift hue by at least ~65 degrees so transitions always produce a distinct color
      h = (randomLastHue + 0.18 + Math.random() * 0.64) % 1;
    }
    randomLastHue = h;
    const s = 0.72 + Math.random() * 0.23;
    const l = 0.58 + Math.random() * 0.18;
    const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
    const p = 2 * l - q;
    const hue2rgb = (t) => {
      let x = t;
      if (x < 0) x += 1;
      if (x > 1) x -= 1;
      if (x < 1 / 6) return p + (q - p) * 6 * x;
      if (x < 1 / 2) return q;
      if (x < 2 / 3) return p + (q - p) * (2 / 3 - x) * 6;
      return p;
    };
    return [
      Math.round(hue2rgb(h + 1 / 3) * 255),
      Math.round(hue2rgb(h) * 255),
      Math.round(hue2rgb(h - 1 / 3) * 255)
    ];
  }

  function pickVibrantRandomCss() {
    const [r, g, b] = pickVibrantRandomRgb(false);
    return `rgb(${r}, ${g}, ${b})`;
  }

  function initRandomColorImmediate() {
    const rgb = pickVibrantRandomRgb(true);
    for (let i = 0; i < 3; i++) {
      randomFromRgb[i] = rgb[i];
      randomTargetRgb[i] = rgb[i];
      randomCurrentRgb[i] = rgb[i];
    }
    randomFadeProgress = 1;
    randomHoldRemaining = nextRandomHoldDuration();
  }

  function startRandomColorFade() {
    const nextRgb = pickVibrantRandomRgb(true);
    for (let i = 0; i < 3; i++) {
      randomFromRgb[i] = randomCurrentRgb[i];
      randomTargetRgb[i] = nextRgb[i];
    }
    randomFadeProgress = 0;
    randomHoldRemaining = nextRandomHoldDuration();
  }

  function updateRandomColorTransition(rt) {
    const { state, elapsed, receiving } = rt;
    if (state.colorMode !== 'random' || state.mode === 'particles') {
      return false;
    }

    if (randomFadeProgress < 1) {
      randomFadeProgress = Math.min(1, randomFadeProgress + elapsed / RANDOM_FADE_SEC);
      const t = randomFadeProgress * randomFadeProgress * (3 - 2 * randomFadeProgress);
      for (let i = 0; i < 3; i++) {
        randomCurrentRgb[i] = Math.round(
          randomFromRgb[i] + (randomTargetRgb[i] - randomFromRgb[i]) * t
        );
      }
      return true;
    }

    if (receiving) {
      randomHoldRemaining -= elapsed;
      if (randomHoldRemaining <= 0) {
        startRandomColorFade();
        return true;
      }
    }

    return false;
  }

  function getActiveColorComponents(rt) {
    const { state } = rt;
    if (state.colorMode === 'random') {
      return randomCurrentRgb;
    }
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
    cachedSymGradient = null;
    cachedSymGradientKey = '';
    cachedVignetteGradients = null;
    cachedVignetteKey = '';
  }

  function isBottomAnchoredMode(mode) {
    return (
      mode === 'bars' ||
      mode === 'wave' ||
      mode === 'line' ||
      mode === 'segments' ||
      mode === 'mirrorbars' ||
      mode === 'dancer'
    );
  }

  function getBottomOffsetPx(rt) {
    const { canvas, state } = rt;
    if (!canvas || !isBottomAnchoredMode(state.mode)) {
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

  function getOrbRadialGradient(rt, maxRadius) {
    const { ctx } = rt;
    if (!ctx) return null;
    const [r, g, b] = getActiveColorComponents(rt);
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

  function getVerticalGradient(rt, maxHeight, bottomOffset = 0) {
    const { ctx, canvas, state } = rt;
    if (!ctx || !canvas) return null;
    const [r, g, b] = getActiveColorComponents(rt);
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

  function getSymmetricGradient(rt, centerY, halfMax) {
    const { ctx, canvas } = rt;
    if (!ctx || !canvas) return null;
    const [r, g, b] = getActiveColorComponents(rt);
    const key = `${r},${g},${b},${Math.round(centerY)},${Math.round(halfMax)}`;
    if (cachedSymGradient && cachedSymGradientKey === key) {
      return cachedSymGradient;
    }
    const grad = ctx.createLinearGradient(0, centerY - halfMax, 0, centerY + halfMax);
    grad.addColorStop(0, `rgba(${r}, ${g}, ${b}, 0.95)`);
    grad.addColorStop(0.5, `rgba(${r}, ${g}, ${b}, 0.4)`);
    grad.addColorStop(1, `rgba(${r}, ${g}, ${b}, 0.95)`);
    cachedSymGradient = grad;
    cachedSymGradientKey = key;
    return grad;
  }

  function getVignetteGradients(rt, depth) {
    const { ctx, canvas } = rt;
    if (!ctx || !canvas) return null;
    const [r, g, b] = getActiveColorComponents(rt);
    const key = `${r},${g},${b},${canvas.width},${canvas.height},${depth}`;
    if (cachedVignetteGradients && cachedVignetteKey === key) {
      return cachedVignetteGradients;
    }
    const cEdge = `rgba(${r}, ${g}, ${b}, 0.72)`;
    const cZero = `rgba(${r}, ${g}, ${b}, 0)`;

    const top = ctx.createLinearGradient(0, 0, 0, depth);
    top.addColorStop(0, cEdge);
    top.addColorStop(1, cZero);

    const bottom = ctx.createLinearGradient(0, canvas.height, 0, canvas.height - depth);
    bottom.addColorStop(0, cEdge);
    bottom.addColorStop(1, cZero);

    const left = ctx.createLinearGradient(0, 0, depth, 0);
    left.addColorStop(0, cEdge);
    left.addColorStop(1, cZero);

    const right = ctx.createLinearGradient(canvas.width, 0, canvas.width - depth, 0);
    right.addColorStop(0, cEdge);
    right.addColorStop(1, cZero);

    cachedVignetteGradients = { top, bottom, left, right };
    cachedVignetteKey = key;
    return cachedVignetteGradients;
  }

  initRandomColorImmediate();

  AV.theme = {
    pickVibrantRandomRgb,
    pickVibrantRandomCss,
    initRandomColorImmediate,
    startRandomColorFade,
    updateRandomColorTransition,
    getActiveColorComponents,
    invalidateGradient,
    getBottomOffsetPx,
    getOrbRadialGradient,
    getVerticalGradient,
    getSymmetricGradient,
    getVignetteGradients
  };
})((window.AudioVisualizerRegistry = window.AudioVisualizerRegistry || {}));

import { pickVibrantRandomRgb } from './theme-color';
import type { AudioVisualizerModeRenderer, AudioVisualizerRuntime } from './visualizer-types';

const PARTICLE_COUNT = 56;
const BOKEH_SPRITE_SIZE = 64;
const BOKEH_PALETTE_SIZE = 16;
const TIER_THRESHOLDS = [0, 0.34, 0.67, 1.01] as const;
const TIER_ALPHAS = [0.22, 0.55, 0.9] as const;

const pX = new Float64Array(PARTICLE_COUNT);
const pY = new Float64Array(PARTICLE_COUNT);
const pSpeed = new Float64Array(PARTICLE_COUNT);
const pSize = new Float64Array(PARTICLE_COUNT);
const pPhase = new Float64Array(PARTICLE_COUNT);
const pBand = new Uint8Array(PARTICLE_COUNT);
const pAlpha = new Float64Array(PARTICLE_COUNT);
const pColorIdx = new Uint8Array(PARTICLE_COUNT);

function createSpriteCanvas(): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = BOKEH_SPRITE_SIZE;
  c.height = BOKEH_SPRITE_SIZE;
  return c;
}

function renderBokehSprite(canvasEl: HTMLCanvasElement, r: number, g: number, b: number): void {
  const sCtx = canvasEl.getContext('2d');
  if (!sCtx) return;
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

const bokehPalette = Array.from({ length: BOKEH_PALETTE_SIZE }, () => ({ canvas: createSpriteCanvas(), css: '' }));
let cachedSingleBokeh: HTMLCanvasElement | null = null;
let cachedSingleBokehKey = '';

function randomizeParticleColors(): void {
  for (let i = 0; i < BOKEH_PALETTE_SIZE; i++) {
    const [r, g, b] = pickVibrantRandomRgb(false);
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

function getSingleBokehSprite(r: number, g: number, b: number): HTMLCanvasElement {
  const key = `${r},${g},${b}`;
  if (cachedSingleBokeh && cachedSingleBokehKey === key) return cachedSingleBokeh;
  if (!cachedSingleBokeh) cachedSingleBokeh = createSpriteCanvas();
  renderBokehSprite(cachedSingleBokeh, r, g, b);
  cachedSingleBokehKey = key;
  return cachedSingleBokeh;
}

function resetAudioParticles(): void {
  pAlpha.fill(0);
}

function updateAudioParticles(rt: AudioVisualizerRuntime): boolean {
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

function drawAudioParticles(rt: AudioVisualizerRuntime): void {
  const { canvas, ctx, state, monoLevels } = rt;
  const width = canvas.width;
  const height = canvas.height;
  const sizeScale = 0.6 + state.heightPct / 20;
  const prevAlpha = ctx.globalAlpha;
  const isRandom = state.colorMode === 'random';
  let r = 255, g = 255, b = 255;
  if (!isRandom) [r, g, b] = rt.theme.getActiveColorComponents(rt);

  if (state.glow) {
    ctx.globalCompositeOperation = 'lighter';
    const singleSprite = isRandom ? null : getSingleBokehSprite(r, g, b);
    for (let i = 0; i < PARTICLE_COUNT; i++) {
      const a = pAlpha[i];
      if (a <= 0.005) continue;
      const x = pX[i] * width + Math.sin(pPhase[i]) * 18;
      const rad = pSize[i] * sizeScale * (1.5 + monoLevels[pBand[i]] * 1.15);
      ctx.globalAlpha = prevAlpha * a;
      const sprite = isRandom ? bokehPalette[pColorIdx[i]].canvas : singleSprite;
      if (sprite) ctx.drawImage(sprite, x - rad, pY[i] * height - rad, rad * 2, rad * 2);
    }
    ctx.globalCompositeOperation = 'source-over';
  } else if (isRandom) {
    for (let i = 0; i < PARTICLE_COUNT; i++) {
      const a = pAlpha[i];
      if (a <= 0.005) continue;
      const x = pX[i] * width + Math.sin(pPhase[i]) * 18;
      const rad = pSize[i] * sizeScale * (1 + monoLevels[pBand[i]] * 0.85);
      ctx.globalAlpha = prevAlpha * a;
      ctx.fillStyle = bokehPalette[pColorIdx[i]].css;
      ctx.beginPath();
      ctx.arc(x, pY[i] * height, rad, 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    ctx.fillStyle = `rgb(${r}, ${g}, ${b})`;
    for (let t = 0; t < 3; t++) {
      const minA = TIER_THRESHOLDS[t];
      const maxA = TIER_THRESHOLDS[t + 1];
      let hasBucketPoints = false;
      ctx.beginPath();
      for (let i = 0; i < PARTICLE_COUNT; i++) {
        const a = pAlpha[i];
        if (a <= 0.005 || a < minA || a >= maxA) continue;
        const x = pX[i] * width + Math.sin(pPhase[i]) * 18;
        const y = pY[i] * height;
        const rad = pSize[i] * sizeScale * (1 + monoLevels[pBand[i]] * 0.85);
        ctx.moveTo(x + rad, y);
        ctx.arc(x, y, rad, 0, Math.PI * 2);
        hasBucketPoints = true;
      }
      if (hasBucketPoints) {
        ctx.globalAlpha = prevAlpha * TIER_ALPHAS[t];
        ctx.fill();
      }
    }
  }
  ctx.globalAlpha = prevAlpha;
}

export const particleModes: Record<'particles', AudioVisualizerModeRenderer> = {
  particles: { update: updateAudioParticles, draw: drawAudioParticles, reset: resetAudioParticles, randomizeColors: randomizeParticleColors }
};

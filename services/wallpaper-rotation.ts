import { clampElementPosition } from './drag-service';
import {
  FALLBACK_WALLPAPER, fetchRandomWallpaper, getCachedWallpaper, saveCachedWallpaper,
  type WallpaperData
} from './wallpaper-service';

let rotationTimeMs = 10 * 60 * 1000;
let nextChangeTime = 0;
let pausedRemainingMs: number | null = null;
let bottomLeftMode = 'off';
let isWallpaperPaused = false;
let lastCountdownText = '';
let rotationTimeout: ReturnType<typeof setTimeout> | null = null;
let countdownInterval: ReturnType<typeof setInterval> | null = null;
let activeWallpaper: WallpaperData | null = null;

/** Return the currently displayed wallpaper metadata, defaulting to cached or bundled fallback. */
export function getActiveWallpaper(): WallpaperData {
  if (!activeWallpaper) {
    activeWallpaper = getCachedWallpaper() || FALLBACK_WALLPAPER;
  }
  return activeWallpaper;
}

export function setRotationTimeMs(ms: number): void { rotationTimeMs = ms; }
export function getRotationTimeMs(): number { return rotationTimeMs; }
export function getNextChangeTime(): number { return nextChangeTime; }
export function getPausedRemainingMs(): number | null { return pausedRemainingMs; }
export function setPausedRemainingMs(ms: number | null): void { pausedRemainingMs = ms; }
export function setBottomLeftMode(mode: string): void { bottomLeftMode = mode; }
export function getBottomLeftMode(): string { return bottomLeftMode; }
export function setWallpaperPausedFlag(paused: boolean): void { isWallpaperPaused = paused; }
export function isWallpaperPausedState(): boolean { return isWallpaperPaused; }
export function hasRotationTimer(): boolean { return rotationTimeout !== null; }

export function clearCountdownDisplay(): void {
  const el = document.getElementById('countdown');
  if (el) el.style.display = 'none';
  lastCountdownText = '';
}

function preloadImage(url: string, timeoutMs = 15000): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    let settled = false;
    const settle = (ok: boolean, errMsg?: string): void => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (ok) resolve(url);
      else reject(new Error(errMsg));
    };
    const timer = setTimeout(() => {
      if (!settled) { img.src = ''; settle(false, `Image preload timed out: ${url}`); }
    }, timeoutMs);
    img.onload = () => settle(true);
    img.onerror = () => settle(false, `Image failed to load: ${url}`);
    img.referrerPolicy = 'no-referrer';
    img.src = url;
  });
}

export async function updateWallpaper(
  _generation: number,
  isCurrentGen: () => boolean
): Promise<WallpaperData> {
  const bgElement = document.getElementById('bg');
  if (!bgElement) return getActiveWallpaper();
  try {
    const candidate = await fetchRandomWallpaper();
    if (!isCurrentGen()) return getActiveWallpaper();
    document.body.style.backgroundColor = candidate.color || '#555555';
    bgElement.classList.add('fading');

    const fadeOutPromise = new Promise<void>((resolve) => setTimeout(resolve, 1000));
    let resolved: WallpaperData = candidate;
    try {
      await Promise.all([fadeOutPromise, preloadImage(candidate.url)]);
      saveCachedWallpaper(candidate);
    } catch (imgErr) {
      console.warn('Wallpaper image failed to load:', imgErr instanceof Error ? imgErr.message : String(imgErr));
      const cached = getCachedWallpaper();
      if (cached && cached.url && cached.url !== candidate.url) {
        try {
          await preloadImage(cached.url);
          resolved = cached;
        } catch {
          resolved = FALLBACK_WALLPAPER;
          await preloadImage(resolved.url).catch(() => {});
        }
      } else if (candidate.url !== FALLBACK_WALLPAPER.url) {
        resolved = FALLBACK_WALLPAPER;
        await preloadImage(resolved.url).catch(() => {});
      }
    }
    if (!isCurrentGen()) return getActiveWallpaper();
    activeWallpaper = resolved;
    bgElement.style.backgroundImage = `url("${resolved.url}")`;
    bgElement.classList.remove('fading');
    return resolved;
  } catch (error) {
    console.error('Error updating wallpaper:', error);
    bgElement.classList.remove('fading');
    return getActiveWallpaper();
  }
}

export function updateCountdownDisplay(): void {
  const el = document.getElementById('countdown');
  if (!el) return;
  if (bottomLeftMode !== 'countdown') {
    if (bottomLeftMode !== 'weather') { el.style.display = 'none'; lastCountdownText = ''; }
    return;
  }
  const timeLeft = nextChangeTime - Date.now();
  if (timeLeft <= 0) {
    el.style.display = 'none';
    lastCountdownText = '';
    return;
  }
  el.style.display = 'block';
  const totalSeconds = Math.ceil(timeLeft / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  const formatted = `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
  if (formatted !== lastCountdownText) {
    el.innerText = formatted;
    lastCountdownText = formatted;
    clampElementPosition('countdown');
  }
}

export function stopCountdown(): void {
  if (countdownInterval !== null) {
    clearInterval(countdownInterval);
    countdownInterval = null;
  }
}

export function startCountdown(duration: number): void {
  nextChangeTime = Date.now() + duration;
  stopCountdown();
  updateCountdownDisplay();
  countdownInterval = setInterval(updateCountdownDisplay, 1000);
}

export function clearRotationTimer(): void {
  if (rotationTimeout !== null) {
    clearTimeout(rotationTimeout);
    rotationTimeout = null;
  }
}

export function scheduleNextRotation(durationMs: number, onRotate: () => void): void {
  clearRotationTimer();
  pausedRemainingMs = null;
  if (bottomLeftMode === 'countdown') {
    startCountdown(durationMs);
  } else {
    nextChangeTime = Date.now() + durationMs;
  }
  if (isWallpaperPaused) {
    pausedRemainingMs = durationMs;
    return;
  }
  rotationTimeout = setTimeout(() => {
    rotationTimeout = null;
    if (!isWallpaperPaused) onRotate();
  }, durationMs);
}

export function scheduleRetryRotation(delayMs: number, onRetry: () => void): void {
  clearRotationTimer();
  rotationTimeout = setTimeout(() => {
    rotationTimeout = null;
    onRetry();
  }, delayMs);
}

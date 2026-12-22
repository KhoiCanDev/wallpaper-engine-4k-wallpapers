import TypeIt from 'typeit';
import { AudioVisualizer } from './audio-visualizer';
import { clampElementPosition } from './drag-service';
import { fetchRandomQuote } from './quote-service';
import {
  clearCountdownDisplay, clearRotationTimer, getBottomLeftMode, getRotationTimeMs,
  isWallpaperPausedState, scheduleNextRotation, scheduleRetryRotation, stopCountdown, updateWallpaper
} from './wallpaper-rotation';
import { getWallpaperSource, type WallpaperSource } from './wallpaper-service';

interface TypeItInternal {
  statuses?: { frozen?: boolean };
}

let renderGeneration = 0;
let quoteGeneration = 0;
let typedInstance: TypeIt | null = null;
let activeTypingResolve: (() => void) | null = null;
let mainContentMode = 'quotes';
let isRandomizing = false;
let isInitialLoad = true;
let hasStartedInitialRender = false;
let startedWithSource: WallpaperSource | null = null;

export function getMainContentMode(): string { return mainContentMode; }
export function setMainContentMode(mode: string): void { mainContentMode = mode; }
export function incrementQuoteGeneration(): number { return ++quoteGeneration; }
export function getIsInitialLoad(): boolean { return isInitialLoad; }
export function setIsInitialLoad(value: boolean): void { isInitialLoad = value; }
export function getHasStartedInitialRender(): boolean { return hasStartedInitialRender; }
export function setHasStartedInitialRender(value: boolean): void { hasStartedInitialRender = value; }
export function getStartedWithSource(): WallpaperSource | null { return startedWithSource; }

export function escapeHtml(str: string): string {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function freezeTypedInstance(): void {
  if (!typedInstance) return;
  try { typedInstance.freeze(); } catch { /* Ignore if already destroyed */ }
}

export function unfreezeTypedInstance(): void {
  if (!typedInstance) return;
  try {
    typedInstance.unfreeze();
    // TypeIt only replaces its no-op unfreeze() when a step pauses on statuses.frozen;
    // clearing frozen here prevents a permanent stall if unpaused mid-timer.
    const inst = typedInstance as unknown as TypeItInternal;
    if (inst.statuses) inst.statuses.frozen = false;
  } catch { /* Ignore if already destroyed */ }
}

export function cleanupTypedInstance(): void {
  if (typedInstance) {
    try {
      typedInstance.freeze();
      typedInstance.destroy(false);
    } catch { /* Ignore destroy errors if interrupted mid-flight */ }
    typedInstance = null;
  }
  document.head.querySelectorAll('style').forEach((styleEl) => {
    if (styleEl.textContent?.includes('[data-typeit-id]')) styleEl.remove();
  });
  if (activeTypingResolve) {
    const resolve = activeTypingResolve;
    activeTypingResolve = null;
    resolve();
  }
}

export async function renderQuoteContent(): Promise<void> {
  const myQuoteGen = ++quoteGeneration;
  cleanupTypedInstance();

  const typingEl = document.getElementById('typing');
  if (!typingEl || mainContentMode !== 'quotes') return;
  typingEl.style.display = '';
  typingEl.innerHTML = '';

  const quoteObj = await fetchRandomQuote();
  if (myQuoteGen !== quoteGeneration || mainContentMode !== 'quotes') return;

  const safeQuote = escapeHtml(quoteObj.quote);
  const safeAuthor = escapeHtml(quoteObj.author);

  await new Promise<void>((resolve) => {
    activeTypingResolve = resolve;
    const targetSpan = document.createElement('span');
    typingEl.replaceChildren(targetSpan);
    typedInstance = new TypeIt(targetSpan, { speed: 40 });
    typedInstance
      .pause(500)
      .type(safeQuote)
      .break()
      .type(`<strong>- ${safeAuthor}</strong>`)
      .exec(() => {
        const cursor = typingEl.querySelector('.ti-cursor');
        if (cursor) {
          if (typeof cursor.getAnimations === 'function') {
            cursor.getAnimations().forEach((anim) => anim.cancel());
          }
          cursor.remove();
        }
        if (activeTypingResolve === resolve) activeTypingResolve = null;
        resolve();
      })
      .go();
    if (isWallpaperPausedState()) freezeTypedInstance();
  });

  if (myQuoteGen === quoteGeneration && mainContentMode === 'quotes') {
    clampElementPosition('typing');
  }
}

export async function generateText(): Promise<void> {
  const generation = ++renderGeneration;
  startedWithSource = getWallpaperSource();
  clearRotationTimer();
  stopCountdown();

  try {
    if (getBottomLeftMode() === 'countdown') clearCountdownDisplay();
    AudioVisualizer.randomizeColor();
    const wallpaperPromise = updateWallpaper(generation, () => generation === renderGeneration);

    if (mainContentMode === 'quotes') {
      await Promise.all([wallpaperPromise, renderQuoteContent()]);
    } else {
      quoteGeneration++;
      cleanupTypedInstance();
      const typingEl = document.getElementById('typing');
      if (typingEl && mainContentMode === 'none') {
        typingEl.innerHTML = '';
        typingEl.style.display = 'none';
      }
      await wallpaperPromise;
    }

    if (generation !== renderGeneration) return;
    scheduleNextRotation(getRotationTimeMs(), generateText);
  } catch (error) {
    console.error('Error generating content:', error);
    if (generation === renderGeneration && !isWallpaperPausedState()) {
      scheduleRetryRotation(5000, generateText);
    }
  }
}

export async function triggerRandomize(): Promise<void> {
  if (isRandomizing) return;
  isRandomizing = true;
  const btn = document.getElementById('randomize-btn');
  if (btn) btn.classList.add('spinning');

  try {
    await generateText();
  } catch (error) {
    console.error('Error triggering randomize:', error);
  } finally {
    setTimeout(() => {
      if (btn) btn.classList.remove('spinning');
      isRandomizing = false;
    }, 1000);
  }
}

export function initRandomizeButton(): void {
  const randomizeBtn = document.getElementById('randomize-btn');
  if (!randomizeBtn) return;
  if (typeof window.wallpaperGetUtilities === 'function' && window.wallpaperGetUtilities().isScreensaver()) {
    randomizeBtn.style.display = 'none';
  } else {
    randomizeBtn.addEventListener('click', () => { void triggerRandomize(); });
  }
}

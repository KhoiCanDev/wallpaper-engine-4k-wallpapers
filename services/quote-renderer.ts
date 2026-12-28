import TypeIt from 'typeit';
import { AudioVisualizer } from './audio-visualizer';
import { clampElementPosition } from './drag-service';
import { fetchOnThisDayCard } from './on-this-day-service';
import { buildPhotoStoryCard, type TypewriterCard } from './photo-story-service';
import { fetchRandomQuote } from './quote-service';
import { escapeHtml } from './text-utils';
import {
  clearCountdownDisplay, clearRotationTimer, getActiveWallpaper, getBottomLeftMode,
  getRotationTimeMs, isWallpaperPausedState, scheduleNextRotation, scheduleRetryRotation,
  stopCountdown, updateWallpaper
} from './wallpaper-rotation';
import { getWallpaperSource, type WallpaperData, type WallpaperSource } from './wallpaper-service';

export { escapeHtml };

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

export function isTypewriterContentMode(mode: string): boolean {
  return mode === 'quotes' || mode === 'photostory' || mode === 'onthisday';
}

export function getMainContentMode(): string { return mainContentMode; }
export function setMainContentMode(mode: string): void { mainContentMode = mode; }
export function incrementQuoteGeneration(): number { return ++quoteGeneration; }
export function getIsInitialLoad(): boolean { return isInitialLoad; }
export function setIsInitialLoad(value: boolean): void { isInitialLoad = value; }
export function getHasStartedInitialRender(): boolean { return hasStartedInitialRender; }
export function setHasStartedInitialRender(value: boolean): void { hasStartedInitialRender = value; }
export function getStartedWithSource(): WallpaperSource | null { return startedWithSource; }

export function formatTypewriterLines(card: TypewriterCard): Array<{ html: string }> {
  const lines: Array<{ html: string }> = [];
  if (card.headline?.trim()) lines.push({ html: `<strong>${escapeHtml(card.headline.trim())}</strong>` });
  if (card.body?.trim()) lines.push({ html: escapeHtml(card.body.trim()) });
  if (card.footer?.trim()) lines.push({ html: `<strong>${escapeHtml(card.footer.trim())}</strong>` });
  return lines;
}

export function freezeTypedInstance(): void {
  if (!typedInstance) return;
  try { typedInstance.freeze(); } catch { /* Ignore if already destroyed */ }
}

export function unfreezeTypedInstance(): void {
  if (!typedInstance) return;
  try {
    typedInstance.unfreeze();
    // Clear frozen so TypeIt doesn't stall when unpaused before its internal step hook runs.
    const inst = typedInstance as unknown as TypeItInternal;
    if (inst.statuses) inst.statuses.frozen = false;
  } catch { /* Ignore if already destroyed */ }
}

export function cleanupTypedInstance(): void {
  if (typedInstance) {
    try { typedInstance.freeze(); typedInstance.destroy(false); } catch { /* Ignore interrupted destroy */ }
    typedInstance = null;
  }
  document.head.querySelectorAll('style').forEach((s) => {
    if (s.textContent?.includes('[data-typeit-id]')) s.remove();
  });
  if (activeTypingResolve) { const r = activeTypingResolve; activeTypingResolve = null; r(); }
}

async function resolveCardForMode(mode: string, wallpaperHint?: WallpaperData): Promise<TypewriterCard> {
  if (mode === 'photostory') return buildPhotoStoryCard(wallpaperHint ?? getActiveWallpaper());
  if (mode === 'onthisday') return fetchOnThisDayCard();
  const quoteObj = await fetchRandomQuote();
  return { body: quoteObj.quote, footer: `- ${quoteObj.author}` };
}

export async function renderMainContent(wallpaperHint?: WallpaperData): Promise<void> {
  const targetMode = mainContentMode;
  const myQuoteGen = ++quoteGeneration;
  cleanupTypedInstance();

  const typingEl = document.getElementById('typing');
  if (!typingEl || !isTypewriterContentMode(targetMode)) return;
  typingEl.style.display = '';
  typingEl.innerHTML = '';

  const card = await resolveCardForMode(targetMode, wallpaperHint);
  if (myQuoteGen !== quoteGeneration || mainContentMode !== targetMode) return;
  const lines = formatTypewriterLines(card);
  if (lines.length === 0) return;

  await new Promise<void>((resolve) => {
    activeTypingResolve = resolve;
    const targetSpan = document.createElement('span');
    typingEl.replaceChildren(targetSpan);
    typedInstance = new TypeIt(targetSpan, { speed: 40 });
    let chain = typedInstance.pause(500);
    lines.forEach((line, idx) => {
      if (idx > 0) chain = chain.break();
      chain = chain.type(line.html);
    });
    chain.exec(() => {
      const cursor = typingEl.querySelector('.ti-cursor');
      if (cursor) { cursor.getAnimations?.().forEach((a) => a.cancel()); cursor.remove(); }
      if (activeTypingResolve === resolve) activeTypingResolve = null;
      resolve();
    }).go();
    if (isWallpaperPausedState()) freezeTypedInstance();
  });
  if (myQuoteGen === quoteGeneration && mainContentMode === targetMode) clampElementPosition('typing');
}

export const renderQuoteContent = renderMainContent;

export async function generateText(): Promise<void> {
  const generation = ++renderGeneration;
  startedWithSource = getWallpaperSource();
  clearRotationTimer();
  stopCountdown();

  try {
    if (getBottomLeftMode() === 'countdown') clearCountdownDisplay();
    AudioVisualizer.randomizeColor();
    const startedMode = mainContentMode;
    const wallpaperPromise = updateWallpaper(generation, () => generation === renderGeneration);

    let resolvedWallpaper: WallpaperData;
    if (startedMode === 'photostory') {
      resolvedWallpaper = await wallpaperPromise;
    } else if (isTypewriterContentMode(startedMode)) {
      [resolvedWallpaper] = await Promise.all([wallpaperPromise, renderMainContent()]);
    } else {
      quoteGeneration++;
      cleanupTypedInstance();
      const typingEl = document.getElementById('typing');
      if (typingEl && startedMode === 'none') {
        typingEl.innerHTML = '';
        typingEl.style.display = 'none';
      }
      resolvedWallpaper = await wallpaperPromise;
    }

    if (generation !== renderGeneration) return;
    if (mainContentMode === 'photostory') await renderMainContent(resolvedWallpaper);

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

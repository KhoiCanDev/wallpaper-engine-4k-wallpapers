import { clampElementPosition } from '../drag-service';
import { findActiveLyricIndex } from './lrc-parser';
import {
  buildHeaderText,
  createDiv,
  createHeaderElement,
  resetHeaderElements,
  updateHeaderOffsetDisplay,
  updateHeaderThumbnail,
  updateHeaderTimeDisplay,
  updateLyricsBoxWidth
} from './lyrics-layout';
import {
  LYRICS_LOOKAHEAD_SEC,
  MEDIA_STOPPED,
  type LyricLine,
  type LyricsData,
  type LyricsEffect,
  type LyricsRenderContext,
  type WordNodeRef
} from './types';

export type { WordNodeRef };

let lastRenderedSignature = '';
let activeWordNodes: WordNodeRef[] = [];

export function invalidateRenderedSignature(): void { lastRenderedSignature = ''; }

export function clearActiveWordNodes(): void { activeWordNodes = []; }

export function shouldUseWordSyncAnimation(
  lyricsEffect: LyricsEffect,
  currentLyrics: LyricsData | null,
  _activeIdx?: number
): boolean {
  return Boolean(currentLyrics && currentLyrics.hasWordSync && lyricsEffect !== 'line');
}

function setIdleWordState(el: HTMLElement, activeCls: string, inactiveCls: string): void {
  el.classList.add(activeCls);
  el.classList.remove(inactiveCls, 'is-active');
  el.style.removeProperty('--kp');
  el.style.removeProperty('--kt');
}

/** Update per-word CSS custom properties (`--kp`, `--kt`) and completion classes. */
export function updateKaraokeWordProgress(posSec: number, _lyricsEffect?: LyricsEffect): void {
  for (let i = 0; i < activeWordNodes.length; i++) {
    const item = activeWordNodes[i];
    const pct =
      posSec >= item.endSec
        ? 100
        : posSec <= item.startSec
          ? 0
          : Math.round(((posSec - item.startSec) / Math.max(0.01, item.endSec - item.startSec)) * 1000) / 10;

    if (pct === item.lastPct) continue;
    item.lastPct = pct;

    if (pct >= 100) setIdleWordState(item.el, 'is-done', 'is-pending');
    else if (pct <= 0) setIdleWordState(item.el, 'is-pending', 'is-done');
    else {
      item.el.classList.add('is-active');
      item.el.classList.remove('is-done', 'is-pending');
      item.el.style.setProperty('--kp', `${pct}%`);
      item.el.style.setProperty('--kt', (pct / 100).toFixed(3));
    }
  }
}

function createWordPartSpan(className: string, text: string): HTMLSpanElement {
  const span = document.createElement('span');
  span.className = className;
  span.textContent = text;
  return span;
}

function buildKaraokeCurrentLine(lineObj: LyricLine, posSec: number, lyricsEffect: LyricsEffect): HTMLDivElement {
  const container = document.createElement('div');
  container.className = 'lyrics-line current';
  activeWordNodes = [];

  if (lyricsEffect === 'line' || !lineObj.words || lineObj.words.length === 0) {
    container.textContent = lineObj.text;
    return container;
  }

  const useSweepFill = lyricsEffect === 'sweep';
  for (let i = 0; i < lineObj.words.length; i++) {
    const word = lineObj.words[i];
    const wordSpan = document.createElement('span');
    wordSpan.className = 'karaoke-word is-pending';
    wordSpan.appendChild(createWordPartSpan('kw-base', word.text));
    if (useSweepFill) wordSpan.appendChild(createWordPartSpan('kw-fill', word.text));
    container.appendChild(wordSpan);
    activeWordNodes.push({ el: wordSpan, startSec: word.startSec, endSec: word.endSec, lastPct: -1 });
  }

  updateKaraokeWordProgress(posSec, lyricsEffect);
  return container;
}

function buildLyricsBodyNode(
  stateTag: string,
  activeIdx: number,
  posSec: number,
  ctx: LyricsRenderContext
): HTMLElement | null {
  if (stateTag.startsWith('synced:') && ctx.currentLyrics) {
    const lines = ctx.currentLyrics.syncedLines;
    const windowEl = document.createElement('div');
    windowEl.className = `lyrics-lines lyrics-effect-${ctx.lyricsEffect}`;
    if (activeIdx < 0) {
      windowEl.appendChild(createDiv('lyrics-line current', '♪'));
      if (lines[0]) windowEl.appendChild(createDiv('lyrics-line next', lines[0].text));
    } else {
      if (activeIdx > 0) windowEl.appendChild(createDiv('lyrics-line prev', lines[activeIdx - 1].text));
      windowEl.appendChild(buildKaraokeCurrentLine(lines[activeIdx], posSec + LYRICS_LOOKAHEAD_SEC, ctx.lyricsEffect));
      if (activeIdx + 1 < lines.length) windowEl.appendChild(createDiv('lyrics-line next', lines[activeIdx + 1].text));
    }
    return windowEl;
  }
  if (stateTag === 'loading') return createDiv('lyrics-status', 'Loading lyrics...');
  if (stateTag === 'instrumental') return createDiv('lyrics-status', 'Instrumental');
  if (stateTag === 'plain' && ctx.currentLyrics) {
    const plainEl = document.createElement('div');
    plainEl.className = 'lyrics-plain';
    const previewLines = ctx.currentLyrics.plainLines.slice(0, 4);
    for (let i = 0; i < previewLines.length; i++) {
      plainEl.appendChild(createDiv('lyrics-line', previewLines[i]));
    }
    return plainEl;
  }
  return null;
}

/** Render the active lyrics panel state into `#typing`, skipping DOM rebuilds when signature matches. */
export function refreshLyricsDisplay(ctx: LyricsRenderContext): void {
  if (!ctx.lyricsModeActive) return;
  const typingEl = document.getElementById('typing');
  if (!typingEl) return;

  const { mediaState } = ctx;
  if (!mediaState.enabled || mediaState.playbackState === MEDIA_STOPPED || !mediaState.title) {
    if (lastRenderedSignature !== 'hidden') {
      activeWordNodes = [];
      resetHeaderElements();
      typingEl.style.display = 'none';
      typingEl.style.width = '';
      typingEl.replaceChildren();
      lastRenderedSignature = 'hidden';
    }
    return;
  }

  const headerText = buildHeaderText(mediaState.artist, mediaState.title);
  const posSec = Math.max(0, ctx.positionSec + ctx.effectiveOffsetSec);
  let activeIdx = -1;
  let stateTag = 'header-only';
  if (ctx.currentLyrics && ctx.currentLyrics.syncedLines.length > 0 && mediaState.hasTimeline) {
    activeIdx = findActiveLyricIndex(ctx.currentLyrics.syncedLines, posSec);
    stateTag = `synced:${activeIdx}:${shouldUseWordSyncAnimation(ctx.lyricsEffect, ctx.currentLyrics, activeIdx) ? `w:${ctx.lyricsEffect}` : 'l'}`;
  } else if (ctx.isFetchingLyrics) stateTag = 'loading';
  else if (ctx.currentLyrics?.instrumental) stateTag = 'instrumental';
  else if (ctx.currentLyrics && ctx.currentLyrics.plainLines.length > 0) stateTag = 'plain';

  const signature = `${ctx.activeTrackKey}|${stateTag}|${headerText}`;
  if (signature === lastRenderedSignature) {
    updateHeaderThumbnail(mediaState.thumbnail);
    updateHeaderTimeDisplay(mediaState.hasTimeline, ctx.positionSec, mediaState.durationSec);
    updateHeaderOffsetDisplay(ctx.effectiveOffsetSec);
    return;
  }
  lastRenderedSignature = signature;
  activeWordNodes = [];
  typingEl.style.display = 'block';

  const headerEl = createHeaderElement({
    headerText, thumbnail: mediaState.thumbnail, effectiveOffsetSec: ctx.effectiveOffsetSec,
    hasTimeline: mediaState.hasTimeline, positionSec: ctx.positionSec, durationSec: mediaState.durationSec,
    onNudgeOffset: ctx.onNudgeOffset, onResetOffset: ctx.onResetOffset
  });
  const bodyNode = buildLyricsBodyNode(stateTag, activeIdx, posSec, ctx);
  typingEl.replaceChildren(...(bodyNode ? [headerEl, bodyNode] : [headerEl]));

  updateLyricsBoxWidth(typingEl, {
    active: ctx.lyricsModeActive, enabled: mediaState.enabled, playbackState: mediaState.playbackState,
    artist: mediaState.artist, title: mediaState.title, thumbnail: mediaState.thumbnail,
    effectiveOffsetSec: ctx.effectiveOffsetSec, hasTimeline: mediaState.hasTimeline,
    positionSec: ctx.positionSec, durationSec: mediaState.durationSec, currentLyrics: ctx.currentLyrics
  });
  clampElementPosition('typing');
}

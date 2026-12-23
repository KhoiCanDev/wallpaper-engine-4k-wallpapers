import {
  LYRICS_OFFSET_STEP_SEC,
  MEDIA_STOPPED,
  STORAGE_KEY_PANEL_OFFSET,
  type HeaderCreateOptions,
  type LyricsBoxWidthOptions,
  type LyricsData
} from './types';

let headerTimeEl: HTMLElement | null = null;
let headerOffsetValueEl: HTMLElement | null = null;
let headerCoverEl: HTMLImageElement | null = null;
let lastHeaderTimeText = '';
let lastHeaderThumbnail = '';
let measureCanvas: HTMLCanvasElement | null = null;
let measureCtx: CanvasRenderingContext2D | null = null;

/** Load persisted on-panel sync nudge offset clamped to [-15, 15] seconds. */
export function loadPanelOffset(): number {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_PANEL_OFFSET);
    if (raw === null) return 0;
    const parsed = Number(raw);
    if (!isNaN(parsed) && Number.isFinite(parsed)) {
      return Math.round(Math.min(Math.max(parsed, -15), 15) * 10) / 10;
    }
  } catch {}
  return 0;
}

/** Persist on-panel sync nudge offset to localStorage. */
export function persistPanelOffset(val: number): void {
  try {
    localStorage.setItem(STORAGE_KEY_PANEL_OFFSET, String(val));
  } catch {}
}

export function formatOffsetLabel(sec: number): string {
  const rounded = Math.round(sec * 10) / 10;
  return rounded >= 0 ? `+${rounded.toFixed(1)}s` : `${rounded.toFixed(1)}s`;
}

export function formatTrackTime(totalSeconds: number): string {
  const clamped = Math.max(0, Math.floor(Number(totalSeconds) || 0));
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function createDiv(className: string, text = ''): HTMLDivElement {
  const div = document.createElement('div');
  div.className = className;
  div.textContent = text;
  return div;
}

export function buildHeaderText(artist: string, title: string): string {
  return artist ? `♪ ${artist} — ${title}` : `♪ ${title}`;
}

export function buildHeaderTimeText(hasTimeline: boolean, positionSec: number, durationSec: number): string {
  if (!hasTimeline) return '';
  const posText = formatTrackTime(positionSec);
  return durationSec > 0 ? `${posText} / ${formatTrackTime(durationSec)}` : posText;
}

function createOffsetButton(label: string, title: string, onClick: () => void, extraClass = ''): HTMLButtonElement {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = extraClass ? `lyrics-offset-btn ${extraClass}` : 'lyrics-offset-btn';
  btn.title = title;
  btn.textContent = label;
  btn.addEventListener('mousedown', (e) => e.stopPropagation());
  btn.addEventListener('click', (e) => { e.stopPropagation(); onClick(); });
  return btn;
}

export function resetHeaderElements(): void {
  headerTimeEl = null;
  headerOffsetValueEl = null;
  headerCoverEl = null;
  lastHeaderTimeText = '';
  lastHeaderThumbnail = '';
}

function applyCoverState(img: HTMLImageElement, thumbnail: string): void {
  if (thumbnail) {
    if (lastHeaderThumbnail !== thumbnail) {
      img.src = thumbnail;
      lastHeaderThumbnail = thumbnail;
    }
    img.style.display = 'block';
  } else {
    if (lastHeaderThumbnail !== '') {
      img.removeAttribute('src');
      lastHeaderThumbnail = '';
    }
    img.style.display = 'none';
  }
}

export function createHeaderElement(opts: HeaderCreateOptions): HTMLDivElement {
  const headerEl = document.createElement('div');
  headerEl.className = 'lyrics-header';

  const trackWrap = document.createElement('span');
  trackWrap.className = 'lyrics-header-track';

  const coverImg = document.createElement('img');
  coverImg.className = 'lyrics-header-cover';
  coverImg.alt = '';
  coverImg.draggable = false;
  headerCoverEl = coverImg;
  lastHeaderThumbnail = '';
  applyCoverState(coverImg, opts.thumbnail);

  const titleSpan = document.createElement('span');
  titleSpan.className = 'lyrics-header-title';
  titleSpan.textContent = opts.headerText;

  trackWrap.append(coverImg, titleSpan);

  const offsetControls = document.createElement('span');
  offsetControls.className = 'lyrics-offset-controls';
  const valueBtn = createOffsetButton(
    formatOffsetLabel(opts.effectiveOffsetSec),
    'Reset on-panel offset',
    opts.onResetOffset,
    'lyrics-offset-value'
  );
  offsetControls.append(
    createOffsetButton('−', 'Delay lyrics (-0.2s)', () => opts.onNudgeOffset(-LYRICS_OFFSET_STEP_SEC)),
    valueBtn,
    createOffsetButton('+', 'Advance lyrics (+0.2s)', () => opts.onNudgeOffset(LYRICS_OFFSET_STEP_SEC))
  );
  headerOffsetValueEl = valueBtn;

  const timeSpan = document.createElement('span');
  timeSpan.className = 'lyrics-header-time';
  const initialTimeText = buildHeaderTimeText(opts.hasTimeline, opts.positionSec, opts.durationSec);
  timeSpan.textContent = initialTimeText;
  headerTimeEl = timeSpan;
  lastHeaderTimeText = initialTimeText;

  headerEl.append(trackWrap, offsetControls, timeSpan);
  return headerEl;
}

/** Update the header album cover image in place without rebuilding the lyrics DOM. */
export function updateHeaderThumbnail(thumbnail: string): void {
  if (!headerCoverEl) return;
  applyCoverState(headerCoverEl, thumbnail);
}

export function updateHeaderTimeDisplay(hasTimeline: boolean, positionSec: number, durationSec: number): void {
  if (!headerTimeEl) return;
  const nextText = buildHeaderTimeText(hasTimeline, positionSec, durationSec);
  if (nextText !== lastHeaderTimeText) {
    headerTimeEl.textContent = nextText;
    lastHeaderTimeText = nextText;
  }
}

export function updateHeaderOffsetDisplay(effectiveOffsetSec: number): void {
  if (headerOffsetValueEl) {
    headerOffsetValueEl.textContent = formatOffsetLabel(effectiveOffsetSec);
  }
}

function getTextMeasurer(): CanvasRenderingContext2D | null {
  if (!measureCtx && typeof document.createElement === 'function') {
    measureCanvas = document.createElement('canvas');
    if (measureCanvas && typeof measureCanvas.getContext === 'function') {
      measureCtx = measureCanvas.getContext('2d');
    }
  }
  return measureCtx;
}

function measureLyricsBodyWidth(ctx: CanvasRenderingContext2D, fontSize: number, fontFamily: string, lyrics: LyricsData | null): number {
  if (!lyrics) return 0;
  let max = 0;
  const subFont = `400 ${Math.round(fontSize * 0.72)}px ${fontFamily}`;
  if (lyrics.syncedLines.length > 0) {
    ctx.font = `700 ${fontSize}px ${fontFamily}`;
    for (let i = 0; i < lyrics.syncedLines.length; i++) max = Math.max(max, ctx.measureText(lyrics.syncedLines[i].text).width);
  } else if (lyrics.plainLines.length > 0) {
    ctx.font = subFont;
    const preview = lyrics.plainLines.slice(0, 4);
    for (let i = 0; i < preview.length; i++) max = Math.max(max, ctx.measureText(preview[i]).width);
  } else if (lyrics.instrumental) {
    ctx.font = subFont;
    max = ctx.measureText('Instrumental').width;
  }
  return max;
}

/** Size `#typing` horizontally to the widest lyric line or header so lines do not jump width. */
export function updateLyricsBoxWidth(typingEl: HTMLElement | null, opts: LyricsBoxWidthOptions): void {
  if (!typingEl) return;
  if (!opts.active || !opts.enabled || opts.playbackState === MEDIA_STOPPED || !opts.title) {
    typingEl.style.width = '';
    return;
  }
  const ctx = getTextMeasurer();
  if (!ctx || typeof window.getComputedStyle !== 'function') return;

  const cs = window.getComputedStyle(typingEl);
  const fontSize = parseFloat(cs.fontSize) || 32;
  const fontFamily = cs.fontFamily || 'monospace';
  const padLeft = parseFloat(cs.paddingLeft) || 0;
  const padRight = parseFloat(cs.paddingRight) || 0;

  const headerFontPx = Math.round(fontSize * 0.52);
  ctx.font = `400 ${headerFontPx}px ${fontFamily}`;
  const headerTime = buildHeaderTimeText(opts.hasTimeline, opts.positionSec, opts.durationSec);
  const offsetText = formatOffsetLabel(opts.effectiveOffsetSec);
  const headerMeasure = `${buildHeaderText(opts.artist, opts.title)}   − ${offsetText} +${
    headerTime ? `   ${headerTime}` : ''
  }`;
  const coverExtraPx = opts.thumbnail ? Math.round(headerFontPx * 2.15) : 0;
  const maxTextWidth = Math.max(
    ctx.measureText(headerMeasure).width + coverExtraPx + (headerTime ? 48 : 32),
    measureLyricsBodyWidth(ctx, fontSize, fontFamily, opts.currentLyrics)
  );
  const maxAllowed = Math.max(120, Math.floor(window.innerWidth * 0.6) - padLeft - padRight);
  const targetWidth = Math.min(Math.ceil(maxTextWidth) + 4, maxAllowed);
  if (targetWidth > 0) typingEl.style.width = `${targetWidth}px`;
}

import { cleanTrackQuery, findActiveLyricIndex, parseLrc } from './lyrics/lrc-parser';
import { fetchTrackLyrics } from './lyrics/lyrics-api';
import { cleanupLegacyLyricsCache, getCachedLyrics, normalizeLyricsPayload } from './lyrics/lyrics-cache';
import {
  loadPanelOffset, persistPanelOffset, resetHeaderElements,
  updateHeaderOffsetDisplay, updateHeaderThumbnail, updateHeaderTimeDisplay, updateLyricsBoxWidth as updateLayoutBoxWidth
} from './lyrics/lyrics-layout';
import {
  clearActiveWordNodes, invalidateRenderedSignature,
  refreshLyricsDisplay as renderLyricsDisplay, updateKaraokeWordProgress
} from './lyrics/lyrics-renderer';
import {
  getActiveTrackKey, getCurrentPlaybackPositionSec, getMediaTimelineSnapshot,
  mediaState, setMediaEventHandlers
} from './lyrics/media-state';
import { createSyncLoopController } from './lyrics/sync-loop';
import { LYRICS_LOOKAHEAD_SEC, VALID_LYRICS_EFFECTS, type LyricsData, type LyricsEffect } from './lyrics/types';
import { parseLyricsFile } from './lyrics/yaml-lyrics-parser';

export { cleanTrackQuery, findActiveLyricIndex, getMediaTimelineSnapshot, parseLrc, parseLyricsFile };

export interface LyricPhraseSnapshot {
  hasSyncedPhrases: boolean;
  phraseIndex: number;
  isInstrumentalGap: boolean;
}

let lyricsModeActive = false;
let dancerLyricsTracking = false;
let lyricsPaused = false;
let lyricsFps = 30;
let lyricsEffect: LyricsEffect = 'sweep';
let lyricsOffsetSec = 0.5;
let panelOffsetSec = loadPanelOffset();
let trackFetchGeneration = 0;
let isFetchingLyrics = false;
let currentLyrics: LyricsData | null = null;

function getEffectiveOffsetSec(): number {
  return Math.round((lyricsOffsetSec + panelOffsetSec) * 10) / 10;
}

function getLyricsSyncPositionSec(): number {
  return Math.max(0, getCurrentPlaybackPositionSec() + getEffectiveOffsetSec());
}

function syncOffsetAndRefresh(): void {
  updateHeaderOffsetDisplay(getEffectiveOffsetSec());
  invalidateRenderedSignature();
  if (lyricsModeActive) {
    refreshLyricsDisplay();
    updateKaraokeWordProgress(getLyricsSyncPositionSec() + LYRICS_LOOKAHEAD_SEC, lyricsEffect);
  }
}

function nudgePanelOffset(deltaSec: number): void {
  panelOffsetSec = Math.round(Math.min(Math.max(panelOffsetSec + deltaSec, -15), 15) * 10) / 10;
  persistPanelOffset(panelOffsetSec);
  syncOffsetAndRefresh();
}

function resetPanelOffset(): void {
  panelOffsetSec = 0;
  persistPanelOffset(0);
  syncOffsetAndRefresh();
}

export function refreshLyricsDisplay(): void {
  renderLyricsDisplay({
    lyricsModeActive, lyricsEffect, effectiveOffsetSec: getEffectiveOffsetSec(),
    activeTrackKey: getActiveTrackKey(), isFetchingLyrics, currentLyrics,
    mediaState, positionSec: getCurrentPlaybackPositionSec(),
    onNudgeOffset: nudgePanelOffset, onResetOffset: resetPanelOffset
  });
}

export function updateLyricsBoxWidth(): void {
  const typingEl = typeof document !== 'undefined' ? document.getElementById('typing') : null;
  updateLayoutBoxWidth(typingEl, {
    active: lyricsModeActive, enabled: mediaState.enabled, playbackState: mediaState.playbackState,
    artist: mediaState.artist, title: mediaState.title, thumbnail: mediaState.thumbnail,
    effectiveOffsetSec: getEffectiveOffsetSec(), hasTimeline: mediaState.hasTimeline,
    positionSec: getCurrentPlaybackPositionSec(), durationSec: mediaState.durationSec, currentLyrics
  });
}

const syncLoop = createSyncLoopController(() => ({
  lyricsModeActive, lyricsPaused, lyricsFps, lyricsEffect,
  effectiveOffsetSec: getEffectiveOffsetSec(), currentLyrics, refresh: refreshLyricsDisplay
}));

async function loadLyricsForActiveTrack(): Promise<void> {
  if (!mediaState.title) {
    ++trackFetchGeneration;
    currentLyrics = null;
    isFetchingLyrics = false;
  } else {
    const cached = getCachedLyrics(getActiveTrackKey());
    if (cached) {
      currentLyrics = cached;
      isFetchingLyrics = false;
    } else {
      const generation = ++trackFetchGeneration;
      isFetchingLyrics = true;
      currentLyrics = null;
      syncLoop.updateLyricsSyncLoop();
      refreshLyricsDisplay();
      try {
        const fetched = await fetchTrackLyrics(mediaState.artist, mediaState.title, mediaState.durationSec);
        if (generation !== trackFetchGeneration) return;
        currentLyrics = fetched || normalizeLyricsPayload(null);
      } catch {
        if (generation !== trackFetchGeneration) return;
        currentLyrics = normalizeLyricsPayload(null);
      }
      isFetchingLyrics = false;
    }
  }
  syncLoop.updateLyricsSyncLoop();
  refreshLyricsDisplay();
}

const phraseSnapshot: LyricPhraseSnapshot = {
  hasSyncedPhrases: false,
  phraseIndex: -1,
  isInstrumentalGap: false
};

/** Return zero-allocation vocal phrase state for syncing dancer move transitions to 1-2 sung lines. */
export function getLyricPhraseSnapshot(): LyricPhraseSnapshot {
  const lines = currentLyrics && !currentLyrics.instrumental ? currentLyrics.syncedLines : null;
  if (!lines || lines.length === 0 || !mediaState.enabled || !mediaState.hasTimeline) {
    phraseSnapshot.hasSyncedPhrases = false;
    phraseSnapshot.phraseIndex = -1;
    phraseSnapshot.isInstrumentalGap = false;
    return phraseSnapshot;
  }
  const idx = findActiveLyricIndex(lines, getLyricsSyncPositionSec());
  phraseSnapshot.hasSyncedPhrases = true;
  phraseSnapshot.phraseIndex = idx;
  phraseSnapshot.isInstrumentalGap = idx < 0 || lines[idx].text === '···';
  return phraseSnapshot;
}

/** Enable background lyrics lookup when the dancer visualizer is active even if #typing shows quotes. */
export function setDancerLyricsTracking(active: boolean): void {
  const next = Boolean(active);
  if (dancerLyricsTracking === next) return;
  dancerLyricsTracking = next;
  if (dancerLyricsTracking && !lyricsPaused && mediaState.title && !currentLyrics && !isFetchingLyrics) {
    void loadLyricsForActiveTrack();
  }
}

export function setLyricsModeActive(active: boolean): void {
  lyricsModeActive = Boolean(active);
  invalidateRenderedSignature();
  if (!lyricsModeActive) {
    clearActiveWordNodes();
    resetHeaderElements();
    syncLoop.stopLyricsSyncLoop();
    const typingEl = typeof document !== 'undefined' ? document.getElementById('typing') : null;
    if (typingEl) typingEl.style.width = '';
    return;
  }
  if (mediaState.title && !currentLyrics && !isFetchingLyrics) {
    void loadLyricsForActiveTrack();
  } else {
    syncLoop.updateLyricsSyncLoop();
    refreshLyricsDisplay();
  }
}

export function setLyricsPaused(paused: boolean): void {
  const nextPaused = Boolean(paused);
  if (lyricsPaused === nextPaused) return;
  lyricsPaused = nextPaused;
  syncLoop.updateLyricsSyncLoop();
  if (!lyricsPaused) {
    if ((lyricsModeActive || dancerLyricsTracking) && mediaState.title && !currentLyrics && !isFetchingLyrics) {
      void loadLyricsForActiveTrack();
    } else if (lyricsModeActive) {
      refreshLyricsDisplay();
    }
  }
}

export function setLyricsFps(fps: number): void {
  const parsed = Number(fps);
  if (!isNaN(parsed) && parsed > 0) lyricsFps = parsed;
}

export function setLyricsEffect(effect: string): void {
  const nextEffect: LyricsEffect = VALID_LYRICS_EFFECTS.has(effect as LyricsEffect) ? (effect as LyricsEffect) : 'sweep';
  if (lyricsEffect === nextEffect) return;
  lyricsEffect = nextEffect;
  invalidateRenderedSignature();
  clearActiveWordNodes();
  syncLoop.updateLyricsSyncLoop();
  if (lyricsModeActive) refreshLyricsDisplay();
}

export function setLyricsOffset(offsetSec: number): void {
  const parsed = Number(offsetSec);
  if (isNaN(parsed) || !Number.isFinite(parsed)) return;
  lyricsOffsetSec = Math.min(Math.max(parsed, -15), 15);
  syncOffsetAndRefresh();
}

const syncAndRefresh = (): void => { syncLoop.updateLyricsSyncLoop(); refreshLyricsDisplay(); };

setMediaEventHandlers({
  onStatusChange: syncAndRefresh,
  onPlaybackChange: syncAndRefresh,
  onThumbnailChange: () => {
    if (!lyricsModeActive) return;
    updateHeaderThumbnail(mediaState.thumbnail);
    updateLyricsBoxWidth();
  },
  onTrackChange: (changed) => {
    if (changed) {
      currentLyrics = null;
      isFetchingLyrics = false;
      invalidateRenderedSignature();
      if ((lyricsModeActive || dancerLyricsTracking) && !lyricsPaused) {
        void loadLyricsForActiveTrack();
      }
    } else if (lyricsModeActive) refreshLyricsDisplay();
  },
  onTimelineMinorTick: () =>
    updateHeaderTimeDisplay(mediaState.hasTimeline, getCurrentPlaybackPositionSec(), mediaState.durationSec),
  onTimelineSeekOrStart: () => {
    syncAndRefresh();
    if (lyricsModeActive) updateKaraokeWordProgress(getLyricsSyncPositionSec() + LYRICS_LOOKAHEAD_SEC, lyricsEffect);
  }
});

cleanupLegacyLyricsCache();

if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
  window.addEventListener('resize', updateLyricsBoxWidth);
}
